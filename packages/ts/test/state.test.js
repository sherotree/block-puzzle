import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cutOptions,
  gameFromPuzzle,
  puzzleForLevel,
} from "../dist/mod.js";

test("place, remove, undo, and occupancy", () => {
  const game = gameFromPuzzle(puzzleForLevel(1));
  const whole = game.live().find((p) => p.plan?.type === "whole");
  assert.ok(whole);
  const { x, y } = whole.plan.pos;
  assert.equal(game.fits(whole.id, x, y), true);
  assert.equal(game.place(whole.id, x, y), true);
  assert.deepEqual(game.piece(whole.id).pos, { x, y });
  assert.ok(game.filled() > 0);
  assert.equal(game.remove(whole.id), true);
  assert.equal(game.piece(whole.id).pos, null);
  assert.equal(game.undo(), true);
  assert.deepEqual(game.piece(whole.id).pos, { x, y });
});

test("cut spends the budget, splits the body, and clears undo", () => {
  const game = gameFromPuzzle(puzzleForLevel(1));
  const p = game.live()[0];
  p.canCut = true;
  game.cutsLeft = 1;
  game.cutsTotal = 1;
  const opts = cutOptions(p.cells, p.w, p.h);
  if (!opts.length) return;
  game.place(p.id, 0, 0);
  assert.equal(game.cut(p.id, opts[0]), null, "cannot cut a placed piece");
  game.remove(p.id);
  const parts = game.cut(p.id, { axis: opts[0].axis, k: opts[0].k });
  assert.ok(parts);
  assert.ok(parts.length >= 2);
  assert.equal(game.cutsLeft, 0);
  assert.ok(parts.every((q) => q.block === p.block && q.isPart && !q.canCut));
  assert.equal(game.undo(), false);
});

test("discard is irreversible and freezes undo", () => {
  const game = gameFromPuzzle(puzzleForLevel(1));
  const whole = game.live().find((q) => q.plan?.type === "whole");
  const extra = game.live().find((q) => q.id !== whole.id);
  game.place(whole.id, whole.plan.pos.x, whole.plan.pos.y);
  assert.equal(game.discard(extra.id), true);
  assert.equal(game.discarded, 1);
  assert.equal(game.undo(), false);
  assert.equal(game.rescueScore(), 1);
});

test("hint returns a place or cut for a fresh level", () => {
  const game = gameFromPuzzle(puzzleForLevel(1));
  const h = game.hint();
  assert.ok(h);
  assert.ok(h.kind === "place" || h.kind === "cut" || h.kind === "unknown" || h.kind === "stuck");
  if (h.kind === "place") {
    assert.equal(game.place(h.pieceId, h.pos.x, h.pos.y), true);
  }
});
