import { DIRS4, normCells, partition, randomPoly, shapeKey } from "./geometry.ts";
import { clamp, hash32, rngFrom, shuffled } from "./rng.ts";
import { PUZZLES } from "./puzzles-data.ts";
import { solveTiling, solverUnit } from "./solver.ts";
import type {
  Axis,
  BasePiece,
  BasePuzzle,
  BuiltPuzzle,
  Cell,
  CellPos,
  GeneratedPiece,
  GeneratedPuzzle,
  LevelSpec,
  Rng,
  Seam,
  TierSpec,
} from "./types.ts";

export { clamp, hash32, rngFrom, shuffled } from "./rng.ts";

/** Board size, region count, and decoy count per difficulty band. */
export const TIERS: readonly TierSpec[] = [
  { n: 4, k: 3, left: 2 },
  { n: 4, k: 4, left: 2 },
  { n: 5, k: 4, left: 2 },
  { n: 5, k: 5, left: 3 },
  { n: 6, k: 6, left: 3 },
  { n: 7, k: 7, left: 4 },
];

/** First 18 levels walk this tier ramp. */
export const RAMP: readonly number[] = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5];

/** Post-ramp tier weights. */
export const POST_W: readonly number[] = [0.05, 0.07, 0.16, 0.2, 0.24, 0.28];

/** Per-tier shuffle of the eight authored sets. */
export const SET_ORDER: readonly (readonly number[])[] = TIERS.map((_, t) =>
  shuffled([0, 1, 2, 3, 4, 5, 6, 7], rngFrom(hash32(t * 101 + 7)))
);

/** Maximum bounding box of a generated / cut-modified piece. */
export const MAX_EXTENT = 5;

/** Decode an authored form-string (`111/001/001`) under transform `t` (bits: swap, flip-x, flip-y). */
export function decodeForm(form: string, t: number): Cell[] {
  const cells: Cell[] = [];
  form.split("/").forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (c === "1") {
        cells.push([
          (t & 1 ? y : x) * (t & 2 ? -1 : 1),
          (t & 1 ? x : y) * (t & 4 ? -1 : 1),
        ]);
      }
    });
  });
  const mx = Math.min(...cells.map((p) => p[0]));
  const my = Math.min(...cells.map((p) => p[1]));
  return cells.map(([x, y]) => [x - mx, y - my]);
}

/** Tier index for 1-based level `L`. */
export function tierOf(L: number): number {
  if (L <= RAMP.length) return RAMP[L - 1]!;
  const r = rngFrom(hash32(L * 7919 + 13))();
  let acc = 0;
  for (let i = 0; i < POST_W.length; i++) {
    acc += POST_W[i]!;
    if (r < acc) return i;
  }
  return 5;
}

/** Irreversible cut budget for a level. */
export function cutsFor(L: number, tier: number): number {
  if (L <= 1) return 0;
  return tier >= 4 ? 2 : 1;
}

/** Seeded spec for 1-based level `L`. */
export function levelSpec(L: number): LevelSpec {
  const tier = tierOf(L);
  let idx = 0;
  if (L <= RAMP.length) idx = RAMP.slice(0, L - 1).filter((x) => x === tier).length;
  else {
    idx = 3;
    for (let l = RAMP.length + 1; l < L; l++) if (tierOf(l) === tier) idx++;
  }
  const seed = hash32(L * 977 + 3);
  const cuts = cutsFor(L, tier);
  if (idx < 8) {
    return { L, tier, cuts, src: "data", set: SET_ORDER[tier]![idx], t: rngFrom(seed)() * 8 | 0, seed };
  }
  return { L, tier, cuts, src: "gen", seed };
}

/** Build a puzzle from an authored set, applying transform `t`. */
export function dataPuzzle(spec: { tier: number; set: number; t: number }): GeneratedPuzzle {
  const st = PUZZLES[spec.tier]!;
  const set = st.sets[spec.set]!;
  const t = spec.t;
  const pieces = set.map((form, fi) => {
    const cells = decodeForm(form, t);
    const w = Math.max(...cells.map((c) => c[0])) + 1;
    const h = Math.max(...cells.map((c) => c[1])) + 1;
    const sols = st.answers[spec.set]!.map((layout) => {
      const p = layout[fi];
      if (!p) return null;
      const [x, y] = t & 1 ? [p[1], p[0]] : p;
      return { x: t & 2 ? st.n - x - w : x, y: t & 4 ? st.n - y - h : y };
    });
    return { cells, w, h, sols } satisfies GeneratedPiece;
  });
  return { n: st.n, pieces };
}

/**
 * Seeded random tiling: partition the board, drop near-duplicate shapes,
 * then grow decoy polyominoes. Falls back to an authored set if growth fails.
 */
