import unittest

from block_puzzle_torture import cut_options, game_from_puzzle, puzzle_for_level


class StateTests(unittest.TestCase):
    def test_place_remove_undo(self):
        game = game_from_puzzle(puzzle_for_level(1))
        whole = next(p for p in game.live() if p.get("plan") and p["plan"]["type"] == "whole")
        x, y = whole["plan"]["pos"]["x"], whole["plan"]["pos"]["y"]
        self.assertTrue(game.fits(whole["id"], x, y))
        self.assertTrue(game.place(whole["id"], x, y))
        self.assertEqual(game.piece(whole["id"])["pos"], {"x": x, "y": y})
        self.assertGreater(game.filled(), 0)
        self.assertTrue(game.remove(whole["id"]))
        self.assertIsNone(game.piece(whole["id"])["pos"])
        self.assertTrue(game.undo())
        self.assertEqual(game.piece(whole["id"])["pos"], {"x": x, "y": y})

    def test_cut_spends_budget(self):
        game = game_from_puzzle(puzzle_for_level(1))
        p = game.live()[0]
        p["canCut"] = True
        game.cuts_left = 1
        game.cuts_total = 1
        opts = cut_options(p["cells"], p["w"], p["h"])
        if not opts:
            return
        game.place(p["id"], 0, 0)
        self.assertIsNone(game.cut(p["id"], opts[0]))
        game.remove(p["id"])
        parts = game.cut(p["id"], {"axis": opts[0]["axis"], "k": opts[0]["k"]})
        self.assertIsNotNone(parts)
        self.assertGreaterEqual(len(parts), 2)
        self.assertEqual(game.cuts_left, 0)
        self.assertTrue(all(q["block"] == p["block"] and q["isPart"] and not q["canCut"] for q in parts))
        self.assertFalse(game.undo())

    def test_discard_freezes_undo(self):
        game = game_from_puzzle(puzzle_for_level(1))
        whole = next(q for q in game.live() if q.get("plan") and q["plan"]["type"] == "whole")
        extra = next(q for q in game.live() if q["id"] != whole["id"])
        game.place(whole["id"], whole["plan"]["pos"]["x"], whole["plan"]["pos"]["y"])
        self.assertTrue(game.discard(extra["id"]))
        self.assertEqual(game.discarded, 1)
        self.assertFalse(game.undo())
        self.assertEqual(game.rescue_score(), 1)

    def test_hint_for_fresh_level(self):
        game = game_from_puzzle(puzzle_for_level(1))
        h = game.hint()
        self.assertIsNotNone(h)
        self.assertIn(h["kind"], ("place", "cut", "unknown", "stuck"))
        if h["kind"] == "place":
            self.assertTrue(game.place(h["pieceId"], h["pos"]["x"], h["pos"]["y"]))


if __name__ == "__main__":
    unittest.main()
