"""Headless game state: place, remove, undo, cut, discard, hint."""

from __future__ import annotations

from typing import Any

from .geometry import parts_for
from .solver import next_hint

Cell = list[int]


def cell_pos_key(x: int, y: int) -> str:
    return f"{x},{y}"


class Game:
    def __init__(self, init: dict) -> None:
        self.n = init["n"]
        self.dead = list(init["dead"]) if init.get("dead") else []
        self.rescue = init.get("rescue")
        self.cuts_total = init.get("cuts") or 0
        self.cuts_left = self.cuts_total
        self.discarded = 0
        self._moves: list[dict] = []
        self.next_id = 1
        self.pieces: list[dict] = []
        for i, p in enumerate(init["pieces"]):
            pid = p["id"] if p.get("id") is not None else i + 1
            if pid >= self.next_id:
                self.next_id = pid + 1
            piece = {
                "id": pid,
                "block": p["block"],
                "cells": [[c[0], c[1]] for c in p["cells"]],
                "w": p["w"],
                "h": p["h"],
                "pos": {"x": p["pos"]["x"], "y": p["pos"]["y"]} if p.get("pos") else None,
                "canCut": p["canCut"],
                "isPart": p["isPart"],
                "discarded": bool(p.get("discarded")),
            }
            if p.get("cut"):
                piece["cut"] = {"axis": p["cut"]["axis"], "k": p["cut"]["k"], "idx": p["cut"]["idx"]}
            if "plan" in p:
                piece["plan"] = p["plan"]
            self.pieces.append(piece)

    def live(self) -> list[dict]:
        return [p for p in self.pieces if not p.get("discarded")]

    def piece(self, pid: int) -> dict | None:
        return next((p for p in self.pieces if p["id"] == pid), None)

    def occupied(self, except_id: int | None = None) -> set[str]:
        s: set[str] = set()
        for p in self.pieces:
            if p["id"] == except_id or p.get("discarded") or not p.get("pos"):
                continue
            for u, v in p["cells"]:
                s.add(cell_pos_key(p["pos"]["x"] + u, p["pos"]["y"] + v))
        for j in self.dead:
            s.add(cell_pos_key(j % self.n, j // self.n))
        return s

    def fits(self, pid: int, x: int, y: int) -> bool:
        p = self.piece(pid)
        if not p or p.get("discarded"):
            return False
        occ = self.occupied(pid)
        n = self.n
        for u, v in p["cells"]:
            xx = x + u
            yy = y + v
            if not (0 <= xx < n and 0 <= yy < n) or cell_pos_key(xx, yy) in occ:
                return False
        return True

    def place(self, pid: int, x: int, y: int) -> bool:
        p = self.piece(pid)
        if not p or p.get("discarded"):
            return False
        if not self.fits(pid, x, y):
            return False
        prev = {"x": p["pos"]["x"], "y": p["pos"]["y"]} if p.get("pos") else None
        if not prev or prev["x"] != x or prev["y"] != y:
            self._moves.append({"id": pid, "prev": prev})
        p["pos"] = {"x": x, "y": y}
        return True

    def remove(self, pid: int) -> bool:
        p = self.piece(pid)
        if not p or not p.get("pos"):
            return False
        self._moves.append({"id": pid, "prev": {"x": p["pos"]["x"], "y": p["pos"]["y"]}})
        p["pos"] = None
        return True

    def undo(self) -> bool:
        if not self._moves or self.discarded > 0:
            return False
        move = self._moves[-1]
        p = self.piece(move["id"])
        if not p:
            return False
        prev = move["prev"]
        if prev and not self.fits(move["id"], prev["x"], prev["y"]):
            return False
        self._moves.pop()
        p["pos"] = {"x": prev["x"], "y": prev["y"]} if prev else None
        return True

    def cut(self, pid: int, seam: dict) -> list[dict] | None:
        p = self.piece(pid)
        if not p or p.get("discarded") or p.get("pos") or not p.get("canCut") or self.cuts_left <= 0:
            return None
        parts = parts_for(p["cells"], seam["axis"], seam["k"])
        if len(parts) < 2:
            return None
        out = []
        for i, pt in enumerate(parts):
            q = {
                "id": self.next_id,
                "block": p["block"],
                "cells": pt["cells"],
                "w": pt["w"],
                "h": pt["h"],
                "pos": None,
                "canCut": False,
                "isPart": True,
                "discarded": False,
                "cut": {"axis": seam["axis"], "k": seam["k"], "idx": i},
                "plan": p.get("plan"),
            }
            self.next_id += 1
            out.append(q)
        gi = self.pieces.index(p)
        self.pieces[gi : gi + 1] = out
        self.cuts_left -= 1
        self._moves.clear()
        p["discarded"] = True
        return out

    def discard(self, pid: int) -> bool:
        p = self.piece(pid)
        if not p or p.get("discarded"):
            return False
        p["pos"] = None
        p["discarded"] = True
        self.discarded += 1
        self._moves.clear()
        return True

    def filled(self) -> int:
        return sum(len(p["cells"]) for p in self.pieces if p.get("pos") and not p.get("discarded"))

    def cell_count(self) -> int:
        return self.n * self.n - len(self.dead)

    def is_full(self) -> bool:
        return self.filled() == self.cell_count()

    def rescue_score(self) -> int:
        s: set[int] = set()
        for p in self.pieces:
            if p.get("pos") and not p.get("discarded"):
                s.add(p["block"])
        return len(s)

    def hint(self, preferred_id: int | None = None) -> dict | None:
        pieces = []
        for p in self.live():
            hp: dict[str, Any] = {
                "id": p["id"],
                "block": p["block"],
                "cells": p["cells"],
                "w": p["w"],
                "h": p["h"],
                "pos": p["pos"],
                "canCut": p["canCut"],
                "isPart": p["isPart"],
                "discarded": p.get("discarded"),
            }
            if p.get("cut"):
                hp["cut"] = p["cut"]
            if "plan" in p:
                hp["plan"] = p["plan"]
            pieces.append(hp)
        return next_hint(
            self.n,
            pieces,
            self.cuts_left,
            {
                "preferredId": preferred_id,
                "rescue": self.rescue,
                "cutsTotal": self.cuts_total,
            },
        )


def game_from_puzzle(puz: dict) -> Game:
    pieces = []
    for i, q in enumerate(puz["pieces"]):
        if q.get("mod"):
            keep = {k: v for k, v in q["mod"]["keep"].items() if v}
            plan: dict[str, Any] = {"type": "cut", "seam": q["mod"]["seam"], "keep": keep}
        elif q.get("sol"):
            plan = {"type": "whole", "pos": q["sol"]}
        else:
            plan = {"type": "decoy"}
        pieces.append(
            {
                "block": i + 1,
                "cells": q["cells"],
                "w": q["w"],
                "h": q["h"],
                "canCut": True,
                "isPart": False,
                "plan": plan,
            }
        )
    return Game({"n": puz["n"], "cuts": puz["cuts"], "pieces": pieces})


def game_from_round(p: dict) -> Game:
    pieces = []
    for i, b in enumerate(p["bodies"]):
        piece: dict[str, Any] = {
            "block": i,
            "cells": b["cells"],
            "w": b["w"],
            "h": b["h"],
            "canCut": b["canCut"],
            "isPart": b["isPart"],
            "plan": b["plan"],
        }
        if b.get("src"):
            piece["cut"] = {"axis": b["src"]["axis"], "k": b["src"]["k"], "idx": b["src"]["idx"]}
        pieces.append(piece)
    return Game(
        {
            "n": p["n"],
            "cuts": p["cuts"],
            "dead": list(p["defects"]) + list(p["outside"]),
            "rescue": p,
            "pieces": pieces,
        }
    )
