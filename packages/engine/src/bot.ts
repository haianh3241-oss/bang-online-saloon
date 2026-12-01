import {
  CHARACTER_BY_ID,
  type CardInstance,
  type CharacterId,
  type GameAction,
  type GameState,
  type PlayerViewState,
  type PublicPlayerView,
} from '@bang/shared';
import {
  getEffectiveDistance,
  getWeaponRange,
  hasActiveTableCard,
  hasCharacterAbility,
  hasUnlimitedBang,
  isGreenCardReady,
  isValidTarget,
} from './distance.js';
import { getHandLimit } from './engine.js';
import { sanitizeStateForPlayer } from './sanitizer.js';

interface SuspicionScores {
  outlawScore: number;
  deputyScore: number;
}

/**
 * Tactical Fair AI:
 * Operates strictly on `PlayerViewState` (does not peek at hidden opponent roles or hands).
 */
export function chooseBotAction(state: GameState, botId: string): GameAction | null {
  const view = sanitizeStateForPlayer(state, botId, false);
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || !bot.alive) return null;

  // 1. Character Draft (3 choices -> pick best synergy with assigned Role)
  if (view.phase === 'CHARACTER_DRAFT') {
    if (view.myCharacterChoices.length === 0) return null;
    const bestChar = pickBestCharacterForRole(view.myCharacterChoices, bot.role);
    return { type: 'SELECT_CHARACTER', playerId: botId, characterId: bestChar };
  }

  // 2. Pending Interrupts
  const prompt = view.activePrompt;
  if (prompt) {
    return handlePromptForBot(state, view, botId);
  }

  // 3. Own turn actions
  if (view.currentTurnPlayerId !== botId) return null;

  if (view.phase === 'PHASE_3_DISCARD') {
    const limit = getHandLimit(bot);
    const excess = bot.hand.length - limit;
    if (excess <= 0) return { type: 'END_TURN', playerId: botId };
    const sorted = [...bot.hand].sort((a, b) => cardKeepValue(a, bot.hp, bot.maxHp) - cardKeepValue(b, bot.hp, bot.maxHp));
    return {
      type: 'DISCARD_END_TURN',
      playerId: botId,
      cardIds: sorted.slice(0, excess).map((c) => c.id),
    };
  }

  if (view.phase !== 'PHASE_2_ACTION') return null;

  const suspicion = inferSuspicion(view);
  const hostileTargets = rankTargetsForBot(state, view, botId, suspicion);

  // A. Heal if injured
  if (bot.hp < bot.maxHp) {
    const whisky = bot.hand.find((c) => c.name === 'Whisky');
    const otherCards = bot.hand.filter((c) => c.id !== whisky?.id);
    if (whisky && otherCards.length > 0 && bot.hp <= bot.maxHp - 2) {
      const cheapest = pickCheapestCostCard(otherCards, bot.hp, bot.maxHp);
      return { type: 'PLAY_CARD', playerId: botId, cardId: whisky.id, costCardId: cheapest.id };
    }

    const readyCanteen = bot.tableCards.find(
      (c) => c.name === 'Canteen' && isGreenCardReady(state, bot, c),
    );
    if (readyCanteen) {
      return { type: 'ACTIVATE_GREEN_CARD', playerId: botId, cardId: readyCanteen.id };
    }

    const beer = bot.hand.find((c) => c.name === 'Beer');
    const aliveCount = view.players.filter((p) => p.alive).length;
    if (beer && aliveCount > 2 && (bot.hp <= 2 || bot.hand.length > getHandLimit(bot))) {
      return { type: 'PLAY_CARD', playerId: botId, cardId: beer.id };
    }

    // Deputy or Sheriff healing Sheriff with Tequila
    const sheriff = view.players.find((p) => p.alive && p.role === 'sheriff');
    const tequila = bot.hand.find((c) => c.name === 'Tequila');
    if (tequila && bot.hand.length >= 2) {
      const healTarget =
        bot.role === 'deputy' && sheriff && sheriff.hp < sheriff.maxHp && sheriff.hp <= 3
          ? sheriff
          : bot.hp <= 2
            ? bot
            : null;
      if (healTarget) {
        const cheapest = pickCheapestCostCard(
          bot.hand.filter((c) => c.id !== tequila.id),
          bot.hp,
          bot.maxHp,
        );
        return {
          type: 'PLAY_CARD',
          playerId: botId,
          cardId: tequila.id,
          targetPlayerId: healTarget.id,
          costCardId: cheapest.id,
        };
      }
    }

    // Sid Ketchum heal if low HP
    if (hasCharacterAbility(bot, 'sid_ketchum') && bot.hp <= 2 && bot.hand.length >= 2) {
      const sorted = [...bot.hand].sort(
        (a, b) => cardKeepValue(a, bot.hp, bot.maxHp) - cardKeepValue(b, bot.hp, bot.maxHp),
      );
      return {
        type: 'USE_ABILITY',
        playerId: botId,
        ability: 'sid_ketchum',
        cardIds: [sorted[0].id, sorted[1].id],
      };
    }
  }

  // B. Card Draw cards (Stagecoach, Wells Fargo, Pony Express, General Store, José Delgado, Chuck Wengam)
  const readyPony = bot.tableCards.find(
    (c) => c.name === 'Pony Express' && isGreenCardReady(state, bot, c),
  );
  if (readyPony) {
    return { type: 'ACTIVATE_GREEN_CARD', playerId: botId, cardId: readyPony.id };
  }

  const drawCard = bot.hand.find((c) => c.name === 'Wells Fargo' || c.name === 'Stagecoach');
  if (drawCard) {
    return { type: 'PLAY_CARD', playerId: botId, cardId: drawCard.id };
  }

  if (
    hasCharacterAbility(bot, 'jose_delgado') &&
    bot.joseDelgadoUsesThisTurn < 2
  ) {
    const unwantedBlue = bot.hand.find(
      (c) =>
        c.color === 'blue' &&
        (c.name === 'Dynamite' || bot.tableCards.some((t) => t.name === c.name)),
    );
    if (unwantedBlue) {
      return {
        type: 'USE_ABILITY',
        playerId: botId,
        ability: 'jose_delgado',
        cardIds: [unwantedBlue.id],
      };
    }
  }

  if (hasCharacterAbility(bot, 'chuck_wengam') && bot.hp >= 3 && bot.hand.length <= 2) {
    return { type: 'USE_ABILITY', playerId: botId, ability: 'chuck_wengam' };
  }

  // C. Equip beneficial Blue cards & Weapons (upgrade range)
  const currentRange = getWeaponRange(state, bot);
  const currentUnlimited = hasUnlimitedBang(state, bot);
  const bestWeapon = bot.hand
    .filter((c) => c.category === 'weapon')
    .sort((a, b) => (b.weaponRange ?? 1) - (a.weaponRange ?? 1))[0];
  if (bestWeapon && !bot.tableCards.some((c) => c.name === bestWeapon.name)) {
    const bangCount = bot.hand.filter((c) => c.name === 'BANG!').length;
    const wantVolcanic = Boolean(bestWeapon.unlimitedBang && bangCount >= 2 && !currentUnlimited);
    const isRangeUpgrade = (bestWeapon.weaponRange ?? 1) > currentRange && !currentUnlimited;
    if (wantVolcanic || isRangeUpgrade || !bot.tableCards.some((c) => c.category === 'weapon')) {
      return { type: 'PLAY_CARD', playerId: botId, cardId: bestWeapon.id };
    }
  }

  for (const equipName of ['Barrel', 'Mustang', 'Hideout', 'Scope', 'Binocular'] as const) {
    const card = bot.hand.find((c) => c.name === equipName);
    if (card && !bot.tableCards.some((t) => t.name === equipName)) {
      return { type: 'PLAY_CARD', playerId: botId, cardId: card.id };
    }
  }

  // Jail on highest hostile threat (not Sheriff)
  const jail = bot.hand.find((c) => c.name === 'Jail');
  if (jail) {
    const jailTarget = hostileTargets.find(
      (t) => t.role !== 'sheriff' && !t.tableCards.some((c) => c.name === 'Jail'),
    );
    if (jailTarget) {
      return { type: 'PLAY_CARD', playerId: botId, cardId: jail.id, targetPlayerId: jailTarget.id };
    }
  }

  // D. Disrupt enemy defenses BEFORE attacking (Panic!, Cat Balou, Can Can, Conestoga, Rag Time)
  for (const greenCtrl of ['Conestoga', 'Can Can'] as const) {
    const card = bot.tableCards.find(
      (c) => c.name === greenCtrl && isGreenCardReady(state, bot, c),
    );
    if (card) {
      const tgt = hostileTargets.find((t) => t.handCount + t.tableCards.length > 0);
      if (tgt) {
        return { type: 'ACTIVATE_GREEN_CARD', playerId: botId, cardId: card.id, targetPlayerId: tgt.id };
      }
    }
  }

  const panic = bot.hand.find((c) => c.name === 'Panic!');
  if (panic) {
    const tgt = hostileTargets.find(
      (t) =>
        isValidTarget(state, botId, t.id, 'distance_1') &&
        t.handCount + t.tableCards.length > 0,
    );
    if (tgt) {
      return { type: 'PLAY_CARD', playerId: botId, cardId: panic.id, targetPlayerId: tgt.id };
    }
  }

  const catBalou = bot.hand.find((c) => c.name === 'Cat Balou');
  if (catBalou) {
    const tgt = hostileTargets.find((t) => t.handCount + t.tableCards.length > 0);
    if (tgt) {
      return { type: 'PLAY_CARD', playerId: botId, cardId: catBalou.id, targetPlayerId: tgt.id };
    }
  }

  // E. AoE Cards (Gatling, Howitzer, Indians!, Saloon)
  const readyHowitzer = bot.tableCards.find(
    (c) => c.name === 'Howitzer' && isGreenCardReady(state, bot, c),
  );
  if (readyHowitzer && shouldPlayAoE(view, bot.role)) {
    return { type: 'ACTIVATE_GREEN_CARD', playerId: botId, cardId: readyHowitzer.id };
  }

  const gatling = bot.hand.find((c) => c.name === 'Gatling');
  if (gatling && shouldPlayAoE(view, bot.role)) {
    return { type: 'PLAY_CARD', playerId: botId, cardId: gatling.id };
  }

  const indians = bot.hand.find((c) => c.name === 'Indians!');
  if (indians && shouldPlayAoE(view, bot.role)) {
    return { type: 'PLAY_CARD', playerId: botId, cardId: indians.id };
  }

  // F. Targeted Attacks (Green attacks, Punch, BANG!, Springfield, Duel, Doc Holyday)
  for (const gAtk of ['Buffalo Rifle', 'Pepperbox', 'Derringer', 'Knife'] as const) {
    const card = bot.tableCards.find((c) => c.name === gAtk && isGreenCardReady(state, bot, c));
    if (card) {
      const tgt = hostileTargets.find((t) =>
        isValidTarget(state, botId, t.id, card.targetRequirement),
      );
      if (tgt) {
        return { type: 'ACTIVATE_GREEN_CARD', playerId: botId, cardId: card.id, targetPlayerId: tgt.id };
      }
    }
  }

  const punch = bot.hand.find((c) => c.name === 'Punch');
  if (punch) {
    const tgt = hostileTargets.find((t) => isValidTarget(state, botId, t.id, 'distance_1'));
    if (tgt) return { type: 'PLAY_CARD', playerId: botId, cardId: punch.id, targetPlayerId: tgt.id };
  }

  const canBang = hasUnlimitedBang(state, bot) || bot.bangsPlayedThisTurn < 1;
  if (canBang) {
    const bangCard =
      bot.hand.find((c) => c.name === 'BANG!') ??
      (hasCharacterAbility(bot, 'calamity_janet') && bot.hand.filter((c) => c.name === 'Missed!').length >= 2
        ? bot.hand.find((c) => c.name === 'Missed!')
        : undefined);
    if (bangCard) {
      const tgt = hostileTargets.find((t) =>
        isValidTarget(state, botId, t.id, 'weapon_range'),
      );
      if (tgt) {
        return { type: 'PLAY_CARD', playerId: botId, cardId: bangCard.id, targetPlayerId: tgt.id };
      }
    }
  }

  const springfield = bot.hand.find((c) => c.name === 'Springfield');
  if (springfield && bot.hand.length >= 2 && hostileTargets.length > 0) {
    const cheapest = pickCheapestCostCard(
      bot.hand.filter((c) => c.id !== springfield.id),
      bot.hp,
      bot.maxHp,
    );
    return {
      type: 'PLAY_CARD',
      playerId: botId,
      cardId: springfield.id,
      targetPlayerId: hostileTargets[0].id,
      costCardId: cheapest.id,
    };
  }

  const duel = bot.hand.find((c) => c.name === 'Duel');
  if (duel && hostileTargets.length > 0 && bot.hand.some((c) => c.name === 'BANG!')) {
    return {
      type: 'PLAY_CARD',
      playerId: botId,
      cardId: duel.id,
      targetPlayerId: hostileTargets[0].id,
    };
  }

  if (
    hasCharacterAbility(bot, 'doc_holyday') &&
    !bot.docHolydayUsedThisTurn &&
    bot.hand.length >= 3
  ) {
    const tgt = hostileTargets.find((t) => isValidTarget(state, botId, t.id, 'weapon_range'));
    if (tgt) {
      const sorted = [...bot.hand].sort(
        (a, b) => cardKeepValue(a, bot.hp, bot.maxHp) - cardKeepValue(b, bot.hp, bot.maxHp),
      );
      return {
        type: 'USE_ABILITY',
        playerId: botId,
        ability: 'doc_holyday',
        cardIds: [sorted[0].id, sorted[1].id],
        targetPlayerId: tgt.id,
      };
    }
  }

  // G. Stage Green cards onto table so they are ready next turn and don't waste hand limit
  const greenToStage = bot.hand.find(
    (c) => c.color === 'green' && !bot.tableCards.some((t) => t.name === c.name),
  );
  if (greenToStage) {
    return { type: 'PLAY_CARD', playerId: botId, cardId: greenToStage.id };
  }

  // H. General Store if hand is low
  const store = bot.hand.find((c) => c.name === 'General Store');
  if (store && bot.hand.length <= 3) {
    return { type: 'PLAY_CARD', playerId: botId, cardId: store.id };
  }

  return { type: 'END_TURN', playerId: botId };
}

