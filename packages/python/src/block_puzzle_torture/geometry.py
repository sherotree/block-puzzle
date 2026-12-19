"""Polyomino geometry, seam cutting, and seeded growth."""

from __future__ import annotations

import json
from typing import TYPE_CHECKING

from .jsbits import js_round
from .rng import shuffled

if TYPE_CHECKING:
    from .rng import Rng

DIRS4: list[list[int]] = [[1, 0], [-1, 0], [0, 1], [0, -1]]

Cell = list[int]


def cell_key(cs: list[Cell]) -> str:
    return ";".join(sorted(f"{c[0]},{c[1]}" for c in cs))


def row_major(cs: list[Cell]) -> list[Cell]:
    return sorted(([c[0], c[1]] for c in cs), key=lambda a: (a[1], a[0]))


def norm_cells(cells: list[Cell]) -> dict:
    mx = min(c[0] for c in cells)
    my = min(c[1] for c in cells)
    cs = [[x - mx, y - my] for x, y in cells]
    return {
        "cells": cs,
        "w": max(c[0] for c in cs) + 1,
        "h": max(c[1] for c in cs) + 1,
        "x0": mx,
        "y0": my,
    }


def shape_key(cells: list[Cell]) -> str:
    best: str | None = None
    for t in range(8):
        c = []
        for x, y in cells:
            a, b = x, y
            if t & 1:
                a, b = b, a
            if t & 2:
                a = -a
            if t & 4:
                b = -b
            c.append([a, b])
        mx = min(p[0] for p in c)
        my = min(p[1] for p in c)
        k = json.dumps(
            sorted([[a - mx, b - my] for a, b in c], key=lambda p: (p[1], p[0])),
            separators=(",", ":"),
        )
        if best is None or k < best:
            best = k
    return best or ""


def outline_loops(cells: list[Cell]) -> list[list[Cell]]:
    keys = {f"{p[0]},{p[1]}" for p in cells}
    edges: dict[str, list[Cell]] = {}

    def edge(x: int, y: int, a: int, b: int) -> None:
        k = f"{x},{y}"
        edges.setdefault(k, []).append([a, b])

    for x, y in cells:
        if f"{x},{y - 1}" not in keys:
            edge(x, y, x + 1, y)
        if f"{x + 1},{y}" not in keys:
            edge(x + 1, y, x + 1, y + 1)
        if f"{x},{y + 1}" not in keys:
            edge(x + 1, y + 1, x, y + 1)
        if f"{x - 1},{y}" not in keys:
            edge(x, y + 1, x, y)

    loops: list[list[Cell]] = []
    while edges:
        start = next(iter(edges))
        key = start
        pts: list[Cell] = []
        while True:
            pts.append([int(v) for v in key.split(",")])
            es = edges[key]
            nxt = es.pop()
            key = f"{nxt[0]},{nxt[1]}"
            if not es:
                edges.pop(f"{pts[-1][0]},{pts[-1][1]}", None)
            if key == start:
                break
        n = len(pts)
        loops.append(
            [
                b
                for i, b in enumerate(pts)
                if pts[(i + n - 1) % n][0] != pts[(i + 1) % n][0]
                and pts[(i + n - 1) % n][1] != pts[(i + 1) % n][1]
            ]
        )
    return loops


def split_by_seam(cells: list[Cell], axis: str, k: int) -> list[dict]:
    def key(c: Cell) -> str:
        return f"{c[0]},{c[1]}"

    mmap = {key(c): c for c in cells}

    def side_of(c: Cell) -> int:
        return 1 if (c[0] if axis == "v" else c[1]) >= k else 0

    seen: set[str] = set()
    parts: list[dict] = []
    for c in cells:
        if key(c) in seen:
            continue
        comp: list[Cell] = []
        st: list[Cell] = [c]
        sd = side_of(c)
        seen.add(key(c))
        while st:
            x, y = st.pop()
            comp.append([x, y])
            for dx, dy in DIRS4:
                nk = f"{x + dx},{y + dy}"
                if nk in seen or nk not in mmap:
                    continue
                nc = mmap[nk]
                if side_of(nc) != sd:
                    continue
                seen.add(nk)
                st.append(nc)
        parts.append({"side": sd, "cells": comp})
    return parts


