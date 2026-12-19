import { cellKey, cutOptions, partsFor, shapeOf } from "./geometry.ts";
import type {
  Cell,
  CellPos,
  CoverPuzzle,
  Cuttable,
  Hint,
  HintPiece,
  Placement,
  RescueAnswer,
  Seam,
  Shape,
  SolveResult,
  SolverUnit,
} from "./types.ts";

export type {
  Hint,
  HintPiece,
  Placement,
  SolveResult,
  SolverUnit,
} from "./types.ts";

/** Build an exact-cover unit. `true` allows one-seam cuts; `'part'` is an already-cut fragment. */
export function solverUnit(
  cells: readonly Cell[],
  w: number,
  h: number,
  cuttable: Cuttable,
): SolverUnit {
  const u: SolverUnit = {
    kind: cuttable === "part" ? "part" : "whole",
    shape: shapeOf(cells),
    cuts: null,
    minPart: 99,
  };
  if (cuttable === true) {
    u.cuts = cutOptions(cells, w, h);
    for (const c of u.cuts) for (const p of c.parts) u.minPart = Math.min(u.minPart, p.shape.area);
  }
  return u;
}

/**
 * Flood-fill remaining empty cells of an `n×n` occupancy grid.
 * Returns false if any 4-connected empty region is smaller than `minArea`.
 */
export function regionsOK(n: number, grid: Uint8Array, minArea: number): boolean {
  if (minArea <= 1) return true;
  const N = n * n;
  const seen = new Uint8Array(N);
  const stack = new Int16Array(N);
  for (let s = 0; s < N; s++) {
    if (grid[s] || seen[s]) continue;
    let top = 0;
    let cnt = 0;
    stack[top++] = s;
    seen[s] = 1;
    while (top) {
      const c = stack[--top]!;
      cnt++;
      const x = c % n;
      const y = (c / n) | 0;
      if (x > 0 && !grid[c - 1] && !seen[c - 1]) {
        seen[c - 1] = 1;
        stack[top++] = c - 1;
      }
      if (x < n - 1 && !grid[c + 1] && !seen[c + 1]) {
        seen[c + 1] = 1;
        stack[top++] = c + 1;
      }
      if (y > 0 && !grid[c - n] && !seen[c - n]) {
        seen[c - n] = 1;
        stack[top++] = c - n;
      }
      if (y < n - 1 && !grid[c + n] && !seen[c + n]) {
        seen[c + n] = 1;
        stack[top++] = c + n;
      }
    }
    if (cnt < minArea) return false;
  }
  return true;
}

/**
 * Non-rotatable exact cover with optional one-seam guillotine cuts.
 * `occ` marks occupied/defective cells (1 = blocked). Search stops after `limit` nodes.
 */
