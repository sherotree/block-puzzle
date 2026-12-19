# TypeScript / JavaScript API (`block-puzzle-torture@0.1.0`)

Install: `npm install block-puzzle-torture` or `deno add jsr:@sherotree/block-puzzle-torture`.

Node 18+. ESM only. JSR import: `jsr:@sherotree/block-puzzle-torture`.

Live Demo: https://www.blockpuzzletorture.store/

## Imports

```ts
import { generatePuzzle, Game } from "block-puzzle-torture";
import { cutOptions } from "block-puzzle-torture/geometry";
```

| Import | Contents |
| --- | --- |
| `block-puzzle-torture` | everything |
| `block-puzzle-torture/geometry` | `normCells`, `shapeKey`, `outlineLoops`, `splitBySeam`, `partsFor`, `cutOptions`, `randomPoly`, `partition` |
| `block-puzzle-torture/solver` | `solverUnit`, `solveTiling`, `regionsOK`, `countSolutions`, `verifyPlan`, `nextHint` |
| `block-puzzle-torture/generator` | `rngFrom`, `generatePuzzle`, `withCuts`, `mergePair`, `buildPuzzle`, `levelSpec` |
| `block-puzzle-torture/codec` | `decodeRound`, `encodeRound`, `rescuePuzzle` |
| `block-puzzle-torture/state` | `Game`, `gameFromPuzzle`, `gameFromRound` |

JSR subpaths are the same (`jsr:@sherotree/block-puzzle-torture/geometry`, …).

Root also re-exports RNG helpers (`rngFrom`, `hash32`, `shuffled`, `clamp`) and extra solver/codec/generator names listed below.

## Types (`types.ts`)

```ts
type Cell = [number, number];           // [x, y]
type Axis = "v" | "h";
interface CellPos { x: number; y: number }
interface Seam { axis: Axis; k: number }
type Rng = () => number;                // unit interval
type Cuttable = boolean | "part";       // true = one-seam cuts; "part" = already-cut fragment
```

`NormShape`: `{ cells, w, h, x0, y0 }`.  
`Shape`: `{ offs: Int8Array, ax, ay, area }` (row-major packed offsets).  
`SeamComponent`: `{ side: number, cells: Cell[] }`.  
`CutPart`: `{ cells, w, h, x0, y0, side, shape }`.  
`CutOption`: `{ axis, k, parts: CutPart[] }`.  
`SolverUnit`: `{ kind: "whole" | "part", shape, cuts: CutOption[] | null, minPart: number }`.  
`Placement`: `{ ui, x, y, cut?: number, part?: number }`.  
`SolveResult`: `{ ok: boolean, sol: Placement[] | null, aborted: boolean, nodes: number }`.  
`TierSpec`: `{ n, k, left }`.  
`LevelSpec`: `{ L, tier, cuts, src: "data" | "gen", set?: number, t?: number, seed }`.  
`GeneratedPiece`: `{ cells, w, h, sols: Array<CellPos | null> }` — `sols[0]` is the intended placement; `null` is a decoy.  
`GeneratedPuzzle`: `{ n, pieces: GeneratedPiece[] }`.  
`BasePiece`: `{ cells, w, h, sol: CellPos | null, mod?: CutMod | null }`.  
`CutMod`: `{ type: "extra" | "merge", seam: Seam, keep: Record<string, CellPos | null> }`.  
`BuiltPuzzle`: `{ n, pieces: BasePiece[], cuts: number }`.  
`BodyPlan`:
- `{ type: "decoy" }`
- `{ type: "whole", pos: CellPos }`
- `{ type: "parts", keep: Record<string, CellPos> }`
- `{ type: "cut", seam: Seam, keep: Record<string, CellPos> }`
`PuzzleBody`: `{ cells, w, h, isPart, hasFace, canCut, color, plan, src? }`.  
`CoverPuzzle`: `{ n, outside: number[], defects: number[], kinds: string[], cuts, K, bodies }`.  
`RescuePuzzle` extends `CoverPuzzle` with `{ T: number }`.  
`Hint`:
- `{ kind: "place", pieceId: number, pos: CellPos }`
- `{ kind: "cut", pieceId: number, seam: Seam }`
- `{ kind: "remove", pieceId: number }`
- `{ kind: "stuck" }` | `{ kind: "unknown" }`
`HintPiece`: `{ id, block, cells, w, h, pos: CellPos | null, canCut, isPart, discarded?, cut?, plan? }`.  
`GamePiece`: `{ id, block, cells, w, h, pos, canCut, isPart, discarded, cut?, plan? }`.  
`GameInit`: `{ n, pieces, cuts?, dead?, rescue? }`.

## Geometry

```ts
DIRS4: readonly Cell[]                    // [[1,0],[-1,0],[0,1],[0,-1]]
cellKey(cs: readonly Cell[]): string
rowMajor(cs: readonly Cell[]): Cell[]
normCells(cells: readonly Cell[]): NormShape
shapeKey(cells: readonly Cell[]): string  // rotation/reflection invariant
outlineLoops(cells: readonly Cell[]): Cell[][]
splitBySeam(cells: readonly Cell[], axis: Axis, k: number): SeamComponent[]
shapeOf(cells: readonly Cell[]): Shape
partsFor(cells: readonly Cell[], axis: Axis, k: number): CutPart[]
cutOptions(cells: readonly Cell[], w: number, h: number): CutOption[]
randomPoly(size: number, r: Rng): NormShape
partition(n: number, k: number, r: Rng): Cell[][] | null
```

