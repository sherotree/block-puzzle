//! Exact-cover solver, uniqueness, and next-step hints.

use std::collections::HashSet;

use crate::geometry::{cell_key, cut_options, parts_for, shape_of};
use crate::jsbits::{js_or32, shl1};
use crate::types::*;

pub fn solver_unit(cells: &[Cell], w: i32, h: i32, cuttable: Cuttable) -> SolverUnit {
    let _ = (w, h);
    let mut u = SolverUnit {
        kind: if matches!(cuttable, Cuttable::Part) {
            UnitKind::Part
        } else {
            UnitKind::Whole
        },
        shape: shape_of(cells),
        cuts: None,
        min_part: 99,
    };
    if matches!(cuttable, Cuttable::Yes) {
        let cuts = cut_options(cells, w, h);
        for c in &cuts {
            for p in &c.parts {
                u.min_part = u.min_part.min(p.shape.area);
            }
        }
        u.cuts = Some(cuts);
    }
    u
}

pub fn regions_ok(n: i32, grid: &[u8], min_area: i32) -> bool {
    if min_area <= 1 {
        return true;
    }
    let n_usz = n as usize;
    let n_cells = n_usz * n_usz;
    let mut seen = vec![0u8; n_cells];
    let mut stack = vec![0i32; n_cells];
    for s in 0..n_cells {
        if grid[s] != 0 || seen[s] != 0 {
            continue;
        }
        let mut top = 0usize;
        let mut cnt = 0i32;
        stack[top] = s as i32;
        top += 1;
        seen[s] = 1;
        while top > 0 {
            top -= 1;
            let c = stack[top];
            cnt += 1;
            let x = c % n;
            let y = c / n;
            let cu = c as usize;
            if x > 0 && grid[cu - 1] == 0 && seen[cu - 1] == 0 {
                seen[cu - 1] = 1;
                stack[top] = c - 1;
                top += 1;
            }
            if x < n - 1 && grid[cu + 1] == 0 && seen[cu + 1] == 0 {
                seen[cu + 1] = 1;
                stack[top] = c + 1;
                top += 1;
            }
            if y > 0 && grid[cu - n_usz] == 0 && seen[cu - n_usz] == 0 {
                seen[cu - n_usz] = 1;
                stack[top] = c - n;
                top += 1;
            }
            if y < n - 1 && grid[cu + n_usz] == 0 && seen[cu + n_usz] == 0 {
                seen[cu + n_usz] = 1;
                stack[top] = c + n;
                top += 1;
            }
        }
        if cnt < min_area {
            return false;
        }
    }
    true
}

