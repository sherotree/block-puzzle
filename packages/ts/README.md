# block-puzzle-torture

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

Zero-dependency TypeScript core for **Block Puzzle Torture**: polyomino geometry, a non-rotatable exact-cover solver with one-seam guillotine cuts, a seeded level generator, a compact bin-rescue codec, and a headless game-state helper.

The algorithms match the browser game in this repository. They have no DOM, canvas, or renderer dependency.

## Install

npm:

```bash
npm install block-puzzle-torture
```

JSR / Deno:

```bash
deno add jsr:@sherotree/block-puzzle-torture
```

```ts
import { generatePuzzle, rngFrom } from "jsr:@sherotree/block-puzzle-torture";
```

## Subpaths

| Import | Contents |
| --- | --- |
| `block-puzzle-torture` | everything |
| `block-puzzle-torture/geometry` | `normCells`, `shapeKey`, `outlineLoops`, `splitBySeam`, `partsFor`, `cutOptions`, `randomPoly`, `partition` |
| `block-puzzle-torture/solver` | `solverUnit`, `solveTiling`, `regionsOK`, `countSolutions`, `verifyPlan`, `nextHint` |
| `block-puzzle-torture/generator` | `rngFrom`, `generatePuzzle`, `withCuts`, `mergePair`, `buildPuzzle`, `levelSpec` |
| `block-puzzle-torture/codec` | `decodeRound`, `encodeRound`, `rescuePuzzle` |
| `block-puzzle-torture/state` | `Game`, `gameFromPuzzle`, `gameFromRound` |

## Examples

Seeded generation and an exact-cover solve:

```js
import { generatePuzzle, solverUnit, solveTiling } from "block-puzzle-torture";

const puz = generatePuzzle({ tier: 0, seed: 1 });
const units = puz.pieces
  .filter((q) => q.sols[0])
  .map((q) => solverUnit(q.cells, q.w, q.h, false));
const result = solveTiling(puz.n, null, units, 0);
console.log(result.ok, result.sol?.length);
```

Decode a compact bin-rescue line (the same format as `BIN_ROUNDS_RAW` in `bin.js`):

```js
import { decodeRound, verifyPlan, countSolutions } from "block-puzzle-torture";

const line = "6.45b.8cjwy.nsnhn.0.7|231p.6.7.w03|32v.6.1.w00|23t.6.5.w41|137.6.0.w53|2317.6.3.w12|321j.6.6.d|14f.6.8.w30|332m.6.4.d|227.6.a.w34|22b.6.b.d";
const round = decodeRound(line);
verifyPlan(round);
console.log(countSolutions(round)); // 1
```

Headless play:

```js
import { gameFromPuzzle, puzzleForLevel } from "block-puzzle-torture";

const game = gameFromPuzzle(puzzleForLevel(1));
const first = game.live().find((p) => p.plan?.type === "whole");
if (first && first.plan?.type === "whole") {
  game.place(first.id, first.plan.pos.x, first.plan.pos.y);
}
console.log(game.hint());
```

## License

MIT © 2026 Sherotree