export function solveTiling(
  n: number,
  occ: Uint8Array | null,
  unitsIn: readonly SolverUnit[],
  cutsLeft: number,
  limit = 300000,
): SolveResult {
  const N = n * n;
  const grid = new Uint8Array(N);
  if (occ) grid.set(occ);
  const order = unitsIn.map((_, i) => i).sort((a, b) => unitsIn[b]!.shape.area - unitsIn[a]!.shape.area);
  const units = order.map((i) => unitsIn[i]!);
  const U = units.length;
  const used = new Uint8Array(U);
  const cutSel = new Int16Array(U).fill(-1);
  const pused = units.map((u) =>
    u.cuts ? new Uint8Array(Math.max(1, ...u.cuts.map((c) => c.parts.length))) : null
  );
  const sol: Placement[] = [];
  let nodes = 0;
  let aborted = false;
  const fits = (sh: Shape, ox: number, oy: number): boolean => {
    const o = sh.offs;
    for (let j = 0; j < o.length; j += 2) {
      const x = ox + o[j]!;
      const y = oy + o[j + 1]!;
      if (x < 0 || y < 0 || x >= n || y >= n || grid[y * n + x]) return false;
    }
    return true;
  };
  const put = (sh: Shape, ox: number, oy: number, v: number): void => {
    const o = sh.offs;
    for (let j = 0; j < o.length; j += 2) grid[(oy + o[j + 1]!) * n + ox + o[j]!] = v;
  };
  function minArea(cl: number): number {
    let m = 99;
    for (let i = 0; i < U; i++) {
      const u = units[i]!;
      if (u.kind === "part") {
        if (!used[i] && u.shape.area < m) m = u.shape.area;
        continue;
      }
      if (cutSel[i]! >= 0) {
        const ps = u.cuts![cutSel[i]!]!.parts;
        for (let j = 0; j < ps.length; j++) {
          if (!pused[i]![j] && ps[j]!.shape.area < m) m = ps[j]!.shape.area;
        }
        continue;
      }
      if (used[i]) continue;
      if (u.shape.area < m) m = u.shape.area;
      if (cl > 0 && u.cuts && u.minPart < m) m = u.minPart;
    }
    return m;
  }
  function rec(i0: number, cl: number): boolean {
    if (++nodes > limit) {
      aborted = true;
      return false;
    }
    let i = i0;
    while (i < N && grid[i]) i++;
    if (i >= N) return true;
    if (!regionsOK(n, grid, minArea(cl))) return false;
    const tx = i % n;
    const ty = (i / n) | 0;
    for (let ui = 0; ui < U; ui++) {
      const u = units[ui]!;
      if (u.kind === "part") {
        if (used[ui]) continue;
        const sh = u.shape;
        const ox = tx - sh.ax;
        const oy = ty - sh.ay;
        if (!fits(sh, ox, oy)) continue;
        used[ui] = 1;
        put(sh, ox, oy, 1);
        sol.push({ ui, x: ox, y: oy });
        if (rec(i + 1, cl)) return true;
        sol.pop();
        put(sh, ox, oy, 0);
        used[ui] = 0;
        if (aborted) return false;
        continue;
      }
      if (cutSel[ui]! >= 0) {
        const ps = u.cuts![cutSel[ui]!]!.parts;
        for (let j = 0; j < ps.length; j++) {
          if (pused[ui]![j]) continue;
          const sh = ps[j]!.shape;
          const ox = tx - sh.ax;
          const oy = ty - sh.ay;
          if (!fits(sh, ox, oy)) continue;
          pused[ui]![j] = 1;
          put(sh, ox, oy, 1);
          sol.push({ ui, cut: cutSel[ui]!, part: j, x: ox, y: oy });
          if (rec(i + 1, cl)) return true;
          sol.pop();
          put(sh, ox, oy, 0);
          pused[ui]![j] = 0;
          if (aborted) return false;
        }
        continue;
      }
      if (used[ui]) continue;
      {
        const sh = u.shape;
        const ox = tx - sh.ax;
        const oy = ty - sh.ay;
        if (fits(sh, ox, oy)) {
          used[ui] = 1;
          put(sh, ox, oy, 1);
          sol.push({ ui, x: ox, y: oy });
          if (rec(i + 1, cl)) return true;
          sol.pop();
          put(sh, ox, oy, 0);
          used[ui] = 0;
          if (aborted) return false;
        }
      }
      if (cl > 0 && u.cuts) {
        for (let c = 0; c < u.cuts.length; c++) {
          const ps = u.cuts[c]!.parts;
          for (let j = 0; j < ps.length; j++) {
            const sh = ps[j]!.shape;
            const ox = tx - sh.ax;
            const oy = ty - sh.ay;
            if (!fits(sh, ox, oy)) continue;
            cutSel[ui] = c;
            pused[ui]!.fill(0);
            pused[ui]![j] = 1;
            put(sh, ox, oy, 1);
            sol.push({ ui, cut: c, part: j, x: ox, y: oy });
            if (rec(i + 1, cl - 1)) return true;
            sol.pop();
            put(sh, ox, oy, 0);
            pused[ui]![j] = 0;
            cutSel[ui] = -1;
            if (aborted) return false;
          }
        }
      }
    }
    return false;
  }
  const ok = rec(0, cutsLeft);
  return { ok, sol: ok ? sol.map((e) => ({ ...e, ui: order[e.ui]! })) : null, aborted, nodes };
}

