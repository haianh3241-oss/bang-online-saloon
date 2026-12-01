import {
  CHARACTER_BY_ID,
  getCardsForMode,
  getCharactersForMode,
  ROLE_DISTRIBUTIONS,
  THREE_PLAYER_HUNT_TARGETS,
  type CardInstance,
  type CardName,
  type CharacterId,
  type GameAction,
  type GameConfig,
  type GameLogEntry,
  type GameState,
  type PendingPrompt,
  type PlayerState,
  type Role,
  type Suit,
} from '@bang/shared';
import { assertDeckInvariant, discardCard, drawFromDeck } from './deck.js';
import {
  areTableCardsIgnored,
  getAlivePlayers,
  getEffectiveDistance,
  hasActiveTableCard,
  hasCharacterAbility,
  hasUnlimitedBang,
  isGreenCardReady,
  isImmuneDueToApacheKid,
  isValidTarget,
} from './distance.js';
import { randomIndex, shuffleArray } from './rng.js';

export interface CreateGameInput {
  gameId: string;
  players: Array<{
    id: string;
    name: string;
    isBot: boolean;
    connected: boolean;
  }>;
  config: GameConfig;
}

function addLog(
  state: GameState,
  type: GameLogEntry['type'],
  messageVi: string,
  highlightCard?: CardInstance,
): void {
  state.logs.push({
    id: `log_${state.logs.length + 1}_${state.turnNumber}`,
    turn: state.turnNumber,
    timestamp: Date.now(),
    type,
    messageVi,
    highlightCard: highlightCard
      ? {
          name: highlightCard.name,
          suit: highlightCard.suit,
          rank: highlightCard.rank,
          color: highlightCard.color,
        }
      : undefined,
  });
  if (state.logs.length > 200) {
    state.logs = state.logs.slice(-200);
  }
}

function getPlayer(state: GameState, playerId: string): PlayerState {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) throw new Error(`Không tìm thấy người chơi ${playerId}`);
  return p;
}

function getNextAlivePlayer(state: GameState, afterPlayerId: string): PlayerState {
  const idx = state.players.findIndex((p) => p.id === afterPlayerId);
  if (idx === -1) throw new Error(`Invalid player ${afterPlayerId}`);
  const total = state.players.length;
  for (let offset = 1; offset <= total; offset++) {
    const candidate = state.players[(idx + offset) % total];
    if (candidate.alive) return candidate;
  }
  throw new Error('Không còn người chơi nào sống sót');
}

function getClockwiseOtherAliveIds(state: GameState, fromPlayerId: string): string[] {
  const idx = state.players.findIndex((p) => p.id === fromPlayerId);
  const result: string[] = [];
  for (let offset = 1; offset < state.players.length; offset++) {
    const candidate = state.players[(idx + offset) % state.players.length];
    if (candidate.alive) result.push(candidate.id);
  }
  return result;
}

function suitSymbol(suit: Suit): string {
  switch (suit) {
    case 'spades':
      return '♠';
    case 'hearts':
      return '♥';
    case 'diamonds':
      return '♦';
    case 'clubs':
      return '♣';
  }
}

function formatCard(card: CardInstance): string {
  return `${card.name} (${card.rank}${suitSymbol(card.suit)})`;
}

export function getHandLimit(player: PlayerState): number {
  if (hasCharacterAbility(player, 'sean_mallory')) return 10;
  return Math.max(0, player.hp);
}

export function createGame(input: CreateGameInput): GameState {
  const count = input.players.length;
  if (count < 3 || count > 8) {
    throw new Error(`Số người chơi phải từ 3 đến 8 (hiện tại: ${count})`);
  }

  let rngState = input.config.seed ?? ((Date.now() ^ 0x5f3759df) >>> 0);
  const rawRoles = ROLE_DISTRIBUTIONS[count];
  const [shuffledRoles, rngAfterRoles] = shuffleArray(rawRoles, rngState);
  rngState = rngAfterRoles;

  const charPool = getCharactersForMode(input.config.mode, count);
  const [shuffledChars, rngAfterChars] = shuffleArray(charPool, rngState);
  rngState = rngAfterChars;

  const choicesPerPlayer = Math.min(3, Math.floor(shuffledChars.length / count));

  const rawCards = getCardsForMode(input.config.mode);
  const [shuffledDeck, rngAfterDeck] = shuffleArray(rawCards, rngState);
  rngState = rngAfterDeck;

  const players: PlayerState[] = input.players.map((p, seatIndex) => {
    const role = shuffledRoles[seatIndex];
    const choices = shuffledChars
      .slice(seatIndex * choicesPerPlayer, (seatIndex + 1) * choicesPerPlayer)
      .map((c) => c.id);

    return {
      id: p.id,
      name: p.name,
      seatIndex,
      isBot: p.isBot,
      connected: p.connected,
      alive: true,
      role,
      roleRevealed: role === 'sheriff' || count === 3,
      huntTargetRole:
        count === 3 && role !== 'sheriff' ? THREE_PLAYER_HUNT_TARGETS[role] : undefined,
      characterId: null,
      characterChoices: choices,
      copiedCharacterId: null,
      hp: 0,
      maxHp: 0,
      hand: [],
      tableCards: [],
      bangsPlayedThisTurn: 0,
      docHolydayUsedThisTurn: false,
      joseDelgadoUsesThisTurn: 0,
    };
  });

  const sheriff = players.find((p) => p.role === 'sheriff');
  const startPlayerId = sheriff ? sheriff.id : players[0].id;

  const state: GameState = {
    gameId: input.gameId,
    config: input.config,
    phase: 'CHARACTER_DRAFT',
    turnNumber: 0,
    currentTurnPlayerId: startPlayerId,
    players,
    drawPile: shuffledDeck,
    discardPile: [],
    tempZone: [],
    allCardIds: rawCards.map((c) => c.id),
    resolutionStack: [],
    activeMultiTargetQueue: null,
    lastDrawCheck: null,
    winner: null,
    logs: [],
    stats: {
      totalTurns: 0,
      cardsDrawn: 0,
      cardsPlayed: 0,
      damageDealt: 0,
      healsPerformed: 0,
      firstEliminationTurn: null,
    },
    rngState,
  };

  addLog(
    state,
    'system',
    `Ván đấu bắt đầu (${count} người chơi, chế độ ${
      input.config.mode === 'base_and_dodge_city' ? 'Base + Dodge City' : 'Base Game'
    }). Mỗi người hãy chọn 1 trong ${choicesPerPlayer} nhân vật!`,
  );

  assertDeckInvariant(state);
  return state;
}

function checkSuzyLafayette(state: GameState, player: PlayerState): void {
  if (!player.alive) return;
  if (player.hand.length === 0 && hasCharacterAbility(player, 'suzy_lafayette')) {
    const drawn = drawFromDeck(state, 1);
    player.hand.push(...drawn);
    if (drawn.length > 0) {
      addLog(state, 'info', `${player.name} (Suzy Lafayette) hết bài trên tay, rút ngay 1 lá.`);
    }
  }
}

function checkMollyStark(
  state: GameState,
  player: PlayerState,
  cardName: CardName,
  voluntary: boolean,
): void {
  if (!player.alive || !voluntary) return;
  if (state.currentTurnPlayerId === player.id) return;
  if (!hasCharacterAbility(player, 'molly_stark')) return;
  if (cardName === 'Missed!' || cardName === 'BANG!' || cardName === 'Beer') {
    const drawn = drawFromDeck(state, 1);
    player.hand.push(...drawn);
    if (drawn.length > 0) {
      addLog(
        state,
        'info',
        `${player.name} (Molly Stark) phản ứng ngoài lượt bằng ${cardName}, rút 1 lá.`,
      );
    }
  }
}

function checkWinCondition(
  state: GameState,
  eliminatedPlayer: PlayerState,
  killerId: string | null,
): boolean {
  const alive = getAlivePlayers(state);
  const totalPlayers = state.players.length;

  // Special 3-player rules
  if (totalPlayers === 3) {
    if (alive.length === 1) {
      const last = alive[0];
      state.winner = {
        winningTeam: 'solo_3p',
        winnerIds: [last.id],
        reasonVi: `${last.name} là người sống sót cuối cùng trong ván 3 người!`,
      };
      return true;
    }

    // Check if killer eliminated their hunt target while all 3 were still alive
    const aliveBeforeElim = alive.length + 1;
    if (aliveBeforeElim === 3 && killerId) {
      const killer = getPlayer(state, killerId);
      if (killer.alive && killer.huntTargetRole === eliminatedPlayer.role) {
        state.winner = {
          winningTeam: 'solo_3p',
          winnerIds: [killer.id],
          reasonVi: `${killer.name} (${killer.role.toUpperCase()}) đã tự tay hạ đúng mục tiêu ${eliminatedPlayer.role.toUpperCase()}!`,
        };
        return true;
      }
      // If wrong killer eliminated someone, remaining 2 switch to last-survivor
      for (const p of alive) {
        p.huntTargetRole = undefined;
      }
      addLog(
        state,
        'system',
        'Mục tiêu không bị đúng thợ săn kết liễu — 2 người còn lại chuyển sang đấu sinh tồn cuối cùng!',
      );
    }
    return false;
  }

  // Standard 4-8 player rules
  const sheriff = state.players.find((p) => p.role === 'sheriff');
  if (sheriff && !sheriff.alive) {
    if (alive.length === 1 && alive[0].role === 'renegade') {
      state.winner = {
        winningTeam: 'renegade',
        winnerIds: [alive[0].id],
        reasonVi: `${alive[0].name} (Renegade) là người sống sót duy nhất sau khi Sheriff ngã xuống!`,
      };
    } else {
      const outlaws = state.players.filter((p) => p.role === 'outlaw').map((p) => p.id);
      state.winner = {
        winningTeam: 'outlaws',
        winnerIds: outlaws,
        reasonVi: 'Sheriff đã bị loại! Phe Outlaw giành chiến thắng.',
      };
    }
    return true;
  }

  const remainingHostiles = alive.filter(
    (p) => p.role === 'outlaw' || p.role === 'renegade',
  );
  if (remainingHostiles.length === 0) {
    const lawmen = state.players
      .filter((p) => p.role === 'sheriff' || p.role === 'deputy')
      .map((p) => p.id);
    state.winner = {
      winningTeam: 'sheriff_deputy',
      winnerIds: lawmen,
      reasonVi: 'Toàn bộ Outlaw và Renegade đã bị tiêu diệt! Phe Sheriff & Deputy chiến thắng.',
    };
    return true;
  }

  return false;
}

