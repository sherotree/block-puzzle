//! Mulberry32-style seeded PRNG used by the game generator.

use crate::jsbits::{imul, usr};

#[derive(Clone, Debug)]
pub struct Rng {
    a: i32,
}

impl Rng {
    pub fn from_seed(seed: u32) -> Self {
        Self {
            a: if seed == 0 { 1 } else { seed as i32 },
        }
    }

    pub fn next_f(&mut self) -> f64 {
        self.a = self.a.wrapping_add(0x6D2B79F5);
        let mut t = imul(self.a ^ (usr(self.a, 15) as i32), 1 | self.a);
        t = t.wrapping_add(imul(t ^ (usr(t, 7) as i32), 61 | t)) ^ t;
        ((t as u32) ^ usr(t, 14)) as f64 / 4_294_967_296.0
    }
}

pub fn rng_from(seed: u32) -> Rng {
    Rng::from_seed(seed)
}

pub fn hash32(n: i64) -> u32 {
    let mut n = imul((n as i32) ^ (0x9E3779B9u32 as i32), 0x85EBCA6Bu32 as i32);
    n ^= usr(n, 13) as i32;
    n = imul(n, 0xC2B2AE35u32 as i32);
    n ^= usr(n, 16) as i32;
    n as u32
}

pub fn shuffled<T: Clone>(arr: &[T], r: &mut Rng) -> Vec<T> {
    let mut a = arr.to_vec();
    let mut i = a.len() as i32 - 1;
    while i > 0 {
        let j = (r.next_f() * (i as f64 + 1.0)).floor() as usize;
        a.swap(i as usize, j);
        i -= 1;
    }
    a
}

pub fn clamp(v: f64, a: f64, b: f64) -> f64 {
    if v < a {
        a
    } else if v > b {
        b
    } else {
        v
    }
}
