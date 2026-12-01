import { applyAction, assertDeckInvariant, chooseBotAction, createGame } from './index.js';

const TOTAL_GAMES = 1000;
const playerCounts = [3, 4, 5, 6, 7, 8];

const winCounts: Record<string, number> = {
  sheriff_deputy: 0,
  outlaws: 0,
  renegade: 0,
  solo_3p: 0,
};

let totalTurns = 0;
let maxStepsObserved = 0;

for (let i = 0; i < TOTAL_GAMES; i++) {
  const count = playerCounts[i % playerCounts.length];
  let state = createGame({
    gameId: `sim_${i}`,
    players: Array.from({ length: count }, (_, idx) => ({
      id: `bot_${idx + 1}`,
      name: `Bot ${idx + 1}`,
      isBot: true,
      connected: true,
    })),
    config: {
      mode: i % 5 === 0 && count >= 4 && count <= 7 ? 'base_only' : 'base_and_dodge_city',
      turnTimerSeconds: 0,
      reactionTimerSeconds: 0,
      spectatorRevealRoles: false,
      seed: 10000 + i * 7919,
    },
  });

  let steps = 0;
  while ((state.phase as string) !== 'GAME_OVER' && steps < 4000) {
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
      throw new Error(
        `Deadlock in game ${i} (${count}p) at turn ${state.turnNumber}, phase ${state.phase}, prompt=${JSON.stringify(state.resolutionStack)}`,
      );
    }
    steps++;
  }

  if (state.phase !== 'GAME_OVER') {
    throw new Error(`Game ${i} (${count}p) exceeded 4000 steps without ending (turn ${state.turnNumber})`);
  }

  winCounts[state.winner!.winningTeam]++;
  totalTurns += state.turnNumber;
  if (steps > maxStepsObserved) maxStepsObserved = steps;
}

console.log(`=== Simulation Complete: ${TOTAL_GAMES} games (3-8 players), 0 deadlocks, 0 invariant errors ===`);
console.log(`Average turns per game: ${(totalTurns / TOTAL_GAMES).toFixed(2)}`);
console.log(`Max steps in a single game: ${maxStepsObserved}`);
console.log('Win distribution:', winCounts);
