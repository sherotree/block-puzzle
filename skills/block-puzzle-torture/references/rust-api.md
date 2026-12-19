# Rust API (`block-puzzle-torture` 0.1.0)

```toml
[dependencies]
block-puzzle-torture = "0.1.0"
```

Crate name on crates.io: `block-puzzle-torture`. Rust import: `block_puzzle_torture`. Edition 2021, rust-version 1.70, no runtime dependencies.

Live Demo: https://www.blockpuzzletorture.store/

```rust
use block_puzzle_torture::{generate_puzzle, Game};
use block_puzzle_torture::geometry::cut_options;
```

Public modules: `codec`, `generator`, `geometry`, `jsbits`, `puzzles`, `rng`, `solver`, `state`, `types`. Most items are also re-exported at the crate root.

This is **not** a mechanical snake_case port of the TypeScript API. Read the signatures below.

## Types (`types`)

```rust
type Cell = [i32; 2];                     // [x, y]
enum Axis { V, H }                        // Axis::parse("h"|"v"), axis.as_str()
struct CellPos { x: i32, y: i32 }
struct Seam { axis: Axis, k: i32 }
enum Cuttable { No, Yes, Part }           // From<bool> exists: false.into() == No
enum UnitKind { Whole, Part }
struct SolverUnit { kind: UnitKind, shape: Shape, cuts: Option<Vec<CutOption>>, min_part: i32 }
struct Placement { ui: usize, x: i32, y: i32, cut: Option<i32>, part: Option<i32> }
struct SolveResult { ok: bool, sol: Option<Vec<Placement>>, aborted: bool, nodes: i32 }
struct LevelSpec {
    l: i32,                               // not L
    tier: usize,
    cuts: i32,
    src: LevelSrc,                        // Data | Gen
    set: Option<usize>,
    t: Option<i32>,
    seed: u32,
}
struct GeneratedPiece { cells: Vec<Cell>, w: i32, h: i32, sols: Vec<Option<CellPos>> }
struct BasePiece { cells, w, h, sol: Option<CellPos>, r#mod: Option<CutMod> }
struct CutMod { kind: CutModKind, seam: Seam, keep: Vec<(String, Option<CellPos>)> }
enum CutModKind { Extra, Merge }
enum BodyPlan {
    Decoy,
    Whole { pos: CellPos },
    Parts { keep0: CellPos },
    Cut { seam: Seam, keep: Vec<(String, CellPos)> },
}
struct CoverPuzzle {
    n: i32,
    outside: Vec<i32>,
    defects: Vec<i32>,
    kinds: Vec<String>,
    cuts: i32,
    k: i32,                               // not K
    bodies: Vec<PuzzleBody>,
    t: Option<i32>,                       // 1-based round; TS/Python use T
}
enum Hint {
    Place { piece_id: i32, pos: CellPos },
    Cut { piece_id: i32, seam: Seam },
    Remove { piece_id: i32 },
    Stuck,
    Unknown,
}
impl Hint { pub fn kind(&self) -> &'static str }
```

`NormShape`, `Shape` (`offs: Vec<i32>`), `SeamComponent`, `CutPart`, `CutOption`, `PuzzleBody`, `BodySource`, `HintPiece`, `SeamIdx`, `BuiltPuzzle`, `BasePuzzle`, `GeneratedPuzzle` match the TS fields in snake_case.

There is no separate `RescuePuzzle` type: `CoverPuzzle.t` holds the round number.

## Geometry

