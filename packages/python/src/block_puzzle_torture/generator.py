"""Seeded level generator matching the browser game."""

from __future__ import annotations

import math
from typing import Any

from .geometry import DIRS4, norm_cells, partition, random_poly, shape_key
from .jsbits import to_i32, to_u32
from .puzzles_data import PUZZLES
from .rng import clamp, hash32, rng_from, shuffled
from .solver import solve_tiling, solver_unit

Cell = list[int]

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
SET_ORDER = [
    shuffled([0, 1, 2, 3, 4, 5, 6, 7], rng_from(hash32(t * 101 + 7))) for t in range(len(TIERS))
]
MAX_EXTENT = 5


def decode_form(form: str, t: int) -> list[Cell]:
    cells: list[Cell] = []
    for y, row in enumerate(form.split("/")):
        for x, c in enumerate(row):
            if c == "1":
                cells.append(
                    [
                        (y if t & 1 else x) * (-1 if t & 2 else 1),
                        (x if t & 1 else y) * (-1 if t & 4 else 1),
                    ]
                )
    mx = min(p[0] for p in cells)
    my = min(p[1] for p in cells)
    return [[x - mx, y - my] for x, y in cells]


def tier_of(L: int) -> int:
    if L <= len(RAMP):
        return RAMP[L - 1]
    r = rng_from(hash32(L * 7919 + 13))()
    acc = 0.0
    for i, w in enumerate(POST_W):
        acc += w
        if r < acc:
            return i
    return 5


def cuts_for(L: int, tier: int) -> int:
    if L <= 1:
        return 0
    return 2 if tier >= 4 else 1


def level_spec(L: int) -> dict:
    tier = tier_of(L)
    idx = 0
    if L <= len(RAMP):
        idx = len([x for x in RAMP[: L - 1] if x == tier])
    else:
        idx = 3
        for l in range(len(RAMP) + 1, L):
            if tier_of(l) == tier:
                idx += 1
    seed = hash32(L * 977 + 3)
    cuts = cuts_for(L, tier)
    if idx < 8:
        return {
            "L": L,
            "tier": tier,
            "cuts": cuts,
            "src": "data",
            "set": SET_ORDER[tier][idx],
            "t": int(rng_from(seed)() * 8),
            "seed": seed,
        }
    return {"L": L, "tier": tier, "cuts": cuts, "src": "gen", "seed": seed}


def data_puzzle(spec: dict) -> dict:
    st = PUZZLES[spec["tier"]]
    sett = st["sets"][spec["set"]]
    t = spec["t"]
    pieces = []
    for fi, form in enumerate(sett):
        cells = decode_form(form, t)
        w = max(c[0] for c in cells) + 1
        h = max(c[1] for c in cells) + 1
        sols = []
        for layout in st["answers"][spec["set"]]:
            p = layout[fi] if fi < len(layout) else None
            if not p:
                sols.append(None)
                continue
            x, y = ([p[1], p[0]] if t & 1 else list(p))
            sols.append(
                {
                    "x": (st["n"] - x - w) if t & 2 else x,
                    "y": (st["n"] - y - h) if t & 4 else y,
                }
            )
        pieces.append({"cells": cells, "w": w, "h": h, "sols": sols})
    return {"n": st["n"], "pieces": pieces}


