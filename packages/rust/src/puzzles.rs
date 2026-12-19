//! Hand-authored polyomino sets used by early levels.

use std::sync::OnceLock;

use crate::types::PuzzleBankEntry;

const RAW: &str = include_str!("puzzles.json");

pub fn puzzles() -> &'static [PuzzleBankEntry] {
    static CELL: OnceLock<Vec<PuzzleBankEntry>> = OnceLock::new();
    CELL.get_or_init(parse_puzzles)
}

fn parse_puzzles() -> Vec<PuzzleBankEntry> {
    let v = parse_json(RAW);
    v.as_array()
        .iter()
        .map(|entry| {
            let obj = entry.as_object();
            PuzzleBankEntry {
                n: obj["n"].as_i32(),
                sets: obj["sets"]
                    .as_array()
                    .iter()
                    .map(|row| row.as_array().iter().map(|s| s.as_str().to_string()).collect())
                    .collect(),
                answers: obj["answers"]
                    .as_array()
                    .iter()
                    .map(|layouts| {
                        layouts
                            .as_array()
                            .iter()
                            .map(|layout| {
                                layout
                                    .as_array()
                                    .iter()
                                    .map(|p| {
                                        if p.is_null() {
                                            None
                                        } else {
                                            let xy = p.as_array();
                                            Some([xy[0].as_i32(), xy[1].as_i32()])
                                        }
                                    })
                                    .collect()
                            })
                            .collect()
                    })
                    .collect(),
            }
        })
        .collect()
}

#[derive(Clone)]
enum J {
    Null,
    Num(i64),
    Str(String),
    Arr(Vec<J>),
    Obj(Vec<(String, J)>),
}

impl J {
    fn is_null(&self) -> bool {
        matches!(self, J::Null)
    }
    fn as_i32(&self) -> i32 {
        match self {
            J::Num(n) => *n as i32,
            _ => 0,
        }
    }
    fn as_str(&self) -> &str {
        match self {
            J::Str(s) => s,
            _ => "",
        }
    }
    fn as_array(&self) -> &[J] {
        match self {
            J::Arr(a) => a,
            _ => &[],
        }
    }
    fn as_object(&self) -> ObjectView<'_> {
        match self {
            J::Obj(o) => ObjectView(o),
            _ => ObjectView(&[]),
        }
    }
}

struct ObjectView<'a>(&'a [(String, J)]);

impl<'a> ObjectView<'a> {
    fn get(&self, k: &str) -> &J {
        self.0
            .iter()
            .find(|(key, _)| key == k)
            .map(|(_, v)| v)
            .unwrap_or(&J::Null)
    }
}

impl<'a> std::ops::Index<&str> for ObjectView<'a> {
    type Output = J;
    fn index(&self, index: &str) -> &Self::Output {
        self.get(index)
    }
}

fn parse_json(s: &str) -> J {
    let mut p = Parser {
        b: s.as_bytes(),
        i: 0,
    };
    p.skip();
    p.value()
}

struct Parser<'a> {
    b: &'a [u8],
    i: usize,
}

impl Parser<'_> {
    fn skip(&mut self) {
        while self.i < self.b.len() && self.b[self.i].is_ascii_whitespace() {
            self.i += 1;
        }
    }
    fn peek(&self) -> u8 {
        self.b.get(self.i).copied().unwrap_or(0)
    }
    fn bump(&mut self) -> u8 {
        let c = self.peek();
        self.i += 1;
        c
    }
    fn value(&mut self) -> J {
        self.skip();
        match self.peek() {
            b'n' => {
                self.i += 4;
                J::Null
            }
            b'"' => J::Str(self.string()),
            b'[' => J::Arr(self.array()),
            b'{' => J::Obj(self.object()),
            b'-' | b'0'..=b'9' => J::Num(self.number()),
            _ => J::Null,
        }
    }
    fn string(&mut self) -> String {
        self.bump();
        let start = self.i;
        while self.peek() != b'"' {
            self.i += 1;
        }
        let s = String::from_utf8_lossy(&self.b[start..self.i]).into_owned();
        self.bump();
        s
    }
    fn number(&mut self) -> i64 {
        let start = self.i;
        if self.peek() == b'-' {
            self.i += 1;
        }
        while self.peek().is_ascii_digit() {
            self.i += 1;
        }
        std::str::from_utf8(&self.b[start..self.i])
            .unwrap()
            .parse()
            .unwrap_or(0)
    }
    fn array(&mut self) -> Vec<J> {
        self.bump();
        let mut out = Vec::new();
        loop {
            self.skip();
            if self.peek() == b']' {
                self.bump();
                break;
            }
            out.push(self.value());
            self.skip();
            if self.peek() == b',' {
                self.bump();
            }
        }
        out
    }
    fn object(&mut self) -> Vec<(String, J)> {
        self.bump();
        let mut out = Vec::new();
        loop {
            self.skip();
            if self.peek() == b'}' {
                self.bump();
                break;
            }
            let k = self.string();
            self.skip();
            self.bump(); // :
            let v = self.value();
            out.push((k, v));
            self.skip();
            if self.peek() == b',' {
                self.bump();
            }
        }
        out
    }
}