pub fn solve_tiling(
    n: i32,
    occ: Option<&[u8]>,
    units_in: &[SolverUnit],
    cuts_left: i32,
    limit: i32,
) -> SolveResult {
    let n_cells = (n * n) as usize;
    let mut grid = vec![0u8; n_cells];
    if let Some(occ) = occ {
        grid[..occ.len().min(n_cells)].copy_from_slice(&occ[..occ.len().min(n_cells)]);
    }
    let mut order: Vec<usize> = (0..units_in.len()).collect();
    order.sort_by_key(|&i| std::cmp::Reverse(units_in[i].shape.area));
    let units: Vec<&SolverUnit> = order.iter().map(|&i| &units_in[i]).collect();
    let u_len = units.len();
    let mut used = vec![0u8; u_len];
    let mut cut_sel = vec![-1i32; u_len];
    let mut pused: Vec<Option<Vec<u8>>> = units
        .iter()
        .map(|u| {
            u.cuts.as_ref().map(|cuts| {
                let m = cuts.iter().map(|c| c.parts.len()).max().unwrap_or(1).max(1);
                vec![0u8; m]
            })
        })
        .collect();
    let mut sol: Vec<Placement> = Vec::new();
    let mut nodes = 0i32;
    let mut aborted = false;

    fn fits(n: i32, grid: &[u8], sh: &Shape, ox: i32, oy: i32) -> bool {
        let o = &sh.offs;
        let mut j = 0;
        while j < o.len() {
            let x = ox + o[j];
            let y = oy + o[j + 1];
            if x < 0 || y < 0 || x >= n || y >= n || grid[(y * n + x) as usize] != 0 {
                return false;
            }
            j += 2;
        }
        true
    }
    fn put(n: i32, grid: &mut [u8], sh: &Shape, ox: i32, oy: i32, v: u8) {
        let o = &sh.offs;
        let mut j = 0;
        while j < o.len() {
            grid[((oy + o[j + 1]) * n + ox + o[j]) as usize] = v;
            j += 2;
        }
    }

    fn min_area(
        units: &[&SolverUnit],
        used: &[u8],
        cut_sel: &[i32],
        pused: &[Option<Vec<u8>>],
        cl: i32,
    ) -> i32 {
        let mut m = 99;
        for i in 0..units.len() {
            let u = units[i];
            if u.kind == UnitKind::Part {
                if used[i] == 0 && u.shape.area < m {
                    m = u.shape.area;
                }
                continue;
            }
            if cut_sel[i] >= 0 {
                let ps = &u.cuts.as_ref().unwrap()[cut_sel[i] as usize].parts;
                for (j, p) in ps.iter().enumerate() {
                    if pused[i].as_ref().unwrap()[j] == 0 && p.shape.area < m {
                        m = p.shape.area;
                    }
                }
                continue;
            }
            if used[i] != 0 {
                continue;
            }
            if u.shape.area < m {
                m = u.shape.area;
            }
            if cl > 0 && u.cuts.is_some() && u.min_part < m {
                m = u.min_part;
            }
        }
        m
    }

    fn rec(
        n: i32,
        n_cells: usize,
        grid: &mut [u8],
        units: &[&SolverUnit],
        used: &mut [u8],
        cut_sel: &mut [i32],
        pused: &mut [Option<Vec<u8>>],
        sol: &mut Vec<Placement>,
        nodes: &mut i32,
        aborted: &mut bool,
        limit: i32,
        i0: usize,
        cl: i32,
    ) -> bool {
        *nodes += 1;
        if *nodes > limit {
            *aborted = true;
            return false;
        }
        let mut i = i0;
        while i < n_cells && grid[i] != 0 {
            i += 1;
        }
        if i >= n_cells {
            return true;
        }
        if !regions_ok(n, grid, min_area(units, used, cut_sel, pused, cl)) {
            return false;
        }
        let tx = (i as i32) % n;
        let ty = (i as i32) / n;
        for ui in 0..units.len() {
            let u = units[ui];
            if u.kind == UnitKind::Part {
                if used[ui] != 0 {
                    continue;
                }
                let sh = &u.shape;
                let ox = tx - sh.ax;
                let oy = ty - sh.ay;
                if !fits(n, grid, sh, ox, oy) {
                    continue;
                }
                used[ui] = 1;
                put(n, grid, sh, ox, oy, 1);
                sol.push(Placement {
                    ui,
                    x: ox,
                    y: oy,
                    cut: None,
                    part: None,
                });
                if rec(
                    n, n_cells, grid, units, used, cut_sel, pused, sol, nodes, aborted, limit, i + 1,
                    cl,
                ) {
                    return true;
                }
                sol.pop();
                put(n, grid, sh, ox, oy, 0);
                used[ui] = 0;
                if *aborted {
                    return false;
                }
                continue;
            }
            if cut_sel[ui] >= 0 {
                let ps = &u.cuts.as_ref().unwrap()[cut_sel[ui] as usize].parts;
                for j in 0..ps.len() {
                    if pused[ui].as_ref().unwrap()[j] != 0 {
                        continue;
                    }
                    let sh = &ps[j].shape;
                    let ox = tx - sh.ax;
                    let oy = ty - sh.ay;
                    if !fits(n, grid, sh, ox, oy) {
                        continue;
                    }
                    pused[ui].as_mut().unwrap()[j] = 1;
                    put(n, grid, sh, ox, oy, 1);
                    sol.push(Placement {
                        ui,
                        x: ox,
                        y: oy,
                        cut: Some(cut_sel[ui]),
                        part: Some(j as i32),
                    });
                    if rec(
                        n, n_cells, grid, units, used, cut_sel, pused, sol, nodes, aborted, limit,
                        i + 1, cl,
                    ) {
                        return true;
                    }
                    sol.pop();
                    put(n, grid, sh, ox, oy, 0);
                    pused[ui].as_mut().unwrap()[j] = 0;
                    if *aborted {
                        return false;
                    }
                }
                continue;
            }
            if used[ui] != 0 {
                continue;
            }
            {
                let sh = &u.shape;
                let ox = tx - sh.ax;
                let oy = ty - sh.ay;
                if fits(n, grid, sh, ox, oy) {
                    used[ui] = 1;
                    put(n, grid, sh, ox, oy, 1);
                    sol.push(Placement {
                        ui,
                        x: ox,
                        y: oy,
                        cut: None,
                        part: None,
                    });
                    if rec(
                        n, n_cells, grid, units, used, cut_sel, pused, sol, nodes, aborted, limit,
                        i + 1, cl,
                    ) {
                        return true;
                    }
                    sol.pop();
                    put(n, grid, sh, ox, oy, 0);
                    used[ui] = 0;
                    if *aborted {
                        return false;
                    }
                }
            }
            if cl > 0 {
                if let Some(cuts) = &u.cuts {
                    for c in 0..cuts.len() {
                        let ps = &cuts[c].parts;
                        for j in 0..ps.len() {
                            let sh = &ps[j].shape;
                            let ox = tx - sh.ax;
                            let oy = ty - sh.ay;
                            if !fits(n, grid, sh, ox, oy) {
                                continue;
                            }
                            cut_sel[ui] = c as i32;
                            if let Some(pu) = pused[ui].as_mut() {
                                for t in pu.iter_mut() {
                                    *t = 0;
                                }
                                pu[j] = 1;
                            }
                            put(n, grid, sh, ox, oy, 1);
                            sol.push(Placement {
                                ui,
                                x: ox,
                                y: oy,
                                cut: Some(c as i32),
                                part: Some(j as i32),
                            });
                            if rec(
                                n, n_cells, grid, units, used, cut_sel, pused, sol, nodes, aborted,
                                limit, i + 1, cl - 1,
                            ) {
                                return true;
                            }
                            sol.pop();
                            put(n, grid, sh, ox, oy, 0);
                            if let Some(pu) = pused[ui].as_mut() {
                                pu[j] = 0;
                            }
                            cut_sel[ui] = -1;
                            if *aborted {
                                return false;
                            }
                        }
                    }
                }
            }
        }
        false
    }

    let ok = rec(
        n, n_cells, &mut grid, &units, &mut used, &mut cut_sel, &mut pused, &mut sol, &mut nodes,
        &mut aborted, limit, 0, cuts_left,
    );
    let mapped = if ok {
        Some(
            sol.into_iter()
                .map(|mut e| {
                    e.ui = order[e.ui];
                    e
                })
                .collect(),
        )
    } else {
        None
    };
    SolveResult {
        ok,
        sol: mapped,
        aborted,
        nodes,
    }
}

