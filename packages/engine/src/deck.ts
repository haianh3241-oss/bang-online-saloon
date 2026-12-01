import type { CardInstance, GameState } from '@bang/shared';
import { shuffleArray } from './rng.js';

/**
 * Ensures drawPile has at least 1 card by reshuffling discardPile if needed.
 * Note: cards currently in hands, tableCards, or tempZone are NEVER touched.
 */
export function ensureDrawPile(state: GameState): void {
  if (state.drawPile.length > 0) return;
  if (state.discardPile.length === 0) return;

  const cleanDiscard = state.discardPile.map((c) => {
    const copy = { ...c };
    delete copy.placedOnTurnNumber;
    return copy;
  });
  const [reshuffled, nextRng] = shuffleArray(cleanDiscard, state.rngState);
  state.drawPile = reshuffled;
  state.discardPile = [];
  state.rngState = nextRng;
}

/** Draw up to `count` cards from the top of drawPile (index 0 = top). */
export function drawFromDeck(state: GameState, count: number): CardInstance[] {
  const drawn: CardInstance[] = [];
  for (let i = 0; i < count; i++) {
    ensureDrawPile(state);
    if (state.drawPile.length === 0) break;
    const card = state.drawPile.shift()!;
    delete card.placedOnTurnNumber;
    drawn.push(card);
    state.stats.cardsDrawn++;
  }
  return drawn;
}

export function discardCard(state: GameState, card: CardInstance): void {
  const clean = { ...card };
  delete clean.placedOnTurnNumber;
  state.discardPile.push(clean);
}

/**
 * Strict conservation invariant:
 * Every card in the physical deck (80 Base or 120 Base+DC) must appear EXACTLY ONCE
 * across drawPile, discardPile, players' hands, players' tableCards, and tempZone.
 * Also verifies no player has duplicate card names on their table and no duplicate characters exist.
 */
export function assertDeckInvariant(state: GameState): void {
  const seen = new Map<string, string>();
  const record = (card: CardInstance, location: string) => {
    if (seen.has(card.id)) {
      throw new Error(
        `Deck invariant violated: duplicate cardId ${card.id} (${card.name}) in ${location} and ${seen.get(card.id)}`,
      );
    }
    seen.set(card.id, location);
  };

  state.drawPile.forEach((c, idx) => record(c, `drawPile[${idx}]`));
  state.discardPile.forEach((c, idx) => record(c, `discardPile[${idx}]`));
  state.tempZone.forEach((c, idx) => record(c, `tempZone[${idx}]`));

  for (const player of state.players) {
    player.hand.forEach((c, idx) => record(c, `player(${player.id}).hand[${idx}]`));

    const tableNames = new Set<string>();
    let weaponCount = 0;
    for (let idx = 0; idx < player.tableCards.length; idx++) {
      const c = player.tableCards[idx];
      record(c, `player(${player.id}).table[${idx}]`);
      if (tableNames.has(c.name)) {
        throw new Error(
          `Table invariant violated: player ${player.id} has duplicate table card ${c.name}`,
        );
      }
      tableNames.add(c.name);
      if (c.category === 'weapon') weaponCount++;
    }
    if (weaponCount > 1) {
      throw new Error(`Table invariant violated: player ${player.id} has ${weaponCount} weapons`);
    }
  }

  if (seen.size !== state.allCardIds.length) {
    const missing = state.allCardIds.filter((id) => !seen.has(id));
    throw new Error(
      `Deck invariant violated: expected ${state.allCardIds.length} cards, found ${seen.size}. Missing: ${missing.join(', ')}`,
    );
  }
  for (const expectedId of state.allCardIds) {
    if (!seen.has(expectedId)) {
      throw new Error(`Deck invariant violated: unexpected or missing cardId ${expectedId}`);
    }
  }

  // Character uniqueness check
  const chosenChars = new Set<string>();
  const draftPoolSeen = new Set<string>();
  for (const p of state.players) {
    if (p.characterId) {
      if (chosenChars.has(p.characterId)) {
        throw new Error(`Character invariant violated: duplicate character ${p.characterId}`);
      }
      chosenChars.add(p.characterId);
    }
    for (const cId of p.characterChoices) {
      if (draftPoolSeen.has(cId)) {
        throw new Error(`Character draft invariant violated: duplicate choice ${cId}`);
      }
      draftPoolSeen.add(cId);
    }
  }
}
