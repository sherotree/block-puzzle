import { shuffled } from "./rng.ts";
import type {
  Axis,
  Cell,
  CutOption,
  CutPart,
  NormShape,
  Rng,
  SeamComponent,
  Shape,
} from "./types.ts";

/** Orthogonal 4-neighborhood. */
export const DIRS4: readonly Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Canonical cell-set key (order-independent). */
export function cellKey(cs: readonly Cell[]): string {
  return cs.map((c) => c[0] + "," + c[1]).sort().join(";");
}

/** Sort cells row-major (y, then x). */
export function rowMajor(cs: readonly Cell[]): Cell[] {
  return cs.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/**
 * Translate a polyomino so its min-x/min-y sit at the origin.
 * Returns the local cells, size, and the original origin `(x0, y0)`.
 */
export function normCells(cells: readonly Cell[]): NormShape {
  const mx = Math.min(...cells.map((c) => c[0]));
  const my = Math.min(...cells.map((c) => c[1]));
  const cs: Cell[] = cells.map(([x, y]) => [x - mx, y - my]);
  return {
    cells: cs,
    w: Math.max(...cs.map((c) => c[0])) + 1,
    h: Math.max(...cs.map((c) => c[1])) + 1,
    x0: mx,
    y0: my,
  };
}

/** Rotation/reflection-invariant canonical key of a cell set. */
export function shapeKey(cells: readonly Cell[]): string {
  let best: string | null = null;
  for (let t = 0; t < 8; t++) {
    const c = cells.map(([x, y]) => {
      let a = x, b = y;
      if (t & 1) {
        const tmp = a;
        a = b;
        b = tmp;
      }
      if (t & 2) a = -a;
      if (t & 4) b = -b;
      return [a, b] as Cell;
    });
    const mx = Math.min(...c.map((p) => p[0]));
    const my = Math.min(...c.map((p) => p[1]));
    const k = JSON.stringify(
      c.map(([a, b]) => [a - mx, b - my] as Cell).sort((p, q) => p[1] - q[1] || p[0] - q[0]),
    );
    if (best === null || k < best) best = k;
  }
  return best as string;
}

/**
 * Trace the orthogonal outline of a polyomino as closed vertex loops,
 * dropping collinear midpoints.
 */
export function outlineLoops(cells: readonly Cell[]): Cell[][] {
  const keys = new Set(cells.map((p) => p.join(",")));
  const edges = new Map<string, Cell[]>();
  const edge = (x: number, y: number, a: number, b: number): void => {
    const k = x + "," + y;
    let list = edges.get(k);
    if (!list) {
      list = [];
      edges.set(k, list);
    }
    list.push([a, b]);
  };
  for (const [x, y] of cells) {
    if (!keys.has(x + "," + (y - 1))) edge(x, y, x + 1, y);
    if (!keys.has((x + 1) + "," + y)) edge(x + 1, y, x + 1, y + 1);
    if (!keys.has(x + "," + (y + 1))) edge(x + 1, y + 1, x, y + 1);
    if (!keys.has((x - 1) + "," + y)) edge(x, y + 1, x, y);
  }
  const loops: Cell[][] = [];
  while (edges.size) {
    const start = edges.keys().next().value as string;
    let key = start;
    const pts: Cell[] = [];
    do {
      pts.push(key.split(",").map(Number) as Cell);
      const es = edges.get(key) as Cell[];
      key = (es.pop() as Cell).join(",");
      if (!es.length) edges.delete(pts[pts.length - 1]!.join(","));
    } while (key !== start);
    loops.push(pts.filter((b, i) => {
      const a = pts[(i + pts.length - 1) % pts.length]!;
      const c = pts[(i + 1) % pts.length]!;
      return a[0] !== c[0] && a[1] !== c[1];
    }));
  }
  return loops;
}

/**
 * Split `cells` along a guillotine seam into 4-connected components.
 * `axis === 'v'` cuts between columns `k-1` and `k`; `'h'` between rows.
 */
export function splitBySeam(
  cells: readonly Cell[],
  axis: Axis,
  k: number,
): SeamComponent[] {
  const key = (c: Cell): string => c[0] + "," + c[1];
  const map = new Map(cells.map((c) => [key(c), c] as const));
  const sideOf = (c: Cell): number => ((axis === "v" ? c[0] : c[1]) >= k ? 1 : 0);
  const seen = new Set<string>();
  const parts: SeamComponent[] = [];
  for (const c of cells) {
    if (seen.has(key(c))) continue;
    const comp: Cell[] = [];
    const st: Cell[] = [c];
    const sd = sideOf(c);
    seen.add(key(c));
    while (st.length) {
      const [x, y] = st.pop() as Cell;
      comp.push([x, y]);
      for (const [dx, dy] of DIRS4) {
        const nk = (x + dx) + "," + (y + dy);
        if (seen.has(nk) || !map.has(nk)) continue;
        const nc = map.get(nk) as Cell;
        if (sideOf(nc) !== sd) continue;
        seen.add(nk);
        st.push(nc);
      }
    }
    parts.push({ side: sd, cells: comp });
  }
  return parts;
}

/** Pack cells for the exact-cover placer. Anchor is the first row-major cell. */
export function shapeOf(cells: readonly Cell[]): Shape {
  const cs = cells.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const ax = cs[0]![0];
  const ay = cs[0]![1];
  const offs = new Int8Array(cs.length * 2);
  cs.forEach(([x, y], i) => {
    offs[i * 2] = x;
    offs[i * 2 + 1] = y;
  });
  return { offs, ax, ay, area: cs.length };
}

/** Normalize each 4-connected fragment of a seam split. */
export function partsFor(cells: readonly Cell[], axis: Axis, k: number): CutPart[] {
  return splitBySeam(cells, axis, k).map((pc) => {
    const nc = normCells(pc.cells);
    return {
      cells: nc.cells,
      w: nc.w,
      h: nc.h,
      x0: nc.x0,
      y0: nc.y0,
      side: pc.side,
      shape: shapeOf(nc.cells),
    };
  });
}

/** Every vertical and horizontal guillotine cut of a `w×h` polyomino. */
export function cutOptions(cells: readonly Cell[], w: number, h: number): CutOption[] {
  const opts: CutOption[] = [];
  for (let k = 1; k < w; k++) opts.push({ axis: "v", k, parts: partsFor(cells, "v", k) });
  for (let k = 1; k < h; k++) opts.push({ axis: "h", k, parts: partsFor(cells, "h", k) });
  return opts;
}

/**
 * Grow a random 4-connected polyomino of `size` cells, biased toward compact shapes.
 * Falls back to a tetromino if growth cannot stay inside a 5×5 box.
 */
export function randomPoly(size: number, r: Rng): NormShape {
  for (let tries = 0; tries < 60; tries++) {
    const cells: Cell[] = [[0, 0]];
    const has = new Set(["0,0"]);
    while (cells.length < size) {
      const cand: Array<[number, number, number]> = [];
      for (const [x, y] of cells) {
        for (const [dx, dy] of DIRS4) {
          const k = (x + dx) + "," + (y + dy);
          if (has.has(k)) continue;
          let nb = 0;
          for (const [ex, ey] of DIRS4) {
            if (has.has((x + dx + ex) + "," + (y + dy + ey))) nb++;
          }
          cand.push([x + dx, y + dy, nb]);
        }
      }
      let tot = 0;
      const ws = cand.map((c) => {
        const w = c[2] === 1 ? 1 : 2.2;
        tot += w;
        return w;
      });
      let pick = r() * tot;
      let i = 0;
      while (i < ws.length - 1 && pick > ws[i]!) {
        pick -= ws[i]!;
        i++;
      }
      cells.push([cand[i]![0], cand[i]![1]]);
      has.add(cand[i]![0] + "," + cand[i]![1]);
    }
    const nc = normCells(cells);
    if (nc.w <= 5 && nc.h <= 5) return nc;
  }
  return normCells([[0, 0], [1, 0], [2, 0], [2, 1]]);
}

/**
 * Partition an `n×n` grid into `k` 4-connected regions via seeded growth.
 * Returns `null` if growth gets stuck.
 */
export function partition(n: number, k: number, r: Rng): Cell[][] | null {
  const N = n * n;
  const owner = new Int8Array(N).fill(-1);
  const size = new Array<number>(k).fill(0);
  const order = shuffled([...Array(N).keys()], r);
  const seeds: number[] = [];
  let minD = Math.max(1, Math.round(n / Math.sqrt(k)));
  while (minD >= 0) {
    seeds.length = 0;
    for (const c of order) {
      if (seeds.length === k) break;
      if (
        seeds.every((s) =>
          Math.abs(s % n - c % n) + Math.abs((s / n | 0) - (c / n | 0)) > minD
        )
      ) {
        seeds.push(c);
      }
    }
    if (seeds.length === k) break;
    minD--;
  }
  if (seeds.length < k) return null;
  seeds.forEach((c, i) => {
    owner[c] = i;
    size[i] = 1;
  });
  let rem = N - k;
  while (rem > 0) {
    const cands: Array<[number, number]> = [];
    for (let c = 0; c < N; c++) {
      if (owner[c] !== -1) continue;
      const x = c % n;
      const y = c / n | 0;
      const nb: number[] = [];
      if (x > 0) nb.push(c - 1);
      if (x < n - 1) nb.push(c + 1);
      if (y > 0) nb.push(c - n);
      if (y < n - 1) nb.push(c + n);
      for (const d of nb) if (owner[d]! >= 0) cands.push([owner[d]!, c]);
    }
    if (!cands.length) return null;
    let tot = 0;
    const ws = cands.map(([o]) => {
      const w = 1 / Math.pow(size[o]!, 1.7);
      tot += w;
      return w;
    });
    let pick = r() * tot;
    let i = 0;
    while (i < ws.length - 1 && pick > ws[i]!) {
      pick -= ws[i]!;
      i++;
    }
    const [o, c] = cands[i]!;
    owner[c] = o;
    size[o]!++;
    rem--;
  }
  const regions: Cell[][] = Array.from({ length: k }, () => []);
  for (let c = 0; c < N; c++) regions[owner[c]!]!.push([c % n, c / n | 0]);
  return regions;
}