fn same_place(a: Option<CellPos>, b: Option<CellPos>) -> bool {
    match (a, b) {
        (Some(a), Some(b)) => a.x == b.x && a.y == b.y,
        _ => false,
    }
}

struct Target {
    pos: Option<CellPos>,
    need_cut: Option<Seam>,
    bad: bool,
}

fn target_of(p: &HintPiece) -> Target {
    let Some(plan) = &p.plan else {
        return Target {
            pos: None,
            need_cut: None,
            bad: true,
        };
    };
    if !p.is_part {
        return match plan {
            BodyPlan::Whole { pos } => Target {
                pos: Some(*pos),
                need_cut: None,
                bad: false,
            },
            BodyPlan::Decoy => Target {
                pos: None,
                need_cut: None,
                bad: false,
            },
            BodyPlan::Cut { seam, .. } => Target {
                pos: None,
                need_cut: Some(*seam),
                bad: false,
            },
            BodyPlan::Parts { keep0 } => Target {
                pos: Some(*keep0),
                need_cut: None,
                bad: false,
            },
        };
    }
    match plan {
        BodyPlan::Cut { seam, keep } => {
            let Some(cut) = p.cut else {
                return Target {
                    pos: None,
                    need_cut: None,
                    bad: true,
                };
            };
            if seam.axis != cut.axis || seam.k != cut.k {
                return Target {
                    pos: None,
                    need_cut: None,
                    bad: true,
                };
            }
            let key = cut.idx.map(|i| i.to_string()).unwrap_or_default();
            let pos = keep.iter().find(|(k, _)| *k == key).map(|(_, v)| *v);
            Target {
                pos,
                need_cut: None,
                bad: false,
            }
        }
        BodyPlan::Decoy => Target {
            pos: None,
            need_cut: None,
            bad: false,
        },
        _ => Target {
            pos: None,
            need_cut: None,
            bad: true,
        },
    }
}

fn live_pieces(pieces: &[HintPiece]) -> Vec<&HintPiece> {
    pieces.iter().filter(|p| !p.discarded).collect()
}

fn fits_piece(pieces: &[&HintPiece], p: &HintPiece, x: i32, y: i32, n: i32, extra_dead: &[i32]) -> bool {
    let mut dead: HashSet<String> = HashSet::new();
    for q in pieces {
        if std::ptr::eq(*q, p) || q.discarded || q.pos.is_none() {
            continue;
        }
        let pos = q.pos.unwrap();
        for [u, v] in &q.cells {
            dead.insert(format!("{},{}", pos.x + u, pos.y + v));
        }
    }
    for j in extra_dead {
        dead.insert(format!("{},{}", j % n, j / n));
    }
    for [u, v] in &p.cells {
        let xx = x + u;
        let yy = y + v;
        if xx < 0 || yy < 0 || xx >= n || yy >= n {
            return false;
        }
        if dead.contains(&format!("{xx},{yy}")) {
            return false;
        }
    }
    true
}

fn occupancy(n: i32, pieces: &[&HintPiece], extra_dead: &[i32]) -> Vec<u8> {
    let mut occ = vec![0u8; (n * n) as usize];
    for j in extra_dead {
        occ[*j as usize] = 1;
    }
    for p in pieces {
        if let Some(pos) = p.pos {
            if p.discarded {
                continue;
            }
            for [u, v] in &p.cells {
                occ[((pos.y + v) * n + pos.x + u) as usize] = 1;
            }
        }
    }
    occ
}

fn plan_hint(n: i32, pieces: &[&HintPiece], cuts_left: i32, preferred_id: Option<i32>) -> Option<Hint> {
    let tg: Vec<Target> = pieces.iter().map(|p| target_of(p)).collect();
    if tg.iter().any(|t| t.bad) {
        return None;
    }
    let need_cuts: Vec<usize> = pieces
        .iter()
        .enumerate()
        .filter(|(i, _)| tg[*i].need_cut.is_some())
        .map(|(i, _)| i)
        .collect();
    if need_cuts.len() as i32 > cuts_left {
        return None;
    }
    let wrong: Vec<usize> = pieces
        .iter()
        .enumerate()
        .filter(|(i, p)| p.pos.is_some() && !same_place(p.pos, tg[*i].pos))
        .map(|(i, _)| i)
        .collect();
    if !wrong.is_empty() {
        let pick = wrong
            .iter()
            .copied()
            .find(|&i| Some(pieces[i].id) == preferred_id)
            .unwrap_or(*wrong.last().unwrap());
        return Some(Hint::Remove {
            piece_id: pieces[pick].id,
        });
    }
    let mut order: Vec<usize> = (0..pieces.len()).collect();
    order.sort_by_key(|&i| if Some(pieces[i].id) == preferred_id { 0 } else { 1 });
    for i in order {
        let t = &tg[i];
        if pieces[i].pos.is_none() {
            if let Some(pos) = t.pos {
                if fits_piece(pieces, pieces[i], pos.x, pos.y, n, &[]) {
                    return Some(Hint::Place {
                        piece_id: pieces[i].id,
                        pos,
                    });
                }
            }
        }
    }
    if !need_cuts.is_empty() {
        let i = need_cuts
            .iter()
            .copied()
            .find(|&i| Some(pieces[i].id) == preferred_id)
            .unwrap_or(need_cuts[0]);
        return Some(Hint::Cut {
            piece_id: pieces[i].id,
            seam: tg[i].need_cut.unwrap(),
        });
    }
    None
}

