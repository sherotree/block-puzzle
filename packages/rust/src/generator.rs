//! Seeded level generator matching the browser game.

use crate::geometry::{norm_cells, partition, random_poly, shape_key, DIRS4};
use crate::jsbits::to_i32;
use crate::puzzles::puzzles;
use crate::rng::{clamp, hash32, rng_from, shuffled, Rng};
use crate::solver::{solve_tiling, solver_unit};
use crate::types::*;

pub const TIERS: [(i32, i32, i32); 6] = [
    (4, 3, 2),
    (4, 4, 2),
    (5, 4, 2),
    (5, 5, 3),
    (6, 6, 3),
    (7, 7, 4),
];
pub const RAMP: [usize; 18] = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5];
pub const POST_W: [f64; 6] = [0.05, 0.07, 0.16, 0.2, 0.24, 0.28];
pub const MAX_EXTENT: i32 = 5;

pub fn set_order() -> Vec<Vec<usize>> {
    (0..TIERS.len())
        .map(|t| {
            let mut r = rng_from(hash32((t as i64) * 101 + 7));
            shuffled(&[0usize, 1, 2, 3, 4, 5, 6, 7], &mut r)
        })
        .collect()
}

pub fn decode_form(form: &str, t: i32) -> Vec<Cell> {
    let mut cells = Vec::new();
    for (y, row) in form.split('/').enumerate() {
        for (x, c) in row.chars().enumerate() {
            if c == '1' {
                let x = x as i32;
                let y = y as i32;
                cells.push([
                    (if t & 1 != 0 { y } else { x }) * (if t & 2 != 0 { -1 } else { 1 }),
                    (if t & 1 != 0 { x } else { y }) * (if t & 4 != 0 { -1 } else { 1 }),
                ]);
            }
        }
    }
    let mx = cells.iter().map(|p| p[0]).min().unwrap_or(0);
    let my = cells.iter().map(|p| p[1]).min().unwrap_or(0);
    cells.into_iter().map(|[x, y]| [x - mx, y - my]).collect()
}

pub fn tier_of(l: i32) -> usize {
    if l <= RAMP.len() as i32 {
        return RAMP[(l - 1) as usize];
    }
    let mut r = rng_from(hash32(l as i64 * 7919 + 13));
    let rv = r.next_f();
    let mut acc = 0.0;
    for (i, w) in POST_W.iter().enumerate() {
        acc += w;
        if rv < acc {
            return i;
        }
    }
    5
}

pub fn cuts_for(l: i32, tier: usize) -> i32 {
    if l <= 1 {
        0
    } else if tier >= 4 {
        2
    } else {
        1
    }
}

pub fn level_spec(l: i32) -> LevelSpec {
    let tier = tier_of(l);
    let mut idx;
    if l <= RAMP.len() as i32 {
        idx = RAMP[..(l as usize - 1)].iter().filter(|&&x| x == tier).count();
    } else {
        idx = 3;
        for lv in (RAMP.len() as i32 + 1)..l {
            if tier_of(lv) == tier {
                idx += 1;
            }
        }
    }
    let seed = hash32(l as i64 * 977 + 3);
    let cuts = cuts_for(l, tier);
    if idx < 8 {
        let mut r = rng_from(seed);
        LevelSpec {
            l,
            tier,
            cuts,
            src: LevelSrc::Data,
            set: Some(set_order()[tier][idx]),
            t: Some((r.next_f() * 8.0) as i32),
            seed,
        }
    } else {
        LevelSpec {
            l,
            tier,
            cuts,
            src: LevelSrc::Gen,
            set: None,
            t: None,
            seed,
        }
    }
}

pub fn data_puzzle(tier: usize, set: usize, t: i32) -> GeneratedPuzzle {
    let bank = &puzzles()[tier];
    let sett = &bank.sets[set];
    let mut pieces = Vec::new();
    for (fi, form) in sett.iter().enumerate() {
        let cells = decode_form(form, t);
        let w = cells.iter().map(|c| c[0]).max().unwrap_or(0) + 1;
        let h = cells.iter().map(|c| c[1]).max().unwrap_or(0) + 1;
        let sols = bank.answers[set]
            .iter()
            .map(|layout| {
                let p = layout.get(fi).and_then(|x| *x);
                match p {
                    None => None,
                    Some([px, py]) => {
                        let (x, y) = if t & 1 != 0 { (py, px) } else { (px, py) };
                        Some(CellPos {
                            x: if t & 2 != 0 { bank.n - x - w } else { x },
                            y: if t & 4 != 0 { bank.n - y - h } else { y },
                        })
                    }
                }
            })
            .collect();
        pieces.push(GeneratedPiece { cells, w, h, sols });
    }
    GeneratedPuzzle { n: bank.n, pieces }
}

