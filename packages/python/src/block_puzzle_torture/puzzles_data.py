"""Hand-authored polyomino sets used by early levels (from the browser game)."""

from __future__ import annotations

import json
from pathlib import Path

_PUZZLES_PATH = Path(__file__).with_name("puzzles.json")
PUZZLES: list[dict] = json.loads(_PUZZLES_PATH.read_text(encoding="utf-8"))
