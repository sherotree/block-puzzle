/** Integer grid cell `[x, y]`. */
export type Cell = [number, number];

/** Straight guillotine seam: `'v'` between columns `k-1|k`, `'h'` between rows `k-1|k`. */
export type Axis = "v" | "h";

/** Board cell origin of a placed polyomino. */
export interface CellPos {
  x: number;
  y: number;
}

/** One straight cut across a block. */
export interface Seam {
  axis: Axis;
  k: number;
}

/** Seeded unit-interval PRNG. */
export type Rng = () => number;

/** Bounding box plus origin of a normalized polyomino. */
export interface NormShape {
  cells: Cell[];
  w: number;
  h: number;
  x0: number;
  y0: number;
}

/** Solver placement shape: row-major cells packed into `offs`, anchored at `(ax, ay)`. */
export interface Shape {
  offs: Int8Array;
  ax: number;
  ay: number;
  area: number;
}

/** One 4-connected fragment on one side of a seam. */
export interface SeamComponent {
  side: number;
  cells: Cell[];
}

/** Normalized fragment produced by `partsFor`. */
export interface CutPart {
  cells: Cell[];
  w: number;
  h: number;
  x0: number;
  y0: number;
  side: number;
  shape: Shape;
}

/** One candidate guillotine cut of a polyomino. */
export interface CutOption {
  axis: Axis;
  k: number;
  parts: CutPart[];
}

/** Whether a solver unit may be placed whole, cut, or only as a fragment. */
export type Cuttable = boolean | "part";

/** Exact-cover unit: a whole block (optionally cuttable) or an already-cut part. */
export interface SolverUnit {
  kind: "whole" | "part";
  shape: Shape;
  cuts: CutOption[] | null;
  minPart: number;
}

/** One placed fragment in an exact-cover solution. */
export interface Placement {
  ui: number;
  x: number;
  y: number;
  cut?: number;
  part?: number;
}

/** Result of `solveTiling`. */
export interface SolveResult {
  ok: boolean;
  sol: Placement[] | null;
  aborted: boolean;
  nodes: number;
}

/** Difficulty band for a generated level. */
export interface TierSpec {
  n: number;
  k: number;
  left: number;
}

/** Level generation recipe. */
export interface LevelSpec {
  L: number;
  tier: number;
  cuts: number;
  src: "data" | "gen";
  set?: number;
  t?: number;
  seed: number;
}

/** One authored puzzle bank entry (sets of form-strings plus answers). */
export interface PuzzleBankEntry {
  n: number;
  sets: string[][];
  answers: Array<Array<Array<[number, number] | null | undefined>>>;
}

/** A generated or authored tiling before cuts are applied. */
export interface GeneratedPuzzle {
  n: number;
  pieces: GeneratedPiece[];
}

/** Piece in a generated tiling. `sols[0]` is the intended placement; `null` marks a decoy. */
export interface GeneratedPiece {
  cells: Cell[];
  w: number;
  h: number;
  sols: Array<CellPos | null>;
}

/** Base tiling used by `withCuts` / `mergePair`. */
export interface BasePuzzle {
  n: number;
  pieces: BasePiece[];
}

/** Piece on a base tiling, with an optional intended cut. */
export interface BasePiece {
  cells: Cell[];
  w: number;
  h: number;
  sol: CellPos | null;
  mod?: CutMod | null;
}

/** Generator annotation: extra cells (`extra`) or two merged bodies (`merge`). */
export interface CutMod {
  type: "extra" | "merge";
  seam: Seam;
  keep: Record<string, CellPos | null>;
}

/** Puzzle ready to play: pieces plus irreversible cut budget. */
export interface BuiltPuzzle {
  n: number;
  pieces: BasePiece[];
  cuts: number;
}

/** Compact-bin body plan: decoy, whole placement, pre-cut part, or a cut to perform. */
export type BodyPlan =
  | { type: "decoy" }
  | { type: "whole"; pos: CellPos }
  | { type: "parts"; keep: Record<string, CellPos> }
  | { type: "cut"; seam: Seam; keep: Record<string, CellPos> };

/** Source block a pre-cut fragment came from. */
export interface BodySource {
  cells: Cell[];
  w: number;
  h: number;
  axis: Axis;
  k: number;
  idx: number;
}

/** One body in a compact bin-rescue round. */
export interface PuzzleBody {
  cells: Cell[];
  w: number;
  h: number;
  isPart: boolean;
  hasFace: boolean;
  canCut: boolean;
  color: number;
  plan: BodyPlan;
  src?: BodySource;
}

/** Decoded compact bin-rescue puzzle (one line of `BIN_ROUNDS_RAW`). */
export interface CoverPuzzle {
  n: number;
  outside: number[];
  defects: number[];
  kinds: string[];
  cuts: number;
  K: number;
  bodies: PuzzleBody[];
}

/** Cover puzzle tagged with its 1-based round number. */
export interface RescuePuzzle extends CoverPuzzle {
  T: number;
}

/** Precomputed ownership map for the authored rescue route. */
export interface RescueAnswer {
  own: Int16Array;
  need: Map<number, { key: string; pos: CellPos; seam: Seam }>;
}

/** Next-step hint: cut, place, remove, or a search outcome. */
export type Hint =
  | { kind: "place"; pieceId: number; pos: CellPos }
  | { kind: "cut"; pieceId: number; seam: Seam }
  | { kind: "remove"; pieceId: number }
  | { kind: "stuck" }
  | { kind: "unknown" };

/** Piece snapshot consumed by the hint search. */
export interface HintPiece {
  id: number;
  block: number;
  cells: Cell[];
  w: number;
  h: number;
  pos: CellPos | null;
  canCut: boolean;
  isPart: boolean;
  discarded?: boolean;
  cut?: Seam & { idx?: number };
  plan?: BodyPlan;
}
