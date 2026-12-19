import unittest
from pathlib import Path

from block_puzzle_torture import (
    bin_round_lines,
    count_solutions,
    decode_round,
    encode_round,
    extract_bin_rounds_raw,
    rescue_puzzle,
    shape_from,
    verify_plan,
)

ROOT = Path(__file__).resolve().parents[3]
BIN_SRC = (ROOT / "bin.js").read_text(encoding="utf-8")
LINES = bin_round_lines(extract_bin_rounds_raw(BIN_SRC))


class CodecTests(unittest.TestCase):
    def test_extracts_bin_rounds(self):
        self.assertGreaterEqual(len(LINES), 100)
        self.assertRegex(LINES[0], r"^\d+\.")

    def test_shape_from(self):
        sh = shape_from("22f")
        self.assertEqual(sh["w"], 2)
        self.assertEqual(sh["h"], 2)
        self.assertGreaterEqual(len(sh["cells"]), 1)

    def test_round_trip_every_bin_line(self):
        for line in LINES:
            p = decode_round(line)
            again = decode_round(encode_round(p))
            self.assertEqual(again["n"], p["n"])
            self.assertEqual(again["cuts"], p["cuts"])
            self.assertEqual(again["K"], p["K"])
            self.assertEqual(again["outside"], p["outside"])
            self.assertEqual(again["defects"], p["defects"])
            self.assertEqual(len(again["bodies"]), len(p["bodies"]))
            for i, b in enumerate(p["bodies"]):
                self.assertEqual(again["bodies"][i]["w"], b["w"])
                self.assertEqual(again["bodies"][i]["h"], b["h"])
                self.assertEqual(again["bodies"][i]["canCut"], b["canCut"])
                self.assertEqual(again["bodies"][i]["isPart"], b["isPart"])
                self.assertEqual(again["bodies"][i]["plan"]["type"], b["plan"]["type"])
                self.assertEqual(
                    sorted(again["bodies"][i]["cells"]),
                    sorted(b["cells"]),
                )

    def test_verify_plan_opening_rounds(self):
        for t in (1, 2, 8):
            p = rescue_puzzle(LINES, t)
            self.assertEqual(p["T"], t)
            verify_plan(p)
            self.assertEqual(count_solutions(p), 1)

    def test_opening_permutation(self):
        first = rescue_puzzle(LINES, 1)
        second = rescue_puzzle(LINES, 2)
        self.assertEqual(
            [b["plan"]["type"] for b in first["bodies"]],
            [b["plan"]["type"] for b in decode_round(LINES[0])["bodies"]],
        )
        self.assertEqual(second["n"], decode_round(LINES[7])["n"])
        self.assertEqual(second["K"], decode_round(LINES[7])["K"])


if __name__ == "__main__":
    unittest.main()
