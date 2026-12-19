import {
  TIERS,
  buildPuzzle,
  countSolutions,
  cutOptions,
  decodeRound,
  encodeRound,
  encodeShape,
  gameFromPuzzle,
  gameFromRound,
  generatePuzzle,
  levelSpec,
  nextHint,
  normCells,
  partsFor,
  puzzleForLevel,
  rngFrom,
  shapeFrom,
  solveTiling,
  solverUnit,
  splitBySeam,
  verifyPlan,
  withCuts,
} from "block-puzzle-torture";
import type {
  BasePiece,
  BodyPlan,
  BuiltPuzzle,
  Cell,
  CoverPuzzle,
  Cuttable,
  GeneratedPuzzle,
  HintPiece,
  PuzzleBody,
  Seam,
} from "block-puzzle-torture";
import { renderAscii } from "./ascii.ts";
import { err, ok, type ToolResponse } from "./result.ts";

export const SAMPLE_BIN_LINE =
  "6.45b.8cjwy.nsnhn.0.7|231p.6.7.w03|32v.6.1.w00|23t.6.5.w41|137.6.0.w53|2317.6.3.w12|321j.6.6.d|14f.6.8.w30|332m.6.4.d|227.6.a.w34|22b.6.b.d";

const MAX_LEVEL = 10_000;
const MAX_NODES = 300_000;
const BUILD_CUTS_XOR = 0x2c1b3c6d;

export type CellPair = [number, number];

export type GenerateLevelArgs = {
  level?: number;
  tier?: number;
  seed?: number;
  cuts?: number;
  ascii?: boolean;
};

export type SolvePieceArgs = {
  cells: CellPair[];
  w?: number;
  h?: number;
  cuttable?: boolean | "part";
};

export type SolvePuzzleArgs = {
  level?: number;
  binLine?: string;
  n?: number;
  pieces?: SolvePieceArgs[];
  blockedCells?: CellPair[];
  cutsLeft?: number;
  nodeLimit?: number;
  countLimit?: number;
  ascii?: boolean;
};

export type HintPieceArgs = {
  id: number;
  block?: number;
  cells: CellPair[];
  w?: number;
  h?: number;
  pos?: { x: number; y: number } | null;
  canCut?: boolean;
  isPart?: boolean;
  discarded?: boolean;
  cut?: { axis: "v" | "h"; k: number; idx?: number };
  plan?: BodyPlan;
};

export type GetHintArgs = {
  level?: number;
  binLine?: string;
  n?: number;
  pieces?: HintPieceArgs[];
  cutsLeft?: number;
  preferredId?: number;
  nodeLimit?: number;
  cutsTotal?: number;
};

export type CutPieceArgs = {
  cells: CellPair[];
  w?: number;
  h?: number;
  seam?: { axis: "v" | "h"; k: number };
};

export type BinLevelCodecArgs = {
  action: "encode" | "decode" | "encode_shape" | "decode_shape";
  line?: string;
  puzzle?: CoverPuzzle;
  cells?: CellPair[];
  w?: number;
  h?: number;
  code?: string;
  verify?: boolean;
  countLimit?: number;
};

export type InspectLevelArgs = {
  level?: number;
  binLine?: string;
  ascii?: boolean;
};

function asCells(cells: readonly CellPair[]): Cell[] {
  return cells.map(([x, y]) => [x, y] as Cell);
}

function sizeOf(cells: readonly Cell[], w?: number, h?: number): { cells: Cell[]; w: number; h: number } {
  if (w != null && h != null) return { cells: cells.map((c) => [c[0], c[1]] as Cell), w, h };
  const n = normCells(cells);
  return { cells: n.cells, w: n.w, h: n.h };
}

