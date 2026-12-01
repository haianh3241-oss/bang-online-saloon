import type {
  CardInstance,
  CharacterId,
  GameState,
  PlayerState,
  Suit,
  TargetRequirement,
} from '@bang/shared';

export function getActiveCharacterId(player: PlayerState): CharacterId | null {
  if (!player.characterId) return null;
  if (player.characterId === 'vera_custer' && player.copiedCharacterId) {
    return player.copiedCharacterId;
  }
  return player.characterId;
}

export function hasCharacterAbility(player: PlayerState, id: CharacterId): boolean {
  return getActiveCharacterId(player) === id;
}

/**
 * Belle Star rule:
 * During Belle Star's turn, cards in play (blue & green) in front of ALL OTHER players have no effect.
 */
export function areTableCardsIgnored(state: GameState, owner: PlayerState): boolean {
  const current = state.players.find((p) => p.id === state.currentTurnPlayerId);
  if (!current || !current.alive) return false;
  if (current.id === owner.id) return false;
  return hasCharacterAbility(current, 'belle_star');
}

export function hasActiveTableCard(
  state: GameState,
  player: PlayerState,
  cardName: string,
): CardInstance | undefined {
  if (areTableCardsIgnored(state, player)) return undefined;
  return player.tableCards.find((c) => c.name === cardName);
}

export function isGreenCardReady(state: GameState, owner: PlayerState, card: CardInstance): boolean {
  if (card.color !== 'green') return false;
  if (areTableCardsIgnored(state, owner)) return false;
  return card.placedOnTurnNumber !== undefined && card.placedOnTurnNumber < state.turnNumber;
}

export function getAlivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => p.alive);
}

/**
 * Seat distance between two alive players around the circle.
 */
export function getSeatDistance(state: GameState, fromId: string, toId: string): number {
  if (fromId === toId) return 0;
  const alive = getAlivePlayers(state);
  const idxA = alive.findIndex((p) => p.id === fromId);
  const idxB = alive.findIndex((p) => p.id === toId);
  if (idxA === -1 || idxB === -1) return Infinity;
  const n = alive.length;
  const diff = (idxB - idxA + n) % n;
  return Math.min(diff, n - diff);
}

/**
 * Effective directed distance from `fromId` to `toId`, factoring in:
 * - Seat distance among alive players
 * - Target's Mustang (+1), Hideout (+1), Paul Regret (+1)
 * - Attacker's Scope (-1), Binocular (-1), Rose Doolan (-1)
 * Minimum distance between distinct alive players is 1.
 */
export function getEffectiveDistance(state: GameState, fromId: string, toId: string): number {
  if (fromId === toId) return 0;
  const attacker = state.players.find((p) => p.id === fromId);
  const target = state.players.find((p) => p.id === toId);
  if (!attacker || !target || !attacker.alive || !target.alive) return Infinity;

  const base = getSeatDistance(state, fromId, toId);

  let defMod = 0;
  if (hasCharacterAbility(target, 'paul_regret')) defMod += 1;
  if (hasActiveTableCard(state, target, 'Mustang')) defMod += 1;
  if (hasActiveTableCard(state, target, 'Hideout')) defMod += 1;

  let offMod = 0;
  if (hasCharacterAbility(attacker, 'rose_doolan')) offMod += 1;
  if (hasActiveTableCard(state, attacker, 'Scope')) offMod += 1;
  if (hasActiveTableCard(state, attacker, 'Binocular')) offMod += 1;

  return Math.max(1, base + defMod - offMod);
}

export function getWeaponRange(state: GameState, player: PlayerState): number {
  if (areTableCardsIgnored(state, player)) return 1;
  const weapon = player.tableCards.find((c) => c.category === 'weapon');
  return weapon?.weaponRange ?? 1;
}

export function hasUnlimitedBang(state: GameState, player: PlayerState): boolean {
  if (hasCharacterAbility(player, 'willy_the_kid')) return true;
  const weapon = player.tableCards.find((c) => c.category === 'weapon');
  if (weapon?.unlimitedBang && !areTableCardsIgnored(state, player)) return true;
  return false;
}

export function isImmuneDueToApacheKid(
  target: PlayerState,
  sourceSuit: Suit | undefined,
  actorId: string,
): boolean {
  if (!sourceSuit || actorId === target.id) return false;
  return sourceSuit === 'diamonds' && hasCharacterAbility(target, 'apache_kid');
}

export function isValidTarget(
  state: GameState,
  actorId: string,
  targetId: string,
  req: TargetRequirement,
): boolean {
  const actor = state.players.find((p) => p.id === actorId);
  const target = state.players.find((p) => p.id === targetId);
  if (!actor || !target || !actor.alive || !target.alive) return false;

  switch (req) {
    case 'none':
      return false;
    case 'any_player':
      return true;
    case 'any_other_player':
      return actorId !== targetId;
    case 'any_other_not_sheriff':
      // In 3-player mode there is no Sheriff, so Jail can target any other player
      return actorId !== targetId && target.role !== 'sheriff';
    case 'distance_1':
      return actorId !== targetId && getEffectiveDistance(state, actorId, targetId) <= 1;
    case 'weapon_range':
      return (
        actorId !== targetId &&
        getEffectiveDistance(state, actorId, targetId) <= getWeaponRange(state, actor)
      );
  }
}

export function getValidTargets(
  state: GameState,
  actorId: string,
  req: TargetRequirement,
): PlayerState[] {
  return state.players.filter((p) => isValidTarget(state, actorId, p.id, req));
}