`axis === "v"` cuts between columns `k-1` and `k`; `"h"` between rows.

## RNG / generator

```ts
rngFrom(seed: number): Rng                // Mulberry32-style; seed 0 becomes 1
hash32(n: number): number                 // unsigned 32-bit
shuffled<T>(arr: readonly T[], r: Rng): T[]
clamp(v: number, a?: number, b?: number): number  // defaults [0, 1]

TIERS: readonly TierSpec[]
// [ {n:4,k:3,left:2}, {n:4,k:4,left:2}, {n:5,k:4,left:2},
//   {n:5,k:5,left:3}, {n:6,k:6,left:3}, {n:7,k:7,left:4} ]
RAMP: readonly number[]                   // 18 entries, tiers 0..5
POST_W: readonly number[]
SET_ORDER: readonly (readonly number[])[]
MAX_EXTENT = 5

decodeForm(form: string, t: number): Cell[]
tierOf(L: number): number
cutsFor(L: number, tier: number): number
levelSpec(L: number): LevelSpec
dataPuzzle(spec: { tier: number; set: number; t: number }): GeneratedPuzzle
generatePuzzle(spec: { tier: number; seed: number }): GeneratedPuzzle
protrude(pieces: readonly BasePiece[], r: Rng): BasePiece[] | null
mergePair(pieces: readonly BasePiece[], r: Rng): BasePiece[] | null
withCuts(base: BasePuzzle, need: number, r: Rng): BuiltPuzzle | null
buildPuzzle(spec: LevelSpec): BuiltPuzzle
puzzleForLevel(L: number): BuiltPuzzle    // buildPuzzle(levelSpec(L))
```

`t` bits on authored forms: `1` swap xy, `2` flip-x, `4` flip-y.

## Solver

```ts
solverUnit(cells: readonly Cell[], w: number, h: number, cuttable: Cuttable): SolverUnit
regionsOK(n: number, grid: Uint8Array, minArea: number): boolean
solveTiling(
  n: number,
  occ: Uint8Array | null,
  unitsIn: readonly SolverUnit[],
  cutsLeft: number,
  limit?: number,                         // default 300000
): SolveResult
findHint(
  n: number,
  pieces: readonly HintPiece[],
  cutsLeft: number,
  preferredId?: number,
  limit?: number,                         // default 90000
): Hint | null
rescueAnswer(p: CoverPuzzle): RescueAnswer
plannedRescueHint(
  n: number,
  pieces: readonly HintPiece[],
  puzzle: CoverPuzzle,
  cutsLeft: number,
  preferredId?: number,
): Hint | null
hintAfterCut(
  n: number,
  pieces: readonly HintPiece[],
  dead: readonly number[],
  K: number,
  cutsLeft: number,
  preferredId?: number,
): Hint | null
nextHint(
  n: number,
  pieces: readonly HintPiece[],
  cutsLeft: number,
  options?: {
    preferredId?: number;
    rescue?: CoverPuzzle;
    cutsTotal?: number;
    limit?: number;
  },
): Hint | null
verifyPlan(p: CoverPuzzle): void          // throws Error
countSolutions(p: CoverPuzzle, limit?: number): number  // default 2
```

`occ` is an `n*n` occupancy grid (`1` = blocked / defective). Pieces never rotate.

## Codec

```ts
B62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
PALETTE_SIZE = 12
BIN_OPENING: readonly number[]            // [1, 8, 2, 3, 4, 5, 6, 7]

binRoundLines(raw: string): string[]
shapeFrom(code: string): { cells: Cell[]; w: number; h: number }
encodeShape(cells: readonly Cell[], w: number, h: number): string
decodeRound(line: string): CoverPuzzle
encodeRound(p: CoverPuzzle): string
symXY(x: number, y: number, n: number, s: number): Cell
symShape(cells: readonly Cell[], s: number): { cells: Cell[]; w: number; h: number }
symRound(P: CoverPuzzle, s: number, shift: number, paletteSize?: number): CoverPuzzle
rescuePuzzle(
  lines: readonly string[],
  T: number,
  options?: { secondTile?: { n: number }; paletteSize?: number },
): RescuePuzzle
extractBinRoundsRaw(binJsSource: string): string  // throws if missing
```

Compact line: `head|body|body…` with `head: n.outside.faults.kinds.cuts.K` (cell indices in base 62, kinds `h`/`n`/`s`) and `body: shape.flags.colour.plan[.srcShape.srcSeam]`.

## State (`Game`)

```ts
cellPosKey(x: number, y: number): string  // "x,y"
gameFromPuzzle(puz: BuiltPuzzle): Game
gameFromRound(p: CoverPuzzle): Game

class Game {
  n: number
  pieces: GamePiece[]
  cutsLeft: number
  cutsTotal: number
  discarded: number
  dead: number[]
  rescue: CoverPuzzle | null

  constructor(init: GameInit)
  live(): GamePiece[]
  piece(id: number): GamePiece | undefined
  occupied(exceptId?: number): Set<string>
  fits(id: number, x: number, y: number): boolean
  place(id: number, x: number, y: number): boolean
  remove(id: number): boolean
  undo(): boolean
  cut(id: number, seam: Seam): GamePiece[] | null
  discard(id: number): boolean
  filled(): number
  cellCount(): number
  isFull(): boolean
  rescueScore(): number
  hint(preferredId?: number): Hint | null
}
```

`cut` requires the piece off the board. Fragments keep the same `block`. `undo` is disabled after any discard.
