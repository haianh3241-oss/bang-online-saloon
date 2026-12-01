export function nextRandom(seed: number): [number, number] {
  let t = (seed + 0x6d2b79f5) | 0;
  let nextSeed = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, nextSeed];
}

export function shuffleArray<T>(items: readonly T[], seed: number): [T[], number] {
  const arr = [...items];
  let currentSeed = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    const [rand, nextSeed] = nextRandom(currentSeed);
    currentSeed = nextSeed;
    const j = Math.floor(rand * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return [arr, currentSeed];
}

export function randomIndex(length: number, seed: number): [number, number] {
  const [rand, nextSeed] = nextRandom(seed);
  return [Math.floor(rand * length), nextSeed];
}