pub fn generate_puzzle(tier: usize, seed: u32) -> GeneratedPuzzle {
    let (n, k, left) = TIERS[tier];
    let mut r = rng_from(seed);
    let max_size = 9.min(((n * n) as f64 / k as f64 * 1.55).ceil() as i32);
    let min_size = 3;
    for _ in 0..600 {
        let Some(regions) = partition(n, k, &mut r) else {
            continue;
        };
        let shapes: Vec<_> = regions.iter().map(|reg| norm_cells(reg)).collect();
        if shapes.iter().any(|s| {
            (s.cells.len() as i32) < min_size || (s.cells.len() as i32) > max_size || s.w > 5 || s.h > 5
        }) {
            continue;
        }
        let keys: Vec<_> = shapes.iter().map(|s| shape_key(&s.cells)).collect();
        let uniq: std::collections::HashSet<_> = keys.iter().cloned().collect();
        if uniq.len() < shapes.len() - 1 {
            continue;
        }
        let mut decoys = Vec::new();
        for _ in 0..left {
            let base = shapes[(r.next_f() * shapes.len() as f64) as usize].cells.len() as i32;
            let size = clamp(
                base as f64
                    + if r.next_f() < 0.5 {
                        0.0
                    } else if r.next_f() < 0.5 {
                        -1.0
                    } else {
                        1.0
                    },
                min_size as f64,
                max_size as f64,
            ) as i32;
            decoys.push(random_poly(size, &mut r));
        }
        let mut pieces: Vec<GeneratedPiece> = shapes
            .into_iter()
            .map(|s| GeneratedPiece {
                cells: s.cells,
                w: s.w,
                h: s.h,
                sols: vec![Some(CellPos { x: s.x0, y: s.y0 })],
            })
            .collect();
        pieces.extend(decoys.into_iter().map(|d| GeneratedPiece {
            cells: d.cells,
            w: d.w,
            h: d.h,
            sols: vec![None],
        }));
        return GeneratedPuzzle { n, pieces };
    }
    data_puzzle(tier, (seed % 8) as usize, (seed % 8) as i32)
}

fn copy_pieces(pieces: &[BasePiece]) -> Vec<BasePiece> {
    pieces.to_vec()
}