export function generatePuzzle(spec: { tier: number; seed: number }): GeneratedPuzzle {
  const { n, k, left } = TIERS[spec.tier]!;
  const r = rngFrom(spec.seed);
  const maxSize = Math.min(9, Math.ceil(n * n / k * 1.55));
  const minSize = 3;
  for (let attempt = 0; attempt < 600; attempt++) {
    const regions = partition(n, k, r);
    if (!regions) continue;
    const shapes = regions.map(normCells);
    if (shapes.some((s) => s.cells.length < minSize || s.cells.length > maxSize || s.w > 5 || s.h > 5)) {
      continue;
    }
    const keys = shapes.map((s) => shapeKey(s.cells));
    if (new Set(keys).size < shapes.length - 1) continue;
    const decoys = [];
    for (let i = 0; i < left; i++) {
      const base = shapes[r() * shapes.length | 0]!.cells.length;
      const size = clamp(base + (r() < 0.5 ? 0 : r() < 0.5 ? -1 : 1), minSize, maxSize);
      decoys.push(randomPoly(size, r));
    }
    const pieces: GeneratedPiece[] = [
      ...shapes.map((s): GeneratedPiece => ({ cells: s.cells, w: s.w, h: s.h, sols: [{ x: s.x0, y: s.y0 }] })),
      ...decoys.map((d): GeneratedPiece => ({ cells: d.cells, w: d.w, h: d.h, sols: [null] })),
    ];
    return { n, pieces };
  }
  return dataPuzzle({ tier: spec.tier, set: spec.seed % 8, t: spec.seed % 8 });
}

function copyPieces(pieces: readonly BasePiece[]): BasePiece[] {
  return pieces.map((q) => ({ ...q }));
}

/** Grow a protrusion off a solved piece so a later cut restores the original shape. */
export function protrude(pieces: readonly BasePiece[], r: Rng): BasePiece[] | null {
  const idx = shuffled(
    pieces.map((_, i) => i).filter((i) => pieces[i]!.sol && !pieces[i]!.mod && pieces[i]!.cells.length <= 7),
    r,
  );
  for (const i of idx) {
    const P = pieces[i]!;
    for (const dir of shuffled(["R", "L", "D", "U"] as const, r)) {
      let starts: Cell[];
      if (dir === "R") starts = P.cells.filter((c) => c[0] === P.w - 1).map(([x, y]) => [x + 1, y]);
      else if (dir === "L") starts = P.cells.filter((c) => c[0] === 0).map(([x, y]) => [x - 1, y]);
      else if (dir === "D") starts = P.cells.filter((c) => c[1] === P.h - 1).map(([x, y]) => [x, y + 1]);
      else starts = P.cells.filter((c) => c[1] === 0).map(([x, y]) => [x, y - 1]);
      const inHalf = ([x, y]: Cell): boolean =>
        dir === "R" ? x >= P.w : dir === "L" ? x < 0 : dir === "D" ? y >= P.h : y < 0;
      for (let tr = 0; tr < 4; tr++) {
        const sz = r() < 0.28 ? 1 : r() < 0.62 ? 2 : 3;
        const st = starts[(r() * starts.length) | 0]!;
        const X: Cell[] = [st];
        const xs = new Set([st + ""]);
        while (X.length < sz) {
          const cand: Cell[] = [];
          for (const [x, y] of X) {
            for (const [dx, dy] of DIRS4) {
              const c: Cell = [x + dx, y + dy];
              if (!inHalf(c) || xs.has(c + "")) continue;
              cand.push(c);
            }
          }
          if (!cand.length) break;
          const c = cand[(r() * cand.length) | 0]!;
          X.push(c);
          xs.add(c + "");
        }
        const nc = normCells(P.cells.concat(X));
        if (nc.w > MAX_EXTENT || nc.h > MAX_EXTENT) continue;
        const seam: Seam = dir === "R"
          ? { axis: "v", k: P.w - nc.x0 }
          : dir === "L"
          ? { axis: "v", k: -nc.x0 }
          : dir === "D"
          ? { axis: "h", k: P.h - nc.y0 }
          : { axis: "h", k: -nc.y0 };
        const out = pieces.slice();
        const keepSide = dir === "R" || dir === "D" ? 0 : 1;
        out[i] = {
          cells: nc.cells,
          w: nc.w,
          h: nc.h,
          sol: null,
          mod: { type: "extra", seam, keep: { [keepSide]: P.sol } },
        };
        return out;
      }
    }
  }
  return null;
}