def generate_puzzle(spec: dict) -> dict:
    n, k, left = TIERS[spec["tier"]]["n"], TIERS[spec["tier"]]["k"], TIERS[spec["tier"]]["left"]
    r = rng_from(spec["seed"])
    max_size = min(9, math.ceil(n * n / k * 1.55))
    min_size = 3
    for _attempt in range(600):
        regions = partition(n, k, r)
        if not regions:
            continue
        shapes = [norm_cells(reg) for reg in regions]
        if any(
            s["cells"].__len__() < min_size or len(s["cells"]) > max_size or s["w"] > 5 or s["h"] > 5
            for s in shapes
        ):
            continue
        keys = [shape_key(s["cells"]) for s in shapes]
        if len(set(keys)) < len(shapes) - 1:
            continue
        decoys = []
        for _i in range(left):
            base = len(shapes[int(r() * len(shapes))]["cells"])
            size = int(clamp(base + (0 if r() < 0.5 else (-1 if r() < 0.5 else 1)), min_size, max_size))
            decoys.append(random_poly(size, r))
        pieces = [
            {"cells": s["cells"], "w": s["w"], "h": s["h"], "sols": [{"x": s["x0"], "y": s["y0"]}]}
            for s in shapes
        ] + [
            {"cells": d["cells"], "w": d["w"], "h": d["h"], "sols": [None]} for d in decoys
        ]
        return {"n": n, "pieces": pieces}
    return data_puzzle({"tier": spec["tier"], "set": spec["seed"] % 8, "t": spec["seed"] % 8})


def _copy_pieces(pieces: list[dict]) -> list[dict]:
    return [{**q} for q in pieces]


def protrude(pieces: list[dict], r) -> list[dict] | None:
    idx = shuffled(
        [
            i
            for i, p in enumerate(pieces)
            if p.get("sol") and not p.get("mod") and len(p["cells"]) <= 7
        ],
        r,
    )
    for i in idx:
        P = pieces[i]
        for direction in shuffled(["R", "L", "D", "U"], r):
            if direction == "R":
                starts = [[c[0] + 1, c[1]] for c in P["cells"] if c[0] == P["w"] - 1]
            elif direction == "L":
                starts = [[c[0] - 1, c[1]] for c in P["cells"] if c[0] == 0]
            elif direction == "D":
                starts = [[c[0], c[1] + 1] for c in P["cells"] if c[1] == P["h"] - 1]
            else:
                starts = [[c[0], c[1] - 1] for c in P["cells"] if c[1] == 0]

            def in_half(cell: Cell, d: str = direction, pw: int = P["w"], ph: int = P["h"]) -> bool:
                x, y = cell
                if d == "R":
                    return x >= pw
                if d == "L":
                    return x < 0
                if d == "D":
                    return y >= ph
                return y < 0

            for _tr in range(4):
                sz = 1 if r() < 0.28 else (2 if r() < 0.62 else 3)
                st = starts[int(r() * len(starts))]
                X: list[Cell] = [st]
                xs = {f"{st[0]},{st[1]}"}
                while len(X) < sz:
                    cand: list[Cell] = []
                    for x, y in X:
                        for dx, dy in DIRS4:
                            c = [x + dx, y + dy]
                            if not in_half(c) or f"{c[0]},{c[1]}" in xs:
                                continue
                            cand.append(c)
                    if not cand:
                        break
                    c = cand[int(r() * len(cand))]
                    X.append(c)
                    xs.add(f"{c[0]},{c[1]}")
                nc = norm_cells(P["cells"] + X)
                if nc["w"] > MAX_EXTENT or nc["h"] > MAX_EXTENT:
                    continue
                if direction == "R":
                    seam = {"axis": "v", "k": P["w"] - nc["x0"]}
                elif direction == "L":
                    seam = {"axis": "v", "k": -nc["x0"]}
                elif direction == "D":
                    seam = {"axis": "h", "k": P["h"] - nc["y0"]}
                else:
                    seam = {"axis": "h", "k": -nc["y0"]}
                out = pieces[:]
                keep_side = 0 if direction in ("R", "D") else 1
                out[i] = {
                    "cells": nc["cells"],
                    "w": nc["w"],
                    "h": nc["h"],
                    "sol": None,
                    "mod": {
                        "type": "extra",
                        "seam": seam,
                        "keep": {str(keep_side): P["sol"]},
                    },
                }
                return out
    return None


