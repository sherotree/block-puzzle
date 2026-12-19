import { partsFor } from "./geometry.ts";
import { nextHint } from "./solver.ts";
import type {
  BodyPlan,
  BuiltPuzzle,
  Cell,
  CellPos,
  CoverPuzzle,
  Hint,
  HintPiece,
  Seam,
} from "./types.ts";

export type { Hint } from "./types.ts";

/** One polyomino in a headless game. */
export interface GamePiece {
  id: number;
  /** Shared by fragments of the same original body. */
  block: number;
  cells: Cell[];
  w: number;
  h: number;
  pos: CellPos | null;
  canCut: boolean;
  isPart: boolean;
  discarded: boolean;
  cut?: Seam & { idx: number };
  plan?: BodyPlan;
}

interface UndoMove {
  id: number;
  prev: CellPos | null;
}

export interface GameInit {
  n: number;
  pieces: Array<Omit<GamePiece, "id" | "discarded" | "pos"> & { id?: number; discarded?: boolean; pos?: CellPos | null }>;
  cuts?: number;
  dead?: number[];
  rescue?: CoverPuzzle;
}

/** Occupied-cell key `"x,y"`. */
export function cellPosKey(x: number, y: number): string {
  return x + "," + y;
}

/**
 * Headless board: occupancy, placement/removal, undo, irreversible cuts,
 * bin discards, and rescue-mode same-origin scoring.
 */
export class Game {
  n: number;
  pieces: GamePiece[];
  cutsLeft: number;
  cutsTotal: number;
  discarded: number;
  dead: number[];
  rescue: CoverPuzzle | null;
  private moves: UndoMove[];
  private nextId: number;

  constructor(init: GameInit) {
    this.n = init.n;
    this.dead = init.dead ? init.dead.slice() : [];
    this.rescue = init.rescue ?? null;
    this.cutsTotal = init.cuts ?? 0;
    this.cutsLeft = this.cutsTotal;
    this.discarded = 0;
    this.moves = [];
    this.nextId = 1;
    this.pieces = init.pieces.map((p, i) => {
      const id = p.id ?? i + 1;
      if (id >= this.nextId) this.nextId = id + 1;
      return {
        id,
        block: p.block,
        cells: p.cells.map((c) => [c[0], c[1]] as Cell),
        w: p.w,
        h: p.h,
        pos: p.pos ? { x: p.pos.x, y: p.pos.y } : null,
        canCut: p.canCut,
        isPart: p.isPart,
        discarded: p.discarded ?? false,
        cut: p.cut ? { axis: p.cut.axis, k: p.cut.k, idx: p.cut.idx } : undefined,
        plan: p.plan,
      };
    });
  }

  /** Live (not discarded) pieces. */
  live(): GamePiece[] {
    return this.pieces.filter((p) => !p.discarded);
  }

  piece(id: number): GamePiece | undefined {
    return this.pieces.find((p) => p.id === id);
  }

  /** Occupied keys for every placed piece except `exceptId`, plus defective cells. */
  occupied(exceptId?: number): Set<string> {
    const s = new Set<string>();
    for (const p of this.pieces) {
      if (p.id === exceptId || p.discarded || !p.pos) continue;
      for (const [u, v] of p.cells) s.add(cellPosKey(p.pos.x + u, p.pos.y + v));
    }
    for (const j of this.dead) s.add(cellPosKey(j % this.n, (j / this.n) | 0));
    return s;
  }

  /** Whether `id` fits at board origin `(x, y)`. */
  fits(id: number, x: number, y: number): boolean {
    const p = this.piece(id);
    if (!p || p.discarded) return false;
    const occ = this.occupied(id);
    const n = this.n;
    return p.cells.every(([u, v]) => {
      const xx = x + u;
      const yy = y + v;
      return xx >= 0 && yy >= 0 && xx < n && yy < n && !occ.has(cellPosKey(xx, yy));
    });
  }

  /** Place `id` at `(x, y)`. Returns false if it does not fit. */
  place(id: number, x: number, y: number): boolean {
    const p = this.piece(id);
    if (!p || p.discarded) return false;
    if (!this.fits(id, x, y)) return false;
    const prev = p.pos ? { ...p.pos } : null;
    if (!prev || prev.x !== x || prev.y !== y) this.moves.push({ id, prev });
    p.pos = { x, y };
    return true;
  }

  /** Take `id` off the board. */
  remove(id: number): boolean {
    const p = this.piece(id);
    if (!p || !p.pos) return false;
    this.moves.push({ id, prev: { ...p.pos } });
    p.pos = null;
    return true;
  }

