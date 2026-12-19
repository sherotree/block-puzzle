"""Compact bin-rescue codec matching `BIN_ROUNDS_RAW` in the browser game."""

from __future__ import annotations

import re
from typing import Any

from .geometry import cell_key, cut_options, norm_cells, parts_for, row_major
from .jsbits import shl1, to_base36, to_i32

B62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
PALETTE_SIZE = 12
BIN_OPENING = [1, 8, 2, 3, 4, 5, 6, 7]

KIND_NAME = {"h": "hole", "n": "nail", "s": "sog"}
KIND_CODE = {"hole": "h", "nail": "n", "sog": "s"}

Cell = list[int]
CoverPuzzle = dict[str, Any]


def bin_round_lines(raw: str) -> list[str]:
    return raw.strip().split("\n")


def shape_from(code: str) -> dict:
    w = int(code[0])
    h = int(code[1])
    m = int(code[2:], 36)
    cells: list[Cell] = []
    for y in range(h):
        for x in range(w):
            if m & shl1(y * w + x):
                cells.append([x, y])
    return {"cells": cells, "w": w, "h": h}


def encode_shape(cells: list[Cell], w: int, h: int) -> str:
    m = 0
    for x, y in cells:
        m = to_i32(m | shl1(y * w + x))
    return f"{w}{h}{to_base36(m)}"


def _cells_of(s: str) -> list[int]:
    return [B62.index(ch) for ch in s]


def _cells_to(indices: list[int]) -> str:
    return "".join(B62[i] for i in indices)


def _encode_plan(plan: dict) -> str:
    if plan["type"] == "decoy":
        return "d"
    if plan["type"] == "whole":
        return f"w{plan['pos']['x']}{plan['pos']['y']}"
    if plan["type"] == "parts":
        pos = plan["keep"]["0"]
        return f"p{pos['x']}{pos['y']}"
    idx = next(iter(plan["keep"]))
    pos = plan["keep"][idx]
    return f"c{plan['seam']['axis']}{plan['seam']['k']}{idx}{pos['x']}{pos['y']}"


def _flags_of(b: dict) -> int:
    return (1 if b.get("isPart") else 0) | (2 if b.get("hasFace") else 0) | (4 if b.get("canCut") else 0)


def decode_round(line: str) -> CoverPuzzle:
    head, *bs = line.split("|")
    hd = head.split(".")
    n = int(hd[0])
    bodies = []
    for s in bs:
        f = s.split(".")
        sh = shape_from(f[0])
        flags = int(f[1])
        color = B62.index(f[2])
        pc = f[3]
        b: dict[str, Any] = {
            "cells": sh["cells"],
            "w": sh["w"],
            "h": sh["h"],
            "isPart": bool(flags & 1),
            "hasFace": bool(flags & 2),
            "canCut": bool(flags & 4),
            "color": color,
            "plan": {"type": "decoy"},
        }
        if pc[0] == "d":
            b["plan"] = {"type": "decoy"}
        elif pc[0] == "w":
            b["plan"] = {"type": "whole", "pos": {"x": int(pc[1]), "y": int(pc[2])}}
        elif pc[0] == "p":
            b["plan"] = {"type": "parts", "keep": {"0": {"x": int(pc[1]), "y": int(pc[2])}}}
        else:
            b["plan"] = {
                "type": "cut",
                "seam": {"axis": pc[1], "k": int(pc[2])},
                "keep": {str(int(pc[3])): {"x": int(pc[4]), "y": int(pc[5])}},
            }
        if b["isPart"]:
            ss = shape_from(f[4])
            sm = f[5]
            b["src"] = {
                "cells": ss["cells"],
                "w": ss["w"],
                "h": ss["h"],
                "axis": sm[0],
                "k": int(sm[1]),
                "idx": int(sm[2]),
            }
        bodies.append(b)
    return {
        "n": n,
        "outside": _cells_of(hd[1]),
        "defects": _cells_of(hd[2]),
        "kinds": [KIND_NAME.get(k, k) for k in hd[3]],
        "cuts": int(hd[4]),
        "K": int(hd[5]),
        "bodies": bodies,
    }


def encode_round(p: CoverPuzzle) -> str:
    kinds = "".join(KIND_CODE.get(k, k[0]) for k in p["kinds"])
    head = f"{p['n']}.{_cells_to(p['outside'])}.{_cells_to(p['defects'])}.{kinds}.{p['cuts']}.{p['K']}"
    bodies = []
    for b in p["bodies"]:
        bits = [
            encode_shape(b["cells"], b["w"], b["h"]),
            str(_flags_of(b)),
            B62[b["color"]] if b["color"] < len(B62) else "0",
            _encode_plan(b["plan"]),
        ]
        if b.get("isPart") and b.get("src"):
            src = b["src"]
            bits.append(encode_shape(src["cells"], src["w"], src["h"]))
            bits.append(f"{src['axis']}{src['k']}{src['idx']}")
        bodies.append(".".join(bits))
    return "|".join([head, *bodies])


