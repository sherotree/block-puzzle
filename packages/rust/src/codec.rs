//! Compact bin-rescue codec matching `BIN_ROUNDS_RAW` in the browser game.

use crate::geometry::{cell_key, cut_options, norm_cells, parts_for, row_major};
use crate::jsbits::{parse_i32_base36, shl1, to_base36};
use crate::types::*;

pub const B62: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
pub const PALETTE_SIZE: i32 = 12;
pub const BIN_OPENING: [i32; 8] = [1, 8, 2, 3, 4, 5, 6, 7];

fn kind_name(k: char) -> String {
    match k {
        'h' => "hole".into(),
        'n' => "nail".into(),
        's' => "sog".into(),
        _ => k.to_string(),
    }
}
fn kind_code(k: &str) -> String {
    match k {
        "hole" => "h".into(),
        "nail" => "n".into(),
        "sog" => "s".into(),
        _ => k.chars().next().unwrap_or('h').to_string(),
    }
}

pub fn bin_round_lines(raw: &str) -> Vec<String> {
    raw.trim().split('\n').map(|s| s.to_string()).collect()
}

pub fn shape_from(code: &str) -> (Vec<Cell>, i32, i32) {
    let w = code.as_bytes()[0] as char as i32 - '0' as i32;
    let h = code.as_bytes()[1] as char as i32 - '0' as i32;
    let m = parse_i32_base36(&code[2..]);
    let mut cells = Vec::new();
    for y in 0..h {
        for x in 0..w {
            if m as i32 & shl1(y * w + x) != 0 {
                cells.push([x, y]);
            }
        }
    }
    (cells, w, h)
}

pub fn encode_shape(cells: &[Cell], w: i32, h: i32) -> String {
    let mut m = 0i32;
    for [x, y] in cells {
        m |= shl1(y * w + x);
    }
    format!("{w}{h}{}", to_base36(m))
}

fn cells_of(s: &str) -> Vec<i32> {
    s.chars()
        .map(|ch| B62.iter().position(|&b| b == ch as u8).unwrap_or(0) as i32)
        .collect()
}

fn cells_to(indices: &[i32]) -> String {
    indices
        .iter()
        .map(|&i| B62[i as usize] as char)
        .collect()
}

fn encode_plan(plan: &BodyPlan) -> String {
    match plan {
        BodyPlan::Decoy => "d".into(),
        BodyPlan::Whole { pos } => format!("w{}{}", pos.x, pos.y),
        BodyPlan::Parts { keep0 } => format!("p{}{}", keep0.x, keep0.y),
        BodyPlan::Cut { seam, keep } => {
            let (idx, pos) = &keep[0];
            format!("c{}{}{}{}{}", seam.axis.as_str(), seam.k, idx, pos.x, pos.y)
        }
    }
}

fn flags_of(b: &PuzzleBody) -> i32 {
    (if b.is_part { 1 } else { 0 }) | (if b.has_face { 2 } else { 0 }) | (if b.can_cut { 4 } else { 0 })
}

