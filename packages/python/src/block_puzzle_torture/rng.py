"""Mulberry32-style seeded PRNG used by the game generator."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from typing import TypeVar

from .jsbits import imul, to_i32, to_u32, usr

T = TypeVar("T")
Rng = Callable[[], float]


def rng_from(seed: int | float) -> Rng:
    a = [to_u32(seed) or 1]

    def r() -> float:
        a[0] = to_i32(a[0] + 0x6D2B79F5)
        t = imul(a[0] ^ usr(a[0], 15), 1 | a[0])
        t = to_i32(t + imul(t ^ usr(t, 7), 61 | t)) ^ t
        t = to_i32(t)
        return to_u32(t ^ usr(t, 14)) / 4294967296

    return r


def hash32(n: int | float) -> int:
    n = imul(to_i32(n) ^ 0x9E3779B9, 0x85EBCA6B)
    n = n ^ usr(n, 13)
    n = imul(n, 0xC2B2AE35)
    n = n ^ usr(n, 16)
    return to_u32(n)


def shuffled(arr: Sequence[T], r: Rng) -> list[T]:
    a = list(arr)
    for i in range(len(a) - 1, 0, -1):
        j = int(r() * (i + 1))
        a[i], a[j] = a[j], a[i]
    return a


def clamp(v: float, a: float = 0, b: float = 1) -> float:
    if v < a:
        return a
    if v > b:
        return b
    return v
