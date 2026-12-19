//! Headless game state: place, remove, undo, cut, discard, hint.

use std::collections::HashSet;

use crate::geometry::parts_for;
use crate::solver::next_hint;
use crate::types::*;

#[derive(Clone, Debug)]
pub struct GamePiece {
    pub id: i32,
    pub block: i32,
    pub cells: Vec<Cell>,
    pub w: i32,
    pub h: i32,
    pub pos: Option<CellPos>,
    pub can_cut: bool,
    pub is_part: bool,
    pub discarded: bool,
    pub cut: Option<SeamIdx>,
    pub plan: Option<BodyPlan>,
}

#[derive(Clone, Debug)]
struct UndoMove {
    id: i32,
    prev: Option<CellPos>,
}

#[derive(Clone, Debug)]
pub struct Game {
    pub n: i32,
    pub pieces: Vec<GamePiece>,
    pub cuts_left: i32,
    pub cuts_total: i32,
    pub discarded: i32,
    pub dead: Vec<i32>,
    pub rescue: Option<CoverPuzzle>,
    moves: Vec<UndoMove>,
    next_id: i32,
}

pub fn cell_pos_key(x: i32, y: i32) -> String {
    format!("{x},{y}")
}

impl Game {
    pub fn new(
        n: i32,
        pieces: Vec<GamePiece>,
        cuts: i32,
        dead: Vec<i32>,
        rescue: Option<CoverPuzzle>,
    ) -> Self {
        let mut next_id = 1;
        let mut out_pieces = Vec::new();
        for (i, mut p) in pieces.into_iter().enumerate() {
            if p.id == 0 {
                p.id = i as i32 + 1;
            }
            if p.id >= next_id {
                next_id = p.id + 1;
            }
            out_pieces.push(p);
        }
        Self {
            n,
            pieces: out_pieces,
            cuts_left: cuts,
            cuts_total: cuts,
            discarded: 0,
            dead,
            rescue,
            moves: Vec::new(),
            next_id,
        }
    }

    pub fn live(&self) -> Vec<&GamePiece> {
        self.pieces.iter().filter(|p| !p.discarded).collect()
    }

    pub fn piece(&self, id: i32) -> Option<&GamePiece> {
        self.pieces.iter().find(|p| p.id == id)
    }

    pub fn piece_mut(&mut self, id: i32) -> Option<&mut GamePiece> {
        self.pieces.iter_mut().find(|p| p.id == id)
    }

    pub fn occupied(&self, except_id: Option<i32>) -> HashSet<String> {
        let mut s = HashSet::new();
        for p in &self.pieces {
            if Some(p.id) == except_id || p.discarded || p.pos.is_none() {
                continue;
            }
            let pos = p.pos.unwrap();
            for [u, v] in &p.cells {
                s.insert(cell_pos_key(pos.x + u, pos.y + v));
            }
        }
        for j in &self.dead {
            s.insert(cell_pos_key(j % self.n, j / self.n));
        }
        s
    }

    pub fn fits(&self, id: i32, x: i32, y: i32) -> bool {
        let Some(p) = self.piece(id) else { return false };
        if p.discarded {
            return false;
        }
        let occ = self.occupied(Some(id));
        let n = self.n;
        p.cells.iter().all(|[u, v]| {
            let xx = x + u;
            let yy = y + v;
            xx >= 0 && yy >= 0 && xx < n && yy < n && !occ.contains(&cell_pos_key(xx, yy))
        })
    }

    pub fn place(&mut self, id: i32, x: i32, y: i32) -> bool {
        if self.piece(id).map(|p| p.discarded).unwrap_or(true) {
            return false;
        }
        if !self.fits(id, x, y) {
            return false;
        }
        let prev = self.piece(id).and_then(|p| p.pos);
        if prev.map(|p| p.x != x || p.y != y).unwrap_or(true) {
            self.moves.push(UndoMove { id, prev });
        }
        if let Some(p) = self.piece_mut(id) {
            p.pos = Some(CellPos { x, y });
        }
        true
    }

    pub fn remove(&mut self, id: i32) -> bool {
        let prev = match self.piece(id).and_then(|p| p.pos) {
            Some(pos) => pos,
            None => return false,
        };
        self.moves.push(UndoMove {
            id,
            prev: Some(prev),
        });
        if let Some(p) = self.piece_mut(id) {
            p.pos = None;
        }
        true
    }

    pub fn undo(&mut self) -> bool {
        if self.moves.is_empty() || self.discarded > 0 {
            return false;
        }
        let UndoMove { id, prev } = self.moves.last().cloned().unwrap();
        if self.piece(id).is_none() {
            return false;
        }
        if let Some(pos) = prev {
            if !self.fits(id, pos.x, pos.y) {
                return false;
            }
        }
        self.moves.pop();
        if let Some(p) = self.piece_mut(id) {
            p.pos = prev;
        }
        true
    }