pub fn decode_round(line: &str) -> CoverPuzzle {
    let mut parts = line.split('|');
    let head = parts.next().unwrap();
    let hd: Vec<&str> = head.split('.').collect();
    let n: i32 = hd[0].parse().unwrap_or(0);
    let mut bodies = Vec::new();
    for s in parts {
        let f: Vec<&str> = s.split('.').collect();
        let (cells, w, h) = shape_from(f[0]);
        let flags: i32 = f[1].parse().unwrap_or(0);
        let color = B62.iter().position(|&b| b == f[2].as_bytes()[0]).unwrap_or(0) as i32;
        let pc = f[3];
        let pc_bytes = pc.as_bytes();
        let plan = match pc_bytes[0] {
            b'd' => BodyPlan::Decoy,
            b'w' => BodyPlan::Whole {
                pos: CellPos {
                    x: (pc_bytes[1] as char).to_digit(10).unwrap_or(0) as i32,
                    y: (pc_bytes[2] as char).to_digit(10).unwrap_or(0) as i32,
                },
            },
            b'p' => BodyPlan::Parts {
                keep0: CellPos {
                    x: (pc_bytes[1] as char).to_digit(10).unwrap_or(0) as i32,
                    y: (pc_bytes[2] as char).to_digit(10).unwrap_or(0) as i32,
                },
            },
            _ => BodyPlan::Cut {
                seam: Seam {
                    axis: Axis::parse(&(pc_bytes[1] as char).to_string()),
                    k: (pc_bytes[2] as char).to_digit(10).unwrap_or(0) as i32,
                },
                keep: vec![(
                    (pc_bytes[3] as char).to_digit(10).unwrap_or(0).to_string(),
                    CellPos {
                        x: (pc_bytes[4] as char).to_digit(10).unwrap_or(0) as i32,
                        y: (pc_bytes[5] as char).to_digit(10).unwrap_or(0) as i32,
                    },
                )],
            },
        };
        let mut b = PuzzleBody {
            cells,
            w,
            h,
            is_part: flags & 1 != 0,
            has_face: flags & 2 != 0,
            can_cut: flags & 4 != 0,
            color,
            plan,
            src: None,
        };
        if b.is_part {
            let (sc, sw, sh) = shape_from(f[4]);
            let sm = f[5].as_bytes();
            b.src = Some(BodySource {
                cells: sc,
                w: sw,
                h: sh,
                axis: Axis::parse(&(sm[0] as char).to_string()),
                k: (sm[1] as char).to_digit(10).unwrap_or(0) as i32,
                idx: (sm[2] as char).to_digit(10).unwrap_or(0) as i32,
            });
        }
        bodies.push(b);
    }
    CoverPuzzle {
        n,
        outside: cells_of(hd[1]),
        defects: cells_of(hd[2]),
        kinds: hd[3].chars().map(kind_name).collect(),
        cuts: hd[4].parse().unwrap_or(0),
        k: hd[5].parse().unwrap_or(0),
        bodies,
        t: None,
    }
}

pub fn encode_round(p: &CoverPuzzle) -> String {
    let kinds: String = p.kinds.iter().map(|k| kind_code(k)).collect();
    let head = format!(
        "{}.{}.{}.{}.{}.{}",
        p.n,
        cells_to(&p.outside),
        cells_to(&p.defects),
        kinds,
        p.cuts,
        p.k
    );
    let bodies: Vec<String> = p
        .bodies
        .iter()
        .map(|b| {
            let mut bits = vec![
                encode_shape(&b.cells, b.w, b.h),
                flags_of(b).to_string(),
                (B62.get(b.color as usize).copied().unwrap_or(b'0') as char).to_string(),
                encode_plan(&b.plan),
            ];
            if b.is_part {
                if let Some(src) = &b.src {
                    bits.push(encode_shape(&src.cells, src.w, src.h));
                    bits.push(format!("{}{}{}", src.axis.as_str(), src.k, src.idx));
                }
            }
            bits.join(".")
        })
        .collect();
    let mut out = vec![head];
    out.extend(bodies);
    out.join("|")
}

pub fn sym_xy(mut x: i32, mut y: i32, n: i32, s: i32) -> Cell {
    if s & 4 != 0 {
        std::mem::swap(&mut x, &mut y);
    }
    if s & 1 != 0 {
        x = n - 1 - x;
    }
    if s & 2 != 0 {
        y = n - 1 - y;
    }
    [x, y]
}

pub fn sym_shape(cells: &[Cell], s: i32) -> (Vec<Cell>, i32, i32) {
    let mapped: Vec<Cell> = cells.iter().map(|[x, y]| sym_xy(*x, *y, 16, s)).collect();
    let nc = norm_cells(&mapped);
    (row_major(&nc.cells), nc.w, nc.h)
}

