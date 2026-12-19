# block-puzzle-torture

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

Zero-dependency Python core for **Block Puzzle Torture**: polyomino geometry, a non-rotatable exact-cover solver with one-seam guillotine cuts, a seeded level generator, a compact bin-rescue codec, and a headless game-state helper.

The algorithms match the browser game and the TypeScript package in this repository. They have no renderer and no runtime dependencies.

## Install

```bash
pip install block-puzzle-torture
```

```python
from block_puzzle_torture import generate_puzzle, rng_from
```

PyPI package name: `block-puzzle-torture`. Import name: `block_puzzle_torture`.

## Modules

| Import | Contents |
| --- | --- |
| `block_puzzle_torture` | everything |
| `block_puzzle_torture.geometry` | `norm_cells`, `shape_key`, `outline_loops`, `split_by_seam`, `parts_for`, `cut_options`, `random_poly`, `partition` |
| `block_puzzle_torture.solver` | `solver_unit`, `solve_tiling`, `regions_ok`, `count_solutions`, `verify_plan`, `next_hint` |
| `block_puzzle_torture.generator` | `rng_from`, `generate_puzzle`, `with_cuts`, `merge_pair`, `build_puzzle`, `level_spec` |
| `block_puzzle_torture.codec` | `decode_round`, `encode_round`, `rescue_puzzle` |
| `block_puzzle_torture.state` | `Game`, `game_from_puzzle`, `game_from_round` |

## Examples

Seeded generation and an exact-cover solve:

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

Decode a compact bin-rescue line (the same format as `BIN_ROUNDS_RAW` in `bin.js`):

```python
from block_puzzle_torture import decode_round, verify_plan, count_solutions

line = "6.45b.8cjwy.nsnhn.0.7|231p.6.7.w03|32v.6.1.w00|23t.6.5.w41|137.6.0.w53|2317.6.3.w12|321j.6.6.d|14f.6.8.w30|332m.6.4.d|227.6.a.w34|22b.6.b.d"
round = decode_round(line)
verify_plan(round)
print(count_solutions(round))  # 1
```

Headless play:

```python
from block_puzzle_torture import game_from_puzzle, puzzle_for_level

game = game_from_puzzle(puzzle_for_level(1))
first = next(p for p in game.live() if p["plan"]["type"] == "whole")
game.place(first["id"], first["plan"]["pos"]["x"], first["plan"]["pos"]["y"])
print(game.hint())
```

## License

MIT
