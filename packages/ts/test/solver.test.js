import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generatePuzzle,
  regionsOK,
  solveTiling,
  solverUnit,
} from "../dist/mod.js";

test("regionsOK rejects a region smaller than minArea", () => {
  const n = 3;
  const grid = new Uint8Array(9);
  grid[1] = 1;
  grid[3] = 1;
  grid[4] = 1;
  grid[5] = 1;
  grid[7] = 1;
  // leftover cells 0, 2, 6, 8 are isolated corners — too small for minArea 2
  assert.equal(regionsOK(n, grid, 2), false);
  const open = new Uint8Array(9);
  assert.equal(regionsOK(n, open, 3), true);
});

test("solveTiling reconstructs a generated tiling without cuts", () => {
  const puz = generatePuzzle({ tier: 0, seed: 99 });
  const real = puz.pieces.filter((q) => q.sols[0]);
  const units = real.map((q) => solverUnit(q.cells, q.w, q.h, false));
  const result = solveTiling(puz.n, null, units, 0, 80000);
  assert.equal(result.ok, true);
  assert.equal(result.sol.length, real.length);
  const covered = new Set();
  for (const e of result.sol) {
    const piece = real[e.ui];
    for (const [u, v] of piece.cells) covered.add(`${e.x + u},${e.y + v}`);
  }
  assert.equal(covered.size, puz.n * puz.n);
});

test("solveTiling reports occupied cells and cannot cover a blocked board", () => {
  const puz = generatePuzzle({ tier: 0, seed: 99 });
  const real = puz.pieces.filter((q) => q.sols[0]);
  const units = real.map((q) => solverUnit(q.cells, q.w, q.h, false));
  const occ = new Uint8Array(puz.n * puz.n);
  occ[0] = 1;
  const result = solveTiling(puz.n, occ, units, 0, 40000);
  assert.equal(result.ok, false);
});
