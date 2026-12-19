//! Polyomino geometry, seam cutting, and seeded growth.

use std::collections::{HashMap, HashSet};

use crate::jsbits::js_round;
use crate::rng::{shuffled, Rng};
use crate::types::*;

pub const DIRS4: [Cell; 4] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

pub fn cell_key(cs: &[Cell]) -> String {
    let mut parts: Vec<String> = cs.iter().map(|c| format!("{},{}", c[0], c[1])).collect();
    parts.sort();
    parts.join(";")
}

pub fn row_major(cs: &[Cell]) -> Vec<Cell> {
    let mut out = cs.to_vec();
    out.sort_by(|a, b| a[1].cmp(&b[1]).then(a[0].cmp(&b[0])));
    out
}

pub fn norm_cells(cells: &[Cell]) -> NormShape {
    let mx = cells.iter().map(|c| c[0]).min().unwrap_or(0);
    let my = cells.iter().map(|c| c[1]).min().unwrap_or(0);
    let cs: Vec<Cell> = cells.iter().map(|c| [c[0] - mx, c[1] - my]).collect();
    let w = cs.iter().map(|c| c[0]).max().unwrap_or(0) + 1;
    let h = cs.iter().map(|c| c[1]).max().unwrap_or(0) + 1;
    NormShape {
        cells: cs,
        w,
        h,
        x0: mx,
        y0: my,
    }
}

pub fn shape_key(cells: &[Cell]) -> String {
    let mut best: Option<String> = None;
    for t in 0..8 {
        let c: Vec<Cell> = cells
            .iter()
            .map(|[x, y]| {
                let mut a = *x;
                let mut b = *y;
                if t & 1 != 0 {
                    std::mem::swap(&mut a, &mut b);
                }
                if t & 2 != 0 {
                    a = -a;
                }
                if t & 4 != 0 {
                    b = -b;
                }
                [a, b]
            })
            .collect();
        let mx = c.iter().map(|p| p[0]).min().unwrap_or(0);
        let my = c.iter().map(|p| p[1]).min().unwrap_or(0);
        let mut mapped: Vec<Cell> = c.iter().map(|p| [p[0] - mx, p[1] - my]).collect();
        mapped.sort_by(|p, q| p[1].cmp(&q[1]).then(p[0].cmp(&q[0])));
        let k = json_cells(&mapped);
        if best.as_ref().map(|b| k < *b).unwrap_or(true) {
            best = Some(k);
        }
    }
    best.unwrap_or_default()
}

fn json_cells(cells: &[Cell]) -> String {
    let inner: Vec<String> = cells.iter().map(|c| format!("[{},{}]", c[0], c[1])).collect();
    format!("[{}]", inner.join(","))
}

pub fn outline_loops(cells: &[Cell]) -> Vec<Vec<Cell>> {
    let keys: HashSet<String> = cells.iter().map(|p| format!("{},{}", p[0], p[1])).collect();
    let mut order: Vec<String> = Vec::new();
    let mut edges: HashMap<String, Vec<Cell>> = HashMap::new();

    let edge = |x: i32, y: i32, a: i32, b: i32, order: &mut Vec<String>, edges: &mut HashMap<String, Vec<Cell>>| {
        let k = format!("{x},{y}");
        if !edges.contains_key(&k) {
            order.push(k.clone());
            edges.insert(k.clone(), Vec::new());
        }
        edges.get_mut(&k).unwrap().push([a, b]);
    };

    for [x, y] in cells {
        if !keys.contains(&format!("{},{}", x, y - 1)) {
            edge(*x, *y, x + 1, *y, &mut order, &mut edges);
        }
        if !keys.contains(&format!("{},{}", x + 1, y)) {
            edge(x + 1, *y, x + 1, y + 1, &mut order, &mut edges);
        }
        if !keys.contains(&format!("{},{}", x, y + 1)) {
            edge(x + 1, y + 1, *x, y + 1, &mut order, &mut edges);
        }
        if !keys.contains(&format!("{},{}", x - 1, y)) {
            edge(*x, y + 1, *x, *y, &mut order, &mut edges);
        }
    }

    let mut loops = Vec::new();
    loop {
        let start = order.iter().find(|k| edges.contains_key(*k)).cloned();
        let Some(start) = start else { break };
        let mut key = start.clone();
        let mut pts: Vec<Cell> = Vec::new();
        loop {
            let parts: Vec<i32> = key.split(',').map(|s| s.parse().unwrap_or(0)).collect();
            pts.push([parts[0], parts[1]]);
            let es = edges.get_mut(&key).unwrap();
            let nxt = es.pop().unwrap();
            key = format!("{},{}", nxt[0], nxt[1]);
            if es.is_empty() {
                let del = format!("{},{}", pts[pts.len() - 1][0], pts[pts.len() - 1][1]);
                edges.remove(&del);
            }
            if key == start {
                break;
            }
        }
        let n = pts.len();
        let filtered: Vec<Cell> = pts
            .iter()
            .enumerate()
            .filter(|(i, _)| {
                let a = pts[(i + n - 1) % n];
                let c = pts[(i + 1) % n];
                a[0] != c[0] && a[1] != c[1]
            })
            .map(|(_, b)| *b)
            .collect();
        loops.push(filtered);
    }
    loops
}