    pub fn cut(&mut self, id: i32, seam: Seam) -> Option<Vec<GamePiece>> {
        let (ok, cells, block, plan) = {
            let p = self.piece(id)?;
            if p.discarded || p.pos.is_some() || !p.can_cut || self.cuts_left <= 0 {
                return None;
            }
            (true, p.cells.clone(), p.block, p.plan.clone())
        };
        let _ = ok;
        let parts = parts_for(&cells, seam.axis, seam.k);
        if parts.len() < 2 {
            return None;
        }
        let mut out = Vec::new();
        for (i, pt) in parts.into_iter().enumerate() {
            let q = GamePiece {
                id: self.next_id,
                block,
                cells: pt.cells,
                w: pt.w,
                h: pt.h,
                pos: None,
                can_cut: false,
                is_part: true,
                discarded: false,
                cut: Some(SeamIdx {
                    axis: seam.axis,
                    k: seam.k,
                    idx: Some(i as i32),
                }),
                plan: plan.clone(),
            };
            self.next_id += 1;
            out.push(q);
        }
        let gi = self.pieces.iter().position(|p| p.id == id)?;
        self.pieces[gi].discarded = true;
        self.pieces.splice(gi..=gi, out.clone());
        self.cuts_left -= 1;
        self.moves.clear();
        Some(out)
    }

    pub fn discard(&mut self, id: i32) -> bool {
        let Some(p) = self.piece_mut(id) else { return false };
        if p.discarded {
            return false;
        }
        p.pos = None;
        p.discarded = true;
        self.discarded += 1;
        self.moves.clear();
        true
    }

    pub fn filled(&self) -> i32 {
        self.pieces
            .iter()
            .map(|p| {
                if p.pos.is_some() && !p.discarded {
                    p.cells.len() as i32
                } else {
                    0
                }
            })
            .sum()
    }

    pub fn cell_count(&self) -> i32 {
        self.n * self.n - self.dead.len() as i32
    }

    pub fn is_full(&self) -> bool {
        self.filled() == self.cell_count()
    }

    pub fn rescue_score(&self) -> i32 {
        let s: HashSet<i32> = self
            .pieces
            .iter()
            .filter(|p| p.pos.is_some() && !p.discarded)
            .map(|p| p.block)
            .collect();
        s.len() as i32
    }

    pub fn hint(&self, preferred_id: Option<i32>) -> Option<Hint> {
        let pieces: Vec<HintPiece> = self
            .live()
            .into_iter()
            .map(|p| HintPiece {
                id: p.id,
                block: p.block,
                cells: p.cells.clone(),
                w: p.w,
                h: p.h,
                pos: p.pos,
                can_cut: p.can_cut,
                is_part: p.is_part,
                discarded: p.discarded,
                cut: p.cut,
                plan: p.plan.clone(),
            })
            .collect();
        next_hint(
            self.n,
            &pieces,
            self.cuts_left,
            preferred_id,
            self.rescue.as_ref(),
            Some(self.cuts_total),
            90_000,
        )
    }
}

pub fn game_from_puzzle(puz: &BuiltPuzzle) -> Game {
    let pieces = puz
        .pieces
        .iter()
        .enumerate()
        .map(|(i, q)| {
            let plan = if let Some(m) = &q.r#mod {
                let keep: Vec<(String, CellPos)> = m
                    .keep
                    .iter()
                    .filter_map(|(k, v)| v.map(|pos| (k.clone(), pos)))
                    .collect();
                Some(BodyPlan::Cut {
                    seam: m.seam,
                    keep,
                })
            } else if let Some(pos) = q.sol {
                Some(BodyPlan::Whole { pos })
            } else {
                Some(BodyPlan::Decoy)
            };
            GamePiece {
                id: i as i32 + 1,
                block: i as i32 + 1,
                cells: q.cells.clone(),
                w: q.w,
                h: q.h,
                pos: None,
                can_cut: true,
                is_part: false,
                discarded: false,
                cut: None,
                plan,
            }
        })
        .collect();
    Game::new(puz.n, pieces, puz.cuts, Vec::new(), None)
}

pub fn game_from_round(p: &CoverPuzzle) -> Game {
    let pieces = p
        .bodies
        .iter()
        .enumerate()
        .map(|(i, b)| GamePiece {
            id: i as i32 + 1,
            block: i as i32,
            cells: b.cells.clone(),
            w: b.w,
            h: b.h,
            pos: None,
            can_cut: b.can_cut,
            is_part: b.is_part,
            discarded: false,
            cut: b.src.as_ref().map(|s| SeamIdx {
                axis: s.axis,
                k: s.k,
                idx: Some(s.idx),
            }),
            plan: Some(b.plan.clone()),
        })
        .collect();
    let mut dead = p.defects.clone();
    dead.extend(&p.outside);
    Game::new(p.n, pieces, p.cuts, dead, Some(p.clone()))
}
