/**
 * Block Puzzle Torture — zero-dependency TypeScript core.
 *
 * Live Demo: https://www.blockpuzzletorture.store/
 */

export type {
  Axis,
  BasePiece,
  BasePuzzle,
  BodyPlan,
  BodySource,
  BuiltPuzzle,
  Cell,
  CellPos,
  CoverPuzzle,
  CutMod,
  CutOption,
  CutPart,
  Cuttable,
  GeneratedPiece,
  GeneratedPuzzle,
  Hint,
  HintPiece,
  LevelSpec,
  NormShape,
  Placement,
  PuzzleBody,
  PuzzleBankEntry,
  RescueAnswer,
  RescuePuzzle,
  Rng,
  Seam,
  SeamComponent,
  Shape,
  SolveResult,
  SolverUnit,
  TierSpec,
} from "./types.ts";

export {
  DIRS4,
  cellKey,
  cutOptions,
  normCells,
  outlineLoops,
  partsFor,
  partition,
  randomPoly,
  rowMajor,
  shapeKey,
  shapeOf,
  splitBySeam,
} from "./geometry.ts";

export {
  countSolutions,
  findHint,
  hintAfterCut,
  nextHint,
  plannedRescueHint,
  regionsOK,
  rescueAnswer,
  solveTiling,
  solverUnit,
  verifyPlan,
} from "./solver.ts";

export {
  MAX_EXTENT,
  POST_W,
  RAMP,
  SET_ORDER,
  TIERS,
  buildPuzzle,
  clamp,
  cutsFor,
  dataPuzzle,
  decodeForm,
  generatePuzzle,
  hash32,
  levelSpec,
  mergePair,
  protrude,
  puzzleForLevel,
  rngFrom,
  shuffled,
  tierOf,
  withCuts,
} from "./generator.ts";

export {
  B62,
  BIN_OPENING,
  PALETTE_SIZE,
  binRoundLines,
  decodeRound,
  encodeRound,
  encodeShape,
  extractBinRoundsRaw,
  rescuePuzzle,
  shapeFrom,
  symRound,
  symShape,
  symXY,
} from "./codec.ts";

export {
  Game,
  cellPosKey,
  gameFromPuzzle,
  gameFromRound,
} from "./state.ts";
export type { GameInit, GamePiece } from "./state.ts";
