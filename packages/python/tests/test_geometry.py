import unittest

from block_puzzle_torture import (
    cell_key,
    cut_options,
    norm_cells,
    outline_loops,
    parts_for,
    partition,
    random_poly,
    rng_from,
    shape_key,
    split_by_seam,
)


class GeometryTests(unittest.TestCase):
    def test_norm_cells(self):
        n = norm_cells([[2, 3], [3, 3], [3, 4]])
        self.assertEqual(sorted(n["cells"]), sorted([[0, 0], [1, 0], [1, 1]]))
        self.assertEqual(n["w"], 2)
        self.assertEqual(n["h"], 2)
        self.assertEqual(n["x0"], 2)
        self.assertEqual(n["y0"], 3)

    def test_shape_key_invariant(self):
        L = [[0, 0], [0, 1], [0, 2], [1, 2]]
        flipped = [[2, 0], [2, 1], [2, 2], [1, 2]]
        self.assertEqual(shape_key(L), shape_key(flipped))
        self.assertNotEqual(shape_key(L), shape_key([[0, 0], [1, 0], [2, 0], [3, 0]]))

    def test_outline_loops_rectangle(self):
        loops = outline_loops([[0, 0], [1, 0], [0, 1], [1, 1]])
        self.assertEqual(len(loops), 1)
        self.assertEqual(len(loops[0]), 4)

    def test_split_and_parts(self):
        cells = [[0, 0], [1, 0], [0, 1], [1, 1]]
        parts = split_by_seam(cells, "v", 1)
        self.assertEqual(len(parts), 2)
        self.assertEqual(next(p for p in parts if p["side"] == 0)["cells"].__len__(), 2)
        pf = parts_for(cells, "v", 1)
        self.assertEqual(len(pf), 2)
        self.assertTrue(all(p["w"] == 1 and p["h"] == 2 for p in pf))

    def test_cut_options(self):
        cells = [[0, 0], [1, 0], [2, 0], [1, 1]]
        box = norm_cells(cells)
        opts = cut_options(cells, box["w"], box["h"])
        self.assertEqual(len([o for o in opts if o["axis"] == "v"]), box["w"] - 1)
        self.assertEqual(len([o for o in opts if o["axis"] == "h"]), box["h"] - 1)
        self.assertTrue(all(len(o["parts"]) >= 1 for o in opts))

    def test_random_poly_deterministic(self):
        a = random_poly(5, rng_from(42))
        b = random_poly(5, rng_from(42))
        self.assertEqual(cell_key(a["cells"]), cell_key(b["cells"]))
        self.assertEqual(len(a["cells"]), 5)
        self.assertTrue(a["w"] <= 5 and a["h"] <= 5)

    def test_partition_covers_grid(self):
        regions = partition(4, 3, rng_from(7))
        self.assertIsNotNone(regions)
        self.assertEqual(len(regions), 3)
        all_cells = [c for r in regions for c in r]
        self.assertEqual(len(all_cells), 16)
        self.assertEqual(len({f"{c[0]},{c[1]}" for c in all_cells}), 16)


if __name__ == "__main__":
    unittest.main()