function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
  if (value == null || !Number.isFinite(value)) return fallback;
  const n = Math.trunc(value);
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function stripPart(part: {
  cells: Cell[];
  w: number;
  h: number;
  x0: number;
  y0: number;
  side: number;
}) {
  return {
    cells: part.cells,
    w: part.w,
    h: part.h,
    x0: part.x0,
    y0: part.y0,
    side: part.side,
    area: part.cells.length,
  };
}

function pieceSummary(q: {
  cells: Cell[];
  w: number;
  h: number;
  sol?: { x: number; y: number } | null;
  mod?: BasePiece["mod"];
  sols?: Array<{ x: number; y: number } | null>;
}, index: number) {
  const sol = q.sol !== undefined ? q.sol : q.sols ? q.sols[0] ?? null : null;
  const decoy = !sol && !q.mod;
  return {
    index,
    cells: q.cells,
    w: q.w,
    h: q.h,
    area: q.cells.length,
    sol,
    decoy,
    needsCut: Boolean(q.mod),
    mod: q.mod ?? null,
  };
}

function intendedPlacements(puz: BuiltPuzzle | GeneratedPuzzle) {
  const out: Array<{ cells: Cell[]; x: number; y: number }> = [];
  if ("cuts" in puz) {
    for (const q of puz.pieces) {
      if (q.sol) out.push({ cells: q.cells, x: q.sol.x, y: q.sol.y });
    }
  } else {
    for (const q of puz.pieces) {
      const sol = q.sols[0];
      if (sol) out.push({ cells: q.cells, x: sol.x, y: sol.y });
    }
  }
  return out;
}

function toBase(puz: GeneratedPuzzle) {
  return {
    n: puz.n,
    pieces: puz.pieces.map((q) => ({
      cells: q.cells,
      w: q.w,
      h: q.h,
      sol: q.sols[0] || null,
    })),
  };
}

function gameSnapshot(game: ReturnType<typeof gameFromPuzzle>) {
  return {
    n: game.n,
    cutsLeft: game.cutsLeft,
    cutsTotal: game.cutsTotal,
    discarded: game.discarded,
    dead: game.dead,
    filled: game.filled(),
    cellCount: game.cellCount(),
    isFull: game.isFull(),
    rescueScore: game.rescueScore(),
    pieces: game.live().map((p) => ({
      id: p.id,
      block: p.block,
      cells: p.cells,
      w: p.w,
      h: p.h,
      pos: p.pos,
      canCut: p.canCut,
      isPart: p.isPart,
      discarded: p.discarded,
      cut: p.cut ?? null,
      plan: p.plan ?? null,
    })),
  };
}

function planPlacements(p: CoverPuzzle) {
  const placements: Array<Record<string, unknown>> = [];
  p.bodies.forEach((b, bodyIndex) => {
    const plan = b.plan;
    if (plan.type === "decoy") return;
    if (plan.type === "whole") {
      placements.push({ bodyIndex, type: "whole", pos: plan.pos, cells: b.cells, w: b.w, h: b.h });
      return;
    }
    if (plan.type === "parts") {
      placements.push({
        bodyIndex,
        type: "parts",
        pos: plan.keep["0"] ?? null,
        cells: b.cells,
        w: b.w,
        h: b.h,
      });
      return;
    }
    const idx = Object.keys(plan.keep)[0] ?? "0";
    placements.push({
      bodyIndex,
      type: "cut",
      seam: plan.seam,
      partIndex: Number(idx),
      pos: plan.keep[idx] ?? null,
      cells: b.cells,
      w: b.w,
      h: b.h,
    });
  });
  return placements;
}

function serializeCover(p: CoverPuzzle) {
  return {
    n: p.n,
    outside: p.outside,
    defects: p.defects,
    kinds: p.kinds,
    cuts: p.cuts,
    K: p.K,
    bodies: p.bodies.map((b: PuzzleBody) => ({
      cells: b.cells,
      w: b.w,
      h: b.h,
      isPart: b.isPart,
      hasFace: b.hasFace,
      canCut: b.canCut,
      color: b.color,
      plan: b.plan,
      src: b.src ?? null,
    })),
  };
}