def merge_pair(pieces: list[dict], r) -> list[dict] | None:
    idx = shuffled([i for i, p in enumerate(pieces) if p.get("sol") and not p.get("mod")], r)
    for a in range(len(idx)):
        for b in range(a + 1, len(idx)):
            A = pieces[idx[a]]
            B = pieces[idx[b]]
            if len(A["cells"]) + len(B["cells"]) > 10:
                continue
            ca = [[x + A["sol"]["x"], y + A["sol"]["y"]] for x, y in A["cells"]]
            cb = [[x + B["sol"]["x"], y + B["sol"]["y"]] for x, y in B["cells"]]
            sa = {f"{c[0]},{c[1]}" for c in ca}
            sb = {f"{c[0]},{c[1]}" for c in cb}
            seam = None
            first = None
            second = None

            def mx(cs: list[Cell], fn) -> int:
                return fn(c[0] for c in cs)

            def my(cs: list[Cell], fn) -> int:
                return fn(c[1] for c in cs)

            pairs = ((ca, cb, sb, A, B), (cb, ca, sa, B, A))
            for P, Q, qs, pp, qq in pairs:
                if mx(P, max) + 1 == mx(Q, min):
                    k = mx(Q, min)
                    if any(x == k - 1 and f"{k},{y}" in qs for x, y in P):
                        seam = {"axis": "v", "k": k}
                        first, second = pp, qq
                        break
                if my(P, max) + 1 == my(Q, min):
                    k = my(Q, min)
                    if any(y == k - 1 and f"{x},{k}" in qs for x, y in P):
                        seam = {"axis": "h", "k": k}
                        first, second = pp, qq
                        break
            if not seam:
                continue
            nc = norm_cells(ca + cb)
            if nc["w"] > MAX_EXTENT or nc["h"] > MAX_EXTENT:
                continue
            s2 = {"axis": seam["axis"], "k": seam["k"] - (nc["x0"] if seam["axis"] == "v" else nc["y0"])}
            out = [p for i, p in enumerate(pieces) if i != idx[a] and i != idx[b]]
            out.append(
                {
                    "cells": nc["cells"],
                    "w": nc["w"],
                    "h": nc["h"],
                    "sol": None,
                    "mod": {
                        "type": "merge",
                        "seam": s2,
                        "keep": {"0": first["sol"], "1": second["sol"]},
                    },
                }
            )
            return out
    return None


def with_cuts(base: dict, need: int, r) -> dict | None:
    n = base["n"]
    for _attempt in range(30):
        pieces = _copy_pieces(base["pieces"])
        ok = True
        for _c in range(need):
            nxt = None
            if r() < 0.3:
                nxt = merge_pair(pieces, r)
            if not nxt:
                nxt = protrude(pieces, r)
            if not nxt:
                ok = False
                break
            pieces = nxt
        if not ok:
            continue
        units0 = [solver_unit(q["cells"], q["w"], q["h"], False) for q in pieces]
        r0 = solve_tiling(n, None, units0, 0, 40000)
        if r0["ok"]:
            continue
        return {"n": n, "pieces": pieces, "cuts": need}
    return None


def _to_base(puz: dict) -> dict:
    return {
        "n": puz["n"],
        "pieces": [
            {"cells": q["cells"], "w": q["w"], "h": q["h"], "sol": q["sols"][0] or None}
            for q in puz["pieces"]
        ],
    }


def build_puzzle(spec: dict) -> dict:
    if spec["src"] == "data":
        puz = data_puzzle({"tier": spec["tier"], "set": spec["set"], "t": spec["t"]})
    else:
        puz = generate_puzzle(spec)
    base = _to_base(puz)
    need = spec.get("cuts") or 0
    if not need:
        return {"n": base["n"], "pieces": base["pieces"], "cuts": 0}
    r = rng_from(to_u32(to_i32(spec["seed"]) ^ to_i32(0x2C1B3C6D)))
    res = with_cuts(base, need, r)
    s = 1
    while not res and s < 8:
        res = with_cuts(
            _to_base(generate_puzzle({"tier": spec["tier"], "seed": hash32(spec["seed"] + s * 7919)})),
            need,
            r,
        )
        s += 1
    return res or {"n": base["n"], "pieces": base["pieces"], "cuts": need}


def puzzle_for_level(L: int) -> dict:
    return build_puzzle(level_spec(L))