  /** Undo the last placement or removal. Disabled after a discard. */
  undo(): boolean {
    if (!this.moves.length || this.discarded > 0) return false;
    const { id, prev } = this.moves[this.moves.length - 1]!;
    const p = this.piece(id);
    if (!p) return false;
    if (prev && !this.fits(id, prev.x, prev.y)) return false;
    this.moves.pop();
    p.pos = prev ? { ...prev } : null;
    return true;
  }

  /**
   * Irreversible one-seam cut. Replaces the body with its fragments, spends
   * one cut, and clears the undo stack. The piece must be off the board.
   */
  cut(id: number, seam: Seam): GamePiece[] | null {
    const p = this.piece(id);
    if (!p || p.discarded || p.pos || !p.canCut || this.cutsLeft <= 0) return null;
    const parts = partsFor(p.cells, seam.axis, seam.k);
    if (parts.length < 2) return null;
    const out: GamePiece[] = parts.map((pt, i) => {
      const q: GamePiece = {
        id: this.nextId++,
        block: p.block,
        cells: pt.cells,
        w: pt.w,
        h: pt.h,
        pos: null,
        canCut: false,
        isPart: true,
        discarded: false,
        cut: { axis: seam.axis, k: seam.k, idx: i },
        plan: p.plan,
      };
      return q;
    });
    const gi = this.pieces.indexOf(p);
    this.pieces.splice(gi, 1, ...out);
    this.cutsLeft--;
    this.moves.length = 0;
    p.discarded = true;
    return out;
  }

  /**
   * Throw `id` in the bin. Discards cannot be undone and freeze the undo stack
   * (matching the browser game).
   */
  discard(id: number): boolean {
    const p = this.piece(id);
    if (!p || p.discarded) return false;
    p.pos = null;
    p.discarded = true;
    this.discarded++;
    this.moves.length = 0;
    return true;
  }

  /** Filled playable cells (placed pieces only). */
  filled(): number {
    return this.pieces.reduce((a, p) => a + (p.pos && !p.discarded ? p.cells.length : 0), 0);
  }

  /** Playable cell count (board minus defects/outside). */
  cellCount(): number {
    return this.n * this.n - this.dead.length;
  }

  isFull(): boolean {
    return this.filled() === this.cellCount();
  }

  /**
   * Rescue score: number of distinct original bodies with at least one
   * fragment on the board. Two pieces of the same cut body still count as one.
   */
  rescueScore(): number {
    const s = new Set<number>();
    for (const p of this.pieces) {
      if (p.pos && !p.discarded) s.add(p.block);
    }
    return s.size;
  }

  /** Next-step hint: cut, place, or remove. */
  hint(preferredId?: number): Hint | null {
    const pieces: HintPiece[] = this.live().map((p) => ({
      id: p.id,
      block: p.block,
      cells: p.cells,
      w: p.w,
      h: p.h,
      pos: p.pos,
      canCut: p.canCut,
      isPart: p.isPart,
      discarded: p.discarded,
      cut: p.cut,
      plan: p.plan,
    }));
    return nextHint(this.n, pieces, this.cutsLeft, {
      preferredId,
      rescue: this.rescue ?? undefined,
      cutsTotal: this.cutsTotal,
    });
  }
}

/** Headless game from a generated/built classic puzzle. */
export function gameFromPuzzle(puz: BuiltPuzzle): Game {
  return new Game({
    n: puz.n,
    cuts: puz.cuts,
    pieces: puz.pieces.map((q, i) => ({
      block: i + 1,
      cells: q.cells,
      w: q.w,
      h: q.h,
      canCut: true,
      isPart: false,
      plan: q.mod
        ? { type: "cut" as const, seam: q.mod.seam, keep: Object.fromEntries(
            Object.entries(q.mod.keep).filter(([, v]) => v).map(([k, v]) => [k, v as CellPos]),
          ) }
        : q.sol
        ? { type: "whole" as const, pos: q.sol }
        : { type: "decoy" as const },
    })),
  });
}

/** Headless rescue game from a decoded compact round. */
export function gameFromRound(p: CoverPuzzle): Game {
  return new Game({
    n: p.n,
    cuts: p.cuts,
    dead: [...p.defects, ...p.outside],
    rescue: p,
    pieces: p.bodies.map((b, i) => ({
      block: i,
      cells: b.cells,
      w: b.w,
      h: b.h,
      canCut: b.canCut,
      isPart: b.isPart,
      cut: b.src ? { axis: b.src.axis, k: b.src.k, idx: b.src.idx } : undefined,
      plan: b.plan,
    })),
  });
}