function coverAscii(p: CoverPuzzle): string {
  const placements: Array<{ cells: Cell[]; x: number; y: number }> = [];
  for (const b of p.bodies) {
    const plan = b.plan;
    if (plan.type === "whole") placements.push({ cells: b.cells, x: plan.pos.x, y: plan.pos.y });
    else if (plan.type === "parts" && plan.keep["0"]) {
      placements.push({ cells: b.cells, x: plan.keep["0"].x, y: plan.keep["0"].y });
    } else if (plan.type === "cut") {
      const idx = Object.keys(plan.keep)[0];
      const pos = idx ? plan.keep[idx] : undefined;
      if (!pos) continue;
      const option = cutOptions(b.cells, b.w, b.h).find((o) => o.axis === plan.seam.axis && o.k === plan.seam.k);
      const part = option?.parts[Number(idx)];
      if (part) placements.push({ cells: part.cells, x: pos.x, y: pos.y });
    }
  }
  return renderAscii(p.n, placements, [...p.defects, ...p.outside]);
}

function solveUnitsFromBuilt(puz: BuiltPuzzle) {
  const real = puz.pieces
    .map((q, index) => ({ q, index }))
    .filter(({ q }) => q.sol || q.mod);
  const units = real.map(({ q }) => solverUnit(q.cells, q.w, q.h, q.mod ? true : false));
  return { real, units };
}

function solveUnitsFromGenerated(puz: GeneratedPuzzle) {
  const real = puz.pieces
    .map((q, index) => ({ q, index }))
    .filter(({ q }) => q.sols[0]);
  const units = real.map(({ q }) => solverUnit(q.cells, q.w, q.h, false));
  return { real, units };
}

/**
 * Generate a deterministic solvable level.
 *
 * Wraps `puzzleForLevel` / `levelSpec` when `level` is set, otherwise
 * `generatePuzzle({ tier, seed })` and optionally `withCuts` (same seed mix as `buildPuzzle`).
 */
export function generateLevel(args: GenerateLevelArgs): ToolResponse {
  const ascii = Boolean(args.ascii);
  if (args.level != null) {
    const L = Math.trunc(args.level);
    if (!Number.isFinite(L) || L < 1 || L > MAX_LEVEL) {
      return err(`level must be an integer from 1 to ${MAX_LEVEL}`);
    }
    const spec = levelSpec(L);
    const puz = puzzleForLevel(L);
    const pieces = puz.pieces.map((q, i) => pieceSummary(q, i));
    const placed = intendedPlacements(puz);
    return ok({
      source: "level",
      spec,
      n: puz.n,
      cuts: puz.cuts,
      pieceCount: puz.pieces.length,
      intendedCount: pieces.filter((p) => !p.decoy).length,
      decoyCount: pieces.filter((p) => p.decoy).length,
      pieces,
      ascii: ascii ? renderAscii(puz.n, placed) : null,
    });
  }
  if (args.tier == null || args.seed == null) {
    return err("provide level (>= 1) or both tier (0-5) and seed");
  }
  const tier = Math.trunc(args.tier);
  const seed = Math.trunc(args.seed);
  if (tier < 0 || tier >= TIERS.length) {
    return err(`tier must be an integer from 0 to ${TIERS.length - 1}`);
  }
  const generated = generatePuzzle({ tier, seed });
  const need = args.cuts != null ? Math.trunc(args.cuts) : 0;
  if (need < 0) return err("cuts must be >= 0");
  let puz: BuiltPuzzle | GeneratedPuzzle = generated;
  let cuts = 0;
  if (need > 0) {
    const r = rngFrom(seed ^ BUILD_CUTS_XOR);
    const built = withCuts(toBase(generated), need, r);
    puz = built ?? { n: generated.n, pieces: toBase(generated).pieces, cuts: need };
    cuts = "cuts" in puz ? puz.cuts : need;
  }
  const pieces = puz.pieces.map((q, i) => pieceSummary(q, i));
  const placed = intendedPlacements(puz);
  const tierSpec = TIERS[tier]!;
  return ok({
    source: "seed",
    spec: { tier, seed, cuts, n: puz.n, k: tierSpec.k, left: tierSpec.left },
    n: puz.n,
    cuts,
    pieceCount: puz.pieces.length,
    intendedCount: pieces.filter((p) => !p.decoy).length,
    decoyCount: pieces.filter((p) => p.decoy).length,
    pieces,
    ascii: ascii ? renderAscii(puz.n, placed) : null,
  });
}

