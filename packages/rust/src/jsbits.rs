//! JavaScript ToInt32 / unsigned-shift / imul helpers.

pub fn to_i32(n: i64) -> i32 {
    n as i32
}

pub fn imul(a: i32, b: i32) -> i32 {
    a.wrapping_mul(b)
}

pub fn usr(n: i32, bits: u32) -> u32 {
    (n as u32) >> (bits & 31)
}

pub fn shl1(j: i32) -> i32 {
    1i32.wrapping_shl(j as u32)
}

pub fn js_or32(a: i32, b: i32) -> i32 {
    a | b
}

pub fn js_round(x: f64) -> i32 {
    (x + 0.5).floor() as i32
}

pub fn to_base36(n: i32) -> String {
    if n < 0 {
        return format!("-{}", to_base36(n.wrapping_neg()));
    }
    if n == 0 {
        return "0".to_string();
    }
    let digits = b"0123456789abcdefghijklmnopqrstuvwxyz";
    let mut n = n as u32;
    let mut out = Vec::new();
    while n > 0 {
        out.push(digits[(n % 36) as usize]);
        n /= 36;
    }
    out.reverse();
    String::from_utf8(out).unwrap()
}

pub fn parse_i32_base36(s: &str) -> i64 {
    i64::from_str_radix(s, 36).unwrap_or(0)
}