function samePlace(a: CellPos | null | undefined, b: CellPos | null | undefined): boolean {
  return !!a && !!b && a.x === b.x && a.y === b.y;
}

function targetOf(p: HintPiece): { pos?: CellPos | null; needCut?: Seam; bad?: boolean } {
  const plan = p.plan;
  if (!plan) return { bad: true };
  if (!p.isPart) {
    if (plan.type === "whole") return { pos: plan.pos };
    if (plan.type === "decoy") return { pos: null };
    if (plan.type === "cut") return { needCut: plan.seam };
    if (plan.type === "parts") return { pos: plan.keep["0"] };
    return { bad: true };
  }
  if (plan.type !== "cut" || !p.cut || plan.seam.axis !== p.cut.axis || plan.seam.k !== p.cut.k) {
    return plan.type === "decoy" ? { pos: null } : { bad: true };
  }
  return { pos: plan.keep[String(p.cut.idx ?? "")] || null };
}

function livePieces(pieces: readonly HintPiece[]): HintPiece[] {
  return pieces.filter((p) => !p.discarded);
}

function planHint(
  n: number,
  pieces: readonly HintPiece[],
  cutsLeft: number,
  preferredId?: number,
): Hint | null {
  const ps = livePieces(pieces);
  const tg = new Map(ps.map((p) => [p, targetOf(p)]));
  if ([...tg.values()].some((t) => t.bad)) return null;
  const needCuts = ps.filter((p) => tg.get(p)!.needCut);
  if (needCuts.length > cutsLeft) return null;
  const wrong = ps.filter((p) => p.pos && !samePlace(p.pos, tg.get(p)!.pos ?? null));
  if (wrong.length) {
    const pick = wrong.find((p) => p.id === preferredId) ?? wrong[wrong.length - 1]!;
    return { kind: "remove", pieceId: pick.id };
  }
  const order = ps.slice().sort((a, b) => Number(b.id === preferredId) - Number(a.id === preferredId));
  for (const p of order) {
    const t = tg.get(p)!;
    if (!p.pos && t.pos && fitsPiece(ps, p, t.pos.x, t.pos.y, n)) {
      return { kind: "place", pieceId: p.id, pos: t.pos };
    }
  }
  if (needCuts.length) {
    const p = needCuts.find((q) => q.id === preferredId) ?? needCuts[0]!;
    return { kind: "cut", pieceId: p.id, seam: tg.get(p)!.needCut! };
  }
  return null;
}

function occupancy(n: number, pieces: readonly HintPiece[], extraDead: readonly number[]): Uint8Array {
  const occ = new Uint8Array(n * n);
  for (const j of extraDead) occ[j] = 1;
  for (const p of pieces) {
    if (!p.pos || p.discarded) continue;
    for (const [u, v] of p.cells) occ[(p.pos.y + v) * n + p.pos.x + u] = 1;
  }
  return occ;
}

function fitsPiece(
  pieces: readonly HintPiece[],
  p: HintPiece,
  x: number,
  y: number,
  n: number,
  extraDead: readonly number[] = [],
): boolean {
  const dead = new Set<string>();
  for (const q of pieces) {
    if (q === p || q.discarded || !q.pos) continue;
    for (const [u, v] of q.cells) dead.add((q.pos.x + u) + "," + (q.pos.y + v));
  }
  for (const j of extraDead) dead.add((j % n) + "," + ((j / n) | 0));
  return p.cells.every(([u, v]) => {
    const xx = x + u;
    const yy = y + v;
    if (xx < 0 || yy < 0 || xx >= n || yy >= n) return false;
    return !dead.has(xx + "," + yy);
  });
}

