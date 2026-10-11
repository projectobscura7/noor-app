/** Seeded random number generator for deterministic SSR/client values */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/** Generate a deterministic seed based on component props or fixed value */
export function getSeed(): number {
  // Use a fixed seed for consistent SSR/client values
  return 0x4E4F4F52; // "NOOR" in hex
}