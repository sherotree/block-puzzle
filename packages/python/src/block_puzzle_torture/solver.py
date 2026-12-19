"""Exact-cover solver, uniqueness, and next-step hints."""

from __future__ import annotations

import math
from typing import Any

from .geometry import cell_key, cut_options, parts_for, shape_of
from .jsbits import js_or32, shl1, to_i32

Cell = list[int]
Hint = dict[str, Any]
HintPiece = dict[str, Any]
CoverPuzzle = dict[str, Any]


def solver_unit(cells: list[Cell], w: int, h: int, cuttable: bool | str) -> dict:
    u: dict[str, Any] = {
        "kind": "part" if cuttable == "part" else "whole",
        "shape": shape_of(cells),
        "cuts": None,
        "minPart": 99,
    }
    if cuttable is True:
        u["cuts"] = cut_options(cells, w, h)
        for c in u["cuts"]:
            for p in c["parts"]:
                u["minPart"] = min(u["minPart"], p["shape"]["area"])
    return u


def regions_ok(n: int, grid: list[int] | bytearray, min_area: int) -> bool:
    if min_area <= 1:
        return True
    N = n * n
    seen = [0] * N
    stack = [0] * N
    for s in range(N):
        if grid[s] or seen[s]:
            continue
        top = 0
        cnt = 0
        stack[top] = s
        top += 1
        seen[s] = 1
        while top:
            top -= 1
            c = stack[top]
            cnt += 1
            x = c % n
            y = c // n
            if x > 0 and not grid[c - 1] and not seen[c - 1]:
                seen[c - 1] = 1
                stack[top] = c - 1
                top += 1
            if x < n - 1 and not grid[c + 1] and not seen[c + 1]:
                seen[c + 1] = 1
                stack[top] = c + 1
                top += 1
            if y > 0 and not grid[c - n] and not seen[c - n]:
                seen[c - n] = 1
                stack[top] = c - n
                top += 1
            if y < n - 1 and not grid[c + n] and not seen[c + n]:
                seen[c + n] = 1
                stack[top] = c + n
                top += 1
        if cnt < min_area:
            return False
    return True