```rust
pub const DIRS4: [Cell; 4];               // [[1,0],[-1,0],[0,1],[0,-1]]
pub fn cell_key(cs: &[Cell]) -> String
pub fn row_major(cs: &[Cell]) -> Vec<Cell>
pub fn norm_cells(cells: &[Cell]) -> NormShape
pub fn shape_key(cells: &[Cell]) -> String
pub fn outline_loops(cells: &[Cell]) -> Vec<Vec<Cell>>
pub fn split_by_seam(cells: &[Cell], axis: Axis, k: i32) -> Vec<SeamComponent>
pub fn shape_of(cells: &[Cell]) -> Shape
pub fn parts_for(cells: &[Cell], axis: Axis, k: i32) -> Vec<CutPart>
pub fn cut_options(cells: &[Cell], w: i32, h: i32) -> Vec<CutOption>
pub fn random_poly(size: i32, r: &mut Rng) -> NormShape
pub fn partition(n: i32, k: i32, r: &mut Rng) -> Option<Vec<Vec<Cell>>>
```

## RNG / generator

```rust
pub struct Rng { /* opaque */ }
impl Rng {
    pub fn from_seed(seed: u32) -> Self
    pub fn next_f(&mut self) -> f64       // not a closure; not Rng()
}
pub fn rng_from(seed: u32) -> Rng
pub fn hash32(n: i64) -> u32
pub fn shuffled<T: Clone>(arr: &[T], r: &mut Rng) -> Vec<T>
pub fn clamp(v: f64, a: f64, b: f64) -> f64   // a, b required

pub const TIERS: [(i32, i32, i32); 6];    // (n, k, left)
pub const RAMP: [usize; 18];
pub const POST_W: [f64; 6];
pub const MAX_EXTENT: i32 = 5;
pub fn set_order() -> Vec<Vec<usize>>     // function, not SET_ORDER const

pub fn decode_form(form: &str, t: i32) -> Vec<Cell>
pub fn tier_of(l: i32) -> usize
pub fn cuts_for(l: i32, tier: usize) -> i32
pub fn level_spec(l: i32) -> LevelSpec
pub fn data_puzzle(tier: usize, set: usize, t: i32) -> GeneratedPuzzle
pub fn generate_puzzle(tier: usize, seed: u32) -> GeneratedPuzzle
pub fn protrude(pieces: &[BasePiece], r: &mut Rng) -> Option<Vec<BasePiece>>
pub fn merge_pair(pieces: &[BasePiece], r: &mut Rng) -> Option<Vec<BasePiece>>
pub fn with_cuts(base: &BasePuzzle, need: i32, r: &mut Rng) -> Option<BuiltPuzzle>
pub fn build_puzzle(spec: &LevelSpec) -> BuiltPuzzle
pub fn puzzle_for_level(l: i32) -> BuiltPuzzle
```

`generate_puzzle(0, 1)` — two scalars, not a struct. `data_puzzle(tier, set, t)` — three scalars.

## Solver

```rust
pub fn solver_unit(cells: &[Cell], w: i32, h: i32, cuttable: Cuttable) -> SolverUnit
pub fn regions_ok(n: i32, grid: &[u8], min_area: i32) -> bool
pub fn solve_tiling(
    n: i32,
    occ: Option<&[u8]>,
    units_in: &[SolverUnit],
    cuts_left: i32,
    limit: i32,                           // required (TS/Python default 300_000)
) -> SolveResult
pub fn find_hint(
    n: i32,
    pieces: &[HintPiece],
    cuts_left: i32,
    preferred_id: Option<i32>,
    limit: i32,                           // required
) -> Option<Hint>
pub fn rescue_answer(p: &CoverPuzzle) -> (Vec<i16>, Vec<(i32, NeedInfo)>)
pub fn planned_rescue_hint(
    n: i32,
    pieces: &[HintPiece],
    puzzle: &CoverPuzzle,
    cuts_left: i32,
    preferred_id: Option<i32>,
) -> Option<Hint>
pub fn hint_after_cut(
    n: i32,
    pieces: &[HintPiece],
    dead: &[i32],
    k_score: i32,
    cuts_left: i32,
    preferred_id: Option<i32>,
) -> Option<Hint>
pub fn next_hint(
    n: i32,
    pieces: &[HintPiece],
    cuts_left: i32,
    preferred_id: Option<i32>,
    rescue: Option<&CoverPuzzle>,
    cuts_total: Option<i32>,
    limit: i32,                           // positional, not an options struct
) -> Option<Hint>
pub fn verify_plan(p: &CoverPuzzle) -> Result<(), String>
pub fn count_solutions(p: &CoverPuzzle, limit: i32) -> i32  // limit required
```

