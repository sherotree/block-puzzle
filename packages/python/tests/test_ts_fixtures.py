"""Golden values dumped from the TypeScript package at the same seeds."""

import unittest

from block_puzzle_torture import (
    SET_ORDER,
    generate_puzzle,
    hash32,
    level_spec,
    partition,
    puzzle_for_level,
    random_poly,
    rng_from,
)


class TsFixtureTests(unittest.TestCase):
    def test_rng_sequence(self):
        r = rng_from(123)
        self.assertEqual(
            [r(), r(), r(), r(), r()],
            [
                0.7872516233474016,
                0.1785435655619949,
                0.49531551403924823,
                0.23136196262203157,
                0.375791602069512,
            ],
        )

    def test_hash32_values(self):
        self.assertEqual(
            [hash32(x) for x in (0, 1, 2, 42, 977, 2026)],
            [493009611, 1059954845, 100097173, 2599351197, 3447392038, 1396987339],
        )

    def test_set_order(self):
        self.assertEqual(
            SET_ORDER,
            [
                [0, 1, 6, 3, 2, 7, 4, 5],
                [1, 2, 3, 6, 4, 5, 7, 0],
                [1, 4, 7, 6, 5, 2, 0, 3],
                [6, 5, 4, 2, 3, 0, 1, 7],
                [0, 2, 6, 3, 1, 4, 7, 5],
                [0, 6, 7, 3, 2, 4, 1, 5],
            ],
        )

    def test_level_specs(self):
        expected = [
            {"L": 1, "tier": 0, "cuts": 0, "src": "data", "set": 0, "t": 2, "seed": 2592441339},
            {"L": 2, "tier": 0, "cuts": 1, "src": "data", "set": 1, "t": 3, "seed": 1339707720},
            {"L": 5, "tier": 1, "cuts": 1, "src": "data", "set": 2, "t": 5, "seed": 3307215107},
            {"L": 12, "tier": 3, "cuts": 1, "src": "data", "set": 4, "t": 7, "seed": 3721303795},
            {"L": 18, "tier": 5, "cuts": 2, "src": "data", "set": 7, "t": 2, "seed": 1504020802},
            {"L": 19, "tier": 3, "cuts": 1, "src": "data", "set": 2, "t": 3, "seed": 1741954663},
            {"L": 24, "tier": 5, "cuts": 2, "src": "data", "set": 4, "t": 7, "seed": 2928865340},
        ]
        self.assertEqual([level_spec(s["L"]) for s in expected], expected)

    def test_generate_puzzle_seed_2026(self):
        gp = generate_puzzle({"tier": 1, "seed": 2026})
        self.assertEqual(
            [p["cells"] for p in gp["pieces"]],
            [
                [[0, 0], [0, 1], [1, 1]],
                [[0, 0], [1, 0], [0, 1], [1, 1]],
                [[0, 0], [1, 0], [0, 1], [1, 1]],
                [[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]],
                [[2, 0], [1, 0], [0, 0], [0, 1]],
                [[0, 1], [1, 1], [0, 0]],
            ],
        )

    def test_random_poly_and_partition(self):
        self.assertEqual(random_poly(5, rng_from(42))["cells"], [[2, 1], [2, 2], [2, 0], [1, 0], [0, 0]])
        self.assertEqual(
            partition(4, 3, rng_from(7)),
            [
                [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
                [[2, 0], [3, 0], [2, 1], [3, 1], [2, 2], [3, 2], [3, 3]],
                [[0, 3], [1, 3], [2, 3]],
            ],
        )

    def test_puzzle_for_level_1_placements(self):
        p1 = puzzle_for_level(1)
        placed = [{"cells": q["cells"], "sol": q["sol"]} for q in p1["pieces"] if q.get("sol")]
        self.assertEqual(
            placed,
            [
                {"cells": [[2, 0], [1, 0], [0, 0], [0, 1], [0, 2]], "sol": {"x": 1, "y": 0}},
                {"cells": [[1, 0], [0, 0], [1, 1], [0, 1], [1, 2], [0, 2]], "sol": {"x": 2, "y": 1}},
                {"cells": [[0, 0], [0, 1], [0, 2], [1, 3], [0, 3]], "sol": {"x": 0, "y": 0}},
            ],
        )


if __name__ == "__main__":
    unittest.main()