def solve_tiling(
    n: int,
    occ: list[int] | bytearray | None,
    units_in: list[dict],
    cuts_left: int,
    limit: int = 300000,
) -> dict:
    N = n * n
    grid = [0] * N
    if occ is not None:
        for i, v in enumerate(occ):
            grid[i] = int(v)
    order = sorted(range(len(units_in)), key=lambda i: -units_in[i]["shape"]["area"])
    units = [units_in[i] for i in order]
    U = len(units)
    used = [0] * U
    cut_sel = [-1] * U
    pused: list[list[int] | None] = []
    for u in units:
        if u["cuts"]:
            pused.append([0] * max(1, max(len(c["parts"]) for c in u["cuts"])))
        else:
            pused.append(None)
    sol: list[dict] = []
    nodes = 0
    aborted = False

    def fits(sh: dict, ox: int, oy: int) -> bool:
        o = sh["offs"]
        for j in range(0, len(o), 2):
            x = ox + o[j]
            y = oy + o[j + 1]
            if x < 0 or y < 0 or x >= n or y >= n or grid[y * n + x]:
                return False
        return True

    def put(sh: dict, ox: int, oy: int, v: int) -> None:
        o = sh["offs"]
        for j in range(0, len(o), 2):
            grid[(oy + o[j + 1]) * n + ox + o[j]] = v

    def min_area(cl: int) -> int:
        m = 99
        for i in range(U):
            u = units[i]
            if u["kind"] == "part":
                if not used[i] and u["shape"]["area"] < m:
                    m = u["shape"]["area"]
                continue
            if cut_sel[i] >= 0:
                ps = u["cuts"][cut_sel[i]]["parts"]
                for j, p in enumerate(ps):
                    if not pused[i][j] and p["shape"]["area"] < m:
                        m = p["shape"]["area"]
                continue
            if used[i]:
                continue
            if u["shape"]["area"] < m:
                m = u["shape"]["area"]
            if cl > 0 and u["cuts"] and u["minPart"] < m:
                m = u["minPart"]
        return m

    def rec(i0: int, cl: int) -> bool:
        nonlocal nodes, aborted
        nodes += 1
        if nodes > limit:
            aborted = True
            return False
        i = i0
        while i < N and grid[i]:
            i += 1
        if i >= N:
            return True
        if not regions_ok(n, grid, min_area(cl)):
            return False
        tx = i % n
        ty = i // n
        for ui in range(U):
            u = units[ui]
            if u["kind"] == "part":
                if used[ui]:
                    continue
                sh = u["shape"]
                ox = tx - sh["ax"]
                oy = ty - sh["ay"]
                if not fits(sh, ox, oy):
                    continue
                used[ui] = 1
                put(sh, ox, oy, 1)
                sol.append({"ui": ui, "x": ox, "y": oy})
                if rec(i + 1, cl):
                    return True
                sol.pop()
                put(sh, ox, oy, 0)
                used[ui] = 0
                if aborted:
                    return False
                continue
            if cut_sel[ui] >= 0:
                ps = u["cuts"][cut_sel[ui]]["parts"]
                for j, part in enumerate(ps):
                    if pused[ui][j]:
                        continue
                    sh = part["shape"]
                    ox = tx - sh["ax"]
                    oy = ty - sh["ay"]
                    if not fits(sh, ox, oy):
                        continue
                    pused[ui][j] = 1
                    put(sh, ox, oy, 1)
                    sol.append({"ui": ui, "cut": cut_sel[ui], "part": j, "x": ox, "y": oy})
                    if rec(i + 1, cl):
                        return True
                    sol.pop()
                    put(sh, ox, oy, 0)
                    pused[ui][j] = 0
                    if aborted:
                        return False
                continue
            if used[ui]:
                continue
            sh = u["shape"]
            ox = tx - sh["ax"]
            oy = ty - sh["ay"]
            if fits(sh, ox, oy):
                used[ui] = 1
                put(sh, ox, oy, 1)
                sol.append({"ui": ui, "x": ox, "y": oy})
                if rec(i + 1, cl):
                    return True
                sol.pop()
                put(sh, ox, oy, 0)
                used[ui] = 0
                if aborted:
                    return False
            if cl > 0 and u["cuts"]:
                for c, cut in enumerate(u["cuts"]):
                    ps = cut["parts"]
                    for j, part in enumerate(ps):
                        sh = part["shape"]
                        ox = tx - sh["ax"]
                        oy = ty - sh["ay"]
                        if not fits(sh, ox, oy):
                            continue
                        cut_sel[ui] = c
                        for t in range(len(pused[ui])):
                            pused[ui][t] = 0
                        pused[ui][j] = 1
                        put(sh, ox, oy, 1)
                        sol.append({"ui": ui, "cut": c, "part": j, "x": ox, "y": oy})
                        if rec(i + 1, cl - 1):
                            return True
                        sol.pop()
                        put(sh, ox, oy, 0)
                        pused[ui][j] = 0
                        cut_sel[ui] = -1
                        if aborted:
                            return False
        return False

    ok = rec(0, cuts_left)
    mapped = None
    if ok:
        mapped = []
        for e in sol:
            item = dict(e)
            item["ui"] = order[e["ui"]]
            mapped.append(item)
    return {"ok": ok, "sol": mapped, "aborted": aborted, "nodes": nodes}


def _same_place(a: dict | None, b: dict | None) -> bool:
    return bool(a) and bool(b) and a["x"] == b["x"] and a["y"] == b["y"]


def _target_of(p: HintPiece) -> dict:
    plan = p.get("plan")
    if not plan:
        return {"bad": True}
    if not p.get("isPart"):
        if plan["type"] == "whole":
            return {"pos": plan["pos"]}
        if plan["type"] == "decoy":
            return {"pos": None}
        if plan["type"] == "cut":
            return {"needCut": plan["seam"]}
        if plan["type"] == "parts":
            return {"pos": plan["keep"]["0"]}
        return {"bad": True}
    cut = p.get("cut")
    if (
        plan["type"] != "cut"
        or not cut
        or plan["seam"]["axis"] != cut["axis"]
        or plan["seam"]["k"] != cut["k"]
    ):
        return {"pos": None} if plan["type"] == "decoy" else {"bad": True}
    idx = cut.get("idx")
    key = "" if idx is None else str(idx)
    return {"pos": plan["keep"].get(key) or None}


def _live_pieces(pieces: list[HintPiece]) -> list[HintPiece]:
    return [p for p in pieces if not p.get("discarded")]