function eliminatePlayer(
  state: GameState,
  victim: PlayerState,
  killerId: string | null,
): void {
  if (!victim.alive) return;
  victim.alive = false;
  victim.hp = 0;
  victim.roleRevealed = true;
  if (state.stats.firstEliminationTurn === null) {
    state.stats.firstEliminationTurn = state.turnNumber;
  }

  const killer = killerId ? state.players.find((p) => p.id === killerId) : null;
  addLog(
    state,
    'elimination',
    `${victim.name} (${victim.role.toUpperCase()}) đã bị loại${killer ? ` bởi ${killer.name}` : ''}!`,
  );

  // Check win condition first
  if (checkWinCondition(state, victim, killerId)) {
    state.phase = 'GAME_OVER';
    state.resolutionStack = [];
    state.activeMultiTargetQueue = null;
    for (const p of state.players) {
      p.roleRevealed = true;
    }
    addLog(state, 'system', state.winner!.reasonVi);
    return;
  }

  // Vulture Sam or discard all victim's cards
  const vultureSam = getAlivePlayers(state).find(
    (p) => p.id !== victim.id && hasCharacterAbility(p, 'vulture_sam'),
  );
  const loot = [...victim.hand, ...victim.tableCards];
  victim.hand = [];
  victim.tableCards = [];
  if (vultureSam && loot.length > 0) {
    for (const c of loot) {
      delete c.placedOnTurnNumber;
      vultureSam.hand.push(c);
    }
    addLog(
      state,
      'info',
      `${vultureSam.name} (Vulture Sam) thu toàn bộ ${loot.length} lá bài của ${victim.name}.`,
    );
  } else {
    for (const c of loot) {
      discardCard(state, c);
    }
  }

  // Greg Digger & Herb Hunter
  for (const p of getAlivePlayers(state)) {
    if (p.id === victim.id) continue;
    if (hasCharacterAbility(p, 'greg_digger') && p.hp < p.maxHp) {
      const before = p.hp;
      p.hp = Math.min(p.maxHp, p.hp + 2);
      addLog(state, 'heal', `${p.name} (Greg Digger) hồi ${p.hp - before} máu.`);
    }
    if (hasCharacterAbility(p, 'herb_hunter')) {
      const drawn = drawFromDeck(state, 2);
      p.hand.push(...drawn);
      addLog(state, 'info', `${p.name} (Herb Hunter) rút thêm 2 lá bài.`);
    }
  }

  // Killer bounty / penalty
  if (killer && killer.alive && killer.id !== victim.id) {
    if (state.players.length === 3) {
      const drawn = drawFromDeck(state, 3);
      killer.hand.push(...drawn);
      addLog(state, 'info', `${killer.name} hạ đối thủ (luật 3 người), rút 3 lá thưởng.`);
    } else if (victim.role === 'outlaw') {
      const drawn = drawFromDeck(state, 3);
      killer.hand.push(...drawn);
      addLog(state, 'info', `${killer.name} tiêu diệt Outlaw ${victim.name}, rút thưởng 3 lá!`);
    } else if (killer.role === 'sheriff' && victim.role === 'deputy') {
      const lostCount = killer.hand.length + killer.tableCards.length;
      for (const c of killer.hand) discardCard(state, c);
      for (const c of killer.tableCards) discardCard(state, c);
      killer.hand = [];
      killer.tableCards = [];
      addLog(
        state,
        'elimination',
        `Sheriff ${killer.name} bắn nhầm Phó cảnh sát ${victim.name} — phải bỏ toàn bộ ${lostCount} lá bài!`,
      );
      checkSuzyLafayette(state, killer);
    }
  }
}

function applyDamage(
  state: GameState,
  target: PlayerState,
  amount: number,
  attackerId: string | null,
  cause: 'attack' | 'duel' | 'indians' | 'dynamite',
  resumeAfter?: 'phase1_jail' | 'next_affects',
): void {
  if (!target.alive) return;

  target.hp -= amount;
  state.stats.damageDealt += amount;

  const attacker = attackerId ? state.players.find((p) => p.id === attackerId) : null;
  addLog(
    state,
    'combat',
    `${target.name} mất ${amount} máu${attacker ? ` do ${attacker.name}` : cause === 'dynamite' ? ' vì nổ Dynamite' : ''} (còn ${Math.max(0, target.hp)}/${target.maxHp} máu).`,
  );

  // Bart Cassidy: draw 1 card per damage point
  if (hasCharacterAbility(target, 'bart_cassidy')) {
    const drawn = drawFromDeck(state, amount);
    target.hand.push(...drawn);
    if (drawn.length > 0) {
      addLog(state, 'info', `${target.name} (Bart Cassidy) rút ${drawn.length} lá khi mất máu.`);
    }
  }

  // El Gringo: steal 1 random card from attacker's hand per damage point
  if (
    attacker &&
    attacker.alive &&
    attacker.id !== target.id &&
    hasCharacterAbility(target, 'el_gringo')
  ) {
    let stolen = 0;
    for (let i = 0; i < amount; i++) {
      if (attacker.hand.length === 0) break;
      const [idx, nextRng] = randomIndex(attacker.hand.length, state.rngState);
      state.rngState = nextRng;
      const [card] = attacker.hand.splice(idx, 1);
      target.hand.push(card);
      stolen++;
    }
    if (stolen > 0) {
      addLog(state, 'info', `${target.name} (El Gringo) lấy ngẫu nhiên ${stolen} lá từ tay ${attacker.name}.`);
      checkSuzyLafayette(state, attacker);
    }
  }

  if (target.hp <= 0) {
    const aliveCount = getAlivePlayers(state).length;
    const hasBeer = target.hand.some((c) => c.name === 'Beer');
    if (aliveCount > 2 && hasBeer) {
      state.resolutionStack.push({
        type: 'DYING_SAVE',
        playerId: target.id,
        attackerId,
        cause,
        damageRemaining: Math.abs(target.hp) + 1,
        resumeAfter,
      });
      return;
    }
    eliminatePlayer(state, target, attackerId);
  }
}

function advanceMultiTargetOrResume(state: GameState): void {
  if (state.phase === 'GAME_OVER') return;
  if (state.resolutionStack.length > 0) return;

  const queue = state.activeMultiTargetQueue;
  if (!queue) return;

  while (queue.remainingTargetIds.length > 0) {
    const nextId = queue.remainingTargetIds.shift()!;
    const target = state.players.find((p) => p.id === nextId);
    if (!target || !target.alive) continue;

    if (isImmuneDueToApacheKid(target, queue.sourceCardSuit, queue.initiatorId)) {
      addLog(
        state,
        'info',
        `${target.name} (Apache Kid) miễn nhiễm với ${queue.sourceCardName} chất ♦!`,
      );
      continue;
    }

    if (queue.type === 'gatling' || queue.type === 'howitzer') {
      const initiator = getPlayer(state, queue.initiatorId);
      const barrelAvailable = Boolean(hasActiveTableCard(state, target, 'Barrel'));
      const jourdonnaisAvailable = hasCharacterAbility(target, 'jourdonnais');
      // Gatling/Howitzer is NOT a BANG! card, so Slab the Killer does NOT require 2 Missed! on Gatling
      state.resolutionStack.push({
        type: 'RESPOND_TO_ATTACK',
        attackerId: initiator.id,
        targetId: target.id,
        sourceCardName: queue.sourceCardName,
        sourceCardSuit: queue.sourceCardSuit,
        missedNeeded: 1,
        barrelUsed: false,
        jourdonnaisUsed: false,
        canUseBarrel: barrelAvailable,
        canUseJourdonnais: jourdonnaisAvailable,
      });
      return;
    }

    if (queue.type === 'indians') {
      state.resolutionStack.push({
        type: 'RESPOND_TO_INDIANS',
        initiatorId: queue.initiatorId,
        targetId: target.id,
        indiansSuit: queue.sourceCardSuit,
        remainingTargets: queue.remainingTargetIds,
      });
      return;
    }

    if (queue.type === 'brawl') {
      if (target.hand.length + target.tableCards.length === 0) {
        addLog(state, 'info', `${target.name} không có bài để bỏ cho Brawl.`);
        continue;
      }
      state.resolutionStack.push({
        type: 'RESPOND_TO_BRAWL',
        initiatorId: queue.initiatorId,
        targetId: target.id,
        remainingTargets: queue.remainingTargetIds,
      });
      return;
    }
  }

  // Queue finished
  const initiator = state.players.find((p) => p.id === queue.initiatorId);
  state.activeMultiTargetQueue = null;
  if (initiator) checkSuzyLafayette(state, initiator);
}

