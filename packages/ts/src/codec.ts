import { cellKey, cutOptions, normCells, partsFor, rowMajor } from "./geometry.ts";
import type {
  Axis,
  BodyPlan,
  Cell,
  CoverPuzzle,
  PuzzleBody,
  RescuePuzzle,
} from "./types.ts";

export { cellKey, rowMajor } from "./geometry.ts";
export type { CoverPuzzle, PuzzleBody, RescuePuzzle } from "./types.ts";

/** Base-62 alphabet used for cell indices and colours. */
export const B62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Colour palette length in the browser game. */
export const PALETTE_SIZE = 12;

/** Opening rescue sequence: round 8 is shown second to teach same-origin scoring. */
export const BIN_OPENING: readonly number[] = [1, 8, 2, 3, 4, 5, 6, 7];

const KIND_NAME: Record<string, string> = { h: "hole", n: "nail", s: "sog" };
const KIND_CODE: Record<string, string> = { hole: "h", nail: "n", sog: "s" };

/** Split a `BIN_ROUNDS_RAW` blob into one compact line per round. */
export function binRoundLines(raw: string): string[] {
  return raw.trim().split("\n");
}

/** Decode `wh` + base-36 bitmask into a polyomino. */
export function shapeFrom(code: string): { cells: Cell[]; w: number; h: number } {
  const w = +code[0]!;
  const h = +code[1]!;
  const m = parseInt(code.slice(2), 36);
  const cells: Cell[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (m & (1 << (y * w + x))) cells.push([x, y]);
    }
  }
  return { cells, w, h };
}

/** Encode a polyomino as `wh` + base-36 bitmask. */
export function encodeShape(cells: readonly Cell[], w: number, h: number): string {
  let m = 0;
  for (const [x, y] of cells) m |= 1 << (y * w + x);
  return `${w}${h}${m.toString(36)}`;
}

function cellsOf(s: string): number[] {
  return [...s].map((ch) => B62.indexOf(ch));
}

function cellsTo(indices: readonly number[]): string {
  return indices.map((i) => B62[i]!).join("");
}

function encodePlan(plan: BodyPlan): string {
  if (plan.type === "decoy") return "d";
  if (plan.type === "whole") return `w${plan.pos.x}${plan.pos.y}`;
  if (plan.type === "parts") {
    const pos = plan.keep["0"]!;
    return `p${pos.x}${pos.y}`;
  }
  const idx = Object.keys(plan.keep)[0]!;
  const pos = plan.keep[idx]!;
  return `c${plan.seam.axis}${plan.seam.k}${idx}${pos.x}${pos.y}`;
}

function flagsOf(b: PuzzleBody): number {
  return (b.isPart ? 1 : 0) | (b.hasFace ? 2 : 0) | (b.canCut ? 4 : 0);
}

/**
 * Decode one compact bin-rescue line.
 *
 * `head|body|body…` with
 * `head: n.outside.faults.kinds.cuts.K` (cells in base 62, kinds h/n/s)
 * `body: shape.flags.colour.plan[.srcShape.srcSeam]`
 */
export function decodeRound(line: string): CoverPuzzle {
  const [head, ...bs] = line.split("|");
  const hd = head!.split(".");
  const n = +hd[0]!;
  const bodies = bs.map((s) => {
    const f = s.split(".");
    const sh = shapeFrom(f[0]!);
    const flags = +f[1]!;
    const color = B62.indexOf(f[2]!);
    const pc = f[3]!;
    const b: PuzzleBody = {
      cells: sh.cells,
      w: sh.w,
      h: sh.h,
      isPart: !!(flags & 1),
      hasFace: !!(flags & 2),
      canCut: !!(flags & 4),
      color,
      plan: { type: "decoy" },
    };
    if (pc[0] === "d") b.plan = { type: "decoy" };
    else if (pc[0] === "w") b.plan = { type: "whole", pos: { x: +pc[1]!, y: +pc[2]! } };
    else if (pc[0] === "p") b.plan = { type: "parts", keep: { 0: { x: +pc[1]!, y: +pc[2]! } } };
    else {
      b.plan = {
        type: "cut",
        seam: { axis: pc[1] as Axis, k: +pc[2]! },
        keep: { [+pc[3]!]: { x: +pc[4]!, y: +pc[5]! } },
      };
    }
    if (b.isPart) {
      const ss = shapeFrom(f[4]!);
      const sm = f[5]!;
      b.src = { cells: ss.cells, w: ss.w, h: ss.h, axis: sm[0] as Axis, k: +sm[1]!, idx: +sm[2]! };
    }
    return b;
  });
  return {
    n,
    outside: cellsOf(hd[1]!),
    defects: cellsOf(hd[2]!),
    kinds: [...hd[3]!].map((k) => KIND_NAME[k] ?? k),
    cuts: +hd[4]!,
    K: +hd[5]!,
    bodies,
  };
}

/** Encode a cover puzzle as one compact line. */
export function encodeRound(p: CoverPuzzle): string {
  const kinds = p.kinds.map((k) => KIND_CODE[k] ?? k[0]!).join("");
  const head = `${p.n}.${cellsTo(p.outside)}.${cellsTo(p.defects)}.${kinds}.${p.cuts}.${p.K}`;
  const bodies = p.bodies.map((b) => {
    const bits = [encodeShape(b.cells, b.w, b.h), String(flagsOf(b)), B62[b.color] ?? "0", encodePlan(b.plan)];
    if (b.isPart && b.src) {
      bits.push(encodeShape(b.src.cells, b.src.w, b.src.h));
      bits.push(`${b.src.axis}${b.src.k}${b.src.idx}`);
    }
    return bits.join(".");
  });
  return [head, ...bodies].join("|");
}