def shape_of(cells: list[Cell]) -> dict:
    cs = sorted(([c[0], c[1]] for c in cells), key=lambda a: (a[1], a[0]))
    ax, ay = cs[0][0], cs[0][1]
    offs: list[int] = []
    for x, y in cs:
        offs.append(x)
        offs.append(y)
    return {"offs": offs, "ax": ax, "ay": ay, "area": len(cs)}


def parts_for(cells: list[Cell], axis: str, k: int) -> list[dict]:
    out = []
    for pc in split_by_seam(cells, axis, k):
        nc = norm_cells(pc["cells"])
        out.append(
            {
                "cells": nc["cells"],
                "w": nc["w"],
                "h": nc["h"],
                "x0": nc["x0"],
                "y0": nc["y0"],
                "side": pc["side"],
                "shape": shape_of(nc["cells"]),
            }
        )
    return out


def cut_options(cells: list[Cell], w: int, h: int) -> list[dict]:
    opts = []
    for k in range(1, w):
        opts.append({"axis": "v", "k": k, "parts": parts_for(cells, "v", k)})
    for k in range(1, h):
        opts.append({"axis": "h", "k": k, "parts": parts_for(cells, "h", k)})
    return opts


def random_poly(size: int, r: Rng) -> dict:
    for _tries in range(60):
        cells: list[Cell] = [[0, 0]]
        has = {"0,0"}
        while len(cells) < size:
            cand: list[list[int]] = []
            for x, y in cells:
                for dx, dy in DIRS4:
                    k = f"{x + dx},{y + dy}"
                    if k in has:
                        continue
                    nb = 0
                    for ex, ey in DIRS4:
                        if f"{x + dx + ex},{y + dy + ey}" in has:
                            nb += 1
                    cand.append([x + dx, y + dy, nb])
            tot = 0.0
            ws: list[float] = []
            for c in cand:
                w = 1.0 if c[2] == 1 else 2.2
                tot += w
                ws.append(w)
            pick = r() * tot
            i = 0
            while i < len(ws) - 1 and pick > ws[i]:
                pick -= ws[i]
                i += 1
            cells.append([cand[i][0], cand[i][1]])
            has.add(f"{cand[i][0]},{cand[i][1]}")
        nc = norm_cells(cells)
        if nc["w"] <= 5 and nc["h"] <= 5:
            return nc
    return norm_cells([[0, 0], [1, 0], [2, 0], [2, 1]])


def partition(n: int, k: int, r: Rng) -> list[list[Cell]] | None:
    N = n * n
    owner = [-1] * N
    size = [0] * k
    order = shuffled(list(range(N)), r)
    seeds: list[int] = []
    min_d = max(1, js_round(n / (k ** 0.5)))
    while min_d >= 0:
        seeds = []
        for c in order:
            if len(seeds) == k:
                break
            if all(
                abs(s % n - c % n) + abs((s // n) - (c // n)) > min_d for s in seeds
            ):
                seeds.append(c)
        if len(seeds) == k:
            break
        min_d -= 1
    if len(seeds) < k:
        return None
    for i, c in enumerate(seeds):
        owner[c] = i
        size[i] = 1
    rem = N - k
    while rem > 0:
        cands: list[list[int]] = []
        for c in range(N):
            if owner[c] != -1:
                continue
            x = c % n
            y = c // n
            nb: list[int] = []
            if x > 0:
                nb.append(c - 1)
            if x < n - 1:
                nb.append(c + 1)
            if y > 0:
                nb.append(c - n)
            if y < n - 1:
                nb.append(c + n)
            for d in nb:
                if owner[d] >= 0:
                    cands.append([owner[d], c])
        if not cands:
            return None
        tot = 0.0
        ws: list[float] = []
        for o, _c in cands:
            w = 1 / (size[o] ** 1.7)
            tot += w
            ws.append(w)
        pick = r() * tot
        i = 0
        while i < len(ws) - 1 and pick > ws[i]:
            pick -= ws[i]
            i += 1
        o, c = cands[i]
        owner[c] = o
        size[o] += 1
        rem -= 1
    regions: list[list[Cell]] = [[] for _ in range(k)]
    for c in range(N):
        regions[owner[c]].append([c % n, c // n])
    return regions