def sym_xy(x: int, y: int, n: int, s: int) -> Cell:
    if s & 4:
        x, y = y, x
    if s & 1:
        x = n - 1 - x
    if s & 2:
        y = n - 1 - y
    return [x, y]


def sym_shape(cells: list[Cell], s: int) -> dict:
    nc = norm_cells([sym_xy(x, y, 16, s) for x, y in cells])
    return {"cells": row_major(nc["cells"]), "w": nc["w"], "h": nc["h"]}


def sym_round(P: CoverPuzzle, s: int, shift: int, palette_size: int = PALETTE_SIZE) -> CoverPuzzle:
    n = P["n"]

    def cell(c: int) -> int:
        x, y = sym_xy(c % n, c // n, n, s)
        return y * n + x

    def abs_cells(cells: list[Cell], pos: dict) -> list[Cell]:
        return [sym_xy(pos["x"] + u, pos["y"] + v, n, s) for u, v in cells]

    bodies = []
    for b in P["bodies"]:
        sh = sym_shape(b["cells"], s)
        o: dict[str, Any] = {
            "cells": sh["cells"],
            "w": sh["w"],
            "h": sh["h"],
            "isPart": b["isPart"],
            "hasFace": b["hasFace"],
            "canCut": b["canCut"],
            "color": (b["color"] + shift) % palette_size,
            "plan": {"type": "decoy"},
        }
        pl = b["plan"]
        if pl["type"] == "decoy":
            o["plan"] = {"type": "decoy"}
        elif pl["type"] in ("whole", "parts"):
            pos0 = pl["pos"] if pl["type"] == "whole" else pl["keep"]["0"]
            nc = norm_cells(abs_cells(b["cells"], pos0))
            pos = {"x": nc["x0"], "y": nc["y0"]}
            o["plan"] = {"type": "whole", "pos": pos} if pl["type"] == "whole" else {"type": "parts", "keep": {"0": pos}}
        else:
            j0 = int(next(iter(pl["keep"])))
            kept = parts_for(b["cells"], pl["seam"]["axis"], pl["seam"]["k"])[j0]
            nc = norm_cells(abs_cells(kept["cells"], pl["keep"][str(j0)]))
            want = cell_key(nc["cells"])
            for c in cut_options(o["cells"], o["w"], o["h"]):
                j = next((i for i, pt in enumerate(c["parts"]) if cell_key(pt["cells"]) == want), -1)
                if j >= 0:
                    o["plan"] = {
                        "type": "cut",
                        "seam": {"axis": c["axis"], "k": c["k"]},
                        "keep": {str(j): {"x": nc["x0"], "y": nc["y0"]}},
                    }
                    break
        if b.get("isPart") and b.get("src"):
            ss = sym_shape(b["src"]["cells"], s)
            want = cell_key(o["cells"])
            for c in cut_options(ss["cells"], ss["w"], ss["h"]):
                j = next((i for i, pt in enumerate(c["parts"]) if cell_key(pt["cells"]) == want), -1)
                if j >= 0:
                    o["src"] = {
                        "cells": ss["cells"],
                        "w": ss["w"],
                        "h": ss["h"],
                        "axis": c["axis"],
                        "k": c["k"],
                        "idx": j,
                    }
                    break
        bodies.append(o)
    if any(not b.get("plan") or (b.get("isPart") and not b.get("src")) for b in bodies):
        return P
    return {
        "n": n,
        "outside": sorted(cell(c) for c in P["outside"]),
        "defects": [cell(c) for c in P["defects"]],
        "kinds": list(P["kinds"]),
        "cuts": P["cuts"],
        "K": P["K"],
        "bodies": bodies,
    }


def rescue_puzzle(lines: list[str], T: int, options: dict | None = None) -> CoverPuzzle:
    options = options or {}
    N = len(lines)
    palette_size = options.get("paletteSize", PALETTE_SIZE)
    if T <= N:
        second = options.get("secondTile") or {}
        source = T if second.get("n") == 6 else (BIN_OPENING[T - 1] if T - 1 < len(BIN_OPENING) else T)
        p = decode_round(lines[max(1, source) - 1])
        p["T"] = T
        return p
    i = T - 1 - N
    loop = N - 4
    base = 5 + (i % loop)
    cycle = i // loop
    p = sym_round(decode_round(lines[base - 1]), 1 + (cycle % 7), 7 * (cycle + 1), palette_size)
    p["T"] = T
    return p


def extract_bin_rounds_raw(bin_js_source: str) -> str:
    m = re.search(r"const BIN_ROUNDS_RAW = `([\s\S]*?)`;", bin_js_source)
    if not m:
        raise ValueError("BIN_ROUNDS_RAW not found")
    return m.group(1)