def _fits_piece(
    pieces: list[HintPiece],
    p: HintPiece,
    x: int,
    y: int,
    n: int,
    extra_dead: list[int] | None = None,
) -> bool:
    extra_dead = extra_dead or []
    dead: set[str] = set()
    for q in pieces:
        if q is p or q.get("discarded") or not q.get("pos"):
            continue
        for u, v in q["cells"]:
            dead.add(f"{q['pos']['x'] + u},{q['pos']['y'] + v}")
    for j in extra_dead:
        dead.add(f"{j % n},{j // n}")
    for u, v in p["cells"]:
        xx = x + u
        yy = y + v
        if xx < 0 or yy < 0 or xx >= n or yy >= n:
            return False
        if f"{xx},{yy}" in dead:
            return False
    return True


def _occupancy(n: int, pieces: list[HintPiece], extra_dead: list[int]) -> list[int]:
    occ = [0] * (n * n)
    for j in extra_dead:
        occ[j] = 1
    for p in pieces:
        if not p.get("pos") or p.get("discarded"):
            continue
        for u, v in p["cells"]:
            occ[(p["pos"]["y"] + v) * n + p["pos"]["x"] + u] = 1
    return occ


def _plan_hint(
    n: int, pieces: list[HintPiece], cuts_left: int, preferred_id: int | None
) -> Hint | None:
    ps = _live_pieces(pieces)
    tg = {id(p): _target_of(p) for p in ps}
    if any(t.get("bad") for t in tg.values()):
        return None
    need_cuts = [p for p in ps if tg[id(p)].get("needCut")]
    if len(need_cuts) > cuts_left:
        return None
    wrong = [
        p
        for p in ps
        if p.get("pos") and not _same_place(p["pos"], tg[id(p)].get("pos"))
    ]
    if wrong:
        pick = next((p for p in wrong if p["id"] == preferred_id), wrong[-1])
        return {"kind": "remove", "pieceId": pick["id"]}
    order = sorted(ps, key=lambda a: -int(a["id"] == preferred_id))
    for p in order:
        t = tg[id(p)]
        if not p.get("pos") and t.get("pos") and _fits_piece(ps, p, t["pos"]["x"], t["pos"]["y"], n):
            return {"kind": "place", "pieceId": p["id"], "pos": t["pos"]}
    if need_cuts:
        p = next((q for q in need_cuts if q["id"] == preferred_id), need_cuts[0])
        return {"kind": "cut", "pieceId": p["id"], "seam": tg[id(p)]["needCut"]}
    return None


def find_hint(
    n: int,
    pieces: list[HintPiece],
    cuts_left: int,
    preferred_id: int | None = None,
    limit: int = 90000,
) -> Hint | None:
    ps = _live_pieces(pieces)
    plan = _plan_hint(n, ps, cuts_left, preferred_id)
    planned_cuts = len([p for p in ps if _target_of(p).get("needCut")])
    max_cuts = planned_cuts - 1 if plan and plan["kind"] != "remove" else cuts_left
    if max_cuts < 0:
        return plan
    free = [p for p in ps if not p.get("pos")]
    occ = _occupancy(n, ps, [])
    units = [solver_unit(p["cells"], p["w"], p["h"], True if p["canCut"] else "part") for p in free]
    for c in range(max_cuts + 1):
        r = solve_tiling(n, occ, units, c, limit)
        if r["ok"] and r["sol"]:
            whole = [e for e in r["sol"] if "cut" not in e]
            e = next((s for s in whole if free[s["ui"]]["id"] == preferred_id), whole[0] if whole else None)
            if e:
                return {"kind": "place", "pieceId": free[e["ui"]]["id"], "pos": {"x": e["x"], "y": e["y"]}}
            cut_e = next((s for s in r["sol"] if "cut" in s), None)
            if cut_e:
                u = units[cut_e["ui"]]["cuts"][cut_e["cut"]]
                return {"kind": "cut", "pieceId": free[cut_e["ui"]]["id"], "seam": {"axis": u["axis"], "k": u["k"]}}
            return None
    if plan:
        return plan
    all_u = [solver_unit(p["cells"], p["w"], p["h"], True if p["canCut"] else "part") for p in ps]
    for c in range(cuts_left + 1):
        r = solve_tiling(n, None, all_u, c, limit)
        if r["ok"] and r["sol"]:
            ok_ids = set()
            for e in r["sol"]:
                p = ps[e["ui"]]
                if "cut" not in e and p.get("pos") and p["pos"]["x"] == e["x"] and p["pos"]["y"] == e["y"]:
                    ok_ids.add(id(p))
            w = next((p for p in ps if p.get("pos") and id(p) not in ok_ids), None)
            if w:
                return {"kind": "remove", "pieceId": w["id"]}
        if c == cuts_left and (r["aborted"] or r["ok"]):
            return {"kind": "unknown"}
    return {"kind": "stuck"}


def rescue_answer(p: CoverPuzzle) -> dict:
    n = p["n"]
    own = [-1] * (n * n)
    need: dict[int, dict] = {}

    def put(cells: list[Cell], pos: dict, i: int) -> None:
        for u, v in cells:
            own[(pos["y"] + v) * n + pos["x"] + u] = i

    for i, b in enumerate(p["bodies"]):
        pl = b["plan"]
        if pl["type"] == "whole":
            put(b["cells"], pl["pos"], i)
        elif pl["type"] == "parts":
            put(b["cells"], pl["keep"]["0"], i)
        elif pl["type"] == "cut":
            pts = parts_for(b["cells"], pl["seam"]["axis"], pl["seam"]["k"])
            for j in pl["keep"]:
                put(pts[int(j)]["cells"], pl["keep"][j], i)
                need[i] = {
                    "key": cell_key(pts[int(j)]["cells"]),
                    "pos": pl["keep"][j],
                    "seam": pl["seam"],
                }
    return {"own": own, "need": need}


def _body_index(p: HintPiece, bodies: list) -> int:
    if 0 <= p["block"] < len(bodies):
        return p["block"]
    return -1


def planned_rescue_hint(
    n: int,
    pieces: list[HintPiece],
    puzzle: CoverPuzzle,
    cuts_left: int,
    preferred_id: int | None = None,
) -> Hint | None:
    A = rescue_answer(puzzle)
    ps = _live_pieces(pieces)
    cut_blocks: dict[int, list[HintPiece]] = {}
    for p in ps:
        if p.get("isPart") and p.get("cut"):
            bi = _body_index(p, puzzle["bodies"])
            if bi >= 0 and not puzzle["bodies"][bi].get("isPart"):
                cut_blocks.setdefault(bi, []).append(p)
    needed = 0
    for bi, q in cut_blocks.items():
        nd = A["need"].get(bi)
        if not nd or not any(cell_key(p["cells"]) == nd["key"] for p in q):
            return {"kind": "stuck"}
    for bi in A["need"]:
        if bi not in cut_blocks:
            needed += 1
    if needed > cuts_left:
        return {"kind": "stuck"}
    wrong = [
        p
        for p in ps
        if p.get("pos")
        and any(
            A["own"][(p["pos"]["y"] + v) * n + p["pos"]["x"] + u] != _body_index(p, puzzle["bodies"])
            for u, v in p["cells"]
        )
    ]
    if wrong:
        pick = next((p for p in wrong if p["id"] == preferred_id), wrong[-1])
        return {"kind": "remove", "pieceId": pick["id"]}
    placed = {_body_index(p, puzzle["bodies"]) for p in ps if p.get("pos")}
    places: list[tuple[HintPiece, dict]] = []
    dead = list(puzzle["defects"]) + list(puzzle["outside"])
    for q in ps:
        if q.get("pos"):
            continue
        bi = _body_index(q, puzzle["bodies"])
        pl = None if bi < 0 else puzzle["bodies"][bi]["plan"]
        if not pl:
            continue
        pos = None
        if pl["type"] == "whole" and not q.get("isPart"):
            pos = pl["pos"]
        elif pl["type"] == "parts":
            pos = pl["keep"]["0"]
        elif (
            pl["type"] == "cut"
            and q.get("isPart")
            and bi not in placed
            and A["need"].get(bi)
            and cell_key(q["cells"]) == A["need"][bi]["key"]
        ):
            pos = A["need"][bi]["pos"]
        if pos and _fits_piece(ps, q, pos["x"], pos["y"], n, dead):
            places.append((q, pos))
    pick = next((x for x in places if x[0]["id"] == preferred_id), None) or next(
        (x for x in places if not x[0].get("isPart")), None
    ) or (places[0] if places else None)
    if pick:
        return {"kind": "place", "pieceId": pick[0]["id"], "pos": pick[1]}
    for bi, nd in A["need"].items():
        if bi not in cut_blocks:
            q = next(
                (
                    p
                    for p in ps
                    if _body_index(p, puzzle["bodies"]) == bi and not p.get("isPart") and p.get("canCut")
                ),
                None,
            )
            if q:
                return {"kind": "cut", "pieceId": q["id"], "seam": nd["seam"]}
    return None


def hint_after_cut(
    n: int,
    pieces: list[HintPiece],
    dead: list[int],
    K: int,
    cuts_left: int,
    preferred_id: int | None = None,
) -> Hint | None:
    ps = _live_pieces(pieces)
    grid = [0] * (n * n)
    for j in dead:
        grid[j] = 1
    placed = [p for p in ps if p.get("pos")]
    path: list[dict] = []
    best: list[dict] | None = None
    kept = -1

    def placements(p: HintPiece, shape: dict, seam: dict | None, mask: int) -> list[dict]:
        owner = shl1(p["block"])
        moves: list[dict] = []
        for y in range(0, n - shape["h"] + 1):
            for x in range(0, n - shape["w"] + 1):
                cells = [(y + v) * n + x + u for u, v in shape["cells"]]
                if any(grid[j] for j in cells):
                    continue
                lo = 0
                hi = 0
                for j in cells:
                    if j < 32:
                        lo = js_or32(lo, shl1(j))
                    else:
                        hi = js_or32(hi, shl1(j - 32))
                pos = p.get("pos")
                moves.append(
                    {
                        "pieceId": p["id"],
                        "mask": mask,
                        "owner": owner,
                        "seam": seam,
                        "cells": cells,
                        "lo": lo,
                        "hi": hi,
                        "pos": {"x": x, "y": y},
                        "same": (not seam) and bool(pos) and pos["x"] == x and pos["y"] == y,
                    }
                )
        return moves

    base = [placements(p, p, None, shl1(i)) for i, p in enumerate(ps)]
    open_cells = [j for j in range(len(grid)) if not grid[j]]

    def try_set(units: list[list[dict]]) -> None:
        nonlocal best, kept
        at: list[list[dict]] = [[] for _ in grid]
        small = [0, 0, 0, 0, 0]
        for moves in units:
            if not moves:
                continue
            m0 = moves[0]
            for i in range(len(m0["cells"]) - 1, len(small)):
                small[i] = js_or32(small[i], m0["owner"])
            for m in moves:
                for j in m["cells"]:
                    at[j].append(m)
        for lst in at:
            lst.sort(key=lambda a: -int(a["same"]))

        def visit(left: int, used: int, bodies: int, count: int, score: int, lo: int, hi: int) -> None:
            nonlocal best, kept
            if not left:
                if count >= K and score > kept:
                    best = path[:]
                    kept = score
                return
            need = K - count
            room = left
            for sizes in small:
                if need <= 0:
                    break
                room -= need
                if room < 0:
                    return
                bits = to_i32(sizes) & to_i32(~bodies)
                bits = to_i32(bits)
                while bits:
                    need -= 1
                    bits = to_i32(bits & (bits - 1))
            choices = None
            fewest = math.inf
            for j in open_cells:
                occupied = lo if j < 32 else hi
                if occupied & shl1(j & 31):
                    continue
                matches = 0
                stop = False
                for m in at[j]:
                    if not (used & m["mask"]) and not (lo & m["lo"]) and not (hi & m["hi"]):
                        matches += 1
                        if matches >= fewest:
                            stop = True
                            break
                if stop:
                    pass
                if not matches:
                    return
                if matches < fewest:
                    choices = at[j]
                    fewest = matches
                if fewest == 1:
                    break
            if not choices:
                return
            for m in choices:
                if (used & m["mask"]) or (lo & m["lo"]) or (hi & m["hi"]):
                    continue
                path.append(m)
                visit(
                    left - len(m["cells"]),
                    used | m["mask"],
                    bodies | m["owner"],
                    count + (0 if (bodies & m["owner"]) else 1),
                    score + (1 if m["same"] else 0),
                    lo | m["lo"],
                    hi | m["hi"],
                )
                path.pop()
                if kept == len(placed):
                    return

        visit(len(open_cells), 0, 0, 0, 0, 0, 0)

    try_set(base)
    if cuts_left and kept < len(placed):
        outer = False
        for i, p in enumerate(ps):
            if not p.get("canCut"):
                continue
            for seam in cut_options(p["cells"], p["w"], p["h"]):
                units = base[:]
                units[i] = []
                for q in seam["parts"]:
                    units.append(placements(p, q, seam, shl1(len(units))))
                try_set(units)
                if kept == len(placed):
                    outer = True
                    break
            if outer:
                break
    if not best:
        return {"kind": "stuck"}
    best_path = best
    wrong = [p for p in placed if not any(m["pieceId"] == p["id"] and m["same"] for m in best_path)]
    if wrong:
        pick = next((p for p in wrong if p["id"] == preferred_id), wrong[-1])
        return {"kind": "remove", "pieceId": pick["id"]}
    nxt = next((m for m in best_path if not m["seam"] and not m["same"] and m["pieceId"] == preferred_id), None) or next(
        (m for m in best_path if not m["seam"] and not m["same"]), None
    )
    if nxt:
        return {"kind": "place", "pieceId": nxt["pieceId"], "pos": nxt["pos"]}
    cut = next((m for m in best_path if m["seam"]), None)
    return (
        {"kind": "cut", "pieceId": cut["pieceId"], "seam": {"axis": cut["seam"]["axis"], "k": cut["seam"]["k"]}}
        if cut
        else None
    )


def next_hint(
    n: int,
    pieces: list[HintPiece],
    cuts_left: int,
    options: dict | None = None,
) -> Hint | None:
    options = options or {}
    if options.get("rescue"):
        h = planned_rescue_hint(n, pieces, options["rescue"], cuts_left, options.get("preferredId"))
        total = options["cutsTotal"] if options.get("cutsTotal") is not None else options["rescue"]["cuts"]
        if cuts_left == total or (h and h.get("kind") in ("place", "cut")):
            return h
        return hint_after_cut(
            n,
            pieces,
            list(options["rescue"]["defects"]) + list(options["rescue"]["outside"]),
            options["rescue"]["K"],
            cuts_left,
            options.get("preferredId"),
        )
    return find_hint(n, pieces, cuts_left, options.get("preferredId"), options.get("limit", 90000))


def verify_plan(p: CoverPuzzle) -> None:
    full = set(p["defects"]) | set(p["outside"])
    if len(full) != len(p["defects"]) + len(p["outside"]):
        raise ValueError("overlapping defects and outside cells")
    used = 0
    split = 0
    for b in p["bodies"]:
        plan = b["plan"]
        cells = b["cells"]
        pos = None
        if b.get("isPart"):
            s = b.get("src")
            if not s:
                raise ValueError("part without source")
            option = next(
                (o for o in cut_options(s["cells"], s["w"], s["h"]) if o["axis"] == s["axis"] and o["k"] == s["k"]),
                None,
            )
            if not option:
                raise ValueError("missing source seam")
            if cell_key(option["parts"][s["idx"]]["cells"]) != cell_key(cells):
                raise ValueError("wrong source fragment")
            if b.get("canCut"):
                raise ValueError("part should not be cuttable")
        if plan["type"] == "decoy":
            continue
        if plan["type"] == "parts":
            pos = plan["keep"]["0"]
        elif plan["type"] == "whole":
            pos = plan["pos"]
        elif plan["type"] == "cut":
            if not b.get("canCut"):
                raise ValueError("cut plan on uncuttable body")
            split += 1
            o = next(
                (
                    x
                    for x in cut_options(cells, b["w"], b["h"])
                    if x["k"] == plan["seam"]["k"] and x["axis"] == plan["seam"]["axis"]
                ),
                None,
            )
            if not o:
                raise ValueError("missing cut seam")
            idx = next(iter(plan["keep"]))
            pos = plan["keep"][idx]
            cells = o["parts"][int(idx)]["cells"]
        if not pos:
            raise ValueError("invalid hint placement")
        used += 1
        for u, v in cells:
            x = pos["x"] + u
            y = pos["y"] + v
            j = y * p["n"] + x
            if x < 0 or x >= p["n"] or y < 0 or y >= p["n"] or j in full:
                raise ValueError("invalid hint placement")
            full.add(j)
    if used != p["K"]:
        raise ValueError("used bodies !== K")
    if split > p["cuts"]:
        raise ValueError("too many cuts")
    if len(full) != p["n"] * p["n"]:
        raise ValueError("plan does not cover the board")


