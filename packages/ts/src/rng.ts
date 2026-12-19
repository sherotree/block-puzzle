import type { Rng } from "./types.ts";

/** Mulberry32-style seeded PRNG used by the game generator. */
export function rngFrom(seed: number): Rng {
  let a = (seed >>> 0) || 1;
  return (): number => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** 32-bit avalanche hash used to derive per-level seeds. */
export function hash32(n: number): number {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n ^= n >>> 13;
  n = Math.imul(n, 0xc2b2ae35);
  n ^= n >>> 16;
  return n >>> 0;
}

/** Fisher–Yates shuffle driven by `r`. */
export function shuffled<T>(arr: readonly T[], r: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const tmp = a[i]!;
    a[i] = a[j]!;
    a[j] = tmp;
  }
  return a;
}

/** Clamp `v` into `[a, b]` (defaults `[0, 1]`). */
export function clamp(v: number, a = 0, b = 1): number {
  return v < a ? a : v > b ? b : v;
}
