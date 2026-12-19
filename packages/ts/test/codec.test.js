import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  binRoundLines,
  countSolutions,
  decodeRound,
  encodeRound,
  extractBinRoundsRaw,
  rescuePuzzle,
  shapeFrom,
  verifyPlan,
} from "../dist/mod.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const binSrc = fs.readFileSync(path.join(root, "bin.js"), "utf8");
const lines = binRoundLines(extractBinRoundsRaw(binSrc));

test("extracts BIN_ROUNDS_RAW lines from bin.js", () => {
  assert.ok(lines.length >= 100);
  assert.match(lines[0], /^\d+\./);
});

test("shapeFrom unpacks width, height and cells", () => {
  const sh = shapeFrom("22f");
  assert.equal(sh.w, 2);
  assert.equal(sh.h, 2);
  assert.ok(sh.cells.length >= 1);
});

test("decodeRound + encodeRound round-trips every bin.js line structurally", () => {
  for (const line of lines) {
    const p = decodeRound(line);
    const again = decodeRound(encodeRound(p));
    assert.equal(again.n, p.n);
    assert.equal(again.cuts, p.cuts);
    assert.equal(again.K, p.K);
    assert.deepEqual(again.outside, p.outside);
    assert.deepEqual(again.defects, p.defects);
    assert.equal(again.bodies.length, p.bodies.length);
    for (let i = 0; i < p.bodies.length; i++) {
      assert.equal(again.bodies[i].w, p.bodies[i].w);
      assert.equal(again.bodies[i].h, p.bodies[i].h);
      assert.equal(again.bodies[i].canCut, p.bodies[i].canCut);
      assert.equal(again.bodies[i].isPart, p.bodies[i].isPart);
      assert.equal(again.bodies[i].plan.type, p.bodies[i].plan.type);
      assert.deepEqual(
        [...again.bodies[i].cells].sort(),
        [...p.bodies[i].cells].sort(),
      );
    }
  }
});

test("verifyPlan and unique solution on authored opening rounds", () => {
  for (const t of [1, 2, 8]) {
    const p = rescuePuzzle(lines, t);
    assert.equal(p.T, t);
    verifyPlan(p);
    assert.equal(countSolutions(p), 1);
  }
});

test("rescuePuzzle opening permutation puts round 8 second", () => {
  const first = rescuePuzzle(lines, 1);
  const second = rescuePuzzle(lines, 2);
  assert.deepEqual(first.bodies.map((b) => b.plan.type), decodeRound(lines[0]).bodies.map((b) => b.plan.type));
  assert.deepEqual(second.n, decodeRound(lines[7]).n);
  assert.equal(second.K, decodeRound(lines[7]).K);
});
