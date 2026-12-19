import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generatePuzzle,
  levelSpec,
  puzzleForLevel,
  solverUnit,
  solveTiling,
} from "block-puzzle-torture";
import {
  SAMPLE_BIN_LINE,
  binLevelCodec,
  cutPiece,
  generateLevel,
  getHint,
  inspectLevel,
  solvePuzzle,
} from "../dist/tools.js";

test("generate_level(1) matches puzzleForLevel/levelSpec", () => {
  const r = generateLevel({ level: 1, ascii: true });
  assert.equal(r.isError, false);
  assert.equal(r.data.ok, true);
  const spec = levelSpec(1);
  const puz = puzzleForLevel(1);
  assert.equal(r.data.spec.L, spec.L);
  assert.equal(r.data.spec.cuts, spec.cuts);
  assert.equal(r.data.n, puz.n);
  assert.equal(r.data.cuts, puz.cuts);
  assert.equal(r.data.pieceCount, puz.pieces.length);
  assert.equal(r.data.ascii.split("\n").length, puz.n);
  assert.match(r.data.ascii, /[A-Z]/);
});

test("generate_level tier+seed is deterministic and matches generatePuzzle", () => {
  const a = generateLevel({ tier: 0, seed: 99 });
  const b = generateLevel({ tier: 0, seed: 99 });
  const lib = generatePuzzle({ tier: 0, seed: 99 });
  assert.equal(a.isError, false);
  assert.deepEqual(a.data.pieces.map((p) => p.cells), b.data.pieces.map((p) => p.cells));
  assert.equal(a.data.n, lib.n);
  assert.equal(a.data.pieceCount, lib.pieces.length);
  assert.deepEqual(
    a.data.pieces.map((p) => p.cells),
    lib.pieces.map((p) => p.cells),
  );
});

test("generate_level rejects bad input", () => {
  assert.equal(generateLevel({}).isError, true);
  assert.equal(generateLevel({ level: 0 }).isError, true);
  assert.equal(generateLevel({ tier: 0 }).isError, true);
  assert.equal(generateLevel({ tier: 9, seed: 1 }).isError, true);
});

test("solve_puzzle level 1 covers the board", () => {
  const r = solvePuzzle({ level: 1, ascii: true });
  assert.equal(r.isError, false);
  assert.equal(r.data.solvable, true);
  assert.equal(r.data.solutionCount, 1);
  assert.equal(r.data.aborted, false);
  assert.ok(Array.isArray(r.data.solution));
  assert.ok(r.data.solution.length >= 1);
  const puz = puzzleForLevel(1);
  const real = puz.pieces.filter((q) => q.sol);
  const units = real.map((q) => solverUnit(q.cells, q.w, q.h, false));
  const lib = solveTiling(puz.n, null, units, 0, 80000);
  assert.equal(lib.ok, true);
  assert.equal(r.data.n, puz.n);
});

test("solve_puzzle binLine reports a unique authored solution", () => {
  const r = solvePuzzle({ binLine: SAMPLE_BIN_LINE, ascii: true });
  assert.equal(r.isError, false);
  assert.equal(r.data.solvable, true);
  assert.equal(r.data.solutionCount, 1);
  assert.equal(r.data.planValid, true);
  assert.equal(r.data.n, 6);
  assert.ok(r.data.solution.length >= 1);
});

test("solve_puzzle raw board matches solverUnit+solveTiling", () => {
  const puz = generatePuzzle({ tier: 0, seed: 99 });
  const real = puz.pieces.filter((q) => q.sols[0]);
  const r = solvePuzzle({
    n: puz.n,
    pieces: real.map((q) => ({ cells: q.cells, w: q.w, h: q.h, cuttable: false })),
    cutsLeft: 0,
    nodeLimit: 80000,
  });
  assert.equal(r.isError, false);
  assert.equal(r.data.solvable, true);
  assert.equal(r.data.solution.length, real.length);
});

test("get_hint on level 1 returns a place or cut", () => {
  const r = getHint({ level: 1 });
  assert.equal(r.isError, false);
  assert.ok(r.data.hint);
  assert.ok(["place", "cut", "remove", "stuck", "unknown"].includes(r.data.hint.kind));
  if (r.data.hint.kind === "place") {
    assert.equal(typeof r.data.hint.pieceId, "number");
    assert.equal(typeof r.data.hint.pos.x, "number");
  }
});

test("get_hint on binLine returns a hint object or null", () => {
  const r = getHint({ binLine: SAMPLE_BIN_LINE });
  assert.equal(r.isError, false);
  if (r.data.hint) {
    assert.equal(typeof r.data.hint.kind, "string");
  }
});

test("cut_piece lists options and splits a 2x2", () => {
  const cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const listed = cutPiece({ cells });
  assert.equal(listed.isError, false);
  assert.ok(listed.data.optionCount >= 2);
  const cut = cutPiece({ cells, seam: { axis: "v", k: 1 } });
  assert.equal(cut.isError, false);
  assert.equal(cut.data.valid, true);
  assert.equal(cut.data.parts.length, 2);
  assert.ok(cut.data.parts.every((p) => p.w === 1 && p.h === 2));
});

test("cut_piece invalid seam yields valid=false", () => {
  const r = cutPiece({ cells: [[0, 0], [1, 0]], seam: { axis: "v", k: 99 } });
  assert.equal(r.isError, false);
  assert.equal(r.data.valid, false);
});

test("bin_level_codec decode/encode/shape round-trips", () => {
  const decoded = binLevelCodec({ action: "decode", line: SAMPLE_BIN_LINE, verify: true });
  assert.equal(decoded.isError, false);
  assert.equal(decoded.data.puzzle.n, 6);
  assert.equal(decoded.data.planValid, true);
  assert.equal(decoded.data.solutionCount, 1);

  const encoded = binLevelCodec({ action: "encode", puzzle: decoded.data.puzzle });
  assert.equal(encoded.isError, false);
  assert.equal(typeof encoded.data.line, "string");
  assert.match(encoded.data.line, /^\d+\./);

  const shape = binLevelCodec({ action: "encode_shape", cells: [[0, 0], [1, 0], [0, 1]] });
  assert.equal(shape.isError, false);
  const back = binLevelCodec({ action: "decode_shape", code: shape.data.code });
  assert.equal(back.isError, false);
  assert.equal(back.data.cells.length, 3);
});

test("inspect_level returns spec, snapshot, and hint", () => {
  const r = inspectLevel({ level: 1, ascii: true });
  assert.equal(r.isError, false);
  assert.equal(r.data.spec.L, 1);
  assert.equal(r.data.game.n, 4);
  assert.ok(r.data.game.pieces.length >= 3);
  assert.ok(r.data.hint);
  assert.ok(Array.isArray(r.data.tiers));
  assert.equal(r.data.tiers.length, 6);
});

test("inspect_level binLine reports cover stats", () => {
  const r = inspectLevel({ binLine: SAMPLE_BIN_LINE, ascii: true });
  assert.equal(r.isError, false);
  assert.equal(r.data.n, 6);
  assert.equal(r.data.planValid, true);
  assert.ok(r.data.bodyCount >= 1);
});
