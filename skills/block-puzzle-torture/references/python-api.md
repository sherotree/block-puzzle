# Python API (`block-puzzle-torture` 0.1.0)

Install: `pip install block-puzzle-torture`. Python 3.10+. Zero runtime dependencies.

Import name: `block_puzzle_torture`. PyPI name: `block-puzzle-torture`.

Live Demo: https://www.blockpuzzletorture.store/

## Imports

```python
from block_puzzle_torture import generate_puzzle, Game
from block_puzzle_torture.geometry import cut_options
```

| Import | Contents |
| --- | --- |
| `block_puzzle_torture` | everything in `__all__` |
| `block_puzzle_torture.geometry` | `norm_cells`, `shape_key`, `outline_loops`, `split_by_seam`, `parts_for`, `cut_options`, `random_poly`, `partition` |
| `block_puzzle_torture.solver` | `solver_unit`, `solve_tiling`, `regions_ok`, `count_solutions`, `verify_plan`, `next_hint` |
| `block_puzzle_torture.generator` | `rng_from`, `generate_puzzle`, `with_cuts`, `merge_pair`, `build_puzzle`, `level_spec` |
| `block_puzzle_torture.codec` | `decode_round`, `encode_round`, `rescue_puzzle` |
| `block_puzzle_torture.state` | `Game`, `game_from_puzzle`, `game_from_round` |

`__version__` is `"0.1.0"`. TypedDicts live in `block_puzzle_torture.types` and are **not** re-exported from the package root.

**Dict keys stay camelCase** to match TypeScript (`canCut`, `sols`, `pieceId`, `minPart`, `preferredId`, `K`, `T`, `L`). Function names, module names, and `Game` attributes are snake_case (`cuts_left`, `cell_count`).

## Data shapes

`Cell` is `list[int]` of length 2 (`[x, y]`). `Axis` is `"v"` | `"h"`.

`generate_puzzle` / `data_puzzle` return:

```python
{"n": int, "pieces": [{"cells": [[x, y], ...], "w": int, "h": int, "sols": [ {"x", "y"} | None, ... ]}, ...]}
```

`build_puzzle` / `puzzle_for_level` return:

```python
{"n": int, "cuts": int, "pieces": [{"cells", "w", "h", "sol": {"x", "y"} | None, "mod"?}, ...]}
```

`mod` is `{"type": "extra" | "merge", "seam": {"axis", "k"}, "keep": {str: {"x", "y"} | None}}`.

`CoverPuzzle`:

```python
{
  "n", "outside": [int, ...], "defects": [int, ...], "kinds": [str, ...],
  "cuts", "K", "bodies": [{
    "cells", "w", "h", "isPart", "hasFace", "canCut", "color",
    "plan": {"type": "decoy"} | {"type": "whole", "pos"} | {"type": "parts", "keep"} | {"type": "cut", "seam", "keep"},
    "src"?
  }, ...]
}
```

`rescue_puzzle` adds `"T"`. Hint dicts: `{"kind": "place", "pieceId", "pos"}`, `{"kind": "cut", "pieceId", "seam"}`, `{"kind": "remove", "pieceId"}`, `{"kind": "stuck"}`, `{"kind": "unknown"}`.

`SolveResult`: `{"ok": bool, "sol": list | None, "aborted": bool, "nodes": int}`.  
`SolverUnit`: `{"kind": "whole" | "part", "shape", "cuts", "minPart"}`.

## Geometry

```python
DIRS4: list[list[int]]                    # [[1, 0], [-1, 0], [0, 1], [0, -1]]
cell_key(cs: list[Cell]) -> str
row_major(cs: list[Cell]) -> list[Cell]
norm_cells(cells: list[Cell]) -> dict     # cells, w, h, x0, y0
shape_key(cells: list[Cell]) -> str
outline_loops(cells: list[Cell]) -> list[list[Cell]]
split_by_seam(cells: list[Cell], axis: str, k: int) -> list[dict]
shape_of(cells: list[Cell]) -> dict       # offs is list[int], not bytes
parts_for(cells: list[Cell], axis: str, k: int) -> list[dict]
cut_options(cells: list[Cell], w: int, h: int) -> list[dict]
random_poly(size: int, r: Rng) -> dict
partition(n: int, k: int, r: Rng) -> list[list[Cell]] | None
```

`Rng` is `Callable[[], float]`.

## RNG / generator