function performDrawCheck(
  state: GameState,
  player: PlayerState,
  reason: 'barrel' | 'jourdonnais' | 'jail' | 'dynamite',
  successCondition: 'hearts' | 'not_spades_2_to_9',
  context?: Record<string, unknown>,
): { resolved: boolean; success: boolean; card?: CardInstance } {
  if (hasCharacterAbility(player, 'lucky_duke')) {
    const cards = drawFromDeck(state, 2);
    if (cards.length === 0) {
      return { resolved: true, success: false };
    }
    if (cards.length === 1) {
      const card = cards[0];
      discardCard(state, card);
      const success = evaluateDrawCondition(card, successCondition);
      state.lastDrawCheck = { playerId: player.id, reason, card, success };
      addLog(
        state,
        'draw_check',
        `${player.name} lật Draw! (${reason}): ${formatCard(card)} → ${success ? 'Thành công' : 'Thất bại'}.`,
        card,
      );
      return { resolved: true, success, card };
    }
    state.tempZone.push(...cards);
    state.resolutionStack.push({
      type: 'LUCKY_DUKE_DRAW_CHOICE',
      playerId: player.id,
      reason,
      cards,
      successCondition,
      context,
    });
    return { resolved: false, success: false };
  }

  const [card] = drawFromDeck(state, 1);
  if (!card) return { resolved: true, success: false };
  discardCard(state, card);
  const success = evaluateDrawCondition(card, successCondition);
  state.lastDrawCheck = { playerId: player.id, reason, card, success };
  addLog(
    state,
    'draw_check',
    `${player.name} lật Draw! (${reason}): ${formatCard(card)} → ${success ? 'Thành công' : 'Thất bại'}.`,
    card,
  );
  return { resolved: true, success, card };
}

function evaluateDrawCondition(
  card: CardInstance,
  condition: 'hearts' | 'not_spades_2_to_9',
): boolean {
  if (condition === 'hearts') return card.suit === 'hearts';
  const explodingRanks = new Set(['2', '3', '4', '5', '6', '7', '8', '9']);
  const explodes = card.suit === 'spades' && explodingRanks.has(card.rank);
  return !explodes;
}

function beginPlayerTurn(state: GameState, playerId: string): void {
  if (state.phase === 'GAME_OVER') return;
  const player = getPlayer(state, playerId);
  if (!player.alive) {
    const next = getNextAlivePlayer(state, playerId);
    beginPlayerTurn(state, next.id);
    return;
  }

  state.turnNumber += 1;
  state.stats.totalTurns += 1;
  state.currentTurnPlayerId = player.id;
  state.phase = 'TURN_START';
  player.bangsPlayedThisTurn = 0;
  player.docHolydayUsedThisTurn = false;
  player.joseDelgadoUsesThisTurn = 0;
  player.copiedCharacterId = null;

  addLog(state, 'system', `--- Lượt ${state.turnNumber}: ${player.name} ---`);

  // Vera Custer copies a character at start of turn
  if (player.characterId === 'vera_custer') {
    const eligibleTargets = getAlivePlayers(state)
      .filter((p) => p.id !== player.id && p.characterId !== null)
      .map((p) => ({ playerId: p.id, characterId: p.characterId! }));

    if (eligibleTargets.length > 0) {
      state.resolutionStack.push({
        type: 'VERA_CUSTER_COPY',
        playerId: player.id,
        eligibleTargets,
      });
      return;
    }
  }

  runTurnStartDynamiteCheck(state, player);
}

function runTurnStartDynamiteCheck(state: GameState, player: PlayerState): void {
  if (state.phase === 'GAME_OVER' || !player.alive) return;
  const dynamite = player.tableCards.find((c) => c.name === 'Dynamite');
  if (!dynamite) {
    runTurnStartJailCheck(state, player);
    return;
  }

  const res = performDrawCheck(state, player, 'dynamite', 'not_spades_2_to_9', {
    dynamiteCardId: dynamite.id,
  });
  if (!res.resolved) return;

  resolveDynamiteResult(state, player, dynamite.id, res.success);
}

function resolveDynamiteResult(
  state: GameState,
  player: PlayerState,
  dynamiteCardId: string,
  safe: boolean,
): void {
  const idx = player.tableCards.findIndex((c) => c.id === dynamiteCardId);
  if (idx === -1) {
    runTurnStartJailCheck(state, player);
    return;
  }
  const [dynamite] = player.tableCards.splice(idx, 1);

  if (safe) {
    // Pass clockwise to next alive player who doesn't already have Dynamite
    let receiver = getNextAlivePlayer(state, player.id);
    let hops = 0;
    while (
      receiver.id !== player.id &&
      receiver.tableCards.some((c) => c.name === 'Dynamite') &&
      hops < state.players.length
    ) {
      receiver = getNextAlivePlayer(state, receiver.id);
      hops++;
    }
    receiver.tableCards.push(dynamite);
    addLog(state, 'info', `Dynamite không nổ, chuyển sang ${receiver.name}.`);
    runTurnStartJailCheck(state, player);
  } else {
    discardCard(state, dynamite);
    addLog(state, 'combat', `BÙM! Dynamite phát nổ trên người ${player.name} (3 sát thương)!`);
    applyDamage(state, player, 3, null, 'dynamite', 'phase1_jail');
    if ((state.phase as string) !== 'GAME_OVER' && state.resolutionStack.length === 0) {
      if (player.alive) {
        runTurnStartJailCheck(state, player);
      } else {
        const next = getNextAlivePlayer(state, player.id);
        beginPlayerTurn(state, next.id);
      }
    }
  }
}

function runTurnStartJailCheck(state: GameState, player: PlayerState): void {
  if (state.phase === 'GAME_OVER' || !player.alive) return;
  const jail = player.tableCards.find((c) => c.name === 'Jail');
  if (!jail) {
    startPhase1Draw(state, player);
    return;
  }

  const res = performDrawCheck(state, player, 'jail', 'hearts', { jailCardId: jail.id });
  if (!res.resolved) return;

  resolveJailResult(state, player, jail.id, res.success);
}

function resolveJailResult(
  state: GameState,
  player: PlayerState,
  jailCardId: string,
  escaped: boolean,
): void {
  const idx = player.tableCards.findIndex((c) => c.id === jailCardId);
  if (idx !== -1) {
    const [jail] = player.tableCards.splice(idx, 1);
    discardCard(state, jail);
  }

  if (escaped) {
    addLog(state, 'info', `${player.name} ra Cơ (♥) — thoát khỏi nhà tù!`);
    startPhase1Draw(state, player);
  } else {
    addLog(state, 'info', `${player.name} không ra Cơ — bị mất lượt vì ở trong tù!`);
    const next = getNextAlivePlayer(state, player.id);
    beginPlayerTurn(state, next.id);
  }
}

function startPhase1Draw(state: GameState, player: PlayerState): void {
  if (state.phase === 'GAME_OVER' || !player.alive) return;
  state.phase = 'PHASE_1_DRAW';

  const activeChar = hasCharacterAbility(player, 'pixie_pete')
    ? 'pixie_pete'
    : hasCharacterAbility(player, 'bill_noface')
      ? 'bill_noface'
      : hasCharacterAbility(player, 'black_jack')
        ? 'black_jack'
        : hasCharacterAbility(player, 'kit_carlson')
          ? 'kit_carlson'
          : hasCharacterAbility(player, 'jesse_jones')
            ? 'jesse_jones'
            : hasCharacterAbility(player, 'pedro_ramirez')
              ? 'pedro_ramirez'
              : hasCharacterAbility(player, 'pat_brennan')
                ? 'pat_brennan'
                : null;

  if (activeChar === 'pixie_pete') {
    const drawn = drawFromDeck(state, 3);
    player.hand.push(...drawn);
    addLog(state, 'info', `${player.name} (Pixie Pete) rút ${drawn.length} lá.`);
    state.phase = 'PHASE_2_ACTION';
    return;
  }

  if (activeChar === 'bill_noface') {
    const count = 1 + Math.max(0, player.maxHp - player.hp);
    const drawn = drawFromDeck(state, count);
    player.hand.push(...drawn);
    addLog(state, 'info', `${player.name} (Bill Noface) rút ${drawn.length} lá.`);
    state.phase = 'PHASE_2_ACTION';
    return;
  }

  if (activeChar === 'black_jack') {
    const first = drawFromDeck(state, 1);
    const second = drawFromDeck(state, 1);
    player.hand.push(...first, ...second);
    if (second.length > 0) {
      const card2 = second[0];
      const bonus = card2.suit === 'hearts' || card2.suit === 'diamonds';
      if (bonus) {
        const extra = drawFromDeck(state, 1);
        player.hand.push(...extra);
        addLog(
          state,
          'info',
          `${player.name} (Black Jack) lật lá thứ 2 là ${formatCard(card2)} (đỏ) → rút thêm 1 lá!`,
          card2,
        );
      } else {
        addLog(
          state,
          'info',
          `${player.name} (Black Jack) lật lá thứ 2 là ${formatCard(card2)} (đen).`,
          card2,
        );
      }
    }
    state.phase = 'PHASE_2_ACTION';
    return;
  }

  if (activeChar === 'kit_carlson') {
    const cards = drawFromDeck(state, 3);
    if (cards.length <= 2) {
      player.hand.push(...cards);
      state.phase = 'PHASE_2_ACTION';
      return;
    }
    state.tempZone.push(...cards);
    state.resolutionStack.push({
      type: 'KIT_CARLSON_PICK',
      playerId: player.id,
      cards,
    });
    return;
  }

  if (activeChar === 'jesse_jones') {
    const hasTargets = getAlivePlayers(state).some(
      (p) => p.id !== player.id && p.hand.length > 0,
    );
    if (hasTargets) {
      state.resolutionStack.push({
        type: 'PHASE1_DRAW_CHOICE',
        playerId: player.id,
        mode: 'jesse_jones',
      });
      return;
    }
  }

  if (activeChar === 'pedro_ramirez' && state.discardPile.length > 0) {
    state.resolutionStack.push({
      type: 'PHASE1_DRAW_CHOICE',
      playerId: player.id,
      mode: 'pedro_ramirez',
    });
    return;
  }

  if (activeChar === 'pat_brennan') {
    const hasTableTargets = getAlivePlayers(state).some(
      (p) => p.id !== player.id && p.tableCards.length > 0,
    );
    if (hasTableTargets) {
      state.resolutionStack.push({
        type: 'PHASE1_DRAW_CHOICE',
        playerId: player.id,
        mode: 'pat_brennan',
      });
      return;
    }
  }

  // Standard 2-card draw
  const drawn = drawFromDeck(state, 2);
  player.hand.push(...drawn);
  addLog(state, 'info', `${player.name} rút ${drawn.length} lá bài.`);
  state.phase = 'PHASE_2_ACTION';
}