pub fn sym_round(p: &CoverPuzzle, s: i32, shift: i32, palette_size: i32) -> CoverPuzzle {
    let n = p.n;
    let cell = |c: i32| {
        let [x, y] = sym_xy(c % n, c / n, n, s);
        y * n + x
    };
    let abs_cells = |cells: &[Cell], pos: CellPos| -> Vec<Cell> {
        cells.iter().map(|[u, v]| sym_xy(pos.x + u, pos.y + v, n, s)).collect()
    };
    let mut bodies = Vec::new();
    let mut failed = false;
    for b in &p.bodies {
        let (cells, w, h) = sym_shape(&b.cells, s);
        let mut o = PuzzleBody {
            cells,
            w,
            h,
            is_part: b.is_part,
            has_face: b.has_face,
            can_cut: b.can_cut,
            color: (b.color + shift).rem_euclid(palette_size),
            plan: BodyPlan::Decoy,
            src: None,
        };
        match &b.plan {
            BodyPlan::Decoy => o.plan = BodyPlan::Decoy,
            BodyPlan::Whole { pos } | BodyPlan::Parts { keep0: pos } => {
                let nc = norm_cells(&abs_cells(&b.cells, *pos));
                let pos = CellPos { x: nc.x0, y: nc.y0 };
                o.plan = if matches!(b.plan, BodyPlan::Whole { .. }) {
                    BodyPlan::Whole { pos }
                } else {
                    BodyPlan::Parts { keep0: pos }
                };
            }
            BodyPlan::Cut { seam, keep } => {
                let j0: usize = keep[0].0.parse().unwrap_or(0);
                let pts = parts_for(&b.cells, seam.axis, seam.k);
                let nc = norm_cells(&abs_cells(&pts[j0].cells, keep[0].1));
                let want = cell_key(&nc.cells);
                let mut found = false;
                for c in cut_options(&o.cells, o.w, o.h) {
                    if let Some(j) = c.parts.iter().position(|pt| cell_key(&pt.cells) == want) {
                        o.plan = BodyPlan::Cut {
                            seam: Seam { axis: c.axis, k: c.k },
                            keep: vec![(j.to_string(), CellPos { x: nc.x0, y: nc.y0 })],
                        };
                        found = true;
                        break;
                    }
                }
                if !found {
                    failed = true;
                }
            }
        }
        if b.is_part {
            if let Some(src) = &b.src {
                let (sc, sw, sh) = sym_shape(&src.cells, s);
                let want = cell_key(&o.cells);
                let mut found = false;
                for c in cut_options(&sc, sw, sh) {
                    if let Some(j) = c.parts.iter().position(|pt| cell_key(&pt.cells) == want) {
                        o.src = Some(BodySource {
                            cells: sc,
                            w: sw,
                            h: sh,
                            axis: c.axis,
                            k: c.k,
                            idx: j as i32,
                        });
                        found = true;
                        break;
                    }
                }
                if !found {
                    failed = true;
                }
            }
        }
        bodies.push(o);
    }
    if failed || bodies.iter().any(|b| b.is_part && b.src.is_none()) {
        return p.clone();
    }
    let mut outside: Vec<i32> = p.outside.iter().map(|&c| cell(c)).collect();
    outside.sort();
    CoverPuzzle {
        n,
        outside,
        defects: p.defects.iter().map(|&c| cell(c)).collect(),
        kinds: p.kinds.clone(),
        cuts: p.cuts,
        k: p.k,
        bodies,
        t: p.t,
    }
}

pub fn rescue_puzzle(lines: &[String], t: i32, second_tile_n: Option<i32>, palette_size: Option<i32>) -> CoverPuzzle {
    let n_lines = lines.len() as i32;
    let palette_size = palette_size.unwrap_or(PALETTE_SIZE);
    if t <= n_lines {
        let source = if second_tile_n == Some(6) {
            t
        } else if (t as usize) - 1 < BIN_OPENING.len() {
            BIN_OPENING[(t - 1) as usize]
        } else {
            t
        };
        let mut p = decode_round(&lines[(1.max(source) - 1) as usize]);
        p.t = Some(t);
        return p;
    }
    let i = t - 1 - n_lines;
    let loop_n = n_lines - 4;
    let base = 5 + (i % loop_n);
    let cycle = i / loop_n;
    let mut p = sym_round(
        &decode_round(&lines[(base - 1) as usize]),
        1 + (cycle % 7),
        7 * (cycle + 1),
        palette_size,
    );
    p.t = Some(t);
    p
}

pub fn extract_bin_rounds_raw(bin_js_source: &str) -> Result<String, String> {
    let start = bin_js_source
        .find("const BIN_ROUNDS_RAW = `")
        .ok_or_else(|| "BIN_ROUNDS_RAW not found".to_string())?;
    let rest = &bin_js_source[start + "const BIN_ROUNDS_RAW = `".len()..];
    let end = rest.find("`;").ok_or_else(|| "BIN_ROUNDS_RAW not found".to_string())?;
    Ok(rest[..end].to_string())
}
