---
name: block-puzzle-torture
description: "Use block-puzzle-torture in TypeScript/JavaScript, Python, or Rust to generate solvable polyomino/block packing puzzles, run exact-cover solving and hints, cut/split pieces, serialize compact level codes, or build headless puzzle games. Load this skill when installing or calling npm block-puzzle-torture, JSR @sherotree/block-puzzle-torture, PyPI block-puzzle-torture (import block_puzzle_torture), or crates.io block-puzzle-torture (crate block_puzzle_torture)."
license: MIT
metadata:
  author: sherotree
  version: "0.1.0"
  homepage: "https://www.blockpuzzletorture.store/"
---

# block-puzzle-torture

Zero-dependency cores for **Block Puzzle Torture**: polyomino geometry, a non-rotatable exact-cover solver with one-seam guillotine cuts, a seeded level generator, a compact bin-rescue codec, and a headless game-state helper.

Live Demo: https://www.blockpuzzletorture.store/

Play the browser game that these libraries extract: [https://www.blockpuzzletorture.store/](https://www.blockpuzzletorture.store/). Algorithms match that game. There is no DOM, canvas, or renderer dependency.

Published packages (all `0.1.0`):

| Registry | Package | Import |
| --- | --- | --- |
| npm | [`block-puzzle-torture`](https://www.npmjs.com/package/block-puzzle-torture) | `block-puzzle-torture` |
| JSR | [`@sherotree/block-puzzle-torture`](https://jsr.io/@sherotree/block-puzzle-torture) | `jsr:@sherotree/block-puzzle-torture` |
| PyPI | [`block-puzzle-torture`](https://pypi.org/project/block-puzzle-torture/) | `block_puzzle_torture` |
| crates.io | [`block-puzzle-torture`](https://crates.io/crates/block-puzzle-torture) | `block_puzzle_torture` |

## When to use

Load this skill when the user wants to:

- Generate **solvable** polyomino / block-packing levels (classic tray or bin-rescue)
- Call `block-puzzle-torture` from TypeScript, JavaScript, Deno, Python, or Rust
- Run exact-cover solving, uniqueness checks, or next-step hints
- Cut / split pieces along a straight guillotine seam
- Encode or decode compact bin-rescue level codes (`BIN_ROUNDS_RAW` lines)
- Build a headless puzzle game (place, remove, undo, cut, discard, hint)

Do not invent APIs. Signatures differ across languages (especially Rust). Read the matching reference before writing code:

- [TypeScript / JavaScript API](references/ts-api.md)
- [Python API](references/python-api.md)
- [Rust API](references/rust-api.md)

## Install

npm (Node 18+):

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

PyPI (Python 3.10+):

```bash
pip install block-puzzle-torture
```

```python
from block_puzzle_torture import generate_puzzle, rng_from
```

crates.io (Rust 1.70+):

```toml
[dependencies]
block-puzzle-torture = "0.1.0"
```

```rust
use block_puzzle_torture::{generate_puzzle, rng_from};
```

## Core concepts

Pieces **do not rotate**. Placement is translation only.

| Idea | Meaning |
| --- | --- |
| Cell | `[x, y]` integer grid cell |
| Seam | One straight guillotine cut: `axis` `'v'` between columns `k-1\|k`, or `'h'` between rows `k-1\|k` |
| Tier | Difficulty band. `TIERS[i]` has board size `n`, region count `k`, decoy count `left` |
| Ramp | First 18 levels walk `RAMP`; later levels sample `POST_W` |
| Intended placement | `sols[0]` (generated) or `sol` (built). `null` / `None` marks a **decoy** (bin fodder) |
| Cut budget | Irreversible scissors. Level 1 is `0`; most levels `1`; tier ≥ 4 is `2` |
| Exact cover | Fill every playable cell exactly once. Optional one-seam cuts on whole blocks |
| Compact codec | One line per bin-rescue round, same format as `BIN_ROUNDS_RAW` in the game's `bin.js` |
| Rescue score | Distinct original bodies with a fragment on the board. Fragments from the same block still count as one |

`Game` is a **mutable** headless state machine (not an immutable reducer). Cuts and discards clear the undo stack. You cannot cut a piece that is still on the board.

## Workflow

### 1. Playable classic level (matches the browser game)

Use `puzzleForLevel(L)` / `puzzle_for_level(L)` / `puzzle_for_level(l)` for 1-based level `L`. That is `buildPuzzle(levelSpec(L))`: authored bank for the first eight puzzles per tier, then seeded generation, then optional extra/merge cuts so the board is **not** solvable without spending the cut budget.

### 2. Raw seeded tiling (no cut modifications)

`generatePuzzle({ tier, seed })` (TS/Python) or `generate_puzzle(tier, seed)` (Rust) partitions an `n×n` board into `k` polyominoes, drops near-duplicate shapes, and grows `left` decoys. Same seed → same pieces. This is **not** the full playable level: it has no cut budget and no extra/merge mods.

### 3. Verify solvability

- Classic whole-block tiling: `solverUnit(..., false)` then `solveTiling(n, null, units, 0)`.
- Allow one-seam cuts: pass `true` / `Cuttable::Yes` as the fourth argument and a positive `cutsLeft`.
- Bin-rescue: `decodeRound(line)`, then `verifyPlan(round)` (throws / `Result`) and `countSolutions(round)` (stops at `limit`, default `2` in TS/Python).

Always verify generated or decoded puzzles before shipping them.

### 4. Headless play

`gameFromPuzzle(built)` or `gameFromRound(cover)`. Then `place`, `remove`, `undo`, `cut`, `discard`, `hint`. `hint()` returns `{ kind: "place" | "cut" | "remove" | "stuck" | "unknown" }` in TS/Python, or the `Hint` enum in Rust.

### 5. Geometry / cutting

`cutOptions(cells, w, h)` lists every vertical and horizontal seam. `partsFor(cells, axis, k)` / `splitBySeam` produce the fragments. `Game.cut(id, seam)` spends one cut, replaces the body with parts (`isPart`, `canCut: false`), and shares the original `block` id.

### 6. Bin-rescue codec

`decodeRound` / `encodeRound` for one compact line. `rescuePuzzle(lines, T)` picks authored round `T` (with `BIN_OPENING` permutation) and loops later rounds with square symmetry plus colour shift. `extractBinRoundsRaw(binJsSource)` pulls the blob out of the game's `bin.js`.

## Examples

These match the published `0.1.0` APIs. Copy the language the project already uses.

### TypeScript / JavaScript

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

Decode a compact bin-rescue line (same format as `BIN_ROUNDS_RAW`):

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

Deno / JSR: same names, import from `"jsr:@sherotree/block-puzzle-torture"`. Subpaths: `/geometry`, `/solver`, `/generator`, `/codec`, `/state`.

### Python

```python
from block_puzzle_torture import generate_puzzle, solver_unit, solve_tiling

puz = generate_puzzle({"tier": 0, "seed": 1})
units = [
    solver_unit(q["cells"], q["w"], q["h"], False)
    for q in puz["pieces"]
    if q["sols"][0]
]
result = solve_tiling(puz["n"], None, units, 0)
print(result["ok"], len(result["sol"] or []))
```

```python
from block_puzzle_torture import decode_round, verify_plan, count_solutions

line = "6.45b.8cjwy.nsnhn.0.7|231p.6.7.w03|32v.6.1.w00|23t.6.5.w41|137.6.0.w53|2317.6.3.w12|321j.6.6.d|14f.6.8.w30|332m.6.4.d|227.6.a.w34|22b.6.b.d"
round = decode_round(line)
verify_plan(round)
print(count_solutions(round))  # 1
```

```python
from block_puzzle_torture import game_from_puzzle, puzzle_for_level

game = game_from_puzzle(puzzle_for_level(1))
first = next(p for p in game.live() if p["plan"]["type"] == "whole")
game.place(first["id"], first["plan"]["pos"]["x"], first["plan"]["pos"]["y"])
print(game.hint())
```

PyPI name is `block-puzzle-torture`. Import name is `block_puzzle_torture`. Dict keys keep TypeScript camelCase (`canCut`, `sols`, `pieceId`, `K`). Methods and functions are snake_case (`cuts_left`, `puzzle_for_level`).

### Rust

```rust
use block_puzzle_torture::{generate_puzzle, solve_tiling, solver_unit};

let puz = generate_puzzle(0, 1);
let units: Vec<_> = puz
    .pieces
    .iter()
    .filter(|q| q.sols[0].is_some())
    .map(|q| solver_unit(&q.cells, q.w, q.h, false.into()))
    .collect();
let result = solve_tiling(puz.n, None, &units, 0, 300_000);
println!("{} {:?}", result.ok, result.sol.as_ref().map(|s| s.len()));
```

```rust
use block_puzzle_torture::{count_solutions, decode_round, verify_plan};

let line = "6.45b.8cjwy.nsnhn.0.7|231p.6.7.w03|32v.6.1.w00|23t.6.5.w41|137.6.0.w53|2317.6.3.w12|321j.6.6.d|14f.6.8.w30|332m.6.4.d|227.6.a.w34|22b.6.b.d";
let round = decode_round(line);
verify_plan(&round).unwrap();
println!("{}", count_solutions(&round, 2)); // 1
```

```rust
use block_puzzle_torture::{game_from_puzzle, puzzle_for_level};

let mut game = game_from_puzzle(&puzzle_for_level(1));
if let Some(first) = game.live().into_iter().find(|p| matches!(p.plan, Some(block_puzzle_torture::BodyPlan::Whole { .. }))) {
    if let Some(block_puzzle_torture::BodyPlan::Whole { pos }) = first.plan {
        let id = first.id;
        game.place(id, pos.x, pos.y);
    }
}
println!("{:?}", game.hint(None));
```

Crate name on crates.io is `block-puzzle-torture`. Rust import is `block_puzzle_torture`. Rust is **not** a mechanical snake_case port: `generate_puzzle` takes `(tier, seed)`, `solve_tiling` / `count_solutions` require `limit`, `verify_plan` returns `Result<(), String>`, `CoverPuzzle.k` is lowercase, `Axis` / `BodyPlan` / `Hint` / `Cuttable` are enums, and `Rng` is a struct with `next_f()`.

## Pitfalls and best practices

- **Pick the right package.** npm `block-puzzle-torture` and JSR `@sherotree/block-puzzle-torture` share the TypeScript API. Python import is `block_puzzle_torture`. Rust crate is `block_puzzle_torture`. Do not mix signatures across languages.
- **`Game` is mutable.** Place/remove/cut/discard mutate `pieces` in place. Rust methods take `&mut self` (`let mut game`). There is no immutable state tree.
- **Cuts are irreversible.** `cut` requires the piece off the board, `canCut` / `can_cut` true, and `cutsLeft` / `cuts_left` > 0. It spends one cut and clears undo. `discard` also freezes undo.
- **Do not rotate pieces.** The solver is non-rotatable exact cover. `shapeKey` is only for generator duplicate-shape checks.
- **Decoys are supposed to be leftover.** Filter `sols[0]` / `sol` before building solver units if you want a board tiling. Extra pieces go in the bin.
- **`generatePuzzle` ≠ playable level.** For game-identical levels with cut budget and extra/merge mods, use `puzzleForLevel` / `buildPuzzle`. After applying cuts, whole-block `solveTiling(..., cutsLeft=0)` should fail; the intended seams restore a tiling.
- **Verify before shipping.** Classic: `solveTiling`. Rescue: `verifyPlan` then `countSolutions`. Treat `aborted: true` as “search limit hit”, not “unsolvable”.
- **Python dict keys stay camelCase** (`canCut`, `isPart`, `pieceId`, `minPart`, `preferredId`, `K`, `T`, `L`). Function names and `Game` attributes are snake_case (`cuts_left`, `cell_count`, `is_full`).
- **Rust field names differ.** `LevelSpec.l`, `CoverPuzzle.k`, `CoverPuzzle.t`, `SolverUnit.min_part`, `Hint::Place { piece_id, pos }`. `SET_ORDER` is the function `set_order()`, not a const. `shape_from` returns `(Vec<Cell>, i32, i32)`, not a struct.
- **Search limits.** TS/Python `solveTiling` / `solve_tiling` default `limit=300000`. Rust requires `limit`. Hint search defaults to `90000`. Raise the limit for hard boards; check `aborted`.
- **Same-origin rescue scoring.** Fragments from one original body share `block`. `rescueScore()` / `rescue_score()` counts distinct blocks on the board, not fragments.

## Source and demo

- Live Demo: https://www.blockpuzzletorture.store/
- Repository: https://github.com/sherotree/block-puzzle
- TypeScript sources: `packages/ts`
- Python sources: `packages/python`
- Rust sources: `packages/rust`
- License: MIT
