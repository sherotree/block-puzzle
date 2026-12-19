"""Shared type aliases for the Block Puzzle Torture core."""

from __future__ import annotations

from typing import Any, Callable, Literal, TypedDict

Cell = list[int]
Axis = Literal["v", "h"]
Rng = Callable[[], float]
Cuttable = bool | Literal["part"]


class CellPos(TypedDict):
    x: int
    y: int


class Seam(TypedDict):
    axis: Axis
    k: int


class NormShape(TypedDict):
    cells: list[Cell]
    w: int
    h: int
    x0: int
    y0: int


class Shape(TypedDict):
    offs: list[int]
    ax: int
    ay: int
    area: int


class SeamComponent(TypedDict):
    side: int
    cells: list[Cell]


class CutPart(TypedDict):
    cells: list[Cell]
    w: int
    h: int
    x0: int
    y0: int
    side: int
    shape: Shape


class CutOption(TypedDict):
    axis: Axis
    k: int
    parts: list[CutPart]


class SolverUnit(TypedDict):
    kind: Literal["whole", "part"]
    shape: Shape
    cuts: list[CutOption] | None
    minPart: int


class Placement(TypedDict, total=False):
    ui: int
    x: int
    y: int
    cut: int
    part: int


class SolveResult(TypedDict):
    ok: bool
    sol: list[Placement] | None
    aborted: bool
    nodes: int


class LevelSpec(TypedDict, total=False):
    L: int
    tier: int
    cuts: int
    src: Literal["data", "gen"]
    set: int
    t: int
    seed: int


KeepMap = dict[str, CellPos | None]
BodyPlan = dict[str, Any]
Hint = dict[str, Any]
HintPiece = dict[str, Any]
PuzzleBody = dict[str, Any]
CoverPuzzle = dict[str, Any]
BasePiece = dict[str, Any]
BuiltPuzzle = dict[str, Any]
GeneratedPiece = dict[str, Any]
GeneratedPuzzle = dict[str, Any]
