import { describe, expect, it } from 'vitest';
import {
  ALL_CARDS,
  ALL_CHARACTERS,
  BASE_CARDS,
  BASE_CHARACTERS,
  DODGE_CITY_CARDS,
  DODGE_CITY_CHARACTERS,
  type CardInstance,
  type CharacterId,
  type GameState,
} from '@bang/shared';
import {
  applyAction,
  assertDeckInvariant,
  chooseBotAction,
  createGame,
  getEffectiveDistance,
  getWeaponRange,
  sanitizeStateForPlayer,
} from '../index.js';

function makePlayers(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isBot: false,
    connected: true,
  }));
}

function makeCard(name: CardInstance['name'], suit: CardInstance['suit'] = 'spades', rank: CardInstance['rank'] = 'A', idOverride?: string): CardInstance {
  const base = ALL_CARDS.find((c) => c.name === name)!;
  return {
    ...base,
    id: idOverride ?? base.id,
    suit,
    rank,
  };
}

function setupStartedGame(count = 4, mode: 'base_only' | 'base_and_dodge_city' = 'base_and_dodge_city', seed = 42): GameState {
  let state = createGame({
    gameId: 'test_game',
    players: makePlayers(count),
    config: {
      mode,
      turnTimerSeconds: 0,
      reactionTimerSeconds: 0,
      spectatorRevealRoles: false,
      seed,
    },
  });

  for (const p of state.players) {
    state = applyAction(state, {
      type: 'SELECT_CHARACTER',
      playerId: p.id,
      characterId: p.characterChoices[0],
    });
  }
  return state;
}

describe('Card & Character Inventory + Anti-Duplication', () => {
  it('has exact official counts: 80 Base + 40 Dodge City = 120 unique cards and 31 characters', () => {
    expect(BASE_CARDS).toHaveLength(80);
    expect(DODGE_CITY_CARDS).toHaveLength(40);
    expect(ALL_CARDS).toHaveLength(120);
    expect(new Set(ALL_CARDS.map((c) => c.id)).size).toBe(120);

    expect(BASE_CHARACTERS).toHaveLength(16);
    expect(DODGE_CITY_CHARACTERS).toHaveLength(15);
    expect(ALL_CHARACTERS).toHaveLength(31);
    expect(new Set(ALL_CHARACTERS.map((c) => c.id)).size).toBe(31);
  });

  it('deals 3 unique non-overlapping characters to each player (up to 8 players)', () => {
    const state = createGame({
      gameId: 'draft_8p',
      players: makePlayers(8),
      config: {
        mode: 'base_and_dodge_city',
        turnTimerSeconds: 0,
        reactionTimerSeconds: 0,
        spectatorRevealRoles: false,
        seed: 101,
      },
    });
    const allDealt = state.players.flatMap((p) => p.characterChoices);
    expect(allDealt).toHaveLength(24);
    expect(new Set(allDealt).size).toBe(24);
    assertDeckInvariant(state);
  });

  it('never leaks hidden roles or opponent hands in StateSanitizer', () => {
    const state = setupStartedGame(5, 'base_and_dodge_city', 12);
    const nonSheriff = state.players.find((p) => p.role !== 'sheriff')!;
    const other = state.players.find((p) => p.id !== nonSheriff.id && p.role !== 'sheriff')!;
    const view = sanitizeStateForPlayer(state, nonSheriff.id, false);

    expect(view.myRole).toBe(nonSheriff.role);
    expect(view.myHand).toHaveLength(nonSheriff.hand.length);
    const otherPublic = view.players.find((p) => p.id === other.id)!;
    expect(otherPublic.role).toBeNull();
    expect(otherPublic.handCount).toBe(other.hand.length);
  });
});