pub fn split_by_seam(cells: &[Cell], axis: Axis, k: i32) -> Vec<SeamComponent> {
    let map: HashMap<String, Cell> = cells.iter().map(|c| (format!("{},{}", c[0], c[1]), *c)).collect();
    let side_of = |c: Cell| -> i32 {
        if (if axis == Axis::V { c[0] } else { c[1] }) >= k {
            1
        } else {
            0
        }
    };
    let mut seen: HashSet<String> = HashSet::new();
    let mut parts = Vec::new();
    for c in cells {
        let ck = format!("{},{}", c[0], c[1]);
        if seen.contains(&ck) {
            continue;
        }
        let mut comp = Vec::new();
        let mut st = vec![*c];
        let sd = side_of(*c);
        seen.insert(ck);
        while let Some([x, y]) = st.pop() {
            comp.push([x, y]);
            for [dx, dy] in DIRS4 {
                let nk = format!("{},{}", x + dx, y + dy);
                if seen.contains(&nk) || !map.contains_key(&nk) {
                    continue;
                }
                let nc = map[&nk];
                if side_of(nc) != sd {
                    continue;
                }
                seen.insert(nk);
                st.push(nc);
            }
        }
        parts.push(SeamComponent { side: sd, cells: comp });
    }
    parts
}

pub fn shape_of(cells: &[Cell]) -> Shape {
    let mut cs = cells.to_vec();
    cs.sort_by(|a, b| a[1].cmp(&b[1]).then(a[0].cmp(&b[0])));
    let ax = cs[0][0];
    let ay = cs[0][1];
    let mut offs = Vec::with_capacity(cs.len() * 2);
    for [x, y] in &cs {
        offs.push(*x);
        offs.push(*y);
    }
    Shape {
        offs,
        ax,
        ay,
        area: cs.len() as i32,
    }
}

pub fn parts_for(cells: &[Cell], axis: Axis, k: i32) -> Vec<CutPart> {
    split_by_seam(cells, axis, k)
        .into_iter()
        .map(|pc| {
            let nc = norm_cells(&pc.cells);
            CutPart {
                cells: nc.cells.clone(),
                w: nc.w,
                h: nc.h,
                x0: nc.x0,
                y0: nc.y0,
                side: pc.side,
                shape: shape_of(&nc.cells),
            }
        })
        .collect()
}

pub fn cut_options(cells: &[Cell], w: i32, h: i32) -> Vec<CutOption> {
    let mut opts = Vec::new();
    for k in 1..w {
        opts.push(CutOption {
            axis: Axis::V,
            k,
            parts: parts_for(cells, Axis::V, k),
        });
    }
    for k in 1..h {
        opts.push(CutOption {
            axis: Axis::H,
            k,
            parts: parts_for(cells, Axis::H, k),
        });
    }
    opts
}