function handlePromptForBot(state: GameState, view: PlayerViewState, botId: string): GameAction | null {
  const prompt = view.activePrompt!;
  const bot = state.players.find((p) => p.id === botId)!;

  switch (prompt.type) {
    case 'VERA_CUSTER_COPY': {
      if (prompt.playerId !== botId) return null;
      const priority: CharacterId[] = [
        'slab_the_killer',
        'willy_the_kid',
        'paul_regret',
        'jourdonnais',
        'pixie_pete',
        'bart_cassidy',
        'rose_doolan',
      ];
      let chosen = prompt.eligibleTargets[0];
      for (const pId of priority) {
        const found = prompt.eligibleTargets.find((t) => t.characterId === pId);
        if (found) {
          chosen = found;
          break;
        }
      }
      return { type: 'VERA_CUSTER_SELECT', playerId: botId, targetPlayerId: chosen.playerId };
    }

    case 'LUCKY_DUKE_DRAW_CHOICE': {
      if (prompt.playerId !== botId) return null;
      const explodingRanks = new Set(['2', '3', '4', '5', '6', '7', '8', '9']);
      const passing = prompt.cards.find((c) =>
        prompt.successCondition === 'hearts'
          ? c.suit === 'hearts'
          : !(c.suit === 'spades' && explodingRanks.has(c.rank)),
      );
      return {
        type: 'LUCKY_DUKE_PICK',
        playerId: botId,
        chosenCardId: (passing ?? prompt.cards[0]).id,
      };
    }

    case 'PHASE1_DRAW_CHOICE': {
      if (prompt.playerId !== botId) return null;
      const suspicion = inferSuspicion(view);
      const enemies = rankTargetsForBot(state, view, botId, suspicion);

      if (prompt.mode === 'jesse_jones') {
        const target = enemies.find((e) => e.handCount > 0) ?? view.players.find((p) => p.alive && p.id !== botId && p.handCount > 0);
        if (target) {
          return {
            type: 'CHOOSE_PHASE1_DRAW',
            playerId: botId,
            source: 'player_hand',
            targetPlayerId: target.id,
          };
        }
      }

      if (prompt.mode === 'pedro_ramirez' && view.topDiscardCard) {
        if (cardKeepValue(view.topDiscardCard, bot.hp, bot.maxHp) >= 50) {
          return { type: 'CHOOSE_PHASE1_DRAW', playerId: botId, source: 'discard' };
        }
      }

      if (prompt.mode === 'pat_brennan') {
        const target = enemies.find((e) => e.tableCards.length > 0);
        if (target) {
          return {
            type: 'CHOOSE_PHASE1_DRAW',
            playerId: botId,
            source: 'table_card',
            targetPlayerId: target.id,
            targetCardId: target.tableCards[0].id,
          };
        }
      }

      return { type: 'CHOOSE_PHASE1_DRAW', playerId: botId, source: 'deck' };
    }

    case 'KIT_CARLSON_PICK': {
      if (prompt.playerId !== botId || !prompt.myCards) return null;
      const sorted = [...prompt.myCards].sort(
        (a, b) => cardKeepValue(b, bot.hp, bot.maxHp) - cardKeepValue(a, bot.hp, bot.maxHp),
      );
      return {
        type: 'KIT_CARLSON_KEEP',
        playerId: botId,
        keepCardIds: [sorted[0].id, sorted[1].id],
      };
    }

    case 'RESPOND_TO_ATTACK': {
      if (prompt.targetId !== botId) return null;
      if (prompt.canUseBarrel && !prompt.barrelUsed) {
        return { type: 'RESPOND_ATTACK', playerId: botId, action: 'use_barrel' };
      }
      if (prompt.canUseJourdonnais && !prompt.jourdonnaisUsed) {
        return { type: 'RESPOND_ATTACK', playerId: botId, action: 'use_jourdonnais' };
      }

      // Count how many Missed! equivalents we have
      const readyGreenDefense = bot.tableCards.filter(
        (c) => c.hasMissedSymbol && isGreenCardReady(state, bot, c),
      );
      const handDefense = bot.hand.filter(
        (c) =>
          c.name === 'Dodge' ||
          c.name === 'Missed!' ||
          (c.name === 'BANG!' && hasCharacterAbility(bot, 'calamity_janet')) ||
          hasCharacterAbility(bot, 'elena_fuente'),
      );

      // If Slab the Killer requires 2 Missed! and we only have 1 total defense & hp > 1, don't waste it
      if (
        prompt.missedNeeded > 1 &&
        readyGreenDefense.length + handDefense.length < prompt.missedNeeded &&
        bot.hp > 1
      ) {
        return { type: 'RESPOND_ATTACK', playerId: botId, action: 'take_hit' };
      }

      // Prefer Bible/Dodge (draw 1!), then other green defenses, then Missed!
      const bible = readyGreenDefense.find((c) => c.name === 'Bible');
      if (bible) return { type: 'RESPOND_ATTACK', playerId: botId, action: 'use_green', cardId: bible.id };

      const dodge = handDefense.find((c) => c.name === 'Dodge');
      if (dodge) return { type: 'RESPOND_ATTACK', playerId: botId, action: 'play_card', cardId: dodge.id };

      if (readyGreenDefense.length > 0) {
        return {
          type: 'RESPOND_ATTACK',
          playerId: botId,
          action: 'use_green',
          cardId: readyGreenDefense[0].id,
        };
      }

      const missed = handDefense.find((c) => c.name === 'Missed!');
      if (missed) {
        return { type: 'RESPOND_ATTACK', playerId: botId, action: 'play_card', cardId: missed.id };
      }

      if (handDefense.length > 0) {
        const cheapest = pickCheapestCostCard(handDefense, bot.hp, bot.maxHp);
        return { type: 'RESPOND_ATTACK', playerId: botId, action: 'play_card', cardId: cheapest.id };
      }

      return { type: 'RESPOND_ATTACK', playerId: botId, action: 'take_hit' };
    }

    case 'RESPOND_TO_DUEL': {
      if (prompt.currentResponderId !== botId) return null;
      const bang =
        bot.hand.find((c) => c.name === 'BANG!') ??
        (hasCharacterAbility(bot, 'calamity_janet')
          ? bot.hand.find((c) => c.name === 'Missed!')
          : undefined);
      if (bang) {
        return { type: 'RESPOND_DUEL', playerId: botId, action: 'play_bang', cardId: bang.id };
      }
      return { type: 'RESPOND_DUEL', playerId: botId, action: 'forfeit' };
    }

    case 'RESPOND_TO_INDIANS': {
      if (prompt.targetId !== botId) return null;
      const bang =
        bot.hand.find((c) => c.name === 'BANG!') ??
        (hasCharacterAbility(bot, 'calamity_janet')
          ? bot.hand.find((c) => c.name === 'Missed!')
          : undefined);
      if (bang) {
        return { type: 'RESPOND_INDIANS', playerId: botId, action: 'play_bang', cardId: bang.id };
      }
      return { type: 'RESPOND_INDIANS', playerId: botId, action: 'take_hit' };
    }

    case 'RESPOND_TO_BRAWL': {
      if (prompt.targetId !== botId) return null;
      if (bot.hand.length > 0) {
        const cheapest = pickCheapestCostCard(bot.hand, bot.hp, bot.maxHp);
        return { type: 'RESPOND_BRAWL', playerId: botId, from: 'hand', cardId: cheapest.id };
      }
      return {
        type: 'RESPOND_BRAWL',
        playerId: botId,
        from: 'table',
        cardId: bot.tableCards[0].id,
      };
    }

    case 'DYING_SAVE': {
      if (prompt.playerId !== botId) return null;
      const beer = bot.hand.find((c) => c.name === 'Beer');
      if (beer) {
        return { type: 'RESPOND_DYING', playerId: botId, action: 'play_beer', cardId: beer.id };
      }
      return { type: 'RESPOND_DYING', playerId: botId, action: 'accept_death' };
    }

    case 'DRAFT_GENERAL_STORE': {
      if (prompt.playerId !== botId) return null;
      const best = [...prompt.revealedCards].sort(
        (a, b) => cardKeepValue(b, bot.hp, bot.maxHp) - cardKeepValue(a, bot.hp, bot.maxHp),
      )[0];
      return { type: 'PICK_GENERAL_STORE', playerId: botId, cardId: best.id };
    }

    case 'SELECT_TARGET_CARD': {
      if (prompt.actorId !== botId) return null;
      const target = view.players.find((p) => p.id === prompt.targetId);
      if (!target) return null;
      // Prefer taking high-value table equipment (Barrel, Mustang, Weapon, Bible)
      const priorityTable = ['Barrel', 'Mustang', 'Hideout', 'Winchester', 'Rev. Carabine', 'Volcanic', 'Bible'];
      for (const name of priorityTable) {
        const found = target.tableCards.find((c) => c.name === name);
        if (found) {
          return { type: 'PICK_TARGET_CARD', playerId: botId, from: 'table', cardId: found.id };
        }
      }
      if (target.handCount > 0) {
        return { type: 'PICK_TARGET_CARD', playerId: botId, from: 'hand' };
      }
      if (target.tableCards.length > 0) {
        return {
          type: 'PICK_TARGET_CARD',
          playerId: botId,
          from: 'table',
          cardId: target.tableCards[0].id,
        };
      }
      return null;
    }
  }

  return null;
}