pub fn find_hint(
    n: i32,
    pieces: &[HintPiece],
    cuts_left: i32,
    preferred_id: Option<i32>,
    limit: i32,
) -> Option<Hint> {
    let ps = live_pieces(pieces);
    let plan = plan_hint(n, &ps, cuts_left, preferred_id);
    let planned_cuts = ps.iter().filter(|p| target_of(p).need_cut.is_some()).count() as i32;
    let max_cuts = if plan.as_ref().map(|h| h.kind() != "remove").unwrap_or(false) {
        planned_cuts - 1
    } else {
        cuts_left
    };
    if max_cuts < 0 {
        return plan;
    }
    let free: Vec<&&HintPiece> = ps.iter().filter(|p| p.pos.is_none()).collect();
    let occ = occupancy(n, &ps, &[]);
    let units: Vec<SolverUnit> = free
        .iter()
        .map(|p| solver_unit(&p.cells, p.w, p.h, if p.can_cut { Cuttable::Yes } else { Cuttable::Part }))
        .collect();
    for c in 0..=max_cuts {
        let r = solve_tiling(n, Some(&occ), &units, c, limit);
        if r.ok {
            if let Some(sol) = r.sol {
                let whole: Vec<&Placement> = sol.iter().filter(|e| e.cut.is_none()).collect();
                let e = whole
                    .iter()
                    .copied()
                    .find(|s| Some(free[s.ui].id) == preferred_id)
                    .or_else(|| whole.first().copied());
                if let Some(e) = e {
                    return Some(Hint::Place {
                        piece_id: free[e.ui].id,
                        pos: CellPos { x: e.x, y: e.y },
                    });
                }
                if let Some(cut_e) = sol.iter().find(|s| s.cut.is_some()) {
                    let u = &units[cut_e.ui].cuts.as_ref().unwrap()[cut_e.cut.unwrap() as usize];
                    return Some(Hint::Cut {
                        piece_id: free[cut_e.ui].id,
                        seam: Seam {
                            axis: u.axis,
                            k: u.k,
                        },
                    });
                }
                return None;
            }
        }
    }
    if plan.is_some() {
        return plan;
    }
    let all_u: Vec<SolverUnit> = ps
        .iter()
        .map(|p| solver_unit(&p.cells, p.w, p.h, if p.can_cut { Cuttable::Yes } else { Cuttable::Part }))
        .collect();
    for c in 0..=cuts_left {
        let r = solve_tiling(n, None, &all_u, c, limit);
        if r.ok {
            if let Some(sol) = &r.sol {
                let mut ok_idx = HashSet::new();
                for e in sol {
                    let p = ps[e.ui];
                    if e.cut.is_none() {
                        if let Some(pos) = p.pos {
                            if pos.x == e.x && pos.y == e.y {
                                ok_idx.insert(e.ui);
                            }
                        }
                    }
                }
                if let Some((i, p)) = ps.iter().enumerate().find(|(i, p)| p.pos.is_some() && !ok_idx.contains(i))
                {
                    let _ = i;
                    return Some(Hint::Remove { piece_id: p.id });
                }
            }
        }
        if c == cuts_left && (r.aborted || r.ok) {
            return Some(Hint::Unknown);
        }
    }
    Some(Hint::Stuck)
}

#[derive(Clone, Debug)]
pub struct NeedInfo {
    pub key: String,
    pub pos: CellPos,
    pub seam: Seam,
}

pub fn rescue_answer(p: &CoverPuzzle) -> (Vec<i16>, Vec<(i32, NeedInfo)>) {
    let n = p.n;
    let mut own = vec![-1i16; (n * n) as usize];
    let mut need: Vec<(i32, NeedInfo)> = Vec::new();
    let put = |cells: &[Cell], pos: CellPos, i: i32, own: &mut [i16]| {
        for [u, v] in cells {
            own[((pos.y + v) * n + pos.x + u) as usize] = i as i16;
        }
    };
    for (i, b) in p.bodies.iter().enumerate() {
        match &b.plan {
            BodyPlan::Whole { pos } => put(&b.cells, *pos, i as i32, &mut own),
            BodyPlan::Parts { keep0 } => put(&b.cells, *keep0, i as i32, &mut own),
            BodyPlan::Cut { seam, keep } => {
                let pts = parts_for(&b.cells, seam.axis, seam.k);
                for (j, pos) in keep {
                    let ji = j.parse::<usize>().unwrap_or(0);
                    put(&pts[ji].cells, *pos, i as i32, &mut own);
                    need.push((
                        i as i32,
                        NeedInfo {
                            key: cell_key(&pts[ji].cells),
                            pos: *pos,
                            seam: *seam,
                        },
                    ));
                }
            }
            BodyPlan::Decoy => {}
        }
    }
    (own, need)
}

fn body_index(p: &HintPiece, n_bodies: usize) -> i32 {
    if p.block >= 0 && (p.block as usize) < n_bodies {
        p.block
    } else {
        -1
    }
}

fn need_get<'a>(need: &'a [(i32, NeedInfo)], bi: i32) -> Option<&'a NeedInfo> {
    need.iter().rev().find(|(k, _)| *k == bi).map(|(_, v)| v)
}