/**
 * Classic next-step hint: cheaper exact-cover search first, authored plan as fallback.
 * Prefers a whole-block placement, then a cut, then a removal.
 */
export function findHint(
  n: number,
  pieces: readonly HintPiece[],
  cutsLeft: number,
  preferredId?: number,
  limit = 90000,
): Hint | null {
  const ps = livePieces(pieces);
  const plan = planHint(n, ps, cutsLeft, preferredId);
  const plannedCuts = ps.filter((p) => targetOf(p).needCut).length;
  const maxCuts = plan && plan.kind !== "remove" ? plannedCuts - 1 : cutsLeft;
  if (maxCuts < 0) return plan;
  const free = ps.filter((p) => !p.pos);
  const occ = occupancy(n, ps, []);
  const units = free.map((p) => solverUnit(p.cells, p.w, p.h, p.canCut ? true : "part"));
  for (let c = 0; c <= maxCuts; c++) {
    const r = solveTiling(n, occ, units, c, limit);
    if (r.ok && r.sol) {
      const whole = r.sol.filter((e) => e.cut === undefined);
      const e = whole.find((s) => free[s.ui]!.id === preferredId) || whole[0];
      if (e) return { kind: "place", pieceId: free[e.ui]!.id, pos: { x: e.x, y: e.y } };
      const cutE = r.sol.find((s) => s.cut !== undefined);
      if (cutE) {
        const u = units[cutE.ui]!.cuts![cutE.cut!]!;
        return { kind: "cut", pieceId: free[cutE.ui]!.id, seam: { axis: u.axis, k: u.k } };
      }
      return null;
    }
  }
  if (plan) return plan;
  const allU = ps.map((p) => solverUnit(p.cells, p.w, p.h, p.canCut ? true : "part"));
  for (let c = 0; c <= cutsLeft; c++) {
    const r = solveTiling(n, null, allU, c, limit);
    if (r.ok && r.sol) {
      const ok = new Set(
        r.sol
          .filter((e) =>
            e.cut === undefined && ps[e.ui]!.pos && ps[e.ui]!.pos!.x === e.x && ps[e.ui]!.pos!.y === e.y
          )
          .map((e) => ps[e.ui]!),
      );
      const w = ps.find((p) => p.pos && !ok.has(p));
      if (w) return { kind: "remove", pieceId: w.id };
    }
    if (c === cutsLeft && (r.aborted || r.ok)) return { kind: "unknown" };
  }
  return { kind: "stuck" };
}

/** Authored-route ownership map: which body each mould cell belongs to. */
export function rescueAnswer(p: CoverPuzzle): RescueAnswer {
  const n = p.n;
  const own = new Int16Array(n * n).fill(-1);
  const need = new Map<number, { key: string; pos: CellPos; seam: Seam }>();
  p.bodies.forEach((b, i) => {
    const pl = b.plan;
    const put = (cells: readonly Cell[], pos: CellPos): void => {
      for (const [u, v] of cells) own[(pos.y + v) * n + pos.x + u] = i;
    };
    if (pl.type === "whole") put(b.cells, pl.pos);
    else if (pl.type === "parts") put(b.cells, pl.keep["0"]!);
    else if (pl.type === "cut") {
      const pts = partsFor(b.cells, pl.seam.axis, pl.seam.k);
      for (const j of Object.keys(pl.keep)) {
        put(pts[+j]!.cells, pl.keep[j]!);
        need.set(i, { key: cellKey(pts[+j]!.cells), pos: pl.keep[j]!, seam: pl.seam });
      }
    }
  });
  return { own, need };
}

function bodyIndex(p: HintPiece, bodies: CoverPuzzle["bodies"]): number {
  if (p.block >= 0 && p.block < bodies.length) return p.block;
  return -1;
}