Use `false.into()` or `Cuttable::No` for uncuttable wholes; `Cuttable::Yes` to allow one seam; `Cuttable::Part` for fragments.

## Codec

```rust
pub const B62: &[u8]
pub const PALETTE_SIZE: i32 = 12
pub const BIN_OPENING: [i32; 8]           // [1, 8, 2, 3, 4, 5, 6, 7]

pub fn bin_round_lines(raw: &str) -> Vec<String>
pub fn shape_from(code: &str) -> (Vec<Cell>, i32, i32)   // tuple, not a struct
pub fn encode_shape(cells: &[Cell], w: i32, h: i32) -> String
pub fn decode_round(line: &str) -> CoverPuzzle
pub fn encode_round(p: &CoverPuzzle) -> String
pub fn sym_xy(x: i32, y: i32, n: i32, s: i32) -> Cell
pub fn sym_shape(cells: &[Cell], s: i32) -> (Vec<Cell>, i32, i32)
pub fn sym_round(p: &CoverPuzzle, s: i32, shift: i32, palette_size: i32) -> CoverPuzzle
pub fn rescue_puzzle(
    lines: &[String],
    t: i32,
    second_tile_n: Option<i32>,
    palette_size: Option<i32>,
) -> CoverPuzzle                          // positional options, not a struct
pub fn extract_bin_rounds_raw(bin_js_source: &str) -> Result<String, String>
```

## State (`Game`)

```rust
pub struct GamePiece {
    pub id: i32,
    pub block: i32,
    pub cells: Vec<Cell>,
    pub w: i32,
    pub h: i32,
    pub pos: Option<CellPos>,
    pub can_cut: bool,
    pub is_part: bool,
    pub discarded: bool,
    pub cut: Option<SeamIdx>,
    pub plan: Option<BodyPlan>,
}

pub fn cell_pos_key(x: i32, y: i32) -> String
pub fn game_from_puzzle(puz: &BuiltPuzzle) -> Game
pub fn game_from_round(p: &CoverPuzzle) -> Game

impl Game {
    pub fn new(n: i32, pieces: Vec<GamePiece>, cuts: i32, dead: Vec<i32>, rescue: Option<CoverPuzzle>) -> Self
    pub fn live(&self) -> Vec<&GamePiece>
    pub fn piece(&self, id: i32) -> Option<&GamePiece>
    pub fn piece_mut(&mut self, id: i32) -> Option<&mut GamePiece>
    pub fn occupied(&self, except_id: Option<i32>) -> HashSet<String>
    pub fn fits(&self, id: i32, x: i32, y: i32) -> bool
    pub fn place(&mut self, id: i32, x: i32, y: i32) -> bool
    pub fn remove(&mut self, id: i32) -> bool
    pub fn undo(&mut self) -> bool
    pub fn cut(&mut self, id: i32, seam: Seam) -> Option<Vec<GamePiece>>
    pub fn discard(&mut self, id: i32) -> bool
    pub fn filled(&self) -> i32
    pub fn cell_count(&self) -> i32
    pub fn is_full(&self) -> bool
    pub fn rescue_score(&self) -> i32
    pub fn hint(&self, preferred_id: Option<i32>) -> Option<Hint>
}
```

`Game` fields: `n`, `pieces`, `cuts_left`, `cuts_total`, `discarded`, `dead`, `rescue`. Mutation needs `let mut game`. `live()` returns borrowed pieces; copy `id` / `pos` before calling `place`. `hint(None)` — the preferred id is not optional-argument sugar, it is `Option<i32>`.