pub fn planned_rescue_hint(
    n: i32,
    pieces: &[HintPiece],
    puzzle: &CoverPuzzle,
    cuts_left: i32,
    preferred_id: Option<i32>,
) -> Option<Hint> {
    let (own, need) = rescue_answer(puzzle);
    let ps = live_pieces(pieces);
    let mut cut_blocks: Vec<(i32, Vec<usize>)> = Vec::new();
    for (pi, p) in ps.iter().enumerate() {
        if p.is_part && p.cut.is_some() {
            let bi = body_index(p, puzzle.bodies.len());
            if bi >= 0 && !puzzle.bodies[bi as usize].is_part {
                if let Some(e) = cut_blocks.iter_mut().find(|(k, _)| *k == bi) {
                    e.1.push(pi);
                } else {
                    cut_blocks.push((bi, vec![pi]));
                }
            }
        }
    }
    let mut needed = 0;
    for (bi, q) in &cut_blocks {
        let Some(nd) = need_get(&need, *bi) else {
            return Some(Hint::Stuck);
        };
        if !q.iter().any(|&i| cell_key(&ps[i].cells) == nd.key) {
            return Some(Hint::Stuck);
        }
    }
    for (bi, _) in &need {
        if !cut_blocks.iter().any(|(k, _)| k == bi) {
            needed += 1;
        }
    }
    if needed > cuts_left {
        return Some(Hint::Stuck);
    }
    let wrong: Vec<usize> = ps
        .iter()
        .enumerate()
        .filter(|(_, p)| {
            if let Some(pos) = p.pos {
                p.cells.iter().any(|[u, v]| {
                    own[((pos.y + v) * n + pos.x + u) as usize] as i32 != body_index(p, puzzle.bodies.len())
                })
            } else {
                false
            }
        })
        .map(|(i, _)| i)
        .collect();
    if !wrong.is_empty() {
        let pick = wrong
            .iter()
            .copied()
            .find(|&i| Some(ps[i].id) == preferred_id)
            .unwrap_or(*wrong.last().unwrap());
        return Some(Hint::Remove { piece_id: ps[pick].id });
    }
    let placed: HashSet<i32> = ps.iter().filter(|p| p.pos.is_some()).map(|p| body_index(p, puzzle.bodies.len())).collect();
    let dead: Vec<i32> = puzzle.defects.iter().chain(puzzle.outside.iter()).copied().collect();
    let mut places: Vec<(usize, CellPos)> = Vec::new();
    for (qi, q) in ps.iter().enumerate() {
        if q.pos.is_some() {
            continue;
        }
        let bi = body_index(q, puzzle.bodies.len());
        if bi < 0 {
            continue;
        }
        let pl = &puzzle.bodies[bi as usize].plan;
        let pos = match pl {
            BodyPlan::Whole { pos } if !q.is_part => Some(*pos),
            BodyPlan::Parts { keep0 } => Some(*keep0),
            BodyPlan::Cut { .. }
                if q.is_part && !placed.contains(&bi) && need_get(&need, bi).is_some()
                    && cell_key(&q.cells) == need_get(&need, bi).unwrap().key =>
            {
                Some(need_get(&need, bi).unwrap().pos)
            }
            _ => None,
        };
        if let Some(pos) = pos {
            if fits_piece(&ps, q, pos.x, pos.y, n, &dead) {
                places.push((qi, pos));
            }
        }
    }
    let pick = places
        .iter()
        .find(|(qi, _)| Some(ps[*qi].id) == preferred_id)
        .or_else(|| places.iter().find(|(qi, _)| !ps[*qi].is_part))
        .or_else(|| places.first());
    if let Some((qi, pos)) = pick {
        return Some(Hint::Place {
            piece_id: ps[*qi].id,
            pos: *pos,
        });
    }
    for (bi, nd) in &need {
        if !cut_blocks.iter().any(|(k, _)| k == bi) {
            if let Some(q) = ps
                .iter()
                .find(|p| body_index(p, puzzle.bodies.len()) == *bi && !p.is_part && p.can_cut)
            {
                return Some(Hint::Cut {
                    piece_id: q.id,
                    seam: nd.seam,
                });
            }
        }
    }
    None
}

#[derive(Clone)]
struct RescueMove {
    piece_id: i32,
    mask: i32,
    owner: i32,
    seam: Option<Seam>,
    cells: Vec<i32>,
    lo: i32,
    hi: i32,
    pos: CellPos,
    same: bool,
}