/** Rescue-mode hint that follows the authored route while it still applies. */
export function plannedRescueHint(
  n: number,
  pieces: readonly HintPiece[],
  puzzle: CoverPuzzle,
  cutsLeft: number,
  preferredId?: number,
): Hint | null {
  const A = rescueAnswer(puzzle);
  const ps = livePieces(pieces);
  const cutBlocks = new Map<number, HintPiece[]>();
  for (const p of ps) {
    if (p.isPart && p.cut) {
      const bi = bodyIndex(p, puzzle.bodies);
      if (bi >= 0 && !puzzle.bodies[bi]!.isPart) {
        let list = cutBlocks.get(bi);
        if (!list) {
          list = [];
          cutBlocks.set(bi, list);
        }
        list.push(p);
      }
    }
  }
  let needed = 0;
  for (const [bi, q] of cutBlocks) {
    const nd = A.need.get(bi);
    if (!nd || !q.some((p) => cellKey(p.cells) === nd.key)) return { kind: "stuck" };
  }
  for (const bi of A.need.keys()) if (!cutBlocks.has(bi)) needed++;
  if (needed > cutsLeft) return { kind: "stuck" };
  const wrong = ps.filter((p) =>
    p.pos &&
    p.cells.some(([u, v]) => A.own[(p.pos!.y + v) * n + p.pos!.x + u] !== bodyIndex(p, puzzle.bodies))
  );
  if (wrong.length) {
    const pick = wrong.find((p) => p.id === preferredId) ?? wrong[wrong.length - 1]!;
    return { kind: "remove", pieceId: pick.id };
  }
  const placed = new Set(ps.filter((p) => p.pos).map((p) => bodyIndex(p, puzzle.bodies)));
  const places: Array<[HintPiece, CellPos]> = [];
  for (const q of ps) {
    if (q.pos) continue;
    const bi = bodyIndex(q, puzzle.bodies);
    const pl = bi < 0 ? null : puzzle.bodies[bi]!.plan;
    if (!pl) continue;
    let pos: CellPos | null = null;
    if (pl.type === "whole" && !q.isPart) pos = pl.pos;
    else if (pl.type === "parts") pos = pl.keep["0"]!;
    else if (
      pl.type === "cut" && q.isPart && !placed.has(bi) && A.need.get(bi) &&
      cellKey(q.cells) === A.need.get(bi)!.key
    ) {
      pos = A.need.get(bi)!.pos;
    }
    if (pos && fitsPiece(ps, q, pos.x, pos.y, n, [...puzzle.defects, ...puzzle.outside])) {
      places.push([q, pos]);
    }
  }
  const pick = places.find(([q]) => q.id === preferredId) ||
    places.find(([q]) => !q.isPart) ||
    places[0];
  if (pick) return { kind: "place", pieceId: pick[0].id, pos: pick[1] };
  for (const [bi, nd] of A.need) {
    if (!cutBlocks.has(bi)) {
      const q = ps.find((p) => bodyIndex(p, puzzle.bodies) === bi && !p.isPart && p.canCut);
      if (q) return { kind: "cut", pieceId: q.id, seam: nd.seam };
    }
  }
  return null;
}

interface RescueMove {
  pieceId: number;
  mask: number;
  owner: number;
  seam: Seam | null;
  cells: number[];
  lo: number;
  hi: number;
  pos: CellPos;
  same: boolean;
}

/**
 * Re-solve after a cut for a maximum layout. Fragments occupy distinct slots
 * but share their original block's bit in the score.
 */
