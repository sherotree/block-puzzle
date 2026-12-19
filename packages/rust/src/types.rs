//! Shared types for the Block Puzzle Torture core.

pub type Cell = [i32; 2];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Axis {
    V,
    H,
}

impl Axis {
    pub fn as_str(self) -> &'static str {
        match self {
            Axis::V => "v",
            Axis::H => "h",
        }
    }

    pub fn parse(s: &str) -> Axis {
        if s.starts_with('h') {
            Axis::H
        } else {
            Axis::V
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CellPos {
    pub x: i32,
    pub y: i32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Seam {
    pub axis: Axis,
    pub k: i32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NormShape {
    pub cells: Vec<Cell>,
    pub w: i32,
    pub h: i32,
    pub x0: i32,
    pub y0: i32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Shape {
    pub offs: Vec<i32>,
    pub ax: i32,
    pub ay: i32,
    pub area: i32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SeamComponent {
    pub side: i32,
    pub cells: Vec<Cell>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CutPart {
    pub cells: Vec<Cell>,
    pub w: i32,
    pub h: i32,
    pub x0: i32,
    pub y0: i32,
    pub side: i32,
    pub shape: Shape,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CutOption {
    pub axis: Axis,
    pub k: i32,
    pub parts: Vec<CutPart>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Cuttable {
    No,
    Yes,
    Part,
}

impl From<bool> for Cuttable {
    fn from(v: bool) -> Self {
        if v {
            Cuttable::Yes
        } else {
            Cuttable::No
        }
    }
}

#[derive(Clone, Debug)]
pub struct SolverUnit {
    pub kind: UnitKind,
    pub shape: Shape,
    pub cuts: Option<Vec<CutOption>>,
    pub min_part: i32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UnitKind {
    Whole,
    Part,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Placement {
    pub ui: usize,
    pub x: i32,
    pub y: i32,
    pub cut: Option<i32>,
    pub part: Option<i32>,
}

#[derive(Clone, Debug)]
pub struct SolveResult {
    pub ok: bool,
    pub sol: Option<Vec<Placement>>,
    pub aborted: bool,
    pub nodes: i32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct LevelSpec {
    pub l: i32,
    pub tier: usize,
    pub cuts: i32,
    pub src: LevelSrc,
    pub set: Option<usize>,
    pub t: Option<i32>,
    pub seed: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LevelSrc {
    Data,
    Gen,
}

#[derive(Clone, Debug)]
pub struct GeneratedPiece {
    pub cells: Vec<Cell>,
    pub w: i32,
    pub h: i32,
    pub sols: Vec<Option<CellPos>>,
}

#[derive(Clone, Debug)]
pub struct GeneratedPuzzle {
    pub n: i32,
    pub pieces: Vec<GeneratedPiece>,
}

#[derive(Clone, Debug)]
pub struct CutMod {
    pub kind: CutModKind,
    pub seam: Seam,
    pub keep: Vec<(String, Option<CellPos>)>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CutModKind {
    Extra,
    Merge,
}

#[derive(Clone, Debug)]
pub struct BasePiece {
    pub cells: Vec<Cell>,
    pub w: i32,
    pub h: i32,
    pub sol: Option<CellPos>,
    pub r#mod: Option<CutMod>,
}

#[derive(Clone, Debug)]
pub struct BasePuzzle {
    pub n: i32,
    pub pieces: Vec<BasePiece>,
}

#[derive(Clone, Debug)]
pub struct BuiltPuzzle {
    pub n: i32,
    pub pieces: Vec<BasePiece>,
    pub cuts: i32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum BodyPlan {
    Decoy,
    Whole {
        pos: CellPos,
    },
    Parts {
        keep0: CellPos,
    },
    Cut {
        seam: Seam,
        keep: Vec<(String, CellPos)>,
    },
}

#[derive(Clone, Debug)]
pub struct BodySource {
    pub cells: Vec<Cell>,
    pub w: i32,
    pub h: i32,
    pub axis: Axis,
    pub k: i32,
    pub idx: i32,
}

#[derive(Clone, Debug)]
pub struct PuzzleBody {
    pub cells: Vec<Cell>,
    pub w: i32,
    pub h: i32,
    pub is_part: bool,
    pub has_face: bool,
    pub can_cut: bool,
    pub color: i32,
    pub plan: BodyPlan,
    pub src: Option<BodySource>,
}

#[derive(Clone, Debug)]
pub struct CoverPuzzle {
    pub n: i32,
    pub outside: Vec<i32>,
    pub defects: Vec<i32>,
    pub kinds: Vec<String>,
    pub cuts: i32,
    pub k: i32,
    pub bodies: Vec<PuzzleBody>,
    pub t: Option<i32>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Hint {
    Place { piece_id: i32, pos: CellPos },
    Cut { piece_id: i32, seam: Seam },
    Remove { piece_id: i32 },
    Stuck,
    Unknown,
}

impl Hint {
    pub fn kind(&self) -> &'static str {
        match self {
            Hint::Place { .. } => "place",
            Hint::Cut { .. } => "cut",
            Hint::Remove { .. } => "remove",
            Hint::Stuck => "stuck",
            Hint::Unknown => "unknown",
        }
    }
}

#[derive(Clone, Debug)]
pub struct HintPiece {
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

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SeamIdx {
    pub axis: Axis,
    pub k: i32,
    pub idx: Option<i32>,
}

#[derive(Clone, Debug)]
pub struct PuzzleBankEntry {
    pub n: i32,
    pub sets: Vec<Vec<String>>,
    pub answers: Vec<Vec<Vec<Option<Cell>>>>,
}