pub fn hint_after_cut(
    n: i32,
    pieces: &[HintPiece],
    dead: &[i32],
    k_score: i32,
    cuts_left: i32,
    preferred_id: Option<i32>,
) -> Option<Hint> {
    let ps = live_pieces(pieces);
    let mut grid = vec![0u8; (n * n) as usize];
    for j in dead {
        grid[*j as usize] = 1;
    }
    let placed: Vec<&&HintPiece> = ps.iter().filter(|p| p.pos.is_some()).collect();

    fn placements(n: i32, grid: &[u8], p: &HintPiece, shape_cells: &[Cell], w: i32, h: i32, seam: Option<Seam>, mask: i32) -> Vec<RescueMove> {
        let owner = shl1(p.block);
        let mut moves = Vec::new();
        let mut y = 0;
        while y <= n - h {
            let mut x = 0;
            while x <= n - w {
                let cells: Vec<i32> = shape_cells.iter().map(|[u, v]| (y + v) * n + x + u).collect();
                if cells.iter().any(|&j| grid[j as usize] != 0) {
                    x += 1;
                    continue;
                }
                let mut lo = 0;
                let mut hi = 0;
                for &j in &cells {
                    if j < 32 {
                        lo = js_or32(lo, shl1(j));
                    } else {
                        hi = js_or32(hi, shl1(j - 32));
                    }
                }
                let same = seam.is_none()
                    && p.pos.map(|pos| pos.x == x && pos.y == y).unwrap_or(false);
                moves.push(RescueMove {
                    piece_id: p.id,
                    mask,
                    owner,
                    seam,
                    cells,
                    lo,
                    hi,
                    pos: CellPos { x, y },
                    same,
                });
                x += 1;
            }
            y += 1;
        }
        moves
    }

    let base: Vec<Vec<RescueMove>> = ps
        .iter()
        .enumerate()
        .map(|(i, p)| placements(n, &grid, p, &p.cells, p.w, p.h, None, shl1(i as i32)))
        .collect();
    let open: Vec<i32> = (0..grid.len() as i32).filter(|&j| grid[j as usize] == 0).collect();
    let mut best: Option<Vec<RescueMove>> = None;
    let mut kept = -1i32;

    fn try_set(
        units: &[Vec<RescueMove>],
        open: &[i32],
        k_score: i32,
        placed_len: i32,
        _path: &mut Vec<RescueMove>,
        best: &mut Option<Vec<RescueMove>>,
        kept: &mut i32,
        n_cells: usize,
    ) {
        let mut at: Vec<Vec<RescueMove>> = vec![Vec::new(); n_cells];
        let mut small = [0i32; 5];
        for moves in units {
            if moves.is_empty() {
                continue;
            }
            let m0 = &moves[0];
            let mut i = m0.cells.len() as i32 - 1;
            while i < small.len() as i32 {
                small[i as usize] = js_or32(small[i as usize], m0.owner);
                i += 1;
            }
            for m in moves {
                for &j in &m.cells {
                    at[j as usize].push(m.clone());
                }
            }
        }
        for list in &mut at {
            list.sort_by_key(|a| if a.same { 0 } else { 1 });
        }

        fn visit(
            left: i32,
            used: i32,
            bodies: i32,
            count: i32,
            score: i32,
            lo: i32,
            hi: i32,
            open: &[i32],
            at: &[Vec<RescueMove>],
            small: &[i32; 5],
            k_score: i32,
            placed_len: i32,
            path: &mut Vec<RescueMove>,
            best: &mut Option<Vec<RescueMove>>,
            kept: &mut i32,
        ) {
            if left == 0 {
                if count >= k_score && score > *kept {
                    *best = Some(path.clone());
                    *kept = score;
                }
                return;
            }
            let mut need = k_score - count;
            let mut room = left;
            for &sizes in small {
                if need <= 0 {
                    break;
                }
                room -= need;
                if room < 0 {
                    return;
                }
                let mut bits = sizes & !bodies;
                while bits != 0 {
                    need -= 1;
                    bits &= bits - 1;
                }
            }
            let mut choices: Option<&Vec<RescueMove>> = None;
            let mut fewest = i32::MAX;
            for &j in open {
                let occupied = if j < 32 { lo } else { hi };
                if occupied & shl1(j & 31) != 0 {
                    continue;
                }
                let mut matches = 0;
                for m in &at[j as usize] {
                    if used & m.mask == 0 && lo & m.lo == 0 && hi & m.hi == 0 {
                        matches += 1;
                        if matches >= fewest {
                            break;
                        }
                    }
                }
                if matches == 0 {
                    return;
                }
                if matches < fewest {
                    choices = Some(&at[j as usize]);
                    fewest = matches;
                }
                if fewest == 1 {
                    break;
                }
            }
            let Some(choices) = choices else { return };
            for m in choices {
                if used & m.mask != 0 || lo & m.lo != 0 || hi & m.hi != 0 {
                    continue;
                }
                path.push(m.clone());
                visit(
                    left - m.cells.len() as i32,
                    used | m.mask,
                    bodies | m.owner,
                    count + if bodies & m.owner != 0 { 0 } else { 1 },
                    score + if m.same { 1 } else { 0 },
                    lo | m.lo,
                    hi | m.hi,
                    open,
                    at,
                    small,
                    k_score,
                    placed_len,
                    path,
                    best,
                    kept,
                );
                path.pop();
                if *kept == placed_len {
                    return;
                }
            }
        }

        let mut path = Vec::new();
        visit(
            open.len() as i32,
            0,
            0,
            0,
            0,
            0,
            0,
            open,
            &at,
            &small,
            k_score,
            placed_len,
            &mut path,
            best,
            kept,
        );
        let _ = path;
    }

    let mut path = Vec::new();
    try_set(
        &base,
        &open,
        k_score,
        placed.len() as i32,
        &mut path,
        &mut best,
        &mut kept,
        grid.len(),
    );
    if cuts_left != 0 && kept < placed.len() as i32 {
        'outer: for (i, p) in ps.iter().enumerate() {
            if !p.can_cut {
                continue;
            }
            for seam in cut_options(&p.cells, p.w, p.h) {
                let mut units = base.clone();
                units[i] = Vec::new();
                for q in &seam.parts {
                    let mask = shl1(units.len() as i32);
                    units.push(placements(
                        n,
                        &grid,
                        p,
                        &q.cells,
                        q.w,
                        q.h,
                        Some(Seam {
                            axis: seam.axis,
                            k: seam.k,
                        }),
                        mask,
                    ));
                }
                try_set(
                    &units,
                    &open,
                    k_score,
                    placed.len() as i32,
                    &mut path,
                    &mut best,
                    &mut kept,
                    grid.len(),
                );
                if kept == placed.len() as i32 {
                    break 'outer;
                }
            }
        }
    }
    let Some(best_path) = best else {
        return Some(Hint::Stuck);
    };
    let wrong: Vec<&&HintPiece> = placed
        .iter()
        .copied()
        .filter(|p| !best_path.iter().any(|m| m.piece_id == p.id && m.same))
        .collect();
    if !wrong.is_empty() {
        let pick = wrong
            .iter()
            .copied()
            .find(|p| Some(p.id) == preferred_id)
            .unwrap_or(*wrong.last().unwrap());
        return Some(Hint::Remove { piece_id: pick.id });
    }
    let next = best_path
        .iter()
        .find(|m| m.seam.is_none() && !m.same && Some(m.piece_id) == preferred_id)
        .or_else(|| best_path.iter().find(|m| m.seam.is_none() && !m.same));
    if let Some(next) = next {
        return Some(Hint::Place {
            piece_id: next.piece_id,
            pos: next.pos,
        });
    }
    best_path.iter().find(|m| m.seam.is_some()).map(|cut| Hint::Cut {
        piece_id: cut.piece_id,
        seam: cut.seam.unwrap(),
    })
}