/**
 * Exact-cover solve. Wraps `solveTiling` + `solverUnit` for classic boards,
 * and `countSolutions` + `verifyPlan` for compact bin-rescue lines.
 */
export function solvePuzzle(args: SolvePuzzleArgs): ToolResponse {
  const ascii = Boolean(args.ascii);
  const nodeLimit = clampInt(args.nodeLimit, MAX_NODES, 1, MAX_NODES);
  const countLimit = clampInt(args.countLimit, 2, 1, 16);

  if (args.binLine) {
    let puzzle: CoverPuzzle;
    try {
      puzzle = decodeRound(args.binLine);
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e));
    }
    let planValid = true;
    let planError: string | null = null;
    try {
      verifyPlan(puzzle);
    } catch (e) {
      planValid = false;
      planError = e instanceof Error ? e.message : String(e);
    }
    const solutionCount = countSolutions(puzzle, countLimit);
    const solution = planPlacements(puzzle);
    return ok({
      source: "binLine",
      n: puzzle.n,
      cuts: puzzle.cuts,
      K: puzzle.K,
      solvable: solutionCount > 0,
      solutionCount,
      countLimit,
      planValid,
      planError,
      solution,
      aborted: false,
      nodes: null,
      ascii: ascii ? coverAscii(puzzle) : null,
    });
  }

  if (args.level != null) {
    const L = Math.trunc(args.level);
    if (!Number.isFinite(L) || L < 1 || L > MAX_LEVEL) {
      return err(`level must be an integer from 1 to ${MAX_LEVEL}`);
    }
    const spec = levelSpec(L);
    const puz = buildPuzzle(spec);
    const { real, units } = solveUnitsFromBuilt(puz);
    const result = solveTiling(puz.n, null, units, puz.cuts, nodeLimit);
    const solution = result.sol?.map((p) => {
      const piece = real[p.ui]!.q;
      return {
        pieceIndex: real[p.ui]!.index,
        ui: p.ui,
        x: p.x,
        y: p.y,
        cut: p.cut ?? null,
        part: p.part ?? null,
        cells: piece.cells,
        w: piece.w,
        h: piece.h,
      };
    }) ?? null;
    const placements = solution?.filter((s) => s.cut == null || s.part === 0).map((s) => ({
      cells: s.cells,
      x: s.x,
      y: s.y,
    })) ?? [];
    // When cuts split a piece, include every placed fragment using solver offsets.
    const asciiPlacements = result.sol
      ? result.sol.map((p) => {
        const piece = real[p.ui]!.q;
        if (p.cut == null) return { cells: piece.cells, x: p.x, y: p.y };
        const opts = cutOptions(piece.cells, piece.w, piece.h);
        const part = opts[p.cut]?.parts[p.part ?? 0];
        return { cells: part?.cells ?? piece.cells, x: p.x, y: p.y };
      })
      : [];
    return ok({
      source: "level",
      spec,
      n: puz.n,
      cutsLeft: puz.cuts,
      solvable: result.ok,
      solutionCount: result.ok ? 1 : 0,
      countNote: "classic solveTiling returns one solution; use binLine for bounded countSolutions",
      solution,
      aborted: result.aborted,
      nodes: result.nodes,
      ascii: ascii ? renderAscii(puz.n, asciiPlacements.length ? asciiPlacements : placements) : null,
    });
  }

  if (args.n == null || !args.pieces?.length) {
    return err("provide level, binLine, or n + pieces");
  }
  const n = Math.trunc(args.n);
  if (n < 1 || n > 16) return err("n must be an integer from 1 to 16");
  const cutsLeft = clampInt(args.cutsLeft, 0, 0, 8);
  const units = args.pieces.map((p) => {
    const sized = sizeOf(asCells(p.cells), p.w, p.h);
    const cuttable: Cuttable = p.cuttable === "part" ? "part" : Boolean(p.cuttable);
    return solverUnit(sized.cells, sized.w, sized.h, cuttable);
  });
  const occ = new Uint8Array(n * n);
  for (const [x, y] of args.blockedCells ?? []) {
    if (x >= 0 && y >= 0 && x < n && y < n) occ[y * n + x] = 1;
  }
  const result = solveTiling(n, occ, units, cutsLeft, nodeLimit);
  const solution = result.sol?.map((p) => {
    const piece = args.pieces![p.ui]!;
    const sized = sizeOf(asCells(piece.cells), piece.w, piece.h);
    return {
      pieceIndex: p.ui,
      ui: p.ui,
      x: p.x,
      y: p.y,
      cut: p.cut ?? null,
      part: p.part ?? null,
      cells: sized.cells,
      w: sized.w,
      h: sized.h,
    };
  }) ?? null;
  const asciiPlacements = result.sol
    ? result.sol.map((p) => {
      const piece = args.pieces![p.ui]!;
      const sized = sizeOf(asCells(piece.cells), piece.w, piece.h);
      if (p.cut == null) return { cells: sized.cells, x: p.x, y: p.y };
      const opts = cutOptions(sized.cells, sized.w, sized.h);
      const part = opts[p.cut]?.parts[p.part ?? 0];
      return { cells: part?.cells ?? sized.cells, x: p.x, y: p.y };
    })
    : [];
  const dead = [...occ.keys()].filter((j) => occ[j]);
  return ok({
    source: "board",
    n,
    cutsLeft,
    solvable: result.ok,
    solutionCount: result.ok ? 1 : 0,
    countNote: "classic solveTiling returns one solution; use binLine for bounded countSolutions",
    solution,
    aborted: result.aborted,
    nodes: result.nodes,
    ascii: ascii ? renderAscii(n, asciiPlacements, dead) : null,
  });
}