pub fn random_poly(size: i32, r: &mut Rng) -> NormShape {
    for _ in 0..60 {
        let mut cells: Vec<Cell> = vec![[0, 0]];
        let mut has: HashSet<String> = HashSet::from(["0,0".to_string()]);
        while (cells.len() as i32) < size {
            let mut cand: Vec<[i32; 3]> = Vec::new();
            for [x, y] in &cells {
                for [dx, dy] in DIRS4 {
                    let k = format!("{},{}", x + dx, y + dy);
                    if has.contains(&k) {
                        continue;
                    }
                    let mut nb = 0;
                    for [ex, ey] in DIRS4 {
                        if has.contains(&format!("{},{}", x + dx + ex, y + dy + ey)) {
                            nb += 1;
                        }
                    }
                    cand.push([x + dx, y + dy, nb]);
                }
            }
            let mut tot = 0.0;
            let mut ws = Vec::new();
            for c in &cand {
                let w = if c[2] == 1 { 1.0 } else { 2.2 };
                tot += w;
                ws.push(w);
            }
            let mut pick = r.next_f() * tot;
            let mut i = 0;
            while i + 1 < ws.len() && pick > ws[i] {
                pick -= ws[i];
                i += 1;
            }
            cells.push([cand[i][0], cand[i][1]]);
            has.insert(format!("{},{}", cand[i][0], cand[i][1]));
        }
        let nc = norm_cells(&cells);
        if nc.w <= 5 && nc.h <= 5 {
            return nc;
        }
    }
    norm_cells(&[[0, 0], [1, 0], [2, 0], [2, 1]])
}

pub fn partition(n: i32, k: i32, r: &mut Rng) -> Option<Vec<Vec<Cell>>> {
    let n_usz = n as usize;
    let k_usz = k as usize;
    let n_cells = n_usz * n_usz;
    let mut owner = vec![-1i32; n_cells];
    let mut size = vec![0i32; k_usz];
    let order = shuffled(&(0..n_cells as i32).collect::<Vec<_>>(), r);
    let mut min_d = 1.max(js_round(n as f64 / (k as f64).sqrt()));
    let mut seeds: Vec<i32> = Vec::new();
    while min_d >= 0 {
        seeds.clear();
        for c in &order {
            if seeds.len() == k_usz {
                break;
            }
            if seeds.iter().all(|s| {
                (s.rem_euclid(n) - c.rem_euclid(n)).abs() + ((s / n) - (c / n)).abs() > min_d
            }) {
                seeds.push(*c);
            }
        }
        if seeds.len() == k_usz {
            break;
        }
        min_d -= 1;
    }
    if seeds.len() < k_usz {
        return None;
    }
    for (i, c) in seeds.iter().enumerate() {
        owner[*c as usize] = i as i32;
        size[i] = 1;
    }
    let mut rem = n_cells as i32 - k;
    while rem > 0 {
        let mut cands: Vec<[i32; 2]> = Vec::new();
        for c in 0..n_cells as i32 {
            if owner[c as usize] != -1 {
                continue;
            }
            let x = c % n;
            let y = c / n;
            let mut nb = Vec::new();
            if x > 0 {
                nb.push(c - 1);
            }
            if x < n - 1 {
                nb.push(c + 1);
            }
            if y > 0 {
                nb.push(c - n);
            }
            if y < n - 1 {
                nb.push(c + n);
            }
            for d in nb {
                if owner[d as usize] >= 0 {
                    cands.push([owner[d as usize], c]);
                }
            }
        }
        if cands.is_empty() {
            return None;
        }
        let mut tot = 0.0;
        let mut ws = Vec::new();
        for [o, _] in &cands {
            let w = 1.0 / (size[*o as usize] as f64).powf(1.7);
            tot += w;
            ws.push(w);
        }
        let mut pick = r.next_f() * tot;
        let mut i = 0;
        while i + 1 < ws.len() && pick > ws[i] {
            pick -= ws[i];
            i += 1;
        }
        let [o, c] = cands[i];
        owner[c as usize] = o;
        size[o as usize] += 1;
        rem -= 1;
    }
    let mut regions = vec![Vec::new(); k_usz];
    for c in 0..n_cells as i32 {
        regions[owner[c as usize] as usize].push([c % n, c / n]);
    }
    Some(regions)
}