```python
rng_from(seed: int | float) -> Rng
hash32(n: int | float) -> int             # unsigned 32-bit
shuffled(arr: Sequence[T], r: Rng) -> list[T]
clamp(v: float, a: float = 0, b: float = 1) -> float

TIERS = [
    {"n": 4, "k": 3, "left": 2},
    {"n": 4, "k": 4, "left": 2},
    {"n": 5, "k": 4, "left": 2},
    {"n": 5, "k": 5, "left": 3},
    {"n": 6, "k": 6, "left": 3},
    {"n": 7, "k": 7, "left": 4},
]
RAMP = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5]
POST_W = [0.05, 0.07, 0.16, 0.2, 0.24, 0.28]
SET_ORDER: list[list[int]]
MAX_EXTENT = 5

decode_form(form: str, t: int) -> list[Cell]
tier_of(L: int) -> int
cuts_for(L: int, tier: int) -> int
level_spec(L: int) -> dict
data_puzzle(spec: dict) -> dict           # spec: tier, set, t
generate_puzzle(spec: dict) -> dict       # spec: tier, seed
protrude(pieces: list[dict], r) -> list[dict] | None
merge_pair(pieces: list[dict], r) -> list[dict] | None
with_cuts(base: dict, need: int, r) -> dict | None
build_puzzle(spec: dict) -> dict
puzzle_for_level(L: int) -> dict
```

`generate_puzzle({"tier": 0, "seed": 1})` — a dict, not kwargs.

## Solver

```python
solver_unit(cells: list[Cell], w: int, h: int, cuttable: bool | str) -> dict
# cuttable True allows one-seam cuts; "part" marks an already-cut fragment
regions_ok(n: int, grid: list[int] | bytearray, min_area: int) -> bool
solve_tiling(
    n: int,
    occ: list[int] | bytearray | None,
    units_in: list[dict],
    cuts_left: int,
    limit: int = 300000,
) -> dict
find_hint(
    n: int,
    pieces: list[dict],
    cuts_left: int,
    preferred_id: int | None = None,
    limit: int = 90000,
) -> dict | None
rescue_answer(p: dict) -> dict            # {"own": list[int], "need": dict}
planned_rescue_hint(
    n: int,
    pieces: list[dict],
    puzzle: dict,
    cuts_left: int,
    preferred_id: int | None = None,
) -> dict | None
hint_after_cut(
    n: int,
    pieces: list[dict],
    dead: list[int],
    K: int,
    cuts_left: int,
    preferred_id: int | None = None,
) -> dict | None
next_hint(
    n: int,
    pieces: list[dict],
    cuts_left: int,
    options: dict | None = None,
) -> dict | None
# options keys: preferredId, rescue, cutsTotal, limit
verify_plan(p: dict) -> None              # raises ValueError
count_solutions(p: dict, limit: int = 2) -> int
```

`occ` is length `n*n` with `1` = blocked. Pieces never rotate.

## Codec

```python
B62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
PALETTE_SIZE = 12
BIN_OPENING = [1, 8, 2, 3, 4, 5, 6, 7]

bin_round_lines(raw: str) -> list[str]
shape_from(code: str) -> dict             # cells, w, h
encode_shape(cells: list[Cell], w: int, h: int) -> str
decode_round(line: str) -> dict
encode_round(p: dict) -> str
sym_xy(x: int, y: int, n: int, s: int) -> Cell
sym_shape(cells: list[Cell], s: int) -> dict
sym_round(P: dict, s: int, shift: int, palette_size: int = PALETTE_SIZE) -> dict
rescue_puzzle(lines: list[str], T: int, options: dict | None = None) -> dict
# options keys: secondTile (dict with optional "n"), paletteSize
extract_bin_rounds_raw(bin_js_source: str) -> str  # raises ValueError
```

## State (`Game`)

```python
cell_pos_key(x: int, y: int) -> str
game_from_puzzle(puz: dict) -> Game
game_from_round(p: dict) -> Game

class Game:
    n: int
    pieces: list[dict]                    # keys: id, block, cells, w, h, pos, canCut, isPart, discarded, cut?, plan?
    cuts_left: int
    cuts_total: int
    discarded: int
    dead: list[int]
    rescue: dict | None

    def __init__(self, init: dict) -> None   # n, pieces, cuts?, dead?, rescue?
    def live(self) -> list[dict]
    def piece(self, pid: int) -> dict | None
    def occupied(self, except_id: int | None = None) -> set[str]
    def fits(self, pid: int, x: int, y: int) -> bool
    def place(self, pid: int, x: int, y: int) -> bool
    def remove(self, pid: int) -> bool
    def undo(self) -> bool
    def cut(self, pid: int, seam: dict) -> list[dict] | None
    def discard(self, pid: int) -> bool
    def filled(self) -> int
    def cell_count(self) -> int
    def is_full(self) -> bool
    def rescue_score(self) -> int
    def hint(self, preferred_id: int | None = None) -> dict | None
```

Piece dicts use `canCut` / `isPart`. The instance uses `cuts_left` / `cuts_total`. `hint()` returns camelCase `pieceId`. `cut` requires the piece off the board.