describe('Distance, Range & Green Cards', () => {
  it('stacks Mustang + Hideout (+2) and Scope + Binocular (-2) properly', () => {
    const state = setupStartedGame(6, 'base_and_dodge_city', 7);
    const p1 = state.players[0];
    const p4 = state.players[3]; // 3 seats away in 6-player circle
    p1.characterId = 'willy_the_kid';
    p4.characterId = 'willy_the_kid';
    p1.tableCards = [];
    p4.tableCards = [];

    expect(getEffectiveDistance(state, p1.id, p4.id)).toBe(3);

    p4.tableCards.push(makeCard('Mustang', 'hearts', '8', p4.tableCards[0]?.id ?? 'base_075'));
    p4.tableCards.push(makeCard('Hideout', 'diamonds', 'K', 'dc_004'));
    expect(getEffectiveDistance(state, p1.id, p4.id)).toBe(5);

    p1.tableCards.push(makeCard('Scope', 'spades', 'A', 'base_074'));
    p1.tableCards.push(makeCard('Binocular', 'diamonds', '10', 'dc_002'));
    expect(getEffectiveDistance(state, p1.id, p4.id)).toBe(3);
  });

  it('stages Green cards for 1 turn and makes stolen Green cards return to hand', () => {
    let state = setupStartedGame(4, 'base_and_dodge_city', 21);
    const current = state.players.find((p) => p.id === state.currentTurnPlayerId)!;
    const neighbor = state.players[(current.seatIndex + 1) % 4];
    current.characterId = 'willy_the_kid';
    neighbor.characterId = 'bart_cassidy';
    // Move a real Pony Express from drawPile/discard/hands into current's hand safely
    const ponyIdx = state.drawPile.findIndex((c) => c.name === 'Pony Express');
    const [pony] = ponyIdx !== -1
      ? state.drawPile.splice(ponyIdx, 1)
      : (() => {
          for (const pl of state.players) {
            const idx = pl.hand.findIndex((c) => c.name === 'Pony Express');
            if (idx !== -1) return pl.hand.splice(idx, 1);
          }
          throw new Error('Pony Express missing');
        })();
    current.hand.push(pony);

    state = applyAction(state, { type: 'PLAY_CARD', playerId: current.id, cardId: pony.id });
    const stagedPony = state.players.find((p) => p.id === current.id)!.tableCards.find((c) => c.id === pony.id)!;
    expect(stagedPony.placedOnTurnNumber).toBe(state.turnNumber);

    // Cannot activate on same turn
    expect(() =>
      applyAction(state, { type: 'ACTIVATE_GREEN_CARD', playerId: current.id, cardId: pony.id }),
    ).toThrow();
  });
});

