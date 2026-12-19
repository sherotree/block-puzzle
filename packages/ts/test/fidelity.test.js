import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  cellKey,
  cutOptions,
  generatePuzzle,
  levelSpec,
  normCells,
  outlineLoops,
  partition,
  randomPoly,
  rngFrom,
  shapeKey,
  splitBySeam,
} from "../dist/mod.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function section(source, from, to) {
  const a = source.indexOf(from);
  const b = source.indexOf(to, a);
  assert.ok(a >= 0 && b > a, "missing " + from);
  return source.slice(a, b);
}

function loadOriginal() {
  const host = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const start = host.indexOf("function rngFrom(");
  const end = host.indexOf("/* ---------- 0b. three.js helpers ---------- */");
  assert.ok(start >= 0 && end > start, "core script not found");
  const puzzles = host.match(/window\.__PUZZLES__=(\[.*?\]);/)[1];
  const src = [
    "const window = { __PUZZLES__: " + puzzles + " };",
    "const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;",
    host.slice(start, end),
    "this.__api = { rngFrom, hash32, shuffled, DIRS4, TIERS, RAMP, SET_ORDER, decode, outlineLoops, tierOf, cutsFor, levelSpec, normCells, partition, randomPoly, shapeKey, generatePuzzle, dataPuzzle, splitBySeam, shapeOf, partsFor, cutOptions, solverUnit, solveTiling, mergePair, withCuts, buildPuzzle, protrude };",
  ].join("\n");
  const ctx = { PALETTE: Array(12) };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.__api;
}

const orig = loadOriginal();
const snap = (v) => JSON.parse(JSON.stringify(v));

test("normCells matches the browser game", () => {
  const cells = [[4, 1], [5, 1], [5, 2], [6, 2]];
  assert.deepEqual(snap(normCells(cells)), snap(orig.normCells(cells)));
});

test("shapeKey matches the browser game", () => {
  const cells = [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]];
  assert.equal(shapeKey(cells), orig.shapeKey(cells));
});

test("outlineLoops matches the browser game", () => {
  const cells = [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1]];
  assert.deepEqual(snap(outlineLoops(cells)), snap(orig.outlineLoops(cells)));
});

test("splitBySeam / cutOptions match the browser game", () => {
  const cells = [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]];
  const { w, h } = orig.normCells(cells);
  const a = splitBySeam(cells, "v", 1).map((p) => ({ side: p.side, key: cellKey(p.cells) })).sort((x, y) => x.key.localeCompare(y.key));
  const b = orig.splitBySeam(cells, "v", 1).map((p) => ({ side: p.side, key: orig.cellKey ? orig.cellKey(p.cells) : p.cells.map((c) => c[0] + "," + c[1]).sort().join(";") })).sort((x, y) => x.key.localeCompare(y.key));
  assert.deepEqual(snap(a), snap(b));
  const ours = cutOptions(cells, w, h).map((o) => o.axis + o.k + ":" + o.parts.length);
  const theirs = orig.cutOptions(cells, w, h).map((o) => o.axis + o.k + ":" + o.parts.length);
  assert.deepEqual(snap(ours), snap(theirs));
});

test("seeded randomPoly and partition match the browser game", () => {
  assert.deepEqual(snap(randomPoly(6, rngFrom(11))), snap(orig.randomPoly(6, orig.rngFrom(11))));
  assert.deepEqual(snap(partition(5, 4, rngFrom(19))), snap(orig.partition(5, 4, orig.rngFrom(19))));
});

test("generatePuzzle and levelSpec match the browser game", () => {
  assert.deepEqual(snap(levelSpec(1)), snap(orig.levelSpec(1)));
  assert.deepEqual(snap(levelSpec(20)), snap(orig.levelSpec(20)));
  const a = generatePuzzle({ tier: 2, seed: 4242 });
  const b = orig.generatePuzzle({ tier: 2, seed: 4242 });
  assert.equal(a.n, b.n);
  assert.equal(a.pieces.length, b.pieces.length);
  assert.deepEqual(snap(a.pieces.map((p) => p.cells)), snap(b.pieces.map((p) => p.cells)));
});