/** One of the eight square symmetries: bit 4 swaps x/y, 1 mirrors x, 2 mirrors y. */
export function symXY(x: number, y: number, n: number, s: number): Cell {
  if (s & 4) {
    const t = x;
    x = y;
    y = t;
  }
  if (s & 1) x = n - 1 - x;
  if (s & 2) y = n - 1 - y;
  return [x, y];
}

export function symShape(
  cells: readonly Cell[],
  s: number,
): { cells: Cell[]; w: number; h: number } {
  const nc = normCells(cells.map(([x, y]) => symXY(x, y, 16, s)));
  return { cells: rowMajor(nc.cells), w: nc.w, h: nc.h };
}

/** Rotate/mirror a decoded round and shift colours. */
export function symRound(P: CoverPuzzle, s: number, shift: number, paletteSize = PALETTE_SIZE): CoverPuzzle {
  const n = P.n;
  const cell = (c: number): number => {
    const [x, y] = symXY(c % n, (c / n) | 0, n, s);
    return y * n + x;
  };
  const abs = (cells: readonly Cell[], pos: { x: number; y: number }): Cell[] =>
    cells.map(([u, v]) => symXY(pos.x + u, pos.y + v, n, s));
  const bodies = P.bodies.map((b) => {
    const sh = symShape(b.cells, s);
    const o: PuzzleBody = {
      cells: sh.cells,
      w: sh.w,
      h: sh.h,
      isPart: b.isPart,
      hasFace: b.hasFace,
      canCut: b.canCut,
      color: (b.color + shift) % paletteSize,
      plan: { type: "decoy" },
    };
    const pl = b.plan;
    if (pl.type === "decoy") o.plan = { type: "decoy" };
    else if (pl.type === "whole" || pl.type === "parts") {
      const nc = normCells(abs(b.cells, pl.type === "whole" ? pl.pos : pl.keep["0"]!));
      const pos = { x: nc.x0, y: nc.y0 };
      o.plan = pl.type === "whole" ? { type: "whole", pos } : { type: "parts", keep: { 0: pos } };
    } else {
      const j0 = +Object.keys(pl.keep)[0]!;
      const kept = partsFor(b.cells, pl.seam.axis, pl.seam.k)[j0]!;
      const nc = normCells(abs(kept.cells, pl.keep[String(j0)]!));
      const want = cellKey(nc.cells);
      for (const c of cutOptions(o.cells, o.w, o.h)) {
        const j = c.parts.findIndex((pt) => cellKey(pt.cells) === want);
        if (j >= 0) {
          o.plan = { type: "cut", seam: { axis: c.axis, k: c.k }, keep: { [j]: { x: nc.x0, y: nc.y0 } } };
          break;
        }
      }
    }
    if (b.isPart && b.src) {
      const ss = symShape(b.src.cells, s);
      const want = cellKey(o.cells);
      for (const c of cutOptions(ss.cells, ss.w, ss.h)) {
        const j = c.parts.findIndex((pt) => cellKey(pt.cells) === want);
        if (j >= 0) {
          o.src = { cells: ss.cells, w: ss.w, h: ss.h, axis: c.axis, k: c.k, idx: j };
          break;
        }
      }
    }
    return o;
  });
  if (bodies.some((b) => !b.plan || (b.isPart && !b.src))) return P;
  return {
    n,
    outside: P.outside.map(cell).sort((a, b) => a - b),
    defects: P.defects.map(cell),
    kinds: P.kinds.slice(),
    cuts: P.cuts,
    K: P.K,
    bodies,
  };
}

/**
 * 1-based rescue round. The first `lines.length` rounds are the authored
 * sequence (with the opening permutation); later rounds loop from the fifth
 * with a square symmetry and colour shift.
 */
export function rescuePuzzle(
  lines: readonly string[],
  T: number,
  options: { secondTile?: { n: number }; paletteSize?: number } = {},
): RescuePuzzle {
  const N = lines.length;
  const paletteSize = options.paletteSize ?? PALETTE_SIZE;
  if (T <= N) {
    const source = options.secondTile?.n === 6 ? T : (BIN_OPENING[T - 1] ?? T);
    return Object.assign(decodeRound(lines[Math.max(1, source) - 1]!), { T });
  }
  const i = T - 1 - N;
  const loop = N - 4;
  const base = 5 + (i % loop);
  const cycle = (i / loop) | 0;
  return Object.assign(
    symRound(decodeRound(lines[base - 1]!), 1 + (cycle % 7), 7 * (cycle + 1), paletteSize),
    { T },
  );
}

/** Pull `BIN_ROUNDS_RAW` out of the browser game's `bin.js` source. */
export function extractBinRoundsRaw(binJsSource: string): string {
  const m = binJsSource.match(/const BIN_ROUNDS_RAW = `([\s\S]*?)`;/);
  if (!m) throw new Error("BIN_ROUNDS_RAW not found");
  return m[1]!;
}
