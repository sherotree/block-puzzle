use block_puzzle_torture::*;
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn bin_lines() -> Vec<String> {
    let src = fs::read_to_string(repo_root().join("bin.js")).unwrap();
    let raw = extract_bin_rounds_raw(&src).unwrap();
    bin_round_lines(&raw)
}

#[test]
fn rng_from_is_deterministic() {
    let mut a = rng_from(123);
    let mut b = rng_from(123);
    assert_eq!(a.next_f(), b.next_f());
    assert_eq!(a.next_f(), b.next_f());
}

#[test]
fn rng_matches_typescript_sequence() {
    let mut r = rng_from(123);
    let seq = [r.next_f(), r.next_f(), r.next_f(), r.next_f(), r.next_f()];
    assert_eq!(
        seq,
        [
            0.7872516233474016,
            0.1785435655619949,
            0.49531551403924823,
            0.23136196262203157,
            0.375791602069512
        ]
    );
}

#[test]
fn hash32_matches_typescript() {
    let got: Vec<u32> = [0, 1, 2, 42, 977, 2026].iter().map(|&x| hash32(x)).collect();
    assert_eq!(
        got,
        vec![493009611, 1059954845, 100097173, 2599351197, 3447392038, 1396987339]
    );
}

#[test]
fn set_order_matches_typescript() {
    assert_eq!(
        set_order(),
        vec![
            vec![0, 1, 6, 3, 2, 7, 4, 5],
            vec![1, 2, 3, 6, 4, 5, 7, 0],
            vec![1, 4, 7, 6, 5, 2, 0, 3],
            vec![6, 5, 4, 2, 3, 0, 1, 7],
            vec![0, 2, 6, 3, 1, 4, 7, 5],
            vec![0, 6, 7, 3, 2, 4, 1, 5],
        ]
    );
}

#[test]
fn norm_cells_translates() {
    let n = norm_cells(&[[2, 3], [3, 3], [3, 4]]);
    let mut cells = n.cells.clone();
    cells.sort();
    let mut expect = vec![[0, 0], [1, 0], [1, 1]];
    expect.sort();
    assert_eq!(cells, expect);
    assert_eq!(n.w, 2);
    assert_eq!(n.h, 2);
    assert_eq!(n.x0, 2);
    assert_eq!(n.y0, 3);
}

#[test]
fn shape_key_invariant() {
    let l = [[0, 0], [0, 1], [0, 2], [1, 2]];
    let flipped = [[2, 0], [2, 1], [2, 2], [1, 2]];
    assert_eq!(shape_key(&l), shape_key(&flipped));
    assert_ne!(shape_key(&l), shape_key(&[[0, 0], [1, 0], [2, 0], [3, 0]]));
}

#[test]
fn outline_loops_rectangle() {
    let loops = outline_loops(&[[0, 0], [1, 0], [0, 1], [1, 1]]);
    assert_eq!(loops.len(), 1);
    assert_eq!(loops[0].len(), 4);
}

#[test]
fn split_and_parts() {
    let cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
    let parts = split_by_seam(&cells, Axis::V, 1);
    assert_eq!(parts.len(), 2);
    assert_eq!(parts.iter().find(|p| p.side == 0).unwrap().cells.len(), 2);
    let pf = parts_for(&cells, Axis::V, 1);
    assert_eq!(pf.len(), 2);
    assert!(pf.iter().all(|p| p.w == 1 && p.h == 2));
}

#[test]
fn cut_options_list_seams() {
    let cells = [[0, 0], [1, 0], [2, 0], [1, 1]];
    let boxn = norm_cells(&cells);
    let opts = cut_options(&cells, boxn.w, boxn.h);
    assert_eq!(opts.iter().filter(|o| o.axis == Axis::V).count(), (boxn.w - 1) as usize);
    assert_eq!(opts.iter().filter(|o| o.axis == Axis::H).count(), (boxn.h - 1) as usize);
}

#[test]
fn random_poly_deterministic() {
    let a = random_poly(5, &mut rng_from(42));
    let b = random_poly(5, &mut rng_from(42));
    assert_eq!(cell_key(&a.cells), cell_key(&b.cells));
    assert_eq!(a.cells.len(), 5);
    assert!(a.w <= 5 && a.h <= 5);
    assert_eq!(a.cells, vec![[2, 1], [2, 2], [2, 0], [1, 0], [0, 0]]);
}

#[test]
fn partition_covers_grid() {
    let regions = partition(4, 3, &mut rng_from(7)).unwrap();
    assert_eq!(regions.len(), 3);
    let all: Vec<_> = regions.iter().flatten().copied().collect();
    assert_eq!(all.len(), 16);
    let set: HashSet<_> = all.iter().map(|c| format!("{},{}", c[0], c[1])).collect();
    assert_eq!(set.len(), 16);
}

#[test]
fn regions_ok_rejects_small() {
    let mut grid = vec![0u8; 9];
    grid[1] = 1;
    grid[3] = 1;
    grid[4] = 1;
    grid[5] = 1;
    grid[7] = 1;
    assert!(!regions_ok(3, &grid, 2));
    assert!(regions_ok(3, &[0u8; 9], 3));
}