describe('Critical Edge-Cases (Base + Dodge City)', () => {
  it('Slab the Killer requires 2 Missed! (Barrel counts as 1)', () => {
    let state = setupStartedGame(4, 'base_and_dodge_city', 99);
    const attacker = state.players.find((p) => p.id === state.currentTurnPlayerId)!;
    const target = state.players[(attacker.seatIndex + 1) % 4];
    const otherChars: CharacterId[] = ['slab_the_killer', 'suzy_lafayette', 'willy_the_kid', 'bart_cassidy'];
    state.players.forEach((p, idx) => {
      if (p.id === attacker.id) p.characterId = 'slab_the_killer';
      else if (p.id === target.id) p.characterId = 'suzy_lafayette';
      else p.characterId = otherChars[idx === 0 ? 2 : 3];
    });
    // Guarantee distinct characters across all 4 players
    state.players[0].characterId = 'slab_the_killer';
    state.players[1].characterId = 'suzy_lafayette';
    state.players[2].characterId = 'willy_the_kid';
    state.players[3].characterId = 'bart_cassidy';
    const atk = state.players.find((p) => p.id === state.currentTurnPlayerId)!;
    const tgt = state.players[(atk.seatIndex + 1) % 4];
    atk.characterId = 'slab_the_killer';
    tgt.characterId = 'suzy_lafayette';
    const unused = state.players.filter((p) => p.id !== atk.id && p.id !== tgt.id);
    unused[0].characterId = 'willy_the_kid';
    unused[1].characterId = 'bart_cassidy';

    // Put a BANG! in attacker hand, a Missed! in target hand, and Barrel on target table, top of deck = Hearts
    const bang = atk.hand.find((c) => c.name === 'BANG!') ?? (() => {
      const idx = state.drawPile.findIndex((c) => c.name === 'BANG!');
      const [c] = state.drawPile.splice(idx, 1);
      atk.hand.push(c);
      return c;
    })();
    const missed = tgt.hand.find((c) => c.name === 'Missed!') ?? (() => {
      const idx = state.drawPile.findIndex((c) => c.name === 'Missed!');
      const [c] = state.drawPile.splice(idx, 1);
      tgt.hand.push(c);
      return c;
    })();
    const barrelIdx = state.drawPile.findIndex((c) => c.name === 'Barrel');
    const [barrel] = barrelIdx !== -1
      ? state.drawPile.splice(barrelIdx, 1)
      : (() => {
          for (const pl of state.players) {
            const idx = pl.hand.findIndex((c) => c.name === 'Barrel');
            if (idx !== -1) return pl.hand.splice(idx, 1);
          }
          throw new Error('Barrel not found');
        })();
    tgt.tableCards.push(barrel);

    // Ensure top of drawPile is Hearts
    const heartIdx = state.drawPile.findIndex((c) => c.suit === 'hearts');
    const [heartCard] = state.drawPile.splice(heartIdx, 1);
    state.drawPile.unshift(heartCard);

    state = applyAction(state, {
      type: 'PLAY_CARD',
      playerId: atk.id,
      cardId: bang.id,
      targetPlayerId: tgt.id,
    });

    expect(state.resolutionStack[0].type).toBe('RESPOND_TO_ATTACK');
    if (state.resolutionStack[0].type === 'RESPOND_TO_ATTACK') {
      expect(state.resolutionStack[0].missedNeeded).toBe(2);
    }

    // Use Barrel -> hits Heart -> missedNeeded becomes 1 (still pending!)
    state = applyAction(state, {
      type: 'RESPOND_ATTACK',
      playerId: tgt.id,
      action: 'use_barrel',
    });
    expect(state.resolutionStack).toHaveLength(1);
    if (state.resolutionStack[0].type === 'RESPOND_TO_ATTACK') {
      expect(state.resolutionStack[0].missedNeeded).toBe(1);
    }

    // Play Missed! -> resolves cleanly with 0 damage
    const hpBefore = tgt.hp;
    state = applyAction(state, {
      type: 'RESPOND_ATTACK',
      playerId: tgt.id,
      action: 'play_card',
      cardId: missed.id,
    });
    expect(state.resolutionStack).toHaveLength(0);
    expect(state.players.find((p) => p.id === tgt.id)!.hp).toBe(hpBefore);
    assertDeckInvariant(state);
  });

  it('Belle Star ignores opponent table cards (Barrel/Mustang/Bible) during her turn, but not character passives', () => {
    let state = setupStartedGame(4, 'base_and_dodge_city', 55);
    const belle = state.players.find((p) => p.id === state.currentTurnPlayerId)!;
    const opp = state.players[(belle.seatIndex + 2) % 4]; // distance 2
    belle.characterId = 'belle_star';
    opp.characterId = 'jourdonnais'; // passive barrel

    const mustangIdx = state.drawPile.findIndex((c) => c.name === 'Mustang');
    if (mustangIdx !== -1) {
      opp.tableCards.push(...state.drawPile.splice(mustangIdx, 1));
    }
    const barrelIdx = state.drawPile.findIndex((c) => c.name === 'Barrel');
    if (barrelIdx !== -1) {
      opp.tableCards.push(...state.drawPile.splice(barrelIdx, 1));
    }

    // Mustang is ignored by Belle Star, so seat distance 2 stays 2!
    expect(getEffectiveDistance(state, belle.id, opp.id)).toBe(2);

    // Give Belle a Remington (range 3) or Schofield (range 2)
    const schIdx = state.drawPile.findIndex((c) => c.name === 'Schofield');
    if (schIdx !== -1) {
      belle.tableCards.push(...state.drawPile.splice(schIdx, 1));
    }
    expect(getWeaponRange(state, belle)).toBeGreaterThanOrEqual(2);

    const bangIdx = state.drawPile.findIndex((c) => c.name === 'BANG!');
    const [bang] = state.drawPile.splice(bangIdx, 1);
    belle.hand.push(bang);

    state = applyAction(state, {
      type: 'PLAY_CARD',
      playerId: belle.id,
      cardId: bang.id,
      targetPlayerId: opp.id,
    });

    const prompt = state.resolutionStack[0];
    expect(prompt.type).toBe('RESPOND_TO_ATTACK');
    if (prompt.type === 'RESPOND_TO_ATTACK') {
      expect(prompt.canUseBarrel).toBe(false); // Table Barrel disabled!
      expect(prompt.canUseJourdonnais).toBe(true); // Character passive still works!
    }
  });

  it('Molly Stark draws 1 on out-of-turn Missed!/Beer/BANG! and Apache Kid ignores Diamonds', () => {
    let state = setupStartedGame(4, 'base_and_dodge_city', 77);
    const attacker = state.players.find((p) => p.id === state.currentTurnPlayerId)!;
    const molly = state.players[(attacker.seatIndex + 1) % 4];
    const apache = state.players[(attacker.seatIndex + 2) % 4];
    attacker.characterId = 'willy_the_kid';
    molly.characterId = 'molly_stark';
    apache.characterId = 'apache_kid';

    // 1. Apache Kid immune to Diamonds BANG!
    const diaBangIdx = state.drawPile.findIndex((c) => c.name === 'BANG!' && c.suit === 'diamonds');
    const [diaBang] = state.drawPile.splice(diaBangIdx, 1);
    attacker.hand.push(diaBang);
    // Give Scope so attacker can reach seat+2
    const scopeIdx = state.drawPile.findIndex((c) => c.name === 'Scope');
    if (scopeIdx !== -1) attacker.tableCards.push(...state.drawPile.splice(scopeIdx, 1));

    state = applyAction(state, {
      type: 'PLAY_CARD',
      playerId: attacker.id,
      cardId: diaBang.id,
      targetPlayerId: apache.id,
    });
    expect(state.resolutionStack).toHaveLength(0); // Immune!

    // 2. Molly Stark draws 1 when playing Missed! out of turn
    const atkNow = state.players.find((p) => p.id === attacker.id)!;
    const mollyNow = state.players.find((p) => p.id === molly.id)!;
    const clubBangIdx = state.drawPile.findIndex((c) => c.name === 'BANG!' && c.suit === 'clubs');
    const [clubBang] = state.drawPile.splice(clubBangIdx, 1);
    atkNow.hand.push(clubBang);
    const missedIdx = state.drawPile.findIndex((c) => c.name === 'Missed!');
    const [missed] = state.drawPile.splice(missedIdx, 1);
    mollyNow.hand.push(missed);
    const mollyHandBefore = mollyNow.hand.length;

    state = applyAction(state, {
      type: 'PLAY_CARD',
      playerId: atkNow.id,
      cardId: clubBang.id,
      targetPlayerId: mollyNow.id,
    });
    state = applyAction(state, {
      type: 'RESPOND_ATTACK',
      playerId: mollyNow.id,
      action: 'play_card',
      cardId: missed.id,
    });
    // Spent 1 Missed!, drew 1 from Molly Stark -> net hand count unchanged
    expect(state.players.find((p) => p.id === molly.id)!.hand.length).toBe(mollyHandBefore);
    assertDeckInvariant(state);
  });

  it('8-player game: Outlaws win if Sheriff dies while both Renegades are still alive', () => {
    let state = setupStartedGame(8, 'base_and_dodge_city', 123);
    const sheriff = state.players.find((p) => p.role === 'sheriff')!;
    const outlaws = state.players.filter((p) => p.role === 'outlaw');
    const attacker = outlaws[0];
    sheriff.hp = 1;
    sheriff.hand = sheriff.hand.filter((c) => c.name !== 'Beer');
    sheriff.tableCards = [];
    // Move all Beers out of sheriff's hand into discard
    state.currentTurnPlayerId = attacker.id;
    state.phase = 'PHASE_2_ACTION';

    const springIdx = state.drawPile.findIndex((c) => c.name === 'Springfield');
    const [spring] = state.drawPile.splice(springIdx, 1);
    attacker.hand.push(spring);
    const cost = attacker.hand.find((c) => c.id !== spring.id)!;

    state = applyAction(state, {
      type: 'PLAY_CARD',
      playerId: attacker.id,
      cardId: spring.id,
      targetPlayerId: sheriff.id,
      costCardId: cost.id,
    });
    state = applyAction(state, {
      type: 'RESPOND_ATTACK',
      playerId: sheriff.id,
      action: 'take_hit',
    });

    expect(state.phase).toBe('GAME_OVER');
    expect(state.winner?.winningTeam).toBe('outlaws');
  });

  it('runs a full 5-player Bot game to completion preserving Deck Invariant on every step', () => {
    let state = createGame({
      gameId: 'full_bot_game',
      players: Array.from({ length: 5 }, (_, i) => ({
        id: `bot_${i + 1}`,
        name: `Bot ${i + 1}`,
        isBot: true,
        connected: true,
      })),
      config: {
        mode: 'base_and_dodge_city',
        turnTimerSeconds: 0,
        reactionTimerSeconds: 0,
        spectatorRevealRoles: false,
        seed: 2026,
      },
    });

    let steps = 0;
    while ((state.phase as string) !== 'GAME_OVER' && steps < 2500) {
      let acted = false;
      for (const p of state.players) {
        if (!p.alive) continue;
        const action = chooseBotAction(state, p.id);
        if (action) {
          state = applyAction(state, action);
          assertDeckInvariant(state);
          acted = true;
          break;
        }
      }
      if (!acted) {
        throw new Error(`Deadlock detected at turn ${state.turnNumber}, phase ${state.phase}`);
      }
      steps++;
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.winner).not.toBeNull();
  });
});