pub fn next_hint(
    n: i32,
    pieces: &[HintPiece],
    cuts_left: i32,
    preferred_id: Option<i32>,
    rescue: Option<&CoverPuzzle>,
    cuts_total: Option<i32>,
    limit: i32,
) -> Option<Hint> {
    if let Some(rescue) = rescue {
        let h = planned_rescue_hint(n, pieces, rescue, cuts_left, preferred_id);
        let total = cuts_total.unwrap_or(rescue.cuts);
        if cuts_left == total || matches!(h, Some(Hint::Place { .. }) | Some(Hint::Cut { .. })) {
            return h;
        }
        let dead: Vec<i32> = rescue.defects.iter().chain(rescue.outside.iter()).copied().collect();
        return hint_after_cut(n, pieces, &dead, rescue.k, cuts_left, preferred_id);
    }
    find_hint(n, pieces, cuts_left, preferred_id, limit)
}

pub fn verify_plan(p: &CoverPuzzle) -> Result<(), String> {
    let mut full: HashSet<i32> = p.defects.iter().chain(p.outside.iter()).copied().collect();
    if full.len() != p.defects.len() + p.outside.len() {
        return Err("overlapping defects and outside cells".into());
    }
    let mut used = 0;
    let mut split = 0;
    for b in &p.bodies {
        let mut cells = b.cells.clone();
        let pos: Option<CellPos>;
        if b.is_part {
            let s = b.src.as_ref().ok_or("part without source")?;
            let option = cut_options(&s.cells, s.w, s.h)
                .into_iter()
                .find(|o| o.axis == s.axis && o.k == s.k)
                .ok_or("missing source seam")?;
            if cell_key(&option.parts[s.idx as usize].cells) != cell_key(&cells) {
                return Err("wrong source fragment".into());
            }
            if b.can_cut {
                return Err("part should not be cuttable".into());
            }
        }
        match &b.plan {
            BodyPlan::Decoy => continue,
            BodyPlan::Parts { keep0 } => pos = Some(*keep0),
            BodyPlan::Whole { pos: p0 } => pos = Some(*p0),
            BodyPlan::Cut { seam, keep } => {
                if !b.can_cut {
                    return Err("cut plan on uncuttable body".into());
                }
                split += 1;
                let o = cut_options(&cells, b.w, b.h)
                    .into_iter()
                    .find(|x| x.k == seam.k && x.axis == seam.axis)
                    .ok_or("missing cut seam")?;
                let idx = &keep[0].0;
                pos = Some(keep[0].1);
                cells = o.parts[idx.parse::<usize>().unwrap_or(0)].cells.clone();
            }
        }
        let pos = pos.ok_or("invalid hint placement")?;
        used += 1;
        for [u, v] in &cells {
            let x = pos.x + u;
            let y = pos.y + v;
            let j = y * p.n + x;
            if x < 0 || x >= p.n || y < 0 || y >= p.n || full.contains(&j) {
                return Err("invalid hint placement".into());
            }
            full.insert(j);
        }
    }
    if used != p.k {
        return Err("used bodies !== K".into());
    }
    if split > p.cuts {
        return Err("too many cuts".into());
    }
    if full.len() != (p.n * p.n) as usize {
        return Err("plan does not cover the board".into());
    }
    Ok(())
}

struct MoveBit {
    cells: Vec<i32>,
    low: i32,
    high: i32,
}
struct PieceMoves {
    moves: Vec<MoveBit>,
    area: i32,
}
#[derive(Clone)]
struct Row {
    id: i32,
    bit: i32,
    low: i32,
    high: i32,
    area: i32,
}