export function hintAfterCut(
  n: number,
  pieces: readonly HintPiece[],
  dead: readonly number[],
  K: number,
  cutsLeft: number,
  preferredId?: number,
): Hint | null {
  const ps = livePieces(pieces);
  const grid = new Uint8Array(n * n);
  for (const j of dead) grid[j] = 1;
  const placed = ps.filter((p) => p.pos);
  const path: RescueMove[] = [];
  let best: RescueMove[] | null = null;
  let kept = -1;

  function placements(p: HintPiece, shape: { cells: readonly Cell[]; w: number; h: number }, seam: Seam | null, mask: number): RescueMove[] {
    const owner = 1 << p.block;
    const moves: RescueMove[] = [];
    for (let y = 0; y <= n - shape.h; y++) {
      for (let x = 0; x <= n - shape.w; x++) {
        const cells = shape.cells.map(([u, v]) => (y + v) * n + x + u);
        if (cells.some((j) => grid[j])) continue;
        let lo = 0, hi = 0;
        for (const j of cells) {
          if (j < 32) lo |= 1 << j;
          else hi |= 1 << (j - 32);
        }
        moves.push({
          pieceId: p.id,
          mask,
          owner,
          seam,
          cells,
          lo,
          hi,
          pos: { x, y },
          same: !seam && p.pos?.x === x && p.pos?.y === y,
        });
      }
    }
    return moves;
  }

  const base = ps.map((p, i) => placements(p, p, null, 1 << i));
  const open = Array.from(grid.keys()).filter((j) => !grid[j]);

  function trySet(units: RescueMove[][]): void {
    const at: RescueMove[][] = Array.from(grid, () => []);
    const small = [0, 0, 0, 0, 0];
    for (const moves of units) {
      if (!moves.length) continue;
      const m0 = moves[0]!;
      for (let i = m0.cells.length - 1; i < small.length; i++) small[i]! |= m0.owner;
      for (const m of moves) for (const j of m.cells) at[j]!.push(m);
    }
    for (const list of at) list.sort((a, b) => +b.same - +a.same);
    function visit(left: number, used: number, bodies: number, count: number, score: number, lo: number, hi: number): void {
      if (!left) {
        if (count >= K && score > kept) {
          best = path.slice();
          kept = score;
        }
        return;
      }
      let need = K - count;
      let room = left;
      for (const sizes of small) {
        if (need <= 0) break;
        room -= need;
        if (room < 0) return;
        for (let bits = sizes & ~bodies; bits; bits &= bits - 1) need--;
      }
      let choices: RescueMove[] | null = null;
      let fewest = Infinity;
      for (const j of open) {
        if ((j < 32 ? lo : hi) & (1 << (j & 31))) continue;
        let matches = 0;
        for (const m of at[j]!) {
          if (!(used & m.mask) && !(lo & m.lo) && !(hi & m.hi) && ++matches >= fewest) break;
        }
        if (!matches) return;
        if (matches < fewest) {
          choices = at[j]!;
          fewest = matches;
        }
        if (fewest === 1) break;
      }
      if (!choices) return;
      for (const m of choices) {
        if ((used & m.mask) || (lo & m.lo) || (hi & m.hi)) continue;
        path.push(m);
        visit(
          left - m.cells.length,
          used | m.mask,
          bodies | m.owner,
          count + ((bodies & m.owner) ? 0 : 1),
          score + (m.same ? 1 : 0),
          lo | m.lo,
          hi | m.hi,
        );
        path.pop();
        if (kept === placed.length) return;
      }
    }
    visit(open.length, 0, 0, 0, 0, 0, 0);
  }

  trySet(base);
  if (cutsLeft && kept < placed.length) {
    outer: for (const [i, p] of ps.entries()) {
      if (!p.canCut) continue;
      for (const seam of cutOptions(p.cells, p.w, p.h)) {
        const units = base.slice();
        units[i] = [];
        for (const q of seam.parts) units.push(placements(p, q, seam, 1 << units.length));
        trySet(units);
        if (kept === placed.length) break outer;
      }
    }
  }
  if (!best) return { kind: "stuck" };
  const bestPath: RescueMove[] = best;
  const wrong = placed.filter((p) => !bestPath.some((m) => m.pieceId === p.id && m.same));
  if (wrong.length) {
    const pick = wrong.find((p) => p.id === preferredId) ?? wrong[wrong.length - 1]!;
    return { kind: "remove", pieceId: pick.id };
  }
  const next = bestPath.find((m) => !m.seam && !m.same && m.pieceId === preferredId) ||
    bestPath.find((m) => !m.seam && !m.same);
  if (next) return { kind: "place", pieceId: next.pieceId, pos: next.pos };
  const cut = bestPath.find((m) => m.seam);
  return cut ? { kind: "cut", pieceId: cut.pieceId, seam: { axis: cut.seam!.axis, k: cut.seam!.k } } : null;
}