pub fn protrude(pieces: &[BasePiece], r: &mut Rng) -> Option<Vec<BasePiece>> {
    let idx_src: Vec<usize> = pieces
        .iter()
        .enumerate()
        .filter(|(_, p)| p.sol.is_some() && p.r#mod.is_none() && p.cells.len() <= 7)
        .map(|(i, _)| i)
        .collect();
    let idx = shuffled(&idx_src, r);
    for i in idx {
        let p = &pieces[i];
        let dirs = shuffled(&["R", "L", "D", "U"], r);
        for direction in dirs {
            let starts: Vec<Cell> = if direction == "R" {
                p.cells.iter().filter(|c| c[0] == p.w - 1).map(|c| [c[0] + 1, c[1]]).collect()
            } else if direction == "L" {
                p.cells.iter().filter(|c| c[0] == 0).map(|c| [c[0] - 1, c[1]]).collect()
            } else if direction == "D" {
                p.cells.iter().filter(|c| c[1] == p.h - 1).map(|c| [c[0], c[1] + 1]).collect()
            } else {
                p.cells.iter().filter(|c| c[1] == 0).map(|c| [c[0], c[1] - 1]).collect()
            };
            let pw = p.w;
            let ph = p.h;
            let in_half = |cell: Cell| -> bool {
                let [x, y] = cell;
                if direction == "R" {
                    x >= pw
                } else if direction == "L" {
                    x < 0
                } else if direction == "D" {
                    y >= ph
                } else {
                    y < 0
                }
            };
            for _ in 0..4 {
                let sz = if r.next_f() < 0.28 {
                    1
                } else if r.next_f() < 0.62 {
                    2
                } else {
                    3
                };
                let st = starts[(r.next_f() * starts.len() as f64) as usize];
                let mut extra = vec![st];
                let mut xs = std::collections::HashSet::from([format!("{},{}", st[0], st[1])]);
                while (extra.len() as i32) < sz {
                    let mut cand = Vec::new();
                    for [x, y] in &extra {
                        for [dx, dy] in DIRS4 {
                            let c = [x + dx, y + dy];
                            if !in_half(c) || xs.contains(&format!("{},{}", c[0], c[1])) {
                                continue;
                            }
                            cand.push(c);
                        }
                    }
                    if cand.is_empty() {
                        break;
                    }
                    let c = cand[(r.next_f() * cand.len() as f64) as usize];
                    extra.push(c);
                    xs.insert(format!("{},{}", c[0], c[1]));
                }
                let mut all = p.cells.clone();
                all.extend(extra);
                let nc = norm_cells(&all);
                if nc.w > MAX_EXTENT || nc.h > MAX_EXTENT {
                    continue;
                }
                let seam = if direction == "R" {
                    Seam {
                        axis: Axis::V,
                        k: p.w - nc.x0,
                    }
                } else if direction == "L" {
                    Seam {
                        axis: Axis::V,
                        k: -nc.x0,
                    }
                } else if direction == "D" {
                    Seam {
                        axis: Axis::H,
                        k: p.h - nc.y0,
                    }
                } else {
                    Seam {
                        axis: Axis::H,
                        k: -nc.y0,
                    }
                };
                let mut out = pieces.to_vec();
                let keep_side = if direction == "R" || direction == "D" { 0 } else { 1 };
                out[i] = BasePiece {
                    cells: nc.cells,
                    w: nc.w,
                    h: nc.h,
                    sol: None,
                    r#mod: Some(CutMod {
                        kind: CutModKind::Extra,
                        seam,
                        keep: vec![(keep_side.to_string(), p.sol)],
                    }),
                };
                return Some(out);
            }
        }
    }
    None
}

pub fn merge_pair(pieces: &[BasePiece], r: &mut Rng) -> Option<Vec<BasePiece>> {
    let idx_src: Vec<usize> = pieces
        .iter()
        .enumerate()
        .filter(|(_, p)| p.sol.is_some() && p.r#mod.is_none())
        .map(|(i, _)| i)
        .collect();
    let idx = shuffled(&idx_src, r);
    for a in 0..idx.len() {
        for b in (a + 1)..idx.len() {
            let aa = &pieces[idx[a]];
            let bb = &pieces[idx[b]];
            if aa.cells.len() + bb.cells.len() > 10 {
                continue;
            }
            let ca: Vec<Cell> = aa
                .cells
                .iter()
                .map(|c| [c[0] + aa.sol.unwrap().x, c[1] + aa.sol.unwrap().y])
                .collect();
            let cb: Vec<Cell> = bb
                .cells
                .iter()
                .map(|c| [c[0] + bb.sol.unwrap().x, c[1] + bb.sol.unwrap().y])
                .collect();
            let sa: std::collections::HashSet<_> = ca.iter().map(|c| format!("{},{}", c[0], c[1])).collect();
            let sb: std::collections::HashSet<_> = cb.iter().map(|c| format!("{},{}", c[0], c[1])).collect();
            let mut seam = None;
            let mut first_sol = None;
            let mut second_sol = None;
            let pairs = [(&ca, &cb, &sb, aa.sol, bb.sol), (&cb, &ca, &sa, bb.sol, aa.sol)];
            for (p, q, qs, pp, qq) in pairs {
                let mx_p = p.iter().map(|c| c[0]).max().unwrap();
                let mx_q = q.iter().map(|c| c[0]).min().unwrap();
                if mx_p + 1 == mx_q {
                    let k = mx_q;
                    if p.iter().any(|c| c[0] == k - 1 && qs.contains(&format!("{k},{}", c[1]))) {
                        seam = Some(Seam { axis: Axis::V, k });
                        first_sol = pp;
                        second_sol = qq;
                        break;
                    }
                }
                let my_p = p.iter().map(|c| c[1]).max().unwrap();
                let my_q = q.iter().map(|c| c[1]).min().unwrap();
                if my_p + 1 == my_q {
                    let k = my_q;
                    if p.iter().any(|c| c[1] == k - 1 && qs.contains(&format!("{},{k}", c[0]))) {
                        seam = Some(Seam { axis: Axis::H, k });
                        first_sol = pp;
                        second_sol = qq;
                        break;
                    }
                }
            }
            let Some(seam) = seam else { continue };
            let mut all = ca.clone();
            all.extend(cb);
            let nc = norm_cells(&all);
            if nc.w > MAX_EXTENT || nc.h > MAX_EXTENT {
                continue;
            }
            let s2 = Seam {
                axis: seam.axis,
                k: seam.k - if seam.axis == Axis::V { nc.x0 } else { nc.y0 },
            };
            let mut out: Vec<BasePiece> = pieces
                .iter()
                .enumerate()
                .filter(|(i, _)| *i != idx[a] && *i != idx[b])
                .map(|(_, p)| p.clone())
                .collect();
            out.push(BasePiece {
                cells: nc.cells,
                w: nc.w,
                h: nc.h,
                sol: None,
                r#mod: Some(CutMod {
                    kind: CutModKind::Merge,
                    seam: s2,
                    keep: vec![("0".into(), first_sol), ("1".into(), second_sol)],
                }),
            });
            return Some(out);
        }
    }
    None
}

