"""JavaScript ToInt32 / unsigned-shift / imul helpers."""

from __future__ import annotations

import math


def to_i32(n: int | float) -> int:
    n = int(n) & 0xFFFFFFFF
    if n >= 0x80000000:
        n -= 0x100000000
    return n


def to_u32(n: int | float) -> int:
    return int(n) & 0xFFFFFFFF


def imul(a: int | float, b: int | float) -> int:
    return to_i32(to_i32(a) * to_i32(b))


def usr(n: int | float, bits: int) -> int:
    """JS `>>>` unsigned right shift."""
    return (to_u32(n) >> (bits & 31)) & 0xFFFFFFFF


def shl1(j: int) -> int:
    """JS `1 << j` (shift count masked to 5 bits, result ToInt32)."""
    return to_i32(1 << (j & 31))


def js_or32(a: int, b: int) -> int:
    return to_i32(to_i32(a) | to_i32(b))


def js_and32(a: int, b: int) -> int:
    return to_i32(to_i32(a) & to_i32(b))


def js_round(x: float) -> int:
    """JS `Math.round`: half away from zero toward +Infinity."""
    return math.floor(x + 0.5)


def to_base36(n: int) -> str:
    """JS `Number#toString(36)` for a ToInt32 bitmask."""
    n = to_i32(n)
    if n < 0:
        return "-" + to_base36(-n)
    if n == 0:
        return "0"
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    out: list[str] = []
    while n:
        out.append(digits[n % 36])
        n //= 36
    return "".join(reversed(out))
