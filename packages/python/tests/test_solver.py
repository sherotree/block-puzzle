import unittest

from block_puzzle_torture import generate_puzzle, regions_ok, solve_tiling, solver_unit


class SolverTests(unittest.TestCase):
    def test_regions_ok_rejects_small_region(self):
        n = 3
        grid = [0] * 9
        grid[1] = 1
        grid[3] = 1
        grid[4] = 1
        grid[5] = 1
        grid[7] = 1
        self.assertFalse(regions_ok(n, grid, 2))
        open_grid = [0] * 9
        self.assertTrue(regions_ok(n, open_grid, 3))

    def test_solve_tiling_reconstructs_generated(self):
        puz = generate_puzzle({"tier": 0, "seed": 99})
        real = [q for q in puz["pieces"] if q["sols"][0]]
        units = [solver_unit(q["cells"], q["w"], q["h"], False) for q in real]
        result = solve_tiling(puz["n"], None, units, 0, 80000)
        self.assertTrue(result["ok"])
        self.assertEqual(len(result["sol"]), len(real))
        covered = set()
        for e in result["sol"]:
            piece = real[e["ui"]]
            for u, v in piece["cells"]:
                covered.add(f"{e['x'] + u},{e['y'] + v}")
        self.assertEqual(len(covered), puz["n"] * puz["n"])

    def test_solve_tiling_blocked_board(self):
        puz = generate_puzzle({"tier": 0, "seed": 99})
        real = [q for q in puz["pieces"] if q["sols"][0]]
        units = [solver_unit(q["cells"], q["w"], q["h"], False) for q in real]
        occ = [0] * (puz["n"] * puz["n"])
        occ[0] = 1
        result = solve_tiling(puz["n"], occ, units, 0, 40000)
        self.assertFalse(result["ok"])


if __name__ == "__main__":
    unittest.main()
