import type {
  CardInstance,
  CharacterId,
  PlayerViewState,
  PublicPlayerView,
  TargetRequirement,
} from '@bang/shared';

function activeChar(p: PublicPlayerView): CharacterId | null {
  if (!p.characterId) return null;
  if (p.characterId === 'vera_custer' && p.copiedCharacterId) return p.copiedCharacterId;
  return p.characterId;
}

export function isTableIgnoredByBelleStar(
  view: PlayerViewState,
  owner: PublicPlayerView,
): boolean {
  const curr = view.players.find((p) => p.id === view.currentTurnPlayerId);
  if (!curr || !curr.alive || curr.id === owner.id) return false;
  return activeChar(curr) === 'belle_star';
}

export function getClientWeaponRange(view: PlayerViewState, player: PublicPlayerView): number {
  if (isTableIgnoredByBelleStar(view, player)) return 1;
  const weapon = player.tableCards.find((c) => c.category === 'weapon');
  return weapon?.weaponRange ?? 1;
}

export function getClientDistance(
  view: PlayerViewState,
  fromId: string,
  toId: string,
): number {
  if (fromId === toId) return 0;
  const alive = view.players.filter((p) => p.alive);
  const idxA = alive.findIndex((p) => p.id === fromId);
  const idxB = alive.findIndex((p) => p.id === toId);
  if (idxA === -1 || idxB === -1) return 99;
  const n = alive.length;
  const diff = (idxB - idxA + n) % n;
  const base = Math.min(diff, n - diff);

  const attacker = alive[idxA];
  const target = alive[idxB];

  let defMod = 0;
  if (activeChar(target) === 'paul_regret') defMod += 1;
  if (!isTableIgnoredByBelleStar(view, target)) {
    if (target.tableCards.some((c) => c.name === 'Mustang')) defMod += 1;
    if (target.tableCards.some((c) => c.name === 'Hideout')) defMod += 1;
  }

  let offMod = 0;
  if (activeChar(attacker) === 'rose_doolan') offMod += 1;
  if (!isTableIgnoredByBelleStar(view, attacker)) {
    if (attacker.tableCards.some((c) => c.name === 'Scope')) offMod += 1;
    if (attacker.tableCards.some((c) => c.name === 'Binocular')) offMod += 1;
  }

  return Math.max(1, base + defMod - offMod);
}

export function isClientValidTarget(
  view: PlayerViewState,
  actorId: string,
  targetId: string,
  req: TargetRequirement,
): boolean {
  const actor = view.players.find((p) => p.id === actorId);
  const target = view.players.find((p) => p.id === targetId);
  if (!actor || !target || !actor.alive || !target.alive) return false;

  switch (req) {
    case 'none':
      return false;
    case 'any_player':
      return true;
    case 'any_other_player':
      return actorId !== targetId;
    case 'any_other_not_sheriff':
      return actorId !== targetId && target.role !== 'sheriff';
    case 'distance_1':
      return actorId !== targetId && getClientDistance(view, actorId, targetId) <= 1;
    case 'weapon_range':
      return (
        actorId !== targetId &&
        getClientDistance(view, actorId, targetId) <= getClientWeaponRange(view, actor)
      );
  }
}

export function isClientGreenReady(
  view: PlayerViewState,
  owner: PublicPlayerView,
  card: CardInstance,
): boolean {
  if (card.color !== 'green') return false;
  if (isTableIgnoredByBelleStar(view, owner)) return false;
  return card.placedOnTurnNumber !== undefined && card.placedOnTurnNumber < view.turnNumber;
}

export function suitSymbol(suit: CardInstance['suit']): string {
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