#[test]
fn generate_puzzle_deterministic() {
    let a = generate_puzzle(1, 2026);
    let b = generate_puzzle(1, 2026);
    assert_eq!(a.n, b.n);
    assert_eq!(a.pieces.len(), b.pieces.len());
    let ac: Vec<_> = a.pieces.iter().map(|p| p.cells.clone()).collect();
    let bc: Vec<_> = b.pieces.iter().map(|p| p.cells.clone()).collect();
    assert_eq!(ac, bc);
    assert_eq!(
        ac,
        vec![
            vec![[0, 0], [0, 1], [1, 1]],
            vec![[0, 0], [1, 0], [0, 1], [1, 1]],
            vec![[0, 0], [1, 0], [0, 1], [1, 1]],
            vec![[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]],
            vec![[2, 0], [1, 0], [0, 0], [0, 1]],
            vec![[0, 1], [1, 1], [0, 0]],
        ]
    );
}

#[test]
fn solve_tiling_reconstructs() {
    let puz = generate_puzzle(0, 99);
    let real: Vec<_> = puz.pieces.iter().filter(|q| q.sols[0].is_some()).collect();
    let units: Vec<_> = real
        .iter()
        .map(|q| solver_unit(&q.cells, q.w, q.h, false.into()))
        .collect();
    let result = solve_tiling(puz.n, None, &units, 0, 80000);
    assert!(result.ok);
    let sol = result.sol.unwrap();
    assert_eq!(sol.len(), real.len());
    let mut covered = HashSet::new();
    for e in &sol {
        for [u, v] in &real[e.ui].cells {
            covered.insert(format!("{},{}", e.x + u, e.y + v));
        }
    }
    assert_eq!(covered.len(), (puz.n * puz.n) as usize);
}

#[test]
fn solve_tiling_blocked() {
    let puz = generate_puzzle(0, 99);
    let real: Vec<_> = puz.pieces.iter().filter(|q| q.sols[0].is_some()).collect();
    let units: Vec<_> = real
        .iter()
        .map(|q| solver_unit(&q.cells, q.w, q.h, false.into()))
        .collect();
    let mut occ = vec![0u8; (puz.n * puz.n) as usize];
    occ[0] = 1;
    let result = solve_tiling(puz.n, Some(&occ), &units, 0, 40000);
    assert!(!result.ok);
}

#[test]
fn level_spec_stable() {
    let s = level_spec(1);
    assert_eq!(s.l, 1);
    assert_eq!(s.cuts, 0);
    assert_eq!(s.src, LevelSrc::Data);
    assert_eq!(tier_of(1), 0);
    assert_eq!(level_spec(12).seed, level_spec(12).seed);
    let expected = [
        (1, 0, 0, LevelSrc::Data, Some(0), Some(2), 2592441339u32),
        (2, 0, 1, LevelSrc::Data, Some(1), Some(3), 1339707720),
        (5, 1, 1, LevelSrc::Data, Some(2), Some(5), 3307215107),
        (12, 3, 1, LevelSrc::Data, Some(4), Some(7), 3721303795),
        (18, 5, 2, LevelSrc::Data, Some(7), Some(2), 1504020802),
        (19, 3, 1, LevelSrc::Data, Some(2), Some(3), 1741954663),
        (24, 5, 2, LevelSrc::Data, Some(4), Some(7), 2928865340),
    ];
    for (l, tier, cuts, src, set, t, seed) in expected {
        let s = level_spec(l);
        assert_eq!(s.tier, tier);
        assert_eq!(s.cuts, cuts);
        assert_eq!(s.src, src);
        assert_eq!(s.set, set);
        assert_eq!(s.t, t);
        assert_eq!(s.seed, seed);
    }
}

#[test]
fn puzzle_for_level_1() {
    let puz = puzzle_for_level(1);
    assert_eq!(puz.n, 4);
    assert_eq!(puz.cuts, 0);
    let placed: Vec<_> = puz.pieces.iter().filter(|q| q.sol.is_some()).collect();
    let cells: Vec<_> = placed
        .iter()
        .flat_map(|q| {
            let sol = q.sol.unwrap();
            q.cells
                .iter()
                .map(move |[u, v]| format!("{},{}", sol.x + u, sol.y + v))
        })
        .collect();
    assert_eq!(cells.iter().collect::<HashSet<_>>().len(), 16);
}

#[test]
fn build_puzzle_with_cuts() {
    let spec = level_spec(5);
    let puz = build_puzzle(&spec);
    assert!(puz.n >= 4);
    assert_eq!(puz.cuts, spec.cuts);
    assert!(puz.pieces.len() >= 3);
}

#[test]
fn extracts_bin_rounds() {
    let lines = bin_lines();
    assert!(lines.len() >= 100);
    assert!(lines[0].chars().next().unwrap().is_ascii_digit());
}

#[test]
fn shape_from_unpacks() {
    let (cells, w, h) = shape_from("22f");
    assert_eq!(w, 2);
    assert_eq!(h, 2);
    assert!(!cells.is_empty());
}