/** Glue two adjacent solved pieces into one body that must be cut apart. */
export function mergePair(pieces: readonly BasePiece[], r: Rng): BasePiece[] | null {
  const idx = shuffled(pieces.map((_, i) => i).filter((i) => pieces[i]!.sol && !pieces[i]!.mod), r);
  for (let a = 0; a < idx.length; a++) {
    for (let b = a + 1; b < idx.length; b++) {
      const A = pieces[idx[a]!]!;
      const B = pieces[idx[b]!]!;
      if (A.cells.length + B.cells.length > 10) continue;
      const ca = A.cells.map(([x, y]) => [x + A.sol!.x, y + A.sol!.y] as Cell);
      const cb = B.cells.map(([x, y]) => [x + B.sol!.x, y + B.sol!.y] as Cell);
      const sa = new Set(ca.map((c) => c + ""));
      const sb = new Set(cb.map((c) => c + ""));
      let seam: { axis: Axis; k: number } | null = null;
      let first: BasePiece | null = null;
      let second: BasePiece | null = null;
      const mx = (cs: Cell[], f: (...n: number[]) => number): number => f(...cs.map((c) => c[0]));
      const my = (cs: Cell[], f: (...n: number[]) => number): number => f(...cs.map((c) => c[1]));
      for (const [P, Q, qs, pp, qq] of [[ca, cb, sb, A, B], [cb, ca, sa, B, A]] as const) {
        if (mx(P, Math.max) + 1 === mx(Q, Math.min)) {
          const k = mx(Q, Math.min);
          if (P.some(([x, y]) => x === k - 1 && qs.has(k + "," + y))) {
            seam = { axis: "v", k };
            first = pp;
            second = qq;
            break;
          }
        }
        if (my(P, Math.max) + 1 === my(Q, Math.min)) {
          const k = my(Q, Math.min);
          if (P.some(([x, y]) => y === k - 1 && qs.has(x + "," + k))) {
            seam = { axis: "h", k };
            first = pp;
            second = qq;
            break;
          }
        }
      }
      if (!seam) continue;
      const nc = normCells(ca.concat(cb));
      if (nc.w > MAX_EXTENT || nc.h > MAX_EXTENT) continue;
      const s2: Seam = { axis: seam.axis, k: seam.k - (seam.axis === "v" ? nc.x0 : nc.y0) };
      const out = pieces.filter((_, i) => i !== idx[a] && i !== idx[b]);
      out.push({
        cells: nc.cells,
        w: nc.w,
        h: nc.h,
        sol: null,
        mod: { type: "merge", seam: s2, keep: { 0: first!.sol, 1: second!.sol } },
      });
      return out;
    }
  }
  return null;
}

/**
 * Apply `need` extra/merge cuts so the intended seams rebuild the base tiling
 * and whole blocks alone cannot.
 */
export function withCuts(base: BasePuzzle, need: number, r: Rng): BuiltPuzzle | null {
  const n = base.n;
  for (let attempt = 0; attempt < 30; attempt++) {
    let pieces = copyPieces(base.pieces);
    let ok = true;
    for (let c = 0; c < need; c++) {
      const next = (r() < 0.3 && mergePair(pieces, r)) || protrude(pieces, r);
      if (!next) {
        ok = false;
        break;
      }
      pieces = next;
    }
    if (!ok) continue;
    const units0 = pieces.map((q) => solverUnit(q.cells, q.w, q.h, false));
    const r0 = solveTiling(n, null, units0, 0, 40000);
    if (r0.ok) continue;
    return { n, pieces, cuts: need };
  }
  return null;
}

function toBase(puz: GeneratedPuzzle): BasePuzzle {
  return {
    n: puz.n,
    pieces: puz.pieces.map((q) => ({ cells: q.cells, w: q.w, h: q.h, sol: q.sols[0] || null })),
  };
}

/** Build a playable puzzle from a level spec: authored or generated, then optional cuts. */
export function buildPuzzle(spec: LevelSpec): BuiltPuzzle {
  const base = toBase(spec.src === "data" ? dataPuzzle({ tier: spec.tier, set: spec.set!, t: spec.t! }) : generatePuzzle(spec));
  const need = spec.cuts || 0;
  if (!need) return { n: base.n, pieces: base.pieces, cuts: 0 };
  const r = rngFrom(spec.seed ^ 0x2c1b3c6d);
  let res = withCuts(base, need, r);
  for (let s = 1; !res && s < 8; s++) {
    res = withCuts(toBase(generatePuzzle({ tier: spec.tier, seed: hash32(spec.seed + s * 7919) })), need, r);
  }
  return res || { n: base.n, pieces: base.pieces, cuts: need };
}

/** Convenience: `buildPuzzle(levelSpec(L))`. */
export function puzzleForLevel(L: number): BuiltPuzzle {
  return buildPuzzle(levelSpec(L));
}

export type { CellPos };
