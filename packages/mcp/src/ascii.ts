import type { Cell } from "block-puzzle-torture";

const LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Occupied-cell key used by the TypeScript core (`x,y`). */
export function cellPosKey(x: number, y: number): string {
  return x + "," + y;
}

export type AsciiPlacement = {
  cells: readonly Cell[];
  x: number;
  y: number;
  label?: string;
};

/**
 * Render an `n×n` board. `.` empty, `x` dead/outside, letters for placed bodies.
 */
export function renderAscii(
  n: number,
  placements: readonly AsciiPlacement[],
  dead: readonly number[] = [],
): string {
  const grid: string[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => "."));
  for (const j of dead) {
    const x = j % n;
    const y = (j / n) | 0;
    if (y >= 0 && y < n && x >= 0 && x < n) grid[y]![x] = "x";
  }
  placements.forEach((p, i) => {
    const ch = p.label ?? LABELS[i % LABELS.length]!;
    for (const [u, v] of p.cells) {
      const x = p.x + u;
      const y = p.y + v;
      if (y >= 0 && y < n && x >= 0 && x < n) grid[y]![x] = ch;
    }
  });
  return grid.map((row) => row.join(" ")).join("\n");
}