pub fn count_solutions(p: &CoverPuzzle, limit: i32) -> i32 {
    let size = (p.n * p.n) as usize;
    let dead: HashSet<i32> = p.defects.iter().chain(p.outside.iter()).copied().collect();
    let open: Vec<i32> = (0..size as i32).filter(|j| !dead.contains(j)).collect();
    let mut choices: Vec<Vec<Vec<PieceMoves>>> = Vec::new();
    for b in &p.bodies {
        let mut sets: Vec<Vec<(Vec<Cell>, i32, i32)>> = vec![(vec![(b.cells.clone(), b.w, b.h)])];
        if b.can_cut {
            for cut in cut_options(&b.cells, b.w, b.h) {
                sets.push(cut.parts.into_iter().map(|pt| (pt.cells, pt.w, pt.h)).collect());
            }
        }
        let mapped: Vec<Vec<PieceMoves>> = sets
            .into_iter()
            .map(|group| {
                group
                    .into_iter()
                    .map(|(cells, w, h)| {
                        let mut moves = Vec::new();
                        let mut y = 0;
                        while y <= p.n - h {
                            let mut x = 0;
                            while x <= p.n - w {
                                let idxs: Vec<i32> =
                                    cells.iter().map(|[a, b]| (y + b) * p.n + x + a).collect();
                                if idxs.iter().any(|j| dead.contains(j)) {
                                    x += 1;
                                    continue;
                                }
                                let mut low = 0;
                                let mut high = 0;
                                for &j in &idxs {
                                    if j < 32 {
                                        low = js_or32(low, shl1(j));
                                    } else {
                                        high = js_or32(high, shl1(j - 32));
                                    }
                                }
                                moves.push(MoveBit {
                                    cells: idxs,
                                    low,
                                    high,
                                });
                                x += 1;
                            }
                            y += 1;
                        }
                        PieceMoves {
                            area: cells.len() as i32,
                            moves,
                        }
                    })
                    .collect()
            })
            .collect();
        choices.push(mapped);
    }
    let mut found = 0i32;
    let mut selection = vec![0usize; choices.len()];

    fn test(
        p: &CoverPuzzle,
        choices: &[Vec<Vec<PieceMoves>>],
        selection: &[usize],
        open: &[i32],
        size: usize,
        limit: i32,
        found: &mut i32,
    ) {
        let mut at: Vec<Vec<Row>> = vec![Vec::new(); size];
        let mut need_cut = 0i32;
        let mut slot = 0i32;
        let mut sizes: Vec<(i32, i32)> = Vec::new();
        for i in 0..choices.len() {
            let bid = shl1(i as i32);
            if selection[i] != 0 {
                need_cut = js_or32(need_cut, bid);
            }
            let mut minv = f64::INFINITY;
            for piece in &choices[i][selection[i]] {
                if piece.moves.is_empty() {
                    continue;
                }
                minv = minv.min(piece.area as f64);
                let bit = shl1(slot);
                slot += 1;
                for mv in &piece.moves {
                    let row = Row {
                        id: bid,
                        bit,
                        low: mv.low,
                        high: mv.high,
                        area: piece.area,
                    };
                    for &j in &mv.cells {
                        at[j as usize].push(Row {
                            id: row.id,
                            bit: row.bit,
                            low: row.low,
                            high: row.high,
                            area: row.area,
                        });
                    }
                }
            }
            if minv.is_finite() {
                sizes.push((minv as i32, bid));
            } else if selection[i] != 0 {
                return;
            }
        }
        if !(slot <= 31 && choices.len() <= 31 && size <= 64) {
            panic!("puzzle exceeds bitmask solver limits");
        }
        sizes.sort_by_key(|a| a.0);

        fn visit(
            left: i32,
            slots: i32,
            owners: i32,
            total: i32,
            lo: i32,
            hi: i32,
            p: &CoverPuzzle,
            open: &[i32],
            at: &[Vec<Row>],
            sizes: &[(i32, i32)],
            need_cut: i32,
            limit: i32,
            found: &mut i32,
        ) {
            if left == 0 {
                if total >= p.k && (owners & need_cut) == need_cut {
                    *found += 1;
                }
                return;
            }
            let mut room = left;
            let mut want = p.k - total;
            for s in sizes {
                if want <= 0 {
                    break;
                }
                if owners & s.1 == 0 {
                    room -= s.0;
                    want -= 1;
                }
            }
            if room < 0 || want > 0 {
                return;
            }
            let mut list: Option<&Vec<Row>> = None;
            let mut fewest = i32::MAX;
            for &j in open {
                let occupied = if j < 32 { lo } else { hi };
                if occupied & shl1(j & 31) != 0 {
                    continue;
                }
                let mut count = 0;
                for m in &at[j as usize] {
                    if m.bit & slots == 0 && m.low & lo == 0 && m.high & hi == 0 {
                        count += 1;
                        if count >= fewest {
                            break;
                        }
                    }
                }
                if count == 0 {
                    return;
                }
                if count < fewest {
                    fewest = count;
                    list = Some(&at[j as usize]);
                }
                if count == 1 {
                    break;
                }
            }
            let Some(list) = list else { return };
            for m in list {
                if m.bit & slots != 0 || m.low & lo != 0 || m.high & hi != 0 {
                    continue;
                }
                visit(
                    left - m.area,
                    slots | m.bit,
                    owners | m.id,
                    total + if owners & m.id != 0 { 0 } else { 1 },
                    lo | m.low,
                    hi | m.high,
                    p,
                    open,
                    at,
                    sizes,
                    need_cut,
                    limit,
                    found,
                );
                if *found >= limit {
                    return;
                }
            }
        }
        visit(
            open.len() as i32,
            0,
            0,
            0,
            0,
            0,
            p,
            open,
            &at,
            &sizes,
            need_cut,
            limit,
            found,
        );
    }

    fn choose(
        start: usize,
        left: i32,
        p: &CoverPuzzle,
        choices: &[Vec<Vec<PieceMoves>>],
        selection: &mut [usize],
        open: &[i32],
        size: usize,
        limit: i32,
        found: &mut i32,
    ) {
        test(p, choices, selection, open, size, limit, found);
        if left == 0 || *found >= limit {
            return;
        }
        for i in start..choices.len() {
            for j in 1..choices[i].len() {
                selection[i] = j;
                choose(i + 1, left - 1, p, choices, selection, open, size, limit, found);
                if *found >= limit {
                    return;
                }
            }
            selection[i] = 0;
        }
    }

    choose(
        0,
        p.cuts,
        p,
        &choices,
        &mut selection,
        &open,
        size,
        limit,
        &mut found,
    );
    found
}
