# block-puzzle-torture

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

Zero-dependency Rust core for **Block Puzzle Torture**: polyomino geometry, a non-rotatable exact-cover solver with one-seam guillotine cuts, a seeded level generator, a compact bin-rescue codec, and a headless game-state helper.

The algorithms match the browser game and the TypeScript / Python packages in this repository. They have no renderer and no runtime dependencies.

## Install

```toml
[dependencies]
block-puzzle-torture = "0.1.0"
```

Crate name on crates.io: `block-puzzle-torture`. Rust import: `block_puzzle_torture`.

## Modules

| Module | Contents |
| --- | --- |
| `geometry` | `norm_cells`, `shape_key`, `outline_loops`, `split_by_seam`, `parts_for`, `cut_options`, `random_poly`, `partition` |
| `solver` | `solver_unit`, `solve_tiling`, `regions_ok`, `count_solutions`, `verify_plan`, `next_hint` |
| `generator` | `rng_from`, `generate_puzzle`, `with_cuts`, `merge_pair`, `build_puzzle`, `level_spec` |
| `codec` | `decode_round`, `encode_round`, `rescue_puzzle` |
| `state` | `Game`, `game_from_puzzle`, `game_from_round` |

## Examples

Seeded generation and an exact-cover solve:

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

Decode a compact bin-rescue line (the same format as `BIN_ROUNDS_RAW` in `bin.js`):

```rust
use block_puzzle_torture::{count_solutions, decode_round, verify_plan};

let line = "6.45b.8cjwy.nsnhn.0.7|231p.6.7.w03|32v.6.1.w00|23t.6.5.w41|137.6.0.w53|2317.6.3.w12|321j.6.6.d|14f.6.8.w30|332m.6.4.d|227.6.a.w34|22b.6.b.d";
let round = decode_round(line);
verify_plan(&round).unwrap();
println!("{}", count_solutions(&round, 2)); // 1
```

Headless play:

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

## License

MIT