/**
 * Next-step hint: place, cut, remove, stuck, or unknown.
 * Wraps `Game.hint` (via `gameFromPuzzle` / `gameFromRound`) or `nextHint`.
 */
export function getHint(args: GetHintArgs): ToolResponse {
  const preferredId = args.preferredId;
  const limit = args.nodeLimit != null ? clampInt(args.nodeLimit, 90_000, 1, MAX_NODES) : undefined;

  if (args.level != null) {
    const L = Math.trunc(args.level);
    if (!Number.isFinite(L) || L < 1 || L > MAX_LEVEL) {
      return err(`level must be an integer from 1 to ${MAX_LEVEL}`);
    }
    const game = gameFromPuzzle(puzzleForLevel(L));
    const hint = game.hint(preferredId);
    return ok({
      source: "level",
      n: game.n,
      cutsLeft: game.cutsLeft,
      hint,
    });
  }

  if (args.binLine) {
    let puzzle: CoverPuzzle;
    try {
      puzzle = decodeRound(args.binLine);
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e));
    }
    const game = gameFromRound(puzzle);
    const hint = game.hint(preferredId);
    return ok({
      source: "binLine",
      n: game.n,
      cutsLeft: game.cutsLeft,
      hint,
    });
  }

  if (args.n == null || !args.pieces?.length) {
    return err("provide level, binLine, or n + pieces");
  }
  const n = Math.trunc(args.n);
  if (n < 1 || n > 16) return err("n must be an integer from 1 to 16");
  const cutsLeft = clampInt(args.cutsLeft, 0, 0, 8);
  const pieces: HintPiece[] = args.pieces.map((p) => {
    const sized = sizeOf(asCells(p.cells), p.w, p.h);
    return {
      id: p.id,
      block: p.block ?? p.id,
      cells: sized.cells,
      w: sized.w,
      h: sized.h,
      pos: p.pos ?? null,
      canCut: p.canCut ?? true,
      isPart: p.isPart ?? false,
      discarded: p.discarded,
      cut: p.cut,
      plan: p.plan,
    };
  });
  const hint = nextHint(n, pieces, cutsLeft, {
    preferredId,
    cutsTotal: args.cutsTotal,
    limit,
  });
  return ok({
    source: "board",
    n,
    cutsLeft,
    hint,
  });
}