/** Dispatch classic vs rescue hint. */
export function nextHint(
  n: number,
  pieces: readonly HintPiece[],
  cutsLeft: number,
  options: {
    preferredId?: number;
    rescue?: CoverPuzzle;
    cutsTotal?: number;
    limit?: number;
  } = {},
): Hint | null {
  if (options.rescue) {
    const h = plannedRescueHint(n, pieces, options.rescue, cutsLeft, options.preferredId);
    const total = options.cutsTotal ?? options.rescue.cuts;
    if (cutsLeft === total || h?.kind === "place" || h?.kind === "cut") return h;
    return hintAfterCut(
      n,
      pieces,
      [...options.rescue.defects, ...options.rescue.outside],
      options.rescue.K,
      cutsLeft,
      options.preferredId,
    );
  }
  return findHint(n, pieces, cutsLeft, options.preferredId, options.limit);
}

/**
 * Verify that an authored cover-puzzle plan tiles the board, respects the cut
 * budget, and that every pre-cut fragment matches its source seam.
 */
export function verifyPlan(p: CoverPuzzle): void {
  const full = new Set([...p.defects, ...p.outside]);
  if (full.size !== p.defects.length + p.outside.length) {
    throw new Error("overlapping defects and outside cells");
  }
  let used = 0;
  let split = 0;
  for (const b of p.bodies) {
    const plan = b.plan;
    let cells = b.cells;
    let pos: CellPos | undefined;
    if (b.isPart) {
      const s = b.src;
      if (!s) throw new Error("part without source");
      const option = cutOptions(s.cells, s.w, s.h).find((o) => o.axis === s.axis && o.k === s.k);
      if (!option) throw new Error("missing source seam");
      if (cellKey(option.parts[s.idx]!.cells) !== cellKey(cells)) throw new Error("wrong source fragment");
      if (b.canCut) throw new Error("part should not be cuttable");
    }
    if (plan.type === "decoy") continue;
    if (plan.type === "parts") pos = plan.keep["0"];
    else if (plan.type === "whole") pos = plan.pos;
    else if (plan.type === "cut") {
      if (!b.canCut) throw new Error("cut plan on uncuttable body");
      split++;
      const o = cutOptions(cells, b.w, b.h).find((x) => x.k === plan.seam.k && x.axis === plan.seam.axis);
      if (!o) throw new Error("missing cut seam");
      const idx = Object.keys(plan.keep)[0]!;
      pos = plan.keep[idx];
      cells = o.parts[+idx]!.cells;
    }
    if (!pos) throw new Error("invalid hint placement");
    used++;
    for (const [u, v] of cells) {
      const x = pos.x + u;
      const y = pos.y + v;
      const j = y * p.n + x;
      if (x < 0 || x >= p.n || y < 0 || y >= p.n || full.has(j)) {
        throw new Error("invalid hint placement");
      }
      full.add(j);
    }
  }
  if (used !== p.K) throw new Error("used bodies !== K");
  if (split > p.cuts) throw new Error("too many cuts");
  if (full.size !== p.n * p.n) throw new Error("plan does not cover the board");
}

/**
 * Count completed boards (never placement order). Each chosen seam must
 * contribute at least one fragment; two fragments of one body still score one.
 * Stops at `limit` (default 2). A higher score also counts as a solution.
 */