def count_solutions(p: CoverPuzzle, limit: int = 2) -> int:
    size = p["n"] * p["n"]
    dead = set(p["defects"]) | set(p["outside"])
    open_cells = [j for j in range(size) if j not in dead]

    def area(shape: dict) -> int:
        return len(shape["cells"])

    choices = []
    for b in p["bodies"]:
        sets: list[list[dict]] = [[b]]
        if b.get("canCut"):
            for cut in cut_options(b["cells"], b["w"], b["h"]):
                sets.append(cut["parts"])
        mapped = []
        for group in sets:
            pieces = []
            for shape in group:
                moves = []
                for y in range(0, p["n"] - shape["h"] + 1):
                    for x in range(0, p["n"] - shape["w"] + 1):
                        cells = [(y + bcell) * p["n"] + x + a for a, bcell in shape["cells"]]
                        if any(j in dead for j in cells):
                            continue
                        low = 0
                        high = 0
                        for j in cells:
                            if j < 32:
                                low = js_or32(low, shl1(j))
                            else:
                                high = js_or32(high, shl1(j - 32))
                        moves.append({"cells": cells, "low": low, "high": high})
                pieces.append({"moves": moves, "area": area(shape)})
            mapped.append(pieces)
        choices.append(mapped)

    found = 0
    selection = [0] * len(choices)

    def test() -> None:
        nonlocal found
        at: list[list[dict]] = [[] for _ in range(size)]
        need_cut = 0
        slot = 0
        sizes: list[dict] = []
        for i in range(len(choices)):
            bid = shl1(i)
            if selection[i]:
                need_cut = js_or32(need_cut, bid)
            minv = math.inf
            for piece in choices[i][selection[i]]:
                if not piece["moves"]:
                    continue
                minv = min(minv, piece["area"])
                bit = shl1(slot)
                slot += 1
                for move in piece["moves"]:
                    row = {
                        "id": bid,
                        "bit": bit,
                        "low": move["low"],
                        "high": move["high"],
                        "area": piece["area"],
                    }
                    for j in move["cells"]:
                        at[j].append(row)
            if math.isfinite(minv):
                sizes.append({"min": minv, "id": bid})
            elif selection[i]:
                return
        if not (slot <= 31 and len(choices) <= 31 and size <= 64):
            raise ValueError("puzzle exceeds bitmask solver limits")
        sizes.sort(key=lambda a: a["min"])

        def visit(left: int, slots: int, owners: int, total: int, lo: int, hi: int) -> None:
            nonlocal found
            if not left:
                if total >= p["K"] and (owners & need_cut) == need_cut:
                    found += 1
                return
            room = left
            want = p["K"] - total
            for s in sizes:
                if want <= 0:
                    break
                if not (owners & s["id"]):
                    room -= s["min"]
                    want -= 1
            if room < 0 or want > 0:
                return
            lst = None
            fewest = math.inf
            for j in open_cells:
                occupied = lo if j < 32 else hi
                if occupied & shl1(j & 31):
                    continue
                count = 0
                for m in at[j]:
                    if not ((m["bit"] & slots) or (m["low"] & lo) or (m["high"] & hi)):
                        count += 1
                        if count >= fewest:
                            break
                if not count:
                    return
                if count < fewest:
                    fewest = count
                    lst = at[j]
                if count == 1:
                    break
            if not lst:
                return
            for m in lst:
                if (m["bit"] & slots) or (m["low"] & lo) or (m["high"] & hi):
                    continue
                visit(
                    left - m["area"],
                    slots | m["bit"],
                    owners | m["id"],
                    total + (0 if (owners & m["id"]) else 1),
                    lo | m["low"],
                    hi | m["high"],
                )
                if found >= limit:
                    return

        visit(len(open_cells), 0, 0, 0, 0, 0)

    def choose(start: int, left: int) -> None:
        nonlocal found
        test()
        if not left or found >= limit:
            return
        for i in range(start, len(choices)):
            for j in range(1, len(choices[i])):
                selection[i] = j
                choose(i + 1, left - 1)
                if found >= limit:
                    return
            selection[i] = 0

    choose(0, p["cuts"])
    return found