#[test]
fn round_trip_every_bin_line() {
    for line in bin_lines() {
        let p = decode_round(&line);
        let again = decode_round(&encode_round(&p));
        assert_eq!(again.n, p.n);
        assert_eq!(again.cuts, p.cuts);
        assert_eq!(again.k, p.k);
        assert_eq!(again.outside, p.outside);
        assert_eq!(again.defects, p.defects);
        assert_eq!(again.bodies.len(), p.bodies.len());
        for i in 0..p.bodies.len() {
            assert_eq!(again.bodies[i].w, p.bodies[i].w);
            assert_eq!(again.bodies[i].h, p.bodies[i].h);
            assert_eq!(again.bodies[i].can_cut, p.bodies[i].can_cut);
            assert_eq!(again.bodies[i].is_part, p.bodies[i].is_part);
            let mut ac = again.bodies[i].cells.clone();
            let mut bc = p.bodies[i].cells.clone();
            ac.sort();
            bc.sort();
            assert_eq!(ac, bc);
        }
    }
}

#[test]
fn verify_plan_opening_rounds() {
    let lines = bin_lines();
    for t in [1, 2, 8] {
        let p = rescue_puzzle(&lines, t, None, None);
        assert_eq!(p.t, Some(t));
        verify_plan(&p).unwrap();
        assert_eq!(count_solutions(&p, 2), 1);
    }
}

#[test]
fn opening_permutation() {
    let lines = bin_lines();
    let first = rescue_puzzle(&lines, 1, None, None);
    let second = rescue_puzzle(&lines, 2, None, None);
    let decoded0 = decode_round(&lines[0]);
    let types: Vec<_> = first.bodies.iter().map(|b| std::mem::discriminant(&b.plan)).collect();
    let expect: Vec<_> = decoded0.bodies.iter().map(|b| std::mem::discriminant(&b.plan)).collect();
    assert_eq!(types, expect);
    assert_eq!(second.n, decode_round(&lines[7]).n);
    assert_eq!(second.k, decode_round(&lines[7]).k);
}

#[test]
fn place_remove_undo() {
    let mut game = game_from_puzzle(&puzzle_for_level(1));
    let (id, x, y) = {
        let whole = game
            .live()
            .into_iter()
            .find(|p| matches!(p.plan, Some(BodyPlan::Whole { .. })))
            .unwrap();
        let BodyPlan::Whole { pos } = whole.plan.clone().unwrap() else {
            panic!("expected whole");
        };
        (whole.id, pos.x, pos.y)
    };
    assert!(game.fits(id, x, y));
    assert!(game.place(id, x, y));
    assert_eq!(game.piece(id).unwrap().pos, Some(CellPos { x, y }));
    assert!(game.filled() > 0);
    assert!(game.remove(id));
    assert_eq!(game.piece(id).unwrap().pos, None);
    assert!(game.undo());
    assert_eq!(game.piece(id).unwrap().pos, Some(CellPos { x, y }));
}

#[test]
fn cut_spends_budget() {
    let mut game = game_from_puzzle(&puzzle_for_level(1));
    let id = game.live()[0].id;
    game.piece_mut(id).unwrap().can_cut = true;
    game.cuts_left = 1;
    game.cuts_total = 1;
    let (cells, w, h, block) = {
        let p = game.piece(id).unwrap();
        (p.cells.clone(), p.w, p.h, p.block)
    };
    let opts = cut_options(&cells, w, h);
    if opts.is_empty() {
        return;
    }
    game.place(id, 0, 0);
    assert!(game.cut(id, Seam { axis: opts[0].axis, k: opts[0].k }).is_none());
    game.remove(id);
    let parts = game.cut(id, Seam { axis: opts[0].axis, k: opts[0].k }).unwrap();
    assert!(parts.len() >= 2);
    assert_eq!(game.cuts_left, 0);
    assert!(parts.iter().all(|q| q.block == block && q.is_part && !q.can_cut));
    assert!(!game.undo());
}

#[test]
fn discard_freezes_undo() {
    let mut game = game_from_puzzle(&puzzle_for_level(1));
    let (wid, wx, wy) = {
        let whole = game
            .live()
            .into_iter()
            .find(|p| matches!(p.plan, Some(BodyPlan::Whole { .. })))
            .unwrap();
        let BodyPlan::Whole { pos } = whole.plan.clone().unwrap() else {
            panic!();
        };
        (whole.id, pos.x, pos.y)
    };
    let extra = game.live().into_iter().find(|q| q.id != wid).unwrap().id;
    game.place(wid, wx, wy);
    assert!(game.discard(extra));
    assert_eq!(game.discarded, 1);
    assert!(!game.undo());
    assert_eq!(game.rescue_score(), 1);
}

#[test]
fn hint_for_fresh_level() {
    let mut game = game_from_puzzle(&puzzle_for_level(1));
    let h = game.hint(None).unwrap();
    match h {
        Hint::Place { piece_id, pos } => {
            assert!(game.place(piece_id, pos.x, pos.y));
        }
        Hint::Cut { .. } | Hint::Unknown | Hint::Stuck => {}
        Hint::Remove { .. } => panic!("unexpected remove"),
    }
}