function pickBestCharacterForRole(choices: CharacterId[], role: string): CharacterId {
  const weights: Record<string, Partial<Record<CharacterId, number>>> = {
    sheriff: {
      jourdonnais: 95,
      paul_regret: 92,
      bart_cassidy: 90,
      elena_fuente: 88,
      pixie_pete: 85,
      sid_ketchum: 84,
      lucky_duke: 82,
      suzy_lafayette: 80,
      tequila_joe: 78,
    },
    outlaw: {
      slab_the_killer: 95,
      willy_the_kid: 93,
      rose_doolan: 90,
      doc_holyday: 88,
      belle_star: 86,
      calamity_janet: 84,
      pixie_pete: 82,
      chuck_wengam: 80,
    },
    deputy: {
      jourdonnais: 90,
      slab_the_killer: 88,
      willy_the_kid: 86,
      rose_doolan: 85,
      pixie_pete: 84,
      molly_stark: 82,
    },
    renegade: {
      bart_cassidy: 92,
      vulture_sam: 90,
      greg_digger: 88,
      herb_hunter: 88,
      elena_fuente: 86,
      sid_ketchum: 85,
      vera_custer: 84,
    },
  };

  const roleMap = weights[role] ?? {};
  let best = choices[0];
  let bestScore = -1;
  for (const id of choices) {
    const score = (roleMap[id] ?? 50) + CHARACTER_BY_ID[id].maxHp * 3;
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

function cardKeepValue(card: CardInstance, hp: number, maxHp: number): number {
  const lowHpBonus = hp <= 2 ? 25 : 0;
  switch (card.name) {
    case 'Beer':
      return 65 + lowHpBonus;
    case 'Dodge':
    case 'Bible':
      return 85 + lowHpBonus;
    case 'Missed!':
    case 'Iron Plate':
    case 'Sombrero':
    case 'Ten Gallon Hat':
      return 70 + lowHpBonus;
    case 'Wells Fargo':
    case 'Pony Express':
    case 'Stagecoach':
      return 90;
    case 'Barrel':
    case 'Mustang':
    case 'Hideout':
      return 82;
    case 'BANG!':
      return 60;
    case 'Gatling':
    case 'Howitzer':
    case 'Indians!':
    case 'Cat Balou':
    case 'Panic!':
      return 75;
    case 'Dynamite':
      return 15;
    case 'Saloon':
      return hp < maxHp ? 60 : 30;
    default:
      return 50;
  }
}

function pickCheapestCostCard(cards: CardInstance[], hp: number, maxHp: number): CardInstance {
  return [...cards].sort((a, b) => cardKeepValue(a, hp, maxHp) - cardKeepValue(b, hp, maxHp))[0];
}

function inferSuspicion(view: PlayerViewState): Map<string, SuspicionScores> {
  const map = new Map<string, SuspicionScores>();
  for (const p of view.players) {
    map.set(p.id, { outlawScore: 0, deputyScore: 0 });
  }

  const sheriff = view.players.find((p) => p.role === 'sheriff');
  if (!sheriff) return map;

  for (const log of view.logs) {
    for (const p of view.players) {
      if (p.id === sheriff.id) continue;
      const entry = map.get(p.id)!;
      if (log.messageVi.includes(`${p.name} bắn`) && log.messageVi.includes(`vào ${sheriff.name}`)) {
        entry.outlawScore += 50;
      }
      if (log.messageVi.includes(`${p.name} thách đấu Duel với ${sheriff.name}`)) {
        entry.outlawScore += 45;
      }
      if (log.messageVi.includes(`Tequila`) && log.messageVi.includes(`cho ${sheriff.name}`)) {
        entry.deputyScore += 40;
      }
    }
  }
  return map;
}

function rankTargetsForBot(
  state: GameState,
  view: PlayerViewState,
  botId: string,
  suspicion: Map<string, SuspicionScores>,
): PublicPlayerView[] {
  const bot = state.players.find((p) => p.id === botId)!;
  const others = view.players.filter((p) => p.alive && p.id !== botId);
  const sheriff = view.players.find((p) => p.alive && p.role === 'sheriff');
  const aliveOutlawCount = view.players.filter((p) => p.alive && p.role === 'outlaw').length;

  // 3-player mode: target huntTargetRole if present
  if (view.players.length === 3 && bot.huntTargetRole) {
    return [...others].sort((a, b) => {
      const aMatch = a.role === bot.huntTargetRole ? 100 : 0;
      const bMatch = b.role === bot.huntTargetRole ? 100 : 0;
      return bMatch - aMatch;
    });
  }

  return [...others]
    .filter((target) => {
      // Deputies never intentionally shoot Sheriff; Sheriff tries not to shoot obvious Deputies
      if (bot.role === 'deputy' && target.role === 'sheriff') return false;
      if (bot.role === 'renegade' && target.role === 'sheriff' && others.length > 1) {
        // Renegade keeps Sheriff alive until 1v1!
        return false;
      }
      return true;
    })
    .sort((a, b) => scoreTargetPriority(state, bot, a, sheriff, suspicion, aliveOutlawCount) - scoreTargetPriority(state, bot, b, sheriff, suspicion, aliveOutlawCount))
    .reverse();
}

function scoreTargetPriority(
  state: GameState,
  bot: { id: string; role: string },
  target: PublicPlayerView,
  sheriff: PublicPlayerView | undefined,
  suspicion: Map<string, SuspicionScores>,
  _aliveOutlaws: number,
): number {
  let score = 0;
  const susp = suspicion.get(target.id) ?? { outlawScore: 0, deputyScore: 0 };

  if (bot.role === 'outlaw') {
    if (target.role === 'sheriff') score += 120;
    else if (susp.deputyScore > 0) score += 60;
    else score += 20;
  } else if (bot.role === 'sheriff' || bot.role === 'deputy') {
    score += susp.outlawScore - susp.deputyScore;
    if (target.hp <= 2 && susp.outlawScore > 0) score += 25;
  } else if (bot.role === 'renegade') {
    if (sheriff && target.id === sheriff.id) score -= 200;
    score += susp.outlawScore * 0.8 + (4 - target.hp) * 10;
  }

  // Slightly prefer closer / lower-HP targets
  const dist = getEffectiveDistance(state, bot.id, target.id);
  score -= dist * 4;
  score += Math.max(0, 5 - target.hp) * 5;
  if (hasActiveTableCard(state, state.players.find((p) => p.id === target.id)!, 'Barrel')) {
    score -= 5;
  }
  return score;
}

function shouldPlayAoE(view: PlayerViewState, botRole: string): boolean {
  const sheriff = view.players.find((p) => p.alive && p.role === 'sheriff');
  if (botRole === 'deputy' && sheriff && sheriff.hp <= 2) return false;
  if (botRole === 'renegade' && sheriff && sheriff.hp <= 2 && view.players.filter((p) => p.alive).length > 2) {
    return false;
  }
  return true;
}
