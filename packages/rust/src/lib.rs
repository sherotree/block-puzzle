//! Block Puzzle Torture — zero-dependency Rust core.
//!
//! Live Demo: https://www.blockpuzzletorture.store/

pub mod codec;
pub mod generator;
pub mod geometry;
pub mod jsbits;
pub mod puzzles;
pub mod rng;
pub mod solver;
pub mod state;
pub mod types;

pub use codec::{
    bin_round_lines, decode_round, encode_round, encode_shape, extract_bin_rounds_raw, rescue_puzzle,
    shape_from, sym_round, sym_shape, sym_xy, B62, BIN_OPENING, PALETTE_SIZE,
};
pub use generator::{
    build_puzzle, cuts_for, data_puzzle, decode_form, generate_puzzle, level_spec, merge_pair, protrude,
    puzzle_for_level, set_order, tier_of, with_cuts, MAX_EXTENT, POST_W, RAMP, TIERS,
};
pub use geometry::{
    cell_key, cut_options, norm_cells, outline_loops, parts_for, partition, random_poly, row_major,
    shape_key, shape_of, split_by_seam, DIRS4,
};
pub use rng::{clamp, hash32, rng_from, shuffled, Rng};
pub use solver::{
    count_solutions, find_hint, hint_after_cut, next_hint, planned_rescue_hint, regions_ok, rescue_answer,
    solve_tiling, solver_unit, verify_plan,
};
pub use state::{cell_pos_key, game_from_puzzle, game_from_round, Game, GamePiece};
pub use types::*;