function advanceTurn(state: GameState, player: PlayerState): void {
  const next = getNextAlivePlayer(state, player.id);
  beginPlayerTurn(state, next.id);
}

function executeBangEffect(
  state: GameState,
  attacker: PlayerState,
  target: PlayerState,
  sourceCardName: string,
  sourceCardSuit?: Suit,
  isActualBangBySlab = false,
): void {
  if (isImmuneDueToApacheKid(target, sourceCardSuit, attacker.id)) {
    addLog(
      state,
      'info',
      `${target.name} (Apache Kid) miễn nhiễm với ${sourceCardName} chất ♦ từ ${attacker.name}!`,
    );
    return;
  }

  const missedNeeded =
    isActualBangBySlab && hasCharacterAbility(attacker, 'slab_the_killer') ? 2 : 1;

  const canUseBarrel = Boolean(hasActiveTableCard(state, target, 'Barrel'));
  const canUseJourdonnais = hasCharacterAbility(target, 'jourdonnais');

  state.resolutionStack.push({
    type: 'RESPOND_TO_ATTACK',
    attackerId: attacker.id,
    targetId: target.id,
    sourceCardName,
    sourceCardSuit,
    missedNeeded,
    barrelUsed: false,
    jourdonnaisUsed: false,
    canUseBarrel,
    canUseJourdonnais,
  });
}

function checkAttackResolutionComplete(
  state: GameState,
  prompt: Extract<PendingPrompt, { type: 'RESPOND_TO_ATTACK' }>,
): void {
  if (prompt.missedNeeded <= 0) {
    state.resolutionStack.pop();
    const target = getPlayer(state, prompt.targetId);
    addLog(state, 'info', `${target.name} đã né thành công đòn ${prompt.sourceCardName}!`);
    checkSuzyLafayette(state, target);
    advanceMultiTargetOrResume(state);
  }
}

function canPlayCardAsMissed(player: PlayerState, card: CardInstance): boolean {
  if (card.name === 'Missed!' || card.name === 'Dodge') return true;
  if (card.name === 'BANG!' && hasCharacterAbility(player, 'calamity_janet')) return true;
  if (hasCharacterAbility(player, 'elena_fuente')) return true;
  return false;
}