/**
 * Simulate a one-seam guillotine cut. Wraps `cutOptions`, `partsFor`, and `splitBySeam`.
 * `axis === "v"` cuts between columns `k-1` and `k`; `"h"` between rows.
 */
export function cutPiece(args: CutPieceArgs): ToolResponse {
  if (!args.cells?.length) return err("cells is required");
  const sized = sizeOf(asCells(args.cells), args.w, args.h);
  const options = cutOptions(sized.cells, sized.w, sized.h).map((o) => ({
    axis: o.axis,
    k: o.k,
    parts: o.parts.map(stripPart),
  }));
  if (!args.seam) {
    return ok({
      w: sized.w,
      h: sized.h,
      area: sized.cells.length,
      cells: sized.cells,
      optionCount: options.length,
      options,
    });
  }
  const axis = args.seam.axis;
  const k = Math.trunc(args.seam.k);
  if (axis !== "v" && axis !== "h") return err('seam.axis must be "v" or "h"');
  const parts = partsFor(sized.cells, axis, k).map(stripPart);
  const components = splitBySeam(sized.cells, axis, k).map((c) => ({
    side: c.side,
    cells: c.cells,
    area: c.cells.length,
  }));
  const listed = options.find((o) => o.axis === axis && o.k === k) ?? null;
  const valid = parts.length >= 2;
  return ok({
    w: sized.w,
    h: sized.h,
    area: sized.cells.length,
    cells: sized.cells,
    seam: { axis, k },
    valid,
    note: valid
      ? "Game.cut requires the piece off the board and spends one cut; fragments keep the same block id"
      : "need at least two 4-connected fragments (Game.cut returns null)",
    parts,
    components,
    listedInCutOptions: Boolean(listed),
    optionCount: options.length,
    options,
  });
}

/**
 * Encode or decode compact bin-rescue strings (`BIN_ROUNDS_RAW` lines)
 * and `wh` + base-36 shape codes. Wraps `encodeRound` / `decodeRound` /
 * `encodeShape` / `shapeFrom`.
 */