export function countSolutions(p: CoverPuzzle, limit = 2): number {
  const size = p.n * p.n;
  const dead = new Set([...p.defects, ...p.outside]);
  const open = Array.from({ length: size }, (_, j) => j).filter((j) => !dead.has(j));
  const area = (shape: { cells: readonly Cell[] }): number => shape.cells.length;
  const choices = p.bodies.map((b) => {
    const sets: Array<Array<{ cells: Cell[]; w: number; h: number }>> = [[b]];
    if (b.canCut) for (const cut of cutOptions(b.cells, b.w, b.h)) sets.push(cut.parts);
    return sets.map((group) =>
      group.map((shape) => {
        const moves: Array<{ cells: number[]; low: number; high: number }> = [];
        for (let y = 0; y <= p.n - shape.h; y++) {
          for (let x = 0; x <= p.n - shape.w; x++) {
            const cells = shape.cells.map(([a, b]) => (y + b) * p.n + x + a);
            if (cells.some((j) => dead.has(j))) continue;
            let low = 0, high = 0;
            for (const j of cells) {
              if (j < 32) low |= 1 << j;
              else high |= 1 << (j - 32);
            }
            moves.push({ cells, low, high });
          }
        }
        return { moves, area: area(shape) };
      })
    );
  });
  let found = 0;
  const selection = Array(choices.length).fill(0);
  function test(): void {
    const at: Array<Array<{ id: number; bit: number; low: number; high: number; area: number }>> =
      Array.from({ length: size }, () => []);
    let needCut = 0;
    let slot = 0;
    const sizes: Array<{ min: number; id: number }> = [];
    for (let i = 0; i < choices.length; i++) {
      const id = 1 << i;
      if (selection[i]) needCut |= id;
      let min = Infinity;
      for (const piece of choices[i]![selection[i]!]!) {
        if (!piece.moves.length) continue;
        min = Math.min(min, piece.area);
        const bit = 1 << slot++;
        for (const move of piece.moves) {
          const row = { id, bit, low: move.low, high: move.high, area: piece.area };
          for (const j of move.cells) at[j]!.push(row);
        }
      }
      if (isFinite(min)) sizes.push({ min, id });
      else if (selection[i]) return;
    }
    if (!(slot <= 31 && choices.length <= 31 && size <= 64)) {
      throw new Error("puzzle exceeds bitmask solver limits");
    }
    sizes.sort((a, b) => a.min - b.min);
    function visit(left: number, slots: number, owners: number, total: number, lo: number, hi: number): void {
      if (!left) {
        if (total >= p.K && (owners & needCut) === needCut) found++;
        return;
      }
      let room = left;
      let want = p.K - total;
      for (const s of sizes) {
        if (want <= 0) break;
        if (!(owners & s.id)) {
          room -= s.min;
          want--;
        }
      }
      if (room < 0 || want > 0) return;
      let list: typeof at[number] | undefined;
      let fewest = Infinity;
      for (const j of open) {
        if ((j < 32 ? lo : hi) & (1 << (j & 31))) continue;
        let count = 0;
        for (const m of at[j]!) {
          if (!(m.bit & slots || m.low & lo || m.high & hi) && ++count >= fewest) break;
        }
        if (!count) return;
        if (count < fewest) {
          fewest = count;
          list = at[j];
        }
        if (count === 1) break;
      }
      if (!list) return;
      for (const m of list) {
        if (m.bit & slots || m.low & lo || m.high & hi) continue;
        visit(left - m.area, slots | m.bit, owners | m.id, total + ((owners & m.id) ? 0 : 1), lo | m.low, hi | m.high);
        if (found >= limit) return;
      }
    }
    visit(open.length, 0, 0, 0, 0, 0);
  }
  function choose(start: number, left: number): void {
    test();
    if (!left || found >= limit) return;
    for (let i = start; i < choices.length; i++) {
      for (let j = 1; j < choices[i]!.length; j++) {
        selection[i] = j;
        choose(i + 1, left - 1);
        if (found >= limit) return;
      }
      selection[i] = 0;
    }
  }
  choose(0, p.cuts);
  return found;
}