export function applyAction(prevState: GameState, action: GameAction): GameState {
  const state = structuredClone(prevState);

  if (state.phase === 'GAME_OVER') {
    throw new Error('Ván đấu đã kết thúc.');
  }

  if (state.phase === 'CHARACTER_DRAFT') {
    if (action.type !== 'SELECT_CHARACTER') {
      throw new Error('Đang ở giai đoạn chọn nhân vật.');
    }
    const player = getPlayer(state, action.playerId);
    if (player.characterId !== null) {
      throw new Error('Bạn đã chọn nhân vật rồi.');
    }
    if (!player.characterChoices.includes(action.characterId)) {
      throw new Error('Nhân vật không nằm trong danh sách được chia của bạn.');
    }
    player.characterId = action.characterId;
    player.characterChoices = [];
    const charDef = CHARACTER_BY_ID[action.characterId];
    addLog(state, 'info', `${player.name} đã chọn nhân vật ${charDef.name}.`);

    // Check if everyone picked
    if (state.players.every((p) => p.characterId !== null)) {
      for (const p of state.players) {
        const def = CHARACTER_BY_ID[p.characterId!];
        p.maxHp = def.maxHp + (p.role === 'sheriff' ? 1 : 0);
        p.hp = p.maxHp;
        const startingCards = drawFromDeck(state, p.hp);
        p.hand.push(...startingCards);
      }
      addLog(state, 'system', 'Tất cả đã chọn xong nhân vật và nhận bài khởi đầu!');
      beginPlayerTurn(state, state.currentTurnPlayerId);
    }

    assertDeckInvariant(state);
    return state;
  }

  const topPrompt = state.resolutionStack[state.resolutionStack.length - 1];

  // If there is a pending interrupt prompt, route exclusively to it
  if (topPrompt) {
    switch (topPrompt.type) {
      case 'VERA_CUSTER_COPY': {
        if (action.type !== 'VERA_CUSTER_SELECT' || action.playerId !== topPrompt.playerId) {
          throw new Error('Đang chờ Vera Custer chọn nhân vật để sao chép.');
        }
        const player = getPlayer(state, action.playerId);
        const target = topPrompt.eligibleTargets.find(
          (t) => t.playerId === action.targetPlayerId,
        );
        if (!target) throw new Error('Mục tiêu sao chép không hợp lệ.');
        player.copiedCharacterId = target.characterId;
        state.resolutionStack.pop();
        addLog(
          state,
          'info',
          `${player.name} (Vera Custer) sao chép năng lực của ${CHARACTER_BY_ID[target.characterId].name}.`,
        );
        runTurnStartDynamiteCheck(state, player);
        assertDeckInvariant(state);
        return state;
      }

      case 'LUCKY_DUKE_DRAW_CHOICE': {
        if (action.type !== 'LUCKY_DUKE_PICK' || action.playerId !== topPrompt.playerId) {
          throw new Error('Đang chờ Lucky Duke chọn 1 trong 2 lá Draw!.');
        }
        const player = getPlayer(state, action.playerId);
        const chosen = topPrompt.cards.find((c) => c.id === action.chosenCardId);
        if (!chosen) throw new Error('Lá bài chọn không hợp lệ.');
        // Move both cards out of tempZone into discardPile
        for (const c of topPrompt.cards) {
          const tzIdx = state.tempZone.findIndex((t) => t.id === c.id);
          if (tzIdx !== -1) state.tempZone.splice(tzIdx, 1);
          discardCard(state, c);
        }
        state.resolutionStack.pop();

        const success = evaluateDrawCondition(chosen, topPrompt.successCondition);
        state.lastDrawCheck = {
          playerId: player.id,
          reason: topPrompt.reason,
          card: chosen,
          success,
        };
        addLog(
          state,
          'draw_check',
          `${player.name} (Lucky Duke) chọn ${formatCard(chosen)} cho ${topPrompt.reason} → ${success ? 'Thành công' : 'Thất bại'}.`,
          chosen,
        );

        if (topPrompt.reason === 'dynamite') {
          const dynId = String(topPrompt.context?.dynamiteCardId ?? '');
          resolveDynamiteResult(state, player, dynId, success);
        } else if (topPrompt.reason === 'jail') {
          const jailId = String(topPrompt.context?.jailCardId ?? '');
          resolveJailResult(state, player, jailId, success);
        } else if (topPrompt.reason === 'barrel' || topPrompt.reason === 'jourdonnais') {
          const atkPrompt = state.resolutionStack[state.resolutionStack.length - 1];
          if (atkPrompt && atkPrompt.type === 'RESPOND_TO_ATTACK') {
            if (success) {
              atkPrompt.missedNeeded -= 1;
            }
            checkAttackResolutionComplete(state, atkPrompt);
          }
        }
        assertDeckInvariant(state);
        return state;
      }

      case 'PHASE1_DRAW_CHOICE': {
        if (action.type !== 'CHOOSE_PHASE1_DRAW' || action.playerId !== topPrompt.playerId) {
          throw new Error('Đang chờ lựa chọn cách rút bài đầu lượt.');
        }
        const player = getPlayer(state, action.playerId);
        state.resolutionStack.pop();

        if (action.source === 'deck') {
          const drawn = drawFromDeck(state, 2);
          player.hand.push(...drawn);
          addLog(state, 'info', `${player.name} chọn rút 2 lá từ chồng bài rút.`);
        } else if (topPrompt.mode === 'jesse_jones' && action.source === 'player_hand') {
          const target = getPlayer(state, action.targetPlayerId ?? '');
          if (!target.alive || target.id === player.id || target.hand.length === 0) {
            throw new Error('Mục tiêu rút bài của Jesse Jones không hợp lệ.');
          }
          const [idx, nextRng] = randomIndex(target.hand.length, state.rngState);
          state.rngState = nextRng;
          const [stolen] = target.hand.splice(idx, 1);
          player.hand.push(stolen);
          const second = drawFromDeck(state, 1);
          player.hand.push(...second);
          addLog(
            state,
            'info',
            `${player.name} (Jesse Jones) lấy ngẫu nhiên 1 lá từ tay ${target.name} và rút 1 lá từ bộ bài.`,
          );
          checkSuzyLafayette(state, target);
        } else if (topPrompt.mode === 'pedro_ramirez' && action.source === 'discard') {
          if (state.discardPile.length === 0) {
            throw new Error('Chồng bài bỏ đang trống.');
          }
          const topDiscard = state.discardPile.pop()!;
          player.hand.push(topDiscard);
          const second = drawFromDeck(state, 1);
          player.hand.push(...second);
          addLog(
            state,
            'info',
            `${player.name} (Pedro Ramirez) lấy ${formatCard(topDiscard)} từ chồng bài bỏ và rút 1 lá.`,
            topDiscard,
          );
        } else if (topPrompt.mode === 'pat_brennan' && action.source === 'table_card') {
          const target = getPlayer(state, action.targetPlayerId ?? '');
          if (!target.alive || target.id === player.id) {
            throw new Error('Mục tiêu của Pat Brennan không hợp lệ.');
          }
          const tIdx = target.tableCards.findIndex((c) => c.id === action.targetCardId);
          if (tIdx === -1) throw new Error('Không tìm thấy lá bài trên bàn mục tiêu.');
          const [taken] = target.tableCards.splice(tIdx, 1);
          delete taken.placedOnTurnNumber;
          player.hand.push(taken);
          addLog(
            state,
            'info',
            `${player.name} (Pat Brennan) lấy ${formatCard(taken)} từ trước mặt ${target.name}.`,
            taken,
          );
        } else {
          throw new Error('Lựa chọn rút bài đầu lượt không hợp lệ.');
        }

        state.phase = 'PHASE_2_ACTION';
        assertDeckInvariant(state);
        return state;
      }

      case 'KIT_CARLSON_PICK': {
        if (action.type !== 'KIT_CARLSON_KEEP' || action.playerId !== topPrompt.playerId) {
          throw new Error('Đang chờ Kit Carlson chọn 2 lá để giữ.');
        }
        const player = getPlayer(state, action.playerId);
        const [id1, id2] = action.keepCardIds;
        if (id1 === id2) throw new Error('Phải chọn 2 lá khác nhau.');
        const keepSet = new Set([id1, id2]);
        const kept = topPrompt.cards.filter((c) => keepSet.has(c.id));
        const returned = topPrompt.cards.filter((c) => !keepSet.has(c.id));
        if (kept.length !== 2 || returned.length !== 1) {
          throw new Error('Lựa chọn lá giữ của Kit Carlson không hợp lệ.');
        }
        for (const c of topPrompt.cards) {
          const tzIdx = state.tempZone.findIndex((t) => t.id === c.id);
          if (tzIdx !== -1) state.tempZone.splice(tzIdx, 1);
        }
        player.hand.push(...kept);
        state.drawPile.unshift(returned[0]);
        state.resolutionStack.pop();
        addLog(
          state,
          'info',
          `${player.name} (Kit Carlson) xem 3 lá, giữ 2 lá và trả 1 lá về đỉnh chồng bài.`,
        );
        state.phase = 'PHASE_2_ACTION';
        assertDeckInvariant(state);
        return state;
      }

      case 'RESPOND_TO_ATTACK': {
        if (action.type !== 'RESPOND_ATTACK' || action.playerId !== topPrompt.targetId) {
          throw new Error(`Đang chờ ${topPrompt.targetId} phản ứng trước đòn ${topPrompt.sourceCardName}.`);
        }
        const target = getPlayer(state, topPrompt.targetId);

        if (action.action === 'use_barrel') {
          if (!topPrompt.canUseBarrel || topPrompt.barrelUsed) {
            throw new Error('Không thể dùng Barrel lúc này.');
          }
          topPrompt.barrelUsed = true;
          const res = performDrawCheck(state, target, 'barrel', 'hearts');
          if (res.resolved) {
            if (res.success) topPrompt.missedNeeded -= 1;
            checkAttackResolutionComplete(state, topPrompt);
          }
          assertDeckInvariant(state);
          return state;
        }

        if (action.action === 'use_jourdonnais') {
          if (!topPrompt.canUseJourdonnais || topPrompt.jourdonnaisUsed) {
            throw new Error('Không thể dùng năng lực Jourdonnais lúc này.');
          }
          topPrompt.jourdonnaisUsed = true;
          const res = performDrawCheck(state, target, 'jourdonnais', 'hearts');
          if (res.resolved) {
            if (res.success) topPrompt.missedNeeded -= 1;
            checkAttackResolutionComplete(state, topPrompt);
          }
          assertDeckInvariant(state);
          return state;
        }

        if (action.action === 'play_card') {
          const idx = target.hand.findIndex((c) => c.id === action.cardId);
          if (idx === -1) throw new Error('Không tìm thấy lá bài trên tay.');
          const card = target.hand[idx];
          if (!canPlayCardAsMissed(target, card)) {
            throw new Error(`${card.name} không thể dùng làm Missed!.`);
          }
          target.hand.splice(idx, 1);
          discardCard(state, card);
          state.stats.cardsPlayed++;
          topPrompt.missedNeeded -= 1;
          addLog(state, 'combat', `${target.name} dùng ${formatCard(card)} để né đòn.`, card);

          if (card.name === 'Dodge') {
            const drawn = drawFromDeck(state, 1);
            target.hand.push(...drawn);
            addLog(state, 'info', `${target.name} rút thêm 1 lá nhờ Dodge.`);
          }
          checkMollyStark(state, target, card.name, true);
          checkSuzyLafayette(state, target);
          checkAttackResolutionComplete(state, topPrompt);
          assertDeckInvariant(state);
          return state;
        }

        if (action.action === 'use_green') {
          const idx = target.tableCards.findIndex((c) => c.id === action.cardId);
          if (idx === -1) throw new Error('Không tìm thấy thẻ xanh lá trên bàn.');
          const card = target.tableCards[idx];
          if (!card.hasMissedSymbol || !isGreenCardReady(state, target, card)) {
            throw new Error('Thẻ xanh lá này chưa sẵn sàng hoặc không có tác dụng né đòn.');
          }
          target.tableCards.splice(idx, 1);
          discardCard(state, card);
          state.stats.cardsPlayed++;
          topPrompt.missedNeeded -= 1;
          addLog(state, 'combat', `${target.name} kích hoạt thẻ xanh lá ${formatCard(card)} để né đòn.`, card);

          if (card.name === 'Bible') {
            const drawn = drawFromDeck(state, 1);
            target.hand.push(...drawn);
            addLog(state, 'info', `${target.name} rút thêm 1 lá nhờ Bible.`);
          }
          checkAttackResolutionComplete(state, topPrompt);
          assertDeckInvariant(state);
          return state;
        }

        if (action.action === 'take_hit') {
          state.resolutionStack.pop();
          applyDamage(state, target, 1, topPrompt.attackerId, 'attack');
          checkSuzyLafayette(state, target);
          advanceMultiTargetOrResume(state);
          assertDeckInvariant(state);
          return state;
        }

        throw new Error('Hành động phản ứng không hợp lệ.');
      }

      case 'RESPOND_TO_DUEL': {
        if (action.type !== 'RESPOND_DUEL' || action.playerId !== topPrompt.currentResponderId) {
          throw new Error('Không phải lượt của bạn trong Duel.');
        }
        const responder = getPlayer(state, topPrompt.currentResponderId);
        if (action.action === 'play_bang') {
          const idx = responder.hand.findIndex((c) => c.id === action.cardId);
          if (idx === -1) throw new Error('Không tìm thấy lá bài.');
          const card = responder.hand[idx];
          const validBang =
            card.name === 'BANG!' ||
            (card.name === 'Missed!' && hasCharacterAbility(responder, 'calamity_janet'));
          if (!validBang) {
            throw new Error('Trong Duel chỉ có thể bỏ lá BANG! (hoặc Missed! nếu là Calamity Janet).');
          }
          responder.hand.splice(idx, 1);
          discardCard(state, card);
          state.stats.cardsPlayed++;
          addLog(state, 'combat', `${responder.name} bỏ ${formatCard(card)} trong Duel.`, card);
          checkMollyStark(state, responder, card.name, true);
          checkSuzyLafayette(state, responder);
          // Switch responder
          const prevOther = topPrompt.otherPlayerId;
          topPrompt.otherPlayerId = topPrompt.currentResponderId;
          topPrompt.currentResponderId = prevOther;
          assertDeckInvariant(state);
          return state;
        }

        if (action.action === 'forfeit') {
          const winnerInDuel = topPrompt.otherPlayerId;
          state.resolutionStack.pop();
          addLog(state, 'combat', `${responder.name} chịu thua trong cuộc Duel!`);
          applyDamage(state, responder, 1, winnerInDuel, 'duel');
          if ((state.phase as string) !== 'GAME_OVER' && state.resolutionStack.length === 0) {
            const initiator = state.players.find((p) => p.id === topPrompt.initiatorId);
            if (initiator) checkSuzyLafayette(state, initiator);
            const turnOwner = state.players.find((p) => p.id === state.currentTurnPlayerId);
            if (turnOwner && !turnOwner.alive) {
              beginPlayerTurn(state, getNextAlivePlayer(state, turnOwner.id).id);
            }
          }
          assertDeckInvariant(state);
          return state;
        }
        throw new Error('Hành động Duel không hợp lệ.');
      }

      case 'RESPOND_TO_INDIANS': {
        if (action.type !== 'RESPOND_INDIANS' || action.playerId !== topPrompt.targetId) {
          throw new Error('Không phải lượt của bạn phản ứng Indians!.');
        }
        const target = getPlayer(state, topPrompt.targetId);
        if (action.action === 'play_bang') {
          const idx = target.hand.findIndex((c) => c.id === action.cardId);
          if (idx === -1) throw new Error('Không tìm thấy lá bài.');
          const card = target.hand[idx];
          const validBang =
            card.name === 'BANG!' ||
            (card.name === 'Missed!' && hasCharacterAbility(target, 'calamity_janet'));
          if (!validBang) throw new Error('Phải bỏ lá BANG! để chống Indians!.');
          target.hand.splice(idx, 1);
          discardCard(state, card);
          state.stats.cardsPlayed++;
          state.resolutionStack.pop();
          addLog(state, 'combat', `${target.name} bỏ ${formatCard(card)} chống trả Indians!.`, card);
          checkMollyStark(state, target, card.name, true);
          checkSuzyLafayette(state, target);
          advanceMultiTargetOrResume(state);
          assertDeckInvariant(state);
          return state;
        }

        if (action.action === 'take_hit') {
          state.resolutionStack.pop();
          applyDamage(state, target, 1, topPrompt.initiatorId, 'indians');
          advanceMultiTargetOrResume(state);
          assertDeckInvariant(state);
          return state;
        }
        throw new Error('Hành động Indians! không hợp lệ.');
      }

      case 'RESPOND_TO_BRAWL': {
        if (action.type !== 'RESPOND_BRAWL' || action.playerId !== topPrompt.targetId) {
          throw new Error('Không phải lượt của bạn bỏ bài cho Brawl.');
        }
        const target = getPlayer(state, topPrompt.targetId);
        if (action.from === 'hand') {
          const idx = target.hand.findIndex((c) => c.id === action.cardId);
          if (idx === -1) throw new Error('Không tìm thấy lá trên tay.');
          const [card] = target.hand.splice(idx, 1);
          discardCard(state, card);
          addLog(state, 'info', `${target.name} bỏ ${formatCard(card)} từ tay do Brawl.`, card);
          checkSuzyLafayette(state, target);
        } else {
          const idx = target.tableCards.findIndex((c) => c.id === action.cardId);
          if (idx === -1) throw new Error('Không tìm thấy lá trên bàn.');
          const [card] = target.tableCards.splice(idx, 1);
          discardCard(state, card);
          addLog(state, 'info', `${target.name} bỏ ${formatCard(card)} trước mặt do Brawl.`, card);
        }
        state.resolutionStack.pop();
        advanceMultiTargetOrResume(state);
        assertDeckInvariant(state);
        return state;
      }

      case 'DYING_SAVE': {
        if (action.type !== 'RESPOND_DYING' || action.playerId !== topPrompt.playerId) {
          throw new Error('Đang chờ người chơi hấp hối dùng Beer hoặc chấp nhận bị loại.');
        }
        const player = getPlayer(state, topPrompt.playerId);

        if (action.action === 'play_beer') {
          if (getAlivePlayers(state).length <= 2) {
            throw new Error('Không thể dùng Beer khi chỉ còn 2 người chơi.');
          }
          const idx = player.hand.findIndex((c) => c.id === action.cardId && c.name === 'Beer');
          if (idx === -1) throw new Error('Không tìm thấy lá Beer trên tay.');
          const [beer] = player.hand.splice(idx, 1);
          discardCard(state, beer);
          state.stats.cardsPlayed++;
          const healAmount = hasCharacterAbility(player, 'tequila_joe') ? 2 : 1;
          player.hp = Math.min(player.maxHp, player.hp + healAmount);
          state.stats.healsPerformed += healAmount;
          addLog(
            state,
            'heal',
            `${player.name} uống Beer ngoài lượt tự cứu (+${healAmount} máu → ${player.hp}/${player.maxHp})!`,
            beer,
          );
          checkMollyStark(state, player, 'Beer', true);
          checkSuzyLafayette(state, player);

          if (player.hp > 0) {
            const resume = topPrompt.resumeAfter;
            state.resolutionStack.pop();
            if (resume === 'phase1_jail') {
              runTurnStartJailCheck(state, player);
            } else {
              advanceMultiTargetOrResume(state);
            }
          } else if (!player.hand.some((c) => c.name === 'Beer')) {
            // Still <= 0 and no more Beers left -> eliminated
            const resume = topPrompt.resumeAfter;
            state.resolutionStack.pop();
            eliminatePlayer(state, player, topPrompt.attackerId);
            if ((state.phase as string) !== 'GAME_OVER') {
              if (resume === 'phase1_jail') {
                const next = getNextAlivePlayer(state, player.id);
                beginPlayerTurn(state, next.id);
              } else {
                advanceMultiTargetOrResume(state);
                const turnOwner = state.players.find((p) => p.id === state.currentTurnPlayerId);
                if (turnOwner && !turnOwner.alive && state.resolutionStack.length === 0) {
                  beginPlayerTurn(state, getNextAlivePlayer(state, turnOwner.id).id);
                }
              }
            }
          }
          assertDeckInvariant(state);
          return state;
        }

        if (action.action === 'accept_death') {
          const resume = topPrompt.resumeAfter;
          state.resolutionStack.pop();
          eliminatePlayer(state, player, topPrompt.attackerId);
          if ((state.phase as string) !== 'GAME_OVER') {
            if (resume === 'phase1_jail') {
              const next = getNextAlivePlayer(state, player.id);
              beginPlayerTurn(state, next.id);
            } else {
              advanceMultiTargetOrResume(state);
              const turnOwner = state.players.find((p) => p.id === state.currentTurnPlayerId);
              if (turnOwner && !turnOwner.alive && state.resolutionStack.length === 0) {
                beginPlayerTurn(state, getNextAlivePlayer(state, turnOwner.id).id);
              }
            }
          }
          assertDeckInvariant(state);
          return state;
        }
        throw new Error('Hành động cứu mạng không hợp lệ.');
      }

      case 'DRAFT_GENERAL_STORE': {
        if (action.type !== 'PICK_GENERAL_STORE' || action.playerId !== topPrompt.playerId) {
          throw new Error('Không phải lượt chọn lá trong General Store.');
        }
        const picker = getPlayer(state, action.playerId);
        const cardIdx = topPrompt.revealedCards.findIndex((c) => c.id === action.cardId);
        if (cardIdx === -1) throw new Error('Lá bài chọn không còn trong General Store.');
        const [picked] = topPrompt.revealedCards.splice(cardIdx, 1);
        const tzIdx = state.tempZone.findIndex((c) => c.id === picked.id);
        if (tzIdx !== -1) state.tempZone.splice(tzIdx, 1);
        picker.hand.push(picked);
        addLog(state, 'info', `${picker.name} chọn ${formatCard(picked)} từ General Store.`, picked);

        if (topPrompt.turnOrderRemaining.length === 0 || topPrompt.revealedCards.length === 0) {
          // Discard any leftover if somehow someone died mid-draft
          for (const rem of topPrompt.revealedCards) {
            const rIdx = state.tempZone.findIndex((c) => c.id === rem.id);
            if (rIdx !== -1) state.tempZone.splice(rIdx, 1);
            discardCard(state, rem);
          }
          state.resolutionStack.pop();
          const current = getPlayer(state, state.currentTurnPlayerId);
          checkSuzyLafayette(state, current);
        } else {
          topPrompt.playerId = topPrompt.turnOrderRemaining.shift()!;
        }
        assertDeckInvariant(state);
        return state;
      }

      case 'SELECT_TARGET_CARD': {
        if (action.type !== 'PICK_TARGET_CARD' || action.playerId !== topPrompt.actorId) {
          throw new Error('Đang chờ chọn lá bài từ mục tiêu.');
        }
        const actor = getPlayer(state, topPrompt.actorId);
        const target = getPlayer(state, topPrompt.targetId);
        let chosenCard: CardInstance;

        if (action.from === 'hand') {
          if (target.hand.length === 0) throw new Error('Mục tiêu không có bài trên tay.');
          const [randIdx, nextRng] = randomIndex(target.hand.length, state.rngState);
          state.rngState = nextRng;
          [chosenCard] = target.hand.splice(randIdx, 1);
        } else {
          const tIdx = target.tableCards.findIndex((c) => c.id === action.cardId);
          if (tIdx === -1) throw new Error('Không tìm thấy lá bài trước mặt mục tiêu.');
          [chosenCard] = target.tableCards.splice(tIdx, 1);
          delete chosenCard.placedOnTurnNumber;
        }

        state.resolutionStack.pop();

        if (topPrompt.effect === 'steal') {
          actor.hand.push(chosenCard);
          addLog(
            state,
            'combat',
            `${actor.name} lấy ${action.from === 'hand' ? '1 lá trên tay' : formatCard(chosenCard)} của ${target.name} bằng ${topPrompt.sourceCardName}.`,
          );
        } else {
          discardCard(state, chosenCard);
          addLog(
            state,
            'combat',
            `${actor.name} ép ${target.name} bỏ ${formatCard(chosenCard)} bằng ${topPrompt.sourceCardName}.`,
            chosenCard,
          );
        }

        if (action.from === 'hand') {
          checkSuzyLafayette(state, target);
        }
        checkSuzyLafayette(state, actor);
        assertDeckInvariant(state);
        return state;
      }
    }
  }

  // No pending interrupt: handle Phase 2 / Phase 3 actions by currentTurnPlayerId
  const actor = getPlayer(state, action.playerId);
  if (actor.id !== state.currentTurnPlayerId) {
    throw new Error('Hiện chưa tới lượt của bạn.');
  }

  if (state.phase === 'PHASE_3_DISCARD') {
    if (action.type !== 'DISCARD_END_TURN') {
      throw new Error('Bạn cần bỏ bớt bài về giới hạn máu trước khi kết thúc lượt.');
    }
    const limit = getHandLimit(actor);
    const needed = actor.hand.length - limit;
    if (action.cardIds.length !== needed) {
      throw new Error(`Bạn cần bỏ đúng ${needed} lá bài.`);
    }
    const unique = new Set(action.cardIds);
    if (unique.size !== needed) throw new Error('Danh sách lá bỏ bị trùng lặp.');
    for (const cid of action.cardIds) {
      const idx = actor.hand.findIndex((c) => c.id === cid);
      if (idx === -1) throw new Error('Lá bài bỏ không có trên tay bạn.');
      const [removed] = actor.hand.splice(idx, 1);
      discardCard(state, removed);
    }
    addLog(state, 'info', `${actor.name} bỏ ${needed} lá cuối lượt.`);
    advanceTurn(state, actor);
    assertDeckInvariant(state);
    return state;
  }

  if (state.phase !== 'PHASE_2_ACTION') {
    throw new Error(`Không thể thực hiện hành động trong giai đoạn ${state.phase}.`);
  }

  if (action.type === 'END_TURN') {
    const limit = getHandLimit(actor);
    if (actor.hand.length > limit) {
      state.phase = 'PHASE_3_DISCARD';
      assertDeckInvariant(state);
      return state;
    }
    advanceTurn(state, actor);
    assertDeckInvariant(state);
    return state;
  }

  if (action.type === 'USE_ABILITY') {
    if (action.ability === 'sid_ketchum') {
      if (!hasCharacterAbility(actor, 'sid_ketchum')) throw new Error('Bạn không có năng lực Sid Ketchum.');
      if (actor.hp >= actor.maxHp) throw new Error('Máu đã đầy.');
      const ids = action.cardIds ?? [];
      if (ids.length !== 2 || ids[0] === ids[1]) throw new Error('Sid Ketchum cần bỏ 2 lá khác nhau.');
      for (const id of ids) {
        if (!actor.hand.some((c) => c.id === id)) throw new Error('Lá bài không có trên tay.');
      }
      for (const id of ids) {
        const idx = actor.hand.findIndex((c) => c.id === id);
        const [removed] = actor.hand.splice(idx, 1);
        discardCard(state, removed);
      }
      actor.hp = Math.min(actor.maxHp, actor.hp + 1);
      state.stats.healsPerformed += 1;
      addLog(state, 'heal', `${actor.name} (Sid Ketchum) bỏ 2 lá hồi 1 máu (${actor.hp}/${actor.maxHp}).`);
      assertDeckInvariant(state);
      return state;
    }

    if (action.ability === 'chuck_wengam') {
      if (!hasCharacterAbility(actor, 'chuck_wengam')) throw new Error('Bạn không có năng lực Chuck Wengam.');
      if (actor.hp <= 1) throw new Error('Chuck Wengam không thể tự mất giọt máu cuối cùng.');
      actor.hp -= 1;
      const drawn = drawFromDeck(state, 2);
      actor.hand.push(...drawn);
      addLog(state, 'info', `${actor.name} (Chuck Wengam) mất 1 máu để rút 2 lá.`);
      assertDeckInvariant(state);
      return state;
    }

    if (action.ability === 'jose_delgado') {
      if (!hasCharacterAbility(actor, 'jose_delgado')) throw new Error('Bạn không có năng lực José Delgado.');
      if (actor.joseDelgadoUsesThisTurn >= 2) throw new Error('José Delgado chỉ dùng tối đa 2 lần mỗi lượt.');
      const cardId = action.cardIds?.[0];
      const idx = actor.hand.findIndex((c) => c.id === cardId);
      if (idx === -1) throw new Error('Không tìm thấy thẻ trên tay.');
      if (actor.hand[idx].color !== 'blue') throw new Error('José Delgado chỉ bỏ được thẻ Xanh dương từ tay.');
      const [removed] = actor.hand.splice(idx, 1);
      discardCard(state, removed);
      actor.joseDelgadoUsesThisTurn += 1;
      const drawn = drawFromDeck(state, 2);
      actor.hand.push(...drawn);
      addLog(state, 'info', `${actor.name} (José Delgado) bỏ ${removed.name} rút 2 lá.`);
      assertDeckInvariant(state);
      return state;
    }

    if (action.ability === 'doc_holyday') {
      if (!hasCharacterAbility(actor, 'doc_holyday')) throw new Error('Bạn không có năng lực Doc Holyday.');
      if (actor.docHolydayUsedThisTurn) throw new Error('Doc Holyday chỉ dùng 1 lần mỗi lượt.');
      const ids = action.cardIds ?? [];
      if (ids.length !== 2 || ids[0] === ids[1]) throw new Error('Doc Holyday cần bỏ 2 lá khác nhau.');
      for (const id of ids) {
        if (!actor.hand.some((c) => c.id === id)) throw new Error('Lá bài không có trên tay.');
      }
      if (!action.targetPlayerId || !isValidTarget(state, actor.id, action.targetPlayerId, 'weapon_range')) {
        throw new Error('Mục tiêu của Doc Holyday không nằm trong tầm vũ khí.');
      }
      for (const id of ids) {
        const idx = actor.hand.findIndex((c) => c.id === id);
        const [removed] = actor.hand.splice(idx, 1);
        discardCard(state, removed);
      }
      actor.docHolydayUsedThisTurn = true;
      const target = getPlayer(state, action.targetPlayerId);
      addLog(state, 'combat', `${actor.name} (Doc Holyday) bỏ 2 lá bắn hiệu ứng BANG! vào ${target.name}!`);
      executeBangEffect(state, actor, target, 'Doc Holyday BANG!');
      assertDeckInvariant(state);
      return state;
    }
  }

  if (action.type === 'ACTIVATE_GREEN_CARD') {
    const idx = actor.tableCards.findIndex((c) => c.id === action.cardId);
    if (idx === -1) throw new Error('Không tìm thấy thẻ xanh lá trước mặt bạn.');
    const card = actor.tableCards[idx];
    if (card.color !== 'green') throw new Error('Đây không phải thẻ xanh lá.');
    if (!isGreenCardReady(state, actor, card)) {
      throw new Error('Thẻ xanh lá vừa đặt chưa thể kích hoạt trong lượt này.');
    }
    if (card.hasMissedSymbol) {
      throw new Error('Thẻ xanh lá phòng thủ chỉ kích hoạt ngoài lượt khi bị tấn công.');
    }

    if (card.targetRequirement !== 'none') {
      if (!action.targetPlayerId || !isValidTarget(state, actor.id, action.targetPlayerId, card.targetRequirement)) {
        throw new Error('Mục tiêu không hợp lệ hoặc ngoài tầm.');
      }
    }

    actor.tableCards.splice(idx, 1);
    discardCard(state, card);
    state.stats.cardsPlayed += 1;

    resolveActivatedCardEffect(state, actor, card, action.targetPlayerId);
    assertDeckInvariant(state);
    return state;
  }

  if (action.type === 'PLAY_CARD') {
    const cardIdx = actor.hand.findIndex((c) => c.id === action.cardId);
    if (cardIdx === -1) throw new Error('Không tìm thấy lá bài trên tay bạn.');
    const card = actor.hand[cardIdx];

    // Check Calamity Janet playing Missed! as BANG!
    const isMissedAsBang =
      card.name === 'Missed!' && hasCharacterAbility(actor, 'calamity_janet');

    if (card.name === 'Missed!' && !isMissedAsBang) {
      throw new Error('Missed! chỉ dùng ngoài lượt để né đòn (trừ Calamity Janet).');
    }
    if (card.name === 'Dodge') {
      throw new Error('Dodge chỉ dùng ngoài lượt để né đòn.');
    }

    // Blue or Green card placement onto table
    if (card.color === 'blue' || card.color === 'green') {
      let recipient = actor;
      if (card.name === 'Jail') {
        if (!action.targetPlayerId || !isValidTarget(state, actor.id, action.targetPlayerId, 'any_other_not_sheriff')) {
          throw new Error('Mục tiêu của Jail không hợp lệ (không thể đặt lên Sheriff).');
        }
        recipient = getPlayer(state, action.targetPlayerId);
        if (isImmuneDueToApacheKid(recipient, card.suit, actor.id)) {
          actor.hand.splice(cardIdx, 1);
          discardCard(state, card);
          state.stats.cardsPlayed += 1;
          addLog(state, 'info', `${recipient.name} (Apache Kid) miễn nhiễm với Jail chất ♦!`);
          checkSuzyLafayette(state, actor);
          assertDeckInvariant(state);
          return state;
        }
      }

      // Enforce no duplicate card name on recipient's table (except Weapons replace old weapon)
      if (card.category === 'weapon') {
        const oldWeaponIdx = recipient.tableCards.findIndex((c) => c.category === 'weapon');
        if (oldWeaponIdx !== -1) {
          const [oldWeapon] = recipient.tableCards.splice(oldWeaponIdx, 1);
          discardCard(state, oldWeapon);
          addLog(state, 'info', `${actor.name} thay vũ khí ${oldWeapon.name} bằng ${card.name}.`);
        }
      } else {
        if (recipient.tableCards.some((c) => c.name === card.name)) {
          throw new Error(`${recipient.name} đã có sẵn lá ${card.name} trước mặt rồi.`);
        }
      }

      actor.hand.splice(cardIdx, 1);
      if (card.color === 'green') {
        card.placedOnTurnNumber = state.turnNumber;
      }
      recipient.tableCards.push(card);
      state.stats.cardsPlayed += 1;
      addLog(
        state,
        'info',
        recipient.id === actor.id
          ? `${actor.name} đặt ${formatCard(card)} (${card.color === 'green' ? 'chờ 1 lượt' : 'trang bị'}) trước mặt.`
          : `${actor.name} đặt ${formatCard(card)} lên ${recipient.name}.`,
        card,
      );
      checkSuzyLafayette(state, actor);
      assertDeckInvariant(state);
      return state;
    }

    // Brown cards
    const effectiveReq = isMissedAsBang ? 'weapon_range' : card.targetRequirement;

    if (card.name === 'BANG!' || isMissedAsBang) {
      if (!hasUnlimitedBang(state, actor) && actor.bangsPlayedThisTurn >= 1) {
        throw new Error('Bạn chỉ được đánh 1 lá BANG! mỗi lượt (trừ khi có Volcanic hoặc Willy the Kid).');
      }
      if (!action.targetPlayerId || !isValidTarget(state, actor.id, action.targetPlayerId, effectiveReq)) {
        throw new Error('Mục tiêu bắn không nằm trong tầm vũ khí.');
      }
      actor.hand.splice(cardIdx, 1);
      discardCard(state, card);
      actor.bangsPlayedThisTurn += 1;
      state.stats.cardsPlayed += 1;
      const target = getPlayer(state, action.targetPlayerId);
      addLog(state, 'combat', `${actor.name} bắn ${formatCard(card)} vào ${target.name}!`, card);
      executeBangEffect(state, actor, target, 'BANG!', card.suit, true);
      checkSuzyLafayette(state, actor);
      assertDeckInvariant(state);
      return state;
    }

    // Validate discard cost for Dodge City costed brown cards
    let costCard: CardInstance | undefined;
    if (card.requiresDiscardCost) {
      if (!action.costCardId || action.costCardId === card.id) {
        throw new Error(`${card.name} yêu cầu bỏ thêm 1 lá bài khác từ tay.`);
      }
      const cIdx = actor.hand.findIndex((c) => c.id === action.costCardId);
      if (cIdx === -1) throw new Error('Không tìm thấy lá chi phí trên tay.');
      costCard = actor.hand[cIdx];
    }

    if (effectiveReq !== 'none') {
      if (!action.targetPlayerId || !isValidTarget(state, actor.id, action.targetPlayerId, effectiveReq)) {
        throw new Error('Mục tiêu không hợp lệ hoặc ngoài tầm.');
      }
    }

    if (card.name === 'Beer') {
      if (getAlivePlayers(state).length <= 2) {
        throw new Error('Beer không có tác dụng khi chỉ còn 2 người chơi.');
      }
      if (actor.hp >= actor.maxHp) {
        throw new Error('Máu bạn đã đầy, không cần uống Beer.');
      }
    }

    // Remove card (and costCard if any) from hand simultaneously
    actor.hand = actor.hand.filter((c) => c.id !== card.id && c.id !== costCard?.id);
    discardCard(state, card);
    if (costCard) discardCard(state, costCard);
    state.stats.cardsPlayed += 1;

    resolveActivatedCardEffect(state, actor, card, action.targetPlayerId, costCard);
    // For multi-target cards (Gatling/Indians/Howitzer/Brawl), Suzy checks when queue finishes
    if (!state.activeMultiTargetQueue) {
      checkSuzyLafayette(state, actor);
    }
    assertDeckInvariant(state);
    return state;
  }

  throw new Error(`Hành động không được hỗ trợ: ${(action as { type: string }).type}`);
}