export function binLevelCodec(args: BinLevelCodecArgs): ToolResponse {
  const action = args.action;
  if (action === "decode") {
    if (!args.line) return err("line is required for decode");
    let puzzle: CoverPuzzle;
    try {
      puzzle = decodeRound(args.line);
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e));
    }
    const verify = args.verify !== false;
    let planValid: boolean | null = null;
    let planError: string | null = null;
    let solutionCount: number | null = null;
    if (verify) {
      try {
        verifyPlan(puzzle);
        planValid = true;
      } catch (e) {
        planValid = false;
        planError = e instanceof Error ? e.message : String(e);
      }
      const countLimit = clampInt(args.countLimit, 2, 1, 16);
      solutionCount = countSolutions(puzzle, countLimit);
    }
    const roundTripped = encodeRound(puzzle);
    return ok({
      action,
      puzzle: serializeCover(puzzle),
      line: args.line,
      encoded: roundTripped,
      roundTrip: roundTripped === args.line,
      planValid,
      planError,
      solutionCount,
    });
  }
  if (action === "encode") {
    if (!args.puzzle) return err("puzzle is required for encode");
    let line: string;
    try {
      line = encodeRound(args.puzzle);
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e));
    }
    return ok({ action, line, n: args.puzzle.n, bodyCount: args.puzzle.bodies.length });
  }
  if (action === "encode_shape") {
    if (!args.cells?.length) return err("cells is required for encode_shape");
    const sized = sizeOf(asCells(args.cells), args.w, args.h);
    const code = encodeShape(sized.cells, sized.w, sized.h);
    return ok({ action, code, w: sized.w, h: sized.h, cells: sized.cells });
  }
  if (action === "decode_shape") {
    if (!args.code) return err("code is required for decode_shape");
    try {
      const sh = shapeFrom(args.code);
      return ok({ action, code: args.code, cells: sh.cells, w: sh.w, h: sh.h });
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e));
    }
  }
  return err('action must be "encode", "decode", "encode_shape", or "decode_shape"');
}

/**
 * Inspect a classic level or a compact bin-rescue line: spec, stats,
 * headless game snapshot, and a hint. Wraps `levelSpec`, `puzzleForLevel`,
 * `gameFromPuzzle`, `decodeRound`, and `gameFromRound`.
 */
export function inspectLevel(args: InspectLevelArgs): ToolResponse {
  const ascii = Boolean(args.ascii);
  if (args.level != null) {
    const L = Math.trunc(args.level);
    if (!Number.isFinite(L) || L < 1 || L > MAX_LEVEL) {
      return err(`level must be an integer from 1 to ${MAX_LEVEL}`);
    }
    const spec = levelSpec(L);
    const puz = puzzleForLevel(L);
    const game = gameFromPuzzle(puz);
    const pieces = puz.pieces.map((q, i) => pieceSummary(q, i));
    const hint = game.hint();
    const placed = intendedPlacements(puz);
    return ok({
      source: "level",
      spec,
      tiers: TIERS,
      n: puz.n,
      cuts: puz.cuts,
      pieceCount: puz.pieces.length,
      intendedCount: pieces.filter((p) => !p.decoy).length,
      decoyCount: pieces.filter((p) => p.decoy).length,
      pieces,
      game: gameSnapshot(game),
      hint,
      ascii: ascii ? renderAscii(puz.n, placed) : null,
    });
  }
  if (args.binLine) {
    let puzzle: CoverPuzzle;
    try {
      puzzle = decodeRound(args.binLine);
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e));
    }
    let planValid = true;
    let planError: string | null = null;
    try {
      verifyPlan(puzzle);
    } catch (e) {
      planValid = false;
      planError = e instanceof Error ? e.message : String(e);
    }
    const game = gameFromRound(puzzle);
    return ok({
      source: "binLine",
      n: puzzle.n,
      cuts: puzzle.cuts,
      K: puzzle.K,
      outside: puzzle.outside,
      defects: puzzle.defects,
      kinds: puzzle.kinds,
      bodyCount: puzzle.bodies.length,
      decoyCount: puzzle.bodies.filter((b) => b.plan.type === "decoy").length,
      planValid,
      planError,
      game: gameSnapshot(game),
      hint: game.hint(),
      ascii: ascii ? coverAscii(puzzle) : null,
    });
  }
  return err("provide level or binLine");
}

export const TOOL_HANDLERS = {
  generate_level: generateLevel,
  solve_puzzle: solvePuzzle,
  get_hint: getHint,
  cut_piece: cutPiece,
  bin_level_codec: binLevelCodec,
  inspect_level: inspectLevel,
} as const;

export type ToolName = keyof typeof TOOL_HANDLERS;
