import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPuzzle,
  generatePuzzle,
  levelSpec,
  puzzleForLevel,
  rngFrom,
  tierOf,
} from "../dist/mod.js";

test("rngFrom is deterministic", () => {
  const a = rngFrom(123);
  const b = rngFrom(123);
  assert.equal(a(), b());
  assert.equal(a(), b());
});

test("generatePuzzle is deterministic for a seed", () => {
  const a = generatePuzzle({ tier: 1, seed: 2026 });
  const b = generatePuzzle({ tier: 1, seed: 2026 });
  assert.equal(a.n, b.n);
  assert.equal(a.pieces.length, b.pieces.length);
  assert.deepEqual(
    a.pieces.map((p) => p.cells),
    b.pieces.map((p) => p.cells),
  );
});

test("levelSpec is stable and level 1 has no cuts", () => {
  const s = levelSpec(1);
  assert.equal(s.L, 1);
  assert.equal(s.cuts, 0);
  assert.equal(s.src, "data");
  assert.equal(tierOf(1), 0);
  assert.deepEqual(levelSpec(12), levelSpec(12));
});

test("puzzleForLevel(1) tiles a 4×4 board", () => {
  const puz = puzzleForLevel(1);
  assert.equal(puz.n, 4);
  assert.equal(puz.cuts, 0);
  const placed = puz.pieces.filter((q) => q.sol);
  const cells = placed.flatMap((q) => q.cells.map(([u, v]) => `${q.sol.x + u},${q.sol.y + v}`));
  assert.equal(new Set(cells).size, 16);
});

test("buildPuzzle with cuts spends the budget or keeps the base", () => {
  const spec = levelSpec(5);
  const puz = buildPuzzle(spec);
  assert.ok(puz.n >= 4);
  assert.equal(puz.cuts, spec.cuts);
  assert.ok(puz.pieces.length >= 3);
});