pub fn with_cuts(base: &BasePuzzle, need: i32, r: &mut Rng) -> Option<BuiltPuzzle> {
    let n = base.n;
    for _ in 0..30 {
        let mut pieces = copy_pieces(&base.pieces);
        let mut ok = true;
        for _ in 0..need {
            let mut nxt = None;
            if r.next_f() < 0.3 {
                nxt = merge_pair(&pieces, r);
            }
            if nxt.is_none() {
                nxt = protrude(&pieces, r);
            }
            match nxt {
                Some(next) => pieces = next,
                None => {
                    ok = false;
                    break;
                }
            }
        }
        if !ok {
            continue;
        }
        let units0: Vec<_> = pieces
            .iter()
            .map(|q| solver_unit(&q.cells, q.w, q.h, Cuttable::No))
            .collect();
        let r0 = solve_tiling(n, None, &units0, 0, 40000);
        if r0.ok {
            continue;
        }
        return Some(BuiltPuzzle {
            n,
            pieces,
            cuts: need,
        });
    }
    None
}

fn to_base(puz: &GeneratedPuzzle) -> BasePuzzle {
    BasePuzzle {
        n: puz.n,
        pieces: puz
            .pieces
            .iter()
            .map(|q| BasePiece {
                cells: q.cells.clone(),
                w: q.w,
                h: q.h,
                sol: q.sols.first().copied().flatten(),
                r#mod: None,
            })
            .collect(),
    }
}

pub fn build_puzzle(spec: &LevelSpec) -> BuiltPuzzle {
    let puz = match spec.src {
        LevelSrc::Data => data_puzzle(spec.tier, spec.set.unwrap(), spec.t.unwrap()),
        LevelSrc::Gen => generate_puzzle(spec.tier, spec.seed),
    };
    let base = to_base(&puz);
    let need = spec.cuts;
    if need == 0 {
        return BuiltPuzzle {
            n: base.n,
            pieces: base.pieces,
            cuts: 0,
        };
    }
    let mut r = rng_from((spec.seed as i32 ^ 0x2C1B3C6D) as u32);
    let mut res = with_cuts(&base, need, &mut r);
    let mut s = 1;
    while res.is_none() && s < 8 {
        let gen = generate_puzzle(spec.tier, hash32(spec.seed as i64 + s * 7919));
        res = with_cuts(&to_base(&gen), need, &mut r);
        s += 1;
    }
    res.unwrap_or(BuiltPuzzle {
        n: base.n,
        pieces: base.pieces,
        cuts: need,
    })
}

pub fn puzzle_for_level(l: i32) -> BuiltPuzzle {
    build_puzzle(&level_spec(l))
}

#[allow(dead_code)]
fn _to_i32(n: i64) -> i32 {
    to_i32(n)
}
