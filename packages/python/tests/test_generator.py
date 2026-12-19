import unittest

from block_puzzle_torture import (
    build_puzzle,
    generate_puzzle,
    hash32,
    level_spec,
    puzzle_for_level,
    rng_from,
    tier_of,
)


class GeneratorTests(unittest.TestCase):
    def test_rng_from_deterministic(self):
        a = rng_from(123)
        b = rng_from(123)
        self.assertEqual(a(), b())
        self.assertEqual(a(), b())

    def test_hash32_matches_unsigned_avalanche(self):
        self.assertIsInstance(hash32(1), int)
        self.assertEqual(hash32(1), hash32(1))
        self.assertGreaterEqual(hash32(1), 0)
        self.assertLess(hash32(1), 2**32)

    def test_generate_puzzle_deterministic(self):
        a = generate_puzzle({"tier": 1, "seed": 2026})
        b = generate_puzzle({"tier": 1, "seed": 2026})
        self.assertEqual(a["n"], b["n"])
        self.assertEqual(len(a["pieces"]), len(b["pieces"]))
        self.assertEqual([p["cells"] for p in a["pieces"]], [p["cells"] for p in b["pieces"]])

    def test_level_spec_stable(self):
        s = level_spec(1)
        self.assertEqual(s["L"], 1)
        self.assertEqual(s["cuts"], 0)
        self.assertEqual(s["src"], "data")
        self.assertEqual(tier_of(1), 0)
        self.assertEqual(level_spec(12), level_spec(12))

    def test_puzzle_for_level_1(self):
        puz = puzzle_for_level(1)
        self.assertEqual(puz["n"], 4)
        self.assertEqual(puz["cuts"], 0)
        placed = [q for q in puz["pieces"] if q.get("sol")]
        cells = [f"{q['sol']['x'] + u},{q['sol']['y'] + v}" for q in placed for u, v in q["cells"]]
        self.assertEqual(len(set(cells)), 16)

    def test_build_puzzle_with_cuts(self):
        spec = level_spec(5)
        puz = build_puzzle(spec)
        self.assertGreaterEqual(puz["n"], 4)
        self.assertEqual(puz["cuts"], spec["cuts"])
        self.assertGreaterEqual(len(puz["pieces"]), 3)


if __name__ == "__main__":
    unittest.main()