function resolveActivatedCardEffect(
  state: GameState,
  actor: PlayerState,
  card: CardInstance,
  targetPlayerId?: string,
  costCard?: CardInstance,
): void {
  const costNote = costCard ? ` (bỏ kèm ${formatCard(costCard)})` : '';

  switch (card.name) {
    case 'Beer': {
      const heal = hasCharacterAbility(actor, 'tequila_joe') ? 2 : 1;
      const before = actor.hp;
      actor.hp = Math.min(actor.maxHp, actor.hp + heal);
      state.stats.healsPerformed += actor.hp - before;
      addLog(state, 'heal', `${actor.name} uống Beer hồi ${actor.hp - before} máu.`, card);
      return;
    }

    case 'Canteen': {
      const before = actor.hp;
      actor.hp = Math.min(actor.maxHp, actor.hp + 1);
      state.stats.healsPerformed += actor.hp - before;
      addLog(state, 'heal', `${actor.name} dùng Canteen hồi ${actor.hp - before} máu.`, card);
      return;
    }

    case 'Whisky': {
      const before = actor.hp;
      actor.hp = Math.min(actor.maxHp, actor.hp + 2);
      state.stats.healsPerformed += actor.hp - before;
      addLog(state, 'heal', `${actor.name} uống Whisky${costNote} hồi ${actor.hp - before} máu.`, card);
      return;
    }

    case 'Tequila': {
      const target = getPlayer(state, targetPlayerId!);
      if (isImmuneDueToApacheKid(target, card.suit, actor.id)) {
        addLog(state, 'info', `${target.name} (Apache Kid) miễn nhiễm với Tequila chất ♦.`);
        return;
      }
      const before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + 1);
      state.stats.healsPerformed += target.hp - before;
      addLog(state, 'heal', `${actor.name} dùng Tequila${costNote} hồi ${target.hp - before} máu cho ${target.name}.`, card);
      return;
    }

    case 'Saloon': {
      for (const p of getAlivePlayers(state)) {
        if (isImmuneDueToApacheKid(p, card.suit, actor.id)) continue;
        if (p.hp < p.maxHp) {
          p.hp += 1;
          state.stats.healsPerformed += 1;
        }
      }
      addLog(state, 'heal', `${actor.name} đánh Saloon — tất cả người còn sống hồi 1 máu!`, card);
      return;
    }

    case 'Stagecoach': {
      const drawn = drawFromDeck(state, 2);
      actor.hand.push(...drawn);
      addLog(state, 'info', `${actor.name} dùng Stagecoach rút ${drawn.length} lá.`, card);
      return;
    }

    case 'Wells Fargo':
    case 'Pony Express': {
      const drawn = drawFromDeck(state, 3);
      actor.hand.push(...drawn);
      addLog(state, 'info', `${actor.name} dùng ${card.name} rút ${drawn.length} lá.`, card);
      return;
    }

    case 'General Store': {
      const alive = getAlivePlayers(state);
      const revealed = drawFromDeck(state, alive.length);
      if (revealed.length === 0) return;
      state.tempZone.push(...revealed);
      const others = getClockwiseOtherAliveIds(state, actor.id);
      state.resolutionStack.push({
        type: 'DRAFT_GENERAL_STORE',
        playerId: actor.id,
        revealedCards: revealed,
        turnOrderRemaining: others,
      });
      addLog(state, 'info', `${actor.name} mở General Store (${revealed.length} lá).`, card);
      return;
    }

    case 'Panic!':
    case 'Rag Time':
    case 'Conestoga': {
      const target = getPlayer(state, targetPlayerId!);
      if (isImmuneDueToApacheKid(target, card.suit, actor.id)) {
        addLog(state, 'info', `${target.name} (Apache Kid) miễn nhiễm với ${card.name} chất ♦!`, card);
        return;
      }
      if (target.hand.length + target.tableCards.length === 0) {
        addLog(state, 'info', `${target.name} không có lá nào để ${actor.name} lấy.`);
        return;
      }
      state.resolutionStack.push({
        type: 'SELECT_TARGET_CARD',
        actorId: actor.id,
        targetId: target.id,
        effect: 'steal',
        sourceCardName: card.name,
      });
      return;
    }

    case 'Cat Balou':
    case 'Can Can': {
      const target = getPlayer(state, targetPlayerId!);
      if (isImmuneDueToApacheKid(target, card.suit, actor.id)) {
        addLog(state, 'info', `${target.name} (Apache Kid) miễn nhiễm với ${card.name} chất ♦!`, card);
        return;
      }
      if (target.hand.length + target.tableCards.length === 0) {
        addLog(state, 'info', `${target.name} không có lá nào để bỏ.`);
        return;
      }
      state.resolutionStack.push({
        type: 'SELECT_TARGET_CARD',
        actorId: actor.id,
        targetId: target.id,
        effect: 'discard',
        sourceCardName: card.name,
      });
      return;
    }

    case 'Punch':
    case 'Knife':
    case 'Pepperbox':
    case 'Buffalo Rifle':
    case 'Springfield': {
      const target = getPlayer(state, targetPlayerId!);
      addLog(state, 'combat', `${actor.name} dùng ${formatCard(card)}${costNote} nhắm vào ${target.name}!`, card);
      executeBangEffect(state, actor, target, card.name, card.suit, false);
      return;
    }

    case 'Derringer': {
      const target = getPlayer(state, targetPlayerId!);
      const drawn = drawFromDeck(state, 1);
      actor.hand.push(...drawn);
      addLog(state, 'combat', `${actor.name} dùng Derringer bắn ${target.name} và rút 1 lá!`, card);
      executeBangEffect(state, actor, target, card.name, card.suit, false);
      return;
    }

    case 'Duel': {
      const target = getPlayer(state, targetPlayerId!);
      if (isImmuneDueToApacheKid(target, card.suit, actor.id)) {
        addLog(state, 'info', `${target.name} (Apache Kid) miễn nhiễm với Duel chất ♦!`, card);
        return;
      }
      addLog(state, 'combat', `${actor.name} thách đấu Duel với ${target.name}!`, card);
      state.resolutionStack.push({
        type: 'RESPOND_TO_DUEL',
        initiatorId: actor.id,
        currentResponderId: target.id,
        otherPlayerId: actor.id,
        duelSuit: card.suit,
      });
      return;
    }

    case 'Gatling':
    case 'Howitzer': {
      const targets = getClockwiseOtherAliveIds(state, actor.id);
      addLog(state, 'combat', `${actor.name} xả đạn ${card.name} toàn bàn!`, card);
      state.activeMultiTargetQueue = {
        type: card.name === 'Gatling' ? 'gatling' : 'howitzer',
        initiatorId: actor.id,
        sourceCardName: card.name,
        sourceCardSuit: card.suit,
        remainingTargetIds: targets,
      };
      advanceMultiTargetOrResume(state);
      return;
    }

    case 'Indians!': {
      const targets = getClockwiseOtherAliveIds(state, actor.id);
      addLog(state, 'combat', `${actor.name} gọi Indians! tấn công mọi người chơi khác!`, card);
      state.activeMultiTargetQueue = {
        type: 'indians',
        initiatorId: actor.id,
        sourceCardName: card.name,
        sourceCardSuit: card.suit,
        remainingTargetIds: targets,
      };
      advanceMultiTargetOrResume(state);
      return;
    }

    case 'Brawl': {
      const targets = getClockwiseOtherAliveIds(state, actor.id);
      addLog(state, 'combat', `${actor.name} kích hoạt Brawl${costNote} buộc mọi người bỏ 1 lá!`, card);
      state.activeMultiTargetQueue = {
        type: 'brawl',
        initiatorId: actor.id,
        sourceCardName: card.name,
        sourceCardSuit: card.suit,
        remainingTargetIds: targets,
      };
      advanceMultiTargetOrResume(state);
      return;
    }
  }
}

export { assertDeckInvariant } from './deck.js';
export * from './distance.js';
