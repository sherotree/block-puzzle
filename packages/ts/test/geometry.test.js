import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cellKey,
  cutOptions,
  normCells,
  outlineLoops,
  partsFor,
  partition,
  randomPoly,
  rngFrom,
  shapeKey,
  splitBySeam,
} from "../dist/mod.js";

test("normCells translates to origin and reports size", () => {
  const n = normCells([[2, 3], [3, 3], [3, 4]]);
  assert.deepEqual(n.cells.slice().sort(), [[0, 0], [1, 0], [1, 1]].sort());
  assert.equal(n.w, 2);
  assert.equal(n.h, 2);
  assert.equal(n.x0, 2);
  assert.equal(n.y0, 3);
});

test("shapeKey is rotation and reflection invariant", () => {
  const L = [[0, 0], [0, 1], [0, 2], [1, 2]];
  const flipped = [[2, 0], [2, 1], [2, 2], [1, 2]];
  assert.equal(shapeKey(L), shapeKey(flipped));
  assert.notEqual(shapeKey(L), shapeKey([[0, 0], [1, 0], [2, 0], [3, 0]]));
});

test("outlineLoops traces a rectangle", () => {
  const loops = outlineLoops([[0, 0], [1, 0], [0, 1], [1, 1]]);
  assert.equal(loops.length, 1);
  assert.equal(loops[0].length, 4);
});

test("splitBySeam and partsFor split a 2x2 on a vertical seam", () => {
  const cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const parts = splitBySeam(cells, "v", 1);
  assert.equal(parts.length, 2);
  assert.equal(parts.filter((p) => p.side === 0)[0].cells.length, 2);
  const pf = partsFor(cells, "v", 1);
  assert.equal(pf.length, 2);
  assert.ok(pf.every((p) => p.w === 1 && p.h === 2));
});

test("cutOptions lists every guillotine seam", () => {
  const cells = [[0, 0], [1, 0], [2, 0], [1, 1]];
  const { w, h } = normCells(cells);
  const opts = cutOptions(cells, w, h);
  assert.equal(opts.filter((o) => o.axis === "v").length, w - 1);
  assert.equal(opts.filter((o) => o.axis === "h").length, h - 1);
  assert.ok(opts.every((o) => o.parts.length >= 1));
});

test("randomPoly is deterministic for a seeded rng", () => {
  const a = randomPoly(5, rngFrom(42));
  const b = randomPoly(5, rngFrom(42));
  assert.equal(cellKey(a.cells), cellKey(b.cells));
  assert.ok(a.cells.length === 5);
  assert.ok(a.w <= 5 && a.h <= 5);
});

test("partition covers an n×n grid with k regions", () => {
  const regions = partition(4, 3, rngFrom(7));
  assert.ok(regions);
  assert.equal(regions.length, 3);
  const all = regions.flat();
  assert.equal(all.length, 16);
  assert.equal(new Set(all.map((c) => c.join(","))).size, 16);
});
