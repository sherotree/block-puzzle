'use strict';

function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, e) { if ("object" != typeof t && "function" != typeof t || !t) return t; for (var i, o, r = _toPrimitive.call, n = "undefined" != typeof Symbol && null != (i = t[Symbol.toPrimitive]), f = n ? 1 : 2; f--;) if ((n || "function" == typeof (i = "string" === e == !f ? t.valueOf : t.toString)) && ("object" != typeof (o = n ? r.call(i, t, e || "default") : r.call(i, t)) && "function" != typeof o || !o)) return o; throw new TypeError(n ? "@@toPrimitive must return a primitive value." : "Cannot convert object to primitive value"); }
(async function () {
  if (window.__bpStoreReady) await window.__bpStoreReady;

  /* =========================================================
     Block Puzzle Torture — game script
     ========================================================= */

  let friendlyMode = false;
  try {
    friendlyMode = __bpStore.getItem('bp.playMode') === 'friendly';
  } catch (e) {}
  function saveKey(key) {
    return friendlyMode ? key.replace(/^bp\./, 'bp.friendly.') : key;
  }
  if (friendlyMode) {
    document.body.classList.add('friendly');
    const swap = {
      'hint.dragToBin': 'hint.dragToTrain',
      'hint.discard': 'hint.boardTrain',
      'bin.enter': 'train.enter',
      'bin.down': 'train.down',
      'bin.name': 'train.name',
      'binLevel': 'trainLevel'
    };
    for (const [from, to] of Object.entries(swap)) if (GAME_TEXT[to]) GAME_TEXT[from] = GAME_TEXT[to];
  }

  /* ---------- 0. helpers ---------- */
  const $ = s => document.querySelector(s);
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => (t = clamp(t), t * t * (3 - 2 * t));
  const smoother = t => (t = clamp(t), t * t * t * (t * (t * 6 - 15) + 10));
  const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
  const easeIn = t => {
    t = clamp(t);
    return t * t;
  };
  const easeOutBack = (t, s = 1.8) => {
    t = clamp(t) - 1;
    return 1 + t * t * ((s + 1) * t + s);
  };
  const TAU = Math.PI * 2;
  function rngFrom(seed) {
    let a = seed >>> 0 || 1;
    return () => {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash32(n) {
    n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
    n ^= n >>> 13;
    n = Math.imul(n, 0xc2b2ae35);
    n ^= n >>> 16;
    return n >>> 0;
  }
  function shuffled(arr, r) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const rand = (a, b) => a + Math.random() * (b - a);
  const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  /* ---------- 1. puzzle data ---------- */
  const PUZZLES = window.__PUZZLES__;
  const TIERS = [{
    n: 4,
    k: 3,
    left: 2
  }, {
    n: 4,
    k: 4,
    left: 2
  }, {
    n: 5,
    k: 4,
    left: 2
  }, {
    n: 5,
    k: 5,
    left: 3
  }, {
    n: 6,
    k: 6,
    left: 3
  }, {
    n: 7,
    k: 7,
    left: 4
  }];
  const RAMP = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5];
  const POST_W = [0.05, 0.07, 0.16, 0.2, 0.24, 0.28];
  const SET_ORDER = TIERS.map((_, t) => shuffled([0, 1, 2, 3, 4, 5, 6, 7], rngFrom(hash32(t * 101 + 7))));
  const MAX_EXTENT = 5;
  function decode(form, t) {
    const cells = [];
    form.split('/').forEach((r, y) => [...r].forEach((c, x) => {
      if (c === '1') cells.push([(t & 1 ? y : x) * (t & 2 ? -1 : 1), (t & 1 ? x : y) * (t & 4 ? -1 : 1)]);
    }));
    const mx = Math.min(...cells.map(p => p[0])),
      my = Math.min(...cells.map(p => p[1]));
    return cells.map(([x, y]) => [x - mx, y - my]);
  }
  function outlineLoops(cells) {
    const keys = new Set(cells.map(p => p.join(','))),
      edges = new Map();
    const edge = (x, y, a, b) => {
      const k = x + ',' + y;
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push([a, b]);
    };
    for (const [x, y] of cells) {
      if (!keys.has(x + ',' + (y - 1))) edge(x, y, x + 1, y);
      if (!keys.has(x + 1 + ',' + y)) edge(x + 1, y, x + 1, y + 1);
      if (!keys.has(x + ',' + (y + 1))) edge(x + 1, y + 1, x, y + 1);
      if (!keys.has(x - 1 + ',' + y)) edge(x, y + 1, x, y);
    }
    const loops = [];
    while (edges.size) {
      const start = edges.keys().next().value;
      let key = start;
      const pts = [];
      do {
        pts.push(key.split(',').map(Number));
        const es = edges.get(key);
        key = es.pop().join(',');
        if (!es.length) edges.delete(pts[pts.length - 1].join(','));
      } while (key !== start);
      loops.push(pts.filter((b, i) => {
        const a = pts[(i + pts.length - 1) % pts.length],
          c = pts[(i + 1) % pts.length];
        return a[0] !== c[0] && a[1] !== c[1];
      }));
    }
    return loops;
  }
  function tierOf(L) {
    if (L <= RAMP.length) return RAMP[L - 1];
    const r = rngFrom(hash32(L * 7919 + 13))();
    let acc = 0;
    for (let i = 0; i < POST_W.length; i++) {
      acc += POST_W[i];
      if (r < acc) return i;
    }
    return 5;
  }
  function cutsFor(L, tier) {
    if (L <= 1) return 0;
    return tier >= 4 ? 2 : 1;
  }
  function levelSpec(L) {
    const tier = tierOf(L);
    let idx = 0;
    if (L <= RAMP.length) idx = RAMP.slice(0, L - 1).filter(x => x === tier).length;else {
      idx = 3;
      for (let l = RAMP.length + 1; l < L; l++) if (tierOf(l) === tier) idx++;
    }
    const seed = hash32(L * 977 + 3),
      cuts = cutsFor(L, tier);
    if (idx < 8) return {
      L,
      tier,
      cuts,
      src: 'data',
      set: SET_ORDER[tier][idx],
      t: rngFrom(seed)() * 8 | 0,
      seed
    };
    return {
      L,
      tier,
      cuts,
      src: 'gen',
      seed
    };
  }
  function normCells(cells) {
    const mx = Math.min(...cells.map(c => c[0])),
      my = Math.min(...cells.map(c => c[1]));
    const cs = cells.map(([x, y]) => [x - mx, y - my]);
    return {
      cells: cs,
      w: Math.max(...cs.map(c => c[0])) + 1,
      h: Math.max(...cs.map(c => c[1])) + 1,
      x0: mx,
      y0: my
    };
  }
  function partition(n, k, r) {
    const N = n * n,
      owner = new Int8Array(N).fill(-1),
      size = new Array(k).fill(0);
    const order = shuffled([...Array(N).keys()], r);
    const seeds = [];
    let minD = Math.max(1, Math.round(n / Math.sqrt(k)));
    while (minD >= 0) {
      seeds.length = 0;
      for (const c of order) {
        if (seeds.length === k) break;
        if (seeds.every(s => Math.abs(s % n - c % n) + Math.abs((s / n | 0) - (c / n | 0)) > minD)) seeds.push(c);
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
      const cands = [];
      for (let c = 0; c < N; c++) {
        if (owner[c] !== -1) continue;
        const x = c % n,
          y = c / n | 0;
        const nb = [];
        if (x > 0) nb.push(c - 1);
        if (x < n - 1) nb.push(c + 1);
        if (y > 0) nb.push(c - n);
        if (y < n - 1) nb.push(c + n);
        for (const d of nb) if (owner[d] >= 0) cands.push([owner[d], c]);
      }
      if (!cands.length) return null;
      let tot = 0;
      const ws = cands.map(([o]) => {
        const w = 1 / Math.pow(size[o], 1.7);
        tot += w;
        return w;
      });
      let pick = r() * tot,
        i = 0;
      while (i < ws.length - 1 && pick > ws[i]) {
        pick -= ws[i];
        i++;
      }
      const [o, c] = cands[i];
      owner[c] = o;
      size[o]++;
      rem--;
    }
    const regions = Array.from({
      length: k
    }, () => []);
    for (let c = 0; c < N; c++) regions[owner[c]].push([c % n, c / n | 0]);
    return regions;
  }
  function randomPoly(size, r) {
    for (let tries = 0; tries < 60; tries++) {
      const cells = [[0, 0]],
        has = new Set(['0,0']);
      while (cells.length < size) {
        const cand = [];
        for (const [x, y] of cells) for (const [dx, dy] of DIRS4) {
          const k = x + dx + ',' + (y + dy);
          if (has.has(k)) continue;
          let nb = 0;
          for (const [ex, ey] of DIRS4) if (has.has(x + dx + ex + ',' + (y + dy + ey))) nb++;
          cand.push([x + dx, y + dy, nb]);
        }
        let tot = 0;
        const ws = cand.map(c => {
          const w = c[2] === 1 ? 1 : 2.2;
          tot += w;
          return w;
        });
        let pick = r() * tot,
          i = 0;
        while (i < ws.length - 1 && pick > ws[i]) {
          pick -= ws[i];
          i++;
        }
        cells.push([cand[i][0], cand[i][1]]);
        has.add(cand[i][0] + ',' + cand[i][1]);
      }
      const nc = normCells(cells);
      if (nc.w <= 5 && nc.h <= 5) return nc;
    }
    return normCells([[0, 0], [1, 0], [2, 0], [2, 1]]);
  }
  function shapeKey(cells) {
    // rotation/reflection invariant key
    let best = null;
    for (let t = 0; t < 8; t++) {
      let c = cells.map(([x, y]) => {
        let a = x,
          b = y;
        if (t & 1) [a, b] = [b, a];
        if (t & 2) a = -a;
        if (t & 4) b = -b;
        return [a, b];
      });
      const mx = Math.min(...c.map(p => p[0])),
        my = Math.min(...c.map(p => p[1]));
      const k = JSON.stringify(c.map(([a, b]) => [a - mx, b - my]).sort((p, q) => p[1] - q[1] || p[0] - q[0]));
      if (best === null || k < best) best = k;
    }
    return best;
  }
  function generatePuzzle(spec) {
    const {
      n,
      k,
      left
    } = TIERS[spec.tier];
    const r = rngFrom(spec.seed);
    const maxSize = Math.min(9, Math.ceil(n * n / k * 1.55)),
      minSize = 3;
    for (let attempt = 0; attempt < 600; attempt++) {
      const regions = partition(n, k, r);
      if (!regions) continue;
      const shapes = regions.map(normCells);
      if (shapes.some(s => s.cells.length < minSize || s.cells.length > maxSize || s.w > 5 || s.h > 5)) continue;
      const keys = shapes.map(s => shapeKey(s.cells));
      if (new Set(keys).size < shapes.length - 1) continue;
      const decoys = [];
      for (let i = 0; i < left; i++) {
        const base = shapes[r() * shapes.length | 0].cells.length;
        const size = clamp(base + (r() < 0.5 ? 0 : r() < 0.5 ? -1 : 1), minSize, maxSize);
        decoys.push(randomPoly(size, r));
      }
      const pieces = shapes.map(s => ({
        cells: s.cells,
        w: s.w,
        h: s.h,
        sols: [{
          x: s.x0,
          y: s.y0
        }]
      })).concat(decoys.map(d => ({
        cells: d.cells,
        w: d.w,
        h: d.h,
        sols: [null]
      })));
      return {
        n,
        pieces
      };
    }
    return dataPuzzle({
      tier: spec.tier,
      set: spec.seed % 8,
      t: spec.seed % 8
    });
  }
  function dataPuzzle(spec) {
    const st = PUZZLES[spec.tier],
      set = st.sets[spec.set],
      t = spec.t;
    const pieces = set.map((form, fi) => {
      const cells = decode(form, t),
        w = Math.max(...cells.map(c => c[0])) + 1,
        h = Math.max(...cells.map(c => c[1])) + 1;
      const sols = st.answers[spec.set].map(layout => {
        const p = layout[fi];
        if (!p) return null;
        const [x, y] = t & 1 ? [p[1], p[0]] : p;
        return {
          x: t & 2 ? st.n - x - w : x,
          y: t & 4 ? st.n - y - h : y
        };
      });
      return {
        cells,
        w,
        h,
        sols
      };
    });
    return {
      n: st.n,
      pieces
    };
  }

  /* ---------- 1b. cutting: seams, parts ---------- */
  // A cut is one straight seam across the whole block: 'v' = between columns k-1|k, 'h' = between rows k-1|k.
  function splitBySeam(cells, axis, k) {
    const key = c => c[0] + ',' + c[1];
    const map = new Map(cells.map(c => [key(c), c]));
    const sideOf = c => (axis === 'v' ? c[0] : c[1]) >= k ? 1 : 0;
    const seen = new Set(),
      parts = [];
    for (const c of cells) {
      if (seen.has(key(c))) continue;
      const comp = [],
        st = [c],
        sd = sideOf(c);
      seen.add(key(c));
      while (st.length) {
        const [x, y] = st.pop();
        comp.push([x, y]);
        for (const [dx, dy] of DIRS4) {
          const nk = x + dx + ',' + (y + dy);
          if (seen.has(nk) || !map.has(nk)) continue;
          const nc = map.get(nk);
          if (sideOf(nc) !== sd) continue;
          seen.add(nk);
          st.push(nc);
        }
      }
      parts.push({
        side: sd,
        cells: comp
      });
    }
    return parts;
  }
  function shapeOf(cells) {
    const cs = cells.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const ax = cs[0][0],
      ay = cs[0][1];
    const offs = new Int8Array(cs.length * 2);
    cs.forEach(([x, y], i) => {
      offs[i * 2] = x;
      offs[i * 2 + 1] = y;
    }); // origin-relative; placed at (target - anchor)
    return {
      offs,
      ax,
      ay,
      area: cs.length
    };
  }
  function partsFor(cells, axis, k) {
    return splitBySeam(cells, axis, k).map(pc => {
      const nc = normCells(pc.cells);
      return {
        cells: nc.cells,
        w: nc.w,
        h: nc.h,
        x0: nc.x0,
        y0: nc.y0,
        side: pc.side,
        shape: shapeOf(nc.cells)
      };
    });
  }
  function cutOptions(cells, w, h) {
    const opts = [];
    for (let k = 1; k < w; k++) opts.push({
      axis: 'v',
      k,
      parts: partsFor(cells, 'v', k)
    });
    for (let k = 1; k < h; k++) opts.push({
      axis: 'h',
      k,
      parts: partsFor(cells, 'h', k)
    });
    return opts;
  }

  /* ---------- 1c. solver: exact cover with optional one-seam cuts ---------- */
  // units: { kind:'whole', shape, cuts:[{axis,k,parts:[{shape,...}]}]|null, minPart } | { kind:'part', shape }
  function solverUnit(cells, w, h, cuttable) {
    const u = {
      kind: cuttable === 'part' ? 'part' : 'whole',
      shape: shapeOf(cells),
      cuts: null,
      minPart: 99
    };
    if (cuttable === true) {
      u.cuts = cutOptions(cells, w, h);
      for (const c of u.cuts) for (const p of c.parts) u.minPart = Math.min(u.minPart, p.shape.area);
    }
    return u;
  }
  function solveTiling(n, occ, unitsIn, cutsLeft, limit = 300000) {
    const N = n * n,
      grid = new Uint8Array(N);
    if (occ) grid.set(occ);
    const order = unitsIn.map((u, i) => i).sort((a, b) => unitsIn[b].shape.area - unitsIn[a].shape.area);
    const units = order.map(i => unitsIn[i]);
    const U = units.length,
      used = new Uint8Array(U),
      cutSel = new Int16Array(U).fill(-1);
    const pused = units.map(u => u.cuts ? new Uint8Array(Math.max(1, ...u.cuts.map(c => c.parts.length))) : null);
    const sol = [];
    let nodes = 0,
      aborted = false;
    const fits = (sh, ox, oy) => {
      const o = sh.offs;
      for (let j = 0; j < o.length; j += 2) {
        const x = ox + o[j],
          y = oy + o[j + 1];
        if (x < 0 || y < 0 || x >= n || y >= n || grid[y * n + x]) return false;
      }
      return true;
    };
    const put = (sh, ox, oy, v) => {
      const o = sh.offs;
      for (let j = 0; j < o.length; j += 2) grid[(oy + o[j + 1]) * n + ox + o[j]] = v;
    };
    function minArea(cl) {
      let m = 99;
      for (let i = 0; i < U; i++) {
        const u = units[i];
        if (u.kind === 'part') {
          if (!used[i] && u.shape.area < m) m = u.shape.area;
          continue;
        }
        if (cutSel[i] >= 0) {
          const ps = u.cuts[cutSel[i]].parts;
          for (let j = 0; j < ps.length; j++) if (!pused[i][j] && ps[j].shape.area < m) m = ps[j].shape.area;
          continue;
        }
        if (used[i]) continue;
        if (u.shape.area < m) m = u.shape.area;
        if (cl > 0 && u.cuts && u.minPart < m) m = u.minPart;
      }
      return m;
    }
    const seen = new Uint8Array(N),
      stack = new Int16Array(N);
    function regionsOK(m) {
      if (m <= 1) return true;
      seen.fill(0);
      for (let s = 0; s < N; s++) {
        if (grid[s] || seen[s]) continue;
        let top = 0,
          cnt = 0;
        stack[top++] = s;
        seen[s] = 1;
        while (top) {
          const c = stack[--top];
          cnt++;
          const x = c % n,
            y = c / n | 0;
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
        if (cnt < m) return false;
      }
      return true;
    }
    function rec(i0, cl) {
      if (++nodes > limit) {
        aborted = true;
        return false;
      }
      let i = i0;
      while (i < N && grid[i]) i++;
      if (i >= N) return true;
      if (!regionsOK(minArea(cl))) return false;
      const tx = i % n,
        ty = i / n | 0;
      for (let ui = 0; ui < U; ui++) {
        const u = units[ui];
        if (u.kind === 'part') {
          if (used[ui]) continue;
          const sh = u.shape,
            ox = tx - sh.ax,
            oy = ty - sh.ay;
          if (!fits(sh, ox, oy)) continue;
          used[ui] = 1;
          put(sh, ox, oy, 1);
          sol.push({
            ui,
            x: ox,
            y: oy
          });
          if (rec(i + 1, cl)) return true;
          sol.pop();
          put(sh, ox, oy, 0);
          used[ui] = 0;
          if (aborted) return false;
          continue;
        }
        if (cutSel[ui] >= 0) {
          const ps = u.cuts[cutSel[ui]].parts;
          for (let j = 0; j < ps.length; j++) {
            if (pused[ui][j]) continue;
            const sh = ps[j].shape,
              ox = tx - sh.ax,
              oy = ty - sh.ay;
            if (!fits(sh, ox, oy)) continue;
            pused[ui][j] = 1;
            put(sh, ox, oy, 1);
            sol.push({
              ui,
              cut: cutSel[ui],
              part: j,
              x: ox,
              y: oy
            });
            if (rec(i + 1, cl)) return true;
            sol.pop();
            put(sh, ox, oy, 0);
            pused[ui][j] = 0;
            if (aborted) return false;
          }
          continue;
        }
        if (used[ui]) continue;
        {
          const sh = u.shape,
            ox = tx - sh.ax,
            oy = ty - sh.ay;
          if (fits(sh, ox, oy)) {
            used[ui] = 1;
            put(sh, ox, oy, 1);
            sol.push({
              ui,
              x: ox,
              y: oy
            });
            if (rec(i + 1, cl)) return true;
            sol.pop();
            put(sh, ox, oy, 0);
            used[ui] = 0;
            if (aborted) return false;
          }
        }
        if (cl > 0 && u.cuts) {
          for (let c = 0; c < u.cuts.length; c++) {
            const ps = u.cuts[c].parts;
            for (let j = 0; j < ps.length; j++) {
              const sh = ps[j].shape,
                ox = tx - sh.ax,
                oy = ty - sh.ay;
              if (!fits(sh, ox, oy)) continue;
              cutSel[ui] = c;
              pused[ui].fill(0);
              pused[ui][j] = 1;
              put(sh, ox, oy, 1);
              sol.push({
                ui,
                cut: c,
                part: j,
                x: ox,
                y: oy
              });
              if (rec(i + 1, cl - 1)) return true;
              sol.pop();
              put(sh, ox, oy, 0);
              pused[ui][j] = 0;
              cutSel[ui] = -1;
              if (aborted) return false;
            }
          }
        }
      }
      return false;
    }
    const ok = rec(0, cutsLeft);
    return {
      ok,
      sol: ok ? sol.map(e => _objectSpread(_objectSpread({}, e), {}, {
        ui: order[e.ui]
      })) : null,
      aborted,
      nodes
    };
  }

  /* ---------- 1d. levels that need cutting ---------- */
  function protrude(pieces, r) {
    const idx = shuffled(pieces.map((q, i) => i).filter(i => pieces[i].sol && !pieces[i].mod && pieces[i].cells.length <= 7), r);
    for (const i of idx) {
      const P = pieces[i];
      for (const dir of shuffled(['R', 'L', 'D', 'U'], r)) {
        let starts;
        if (dir === 'R') starts = P.cells.filter(c => c[0] === P.w - 1).map(([x, y]) => [x + 1, y]);else if (dir === 'L') starts = P.cells.filter(c => c[0] === 0).map(([x, y]) => [x - 1, y]);else if (dir === 'D') starts = P.cells.filter(c => c[1] === P.h - 1).map(([x, y]) => [x, y + 1]);else starts = P.cells.filter(c => c[1] === 0).map(([x, y]) => [x, y - 1]);
        const inHalf = ([x, y]) => dir === 'R' ? x >= P.w : dir === 'L' ? x < 0 : dir === 'D' ? y >= P.h : y < 0;
        for (let tr = 0; tr < 4; tr++) {
          const sz = r() < 0.28 ? 1 : r() < 0.62 ? 2 : 3;
          const st = starts[r() * starts.length | 0],
            X = [st],
            xs = new Set([st + '']);
          while (X.length < sz) {
            const cand = [];
            for (const [x, y] of X) for (const [dx, dy] of DIRS4) {
              const c = [x + dx, y + dy];
              if (!inHalf(c) || xs.has(c + '')) continue;
              cand.push(c);
            }
            if (!cand.length) break;
            const c = cand[r() * cand.length | 0];
            X.push(c);
            xs.add(c + '');
          }
          const nc = normCells(P.cells.concat(X));
          if (nc.w > MAX_EXTENT || nc.h > MAX_EXTENT) continue;
          const seam = dir === 'R' ? {
            axis: 'v',
            k: P.w - nc.x0
          } : dir === 'L' ? {
            axis: 'v',
            k: -nc.x0
          } : dir === 'D' ? {
            axis: 'h',
            k: P.h - nc.y0
          } : {
            axis: 'h',
            k: -nc.y0
          };
          const out = pieces.slice();
          const keepSide = dir === 'R' || dir === 'D' ? 0 : 1;
          out[i] = {
            cells: nc.cells,
            w: nc.w,
            h: nc.h,
            sol: null,
            mod: {
              type: 'extra',
              seam,
              keep: {
                [keepSide]: P.sol
              }
            }
          };
          return out;
        }
      }
    }
    return null;
  }
  function mergePair(pieces, r) {
    const idx = shuffled(pieces.map((q, i) => i).filter(i => pieces[i].sol && !pieces[i].mod), r);
    for (let a = 0; a < idx.length; a++) for (let b = a + 1; b < idx.length; b++) {
      const A = pieces[idx[a]],
        B = pieces[idx[b]];
      if (A.cells.length + B.cells.length > 10) continue;
      const ca = A.cells.map(([x, y]) => [x + A.sol.x, y + A.sol.y]),
        cb = B.cells.map(([x, y]) => [x + B.sol.x, y + B.sol.y]);
      const sa = new Set(ca.map(c => c + '')),
        sb = new Set(cb.map(c => c + ''));
      let seam = null,
        first = null,
        second = null;
      const mx = (cs, f) => f(...cs.map(c => c[0])),
        my = (cs, f) => f(...cs.map(c => c[1]));
      for (const [P, Q, qs, pp, qq] of [[ca, cb, sb, A, B], [cb, ca, sa, B, A]]) {
        if (mx(P, Math.max) + 1 === mx(Q, Math.min)) {
          const k = mx(Q, Math.min);
          if (P.some(([x, y]) => x === k - 1 && qs.has(k + ',' + y))) {
            seam = {
              axis: 'v',
              k
            };
            first = pp;
            second = qq;
            break;
          }
        }
        if (my(P, Math.max) + 1 === my(Q, Math.min)) {
          const k = my(Q, Math.min);
          if (P.some(([x, y]) => y === k - 1 && qs.has(x + ',' + k))) {
            seam = {
              axis: 'h',
              k
            };
            first = pp;
            second = qq;
            break;
          }
        }
      }
      if (!seam) continue;
      const nc = normCells(ca.concat(cb));
      if (nc.w > MAX_EXTENT || nc.h > MAX_EXTENT) continue;
      const s2 = {
        axis: seam.axis,
        k: seam.k - (seam.axis === 'v' ? nc.x0 : nc.y0)
      };
      const out = pieces.filter((q, i) => i !== idx[a] && i !== idx[b]);
      out.push({
        cells: nc.cells,
        w: nc.w,
        h: nc.h,
        sol: null,
        mod: {
          type: 'merge',
          seam: s2,
          keep: {
            0: first.sol,
            1: second.sol
          }
        }
      });
      return out;
    }
    return null;
  }
  function withCuts(base, need, r) {
    const n = base.n;
    for (let attempt = 0; attempt < 30; attempt++) {
      let pieces = base.pieces.map(q => _objectSpread({}, q)),
        ok = true;
      for (let c = 0; c < need; c++) {
        const next = r() < 0.3 && mergePair(pieces, r) || protrude(pieces, r);
        if (!next) {
          ok = false;
          break;
        }
        pieces = next;
      }
      if (!ok) continue;
      // the intended cuts always rebuild the base tiling, so only check that whole blocks alone cannot do it
      const units0 = pieces.map(q => solverUnit(q.cells, q.w, q.h, false));
      const r0 = solveTiling(n, null, units0, 0, 40000);
      if (r0.ok) continue;
      return {
        n,
        pieces,
        cuts: need
      };
    }
    return null;
  }
  function buildPuzzle(spec) {
    const toBase = puz => ({
      n: puz.n,
      pieces: puz.pieces.map(q => ({
        cells: q.cells,
        w: q.w,
        h: q.h,
        sol: q.sols[0] || null
      }))
    });
    const base = toBase(spec.src === 'data' ? dataPuzzle(spec) : generatePuzzle(spec));
    const need = spec.cuts || 0;
    if (!need) return {
      n: base.n,
      pieces: base.pieces,
      cuts: 0
    };
    const r = rngFrom(spec.seed ^ 0x2c1b3c6d);
    let res = withCuts(base, need, r);
    for (let s = 1; !res && s < 8; s++) res = withCuts(toBase(generatePuzzle({
      tier: spec.tier,
      seed: hash32(spec.seed + s * 7919)
    })), need, r);
    return res || {
      n: base.n,
      pieces: base.pieces,
      cuts: need
    };
  }

  /* ---------- 0b. three.js helpers ---------- */
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  // Texture canvases live in CPU memory so a GPU restart cannot wipe them.
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d', {
      willReadFrequently: true
    });
    return c;
  }
  function keepPixels(t) {
    t.onUpdate = () => {
      t.onUpdate = null;
      const c = t.image;
      if (!c || !c.getContext) return;
      try {
        t.image = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      } catch (e) {}
    };
    return t;
  }
  let MAX_ANISO = 4;
  function canvasTex(w, h, draw, o = {}) {
    const c = makeCanvas(w, h);
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = o.aniso || Math.min(4, MAX_ANISO);
    keepPixels(t);
    return t;
  }
  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  /* ---------- 2. renderer / scene ---------- */
  const canvas = $('#scene'),
    stageEl = $('#stage');
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
  } catch (e) {
    renderer = null;
  }
  if (!renderer) {
    gameText.bind($('#hint'), 'no3d');
    return;
  }
  MAX_ANISO = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  const HORIZON = new THREE.Color('#e3f3ee'),
    ZENITH = new THREE.Color('#62b8ec');
  renderer.setClearColor(HORIZON, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HORIZON, 40, 150);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 900);
  scene.add(camera);
  const hemi = new THREE.HemisphereLight(0xfffcf4, 0xb9c9b8, 0.52);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 0.62);
  sun.position.set(-7, 15, 8);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xd9ecff, 0.2);
  rim.position.set(9, 7, -10);
  scene.add(rim);
  // In Three r128 even a zero-intensity light changes the shader keys. Keep
  // the glaze light in the same rig from the first frame, off until the pour.
  const glazeLight = new THREE.DirectionalLight(0xfffbf2, 0);
  scene.add(glazeLight, glazeLight.target);

  // sky dome (vertex colours) — follows the camera
  const sky = (() => {
    const g = new THREE.SphereGeometry(480, 32, 18);
    const col = [];
    const pos = g.attributes.position;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 480;
      c.copy(HORIZON).lerp(ZENITH, clamp(Math.pow(Math.max(0, y), 0.55) * 1.05));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false
    }));
    m.renderOrder = -10;
    scene.add(m);
    return m;
  })();

  // environment map for the metal bin
  let envRT = null;
  function buildEnv() {
    if (envRT) {
      envRT.dispose();
      envRT = null;
    }
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    const g = new THREE.SphereGeometry(10, 24, 12);
    const col = [];
    const pos = g.attributes.position;
    const c = new THREE.Color();
    const sk = new THREE.Color('#dff1ff'),
      hz = new THREE.Color('#fff4e4'),
      gr = new THREE.Color('#b99d7b');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 10;
      if (y > 0) c.copy(hz).lerp(sk, Math.pow(y, .6));else c.copy(hz).lerp(gr, Math.pow(-y, .5));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    es.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide
    })));
    for (const [x, y, z, w, h] of [[-5, 6, 4, 5, 3], [6, 4, -3, 3, 4], [0, 8, -6, 7, 2]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide
      }));
      p.position.set(x, y, z);
      p.lookAt(0, 0, 0);
      es.add(p);
    }
    envRT = pm.fromScene(es, 0.04);
    pm.dispose();
    es.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    return envRT.texture;
  }
  let ENV = buildEnv();
  const ENV_USERS = []; // Shared effects with environment reflections

  // floor
  const floorTex = canvasTex(1024, 1024, (c, w, h) => {
    const r = rngFrom(77);
    c.fillStyle = '#bfe3d6';
    c.fillRect(0, 0, w, h);
    const T = 4,
      s = w / T;
    for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) {
      const k = r();
      c.fillStyle = `rgba(${k < .5 ? '255,255,255' : '60,140,120'},${0.05 + r() * 0.08})`;
      c.fillRect(i * s, j * s, s, s);
      const g = c.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
      g.addColorStop(0, 'rgba(255,255,255,.12)');
      g.addColorStop(1, 'rgba(40,110,90,.07)');
      c.fillStyle = g;
      c.fillRect(i * s, j * s, s, s);
    }
    for (let i = 0; i < 26000; i++) {
      c.fillStyle = r() < .5 ? 'rgba(255,255,255,.12)' : 'rgba(40,100,80,.07)';
      c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    c.fillStyle = '#9ccbbb';
    for (let i = 0; i <= T; i++) {
      c.fillRect(i * s - 3, 0, 6, h);
      c.fillRect(0, i * s - 3, w, 6);
    }
    c.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i <= T; i++) {
      c.fillRect(i * s + 3, 0, 2, h);
      c.fillRect(0, i * s + 3, w, 2);
    }
  }, {
    repeat: true,
    aniso: 16
  });
  const EDGE_X = 96; // the tiled floor stops here, out past where the fog hides everything; beyond it, bare dirt
  floorTex.repeat.set((440 + EDGE_X) / 8, 110);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.96,
    metalness: 0
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(440 + EDGE_X, 880), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((EDGE_X - 440) / 2, 0, 0);
  scene.add(floor);

  // shared wood grain (greyscale, multiplied)
  const GRAIN = canvasTex(256, 256, (c, w, h) => {
    const r = rngFrom(11);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      const y = r() * h,
        x = r() * w,
        l = 30 + r() * 120;
      c.strokeStyle = `rgba(120,80,50,${0.05 + r() * 0.1})`;
      c.lineWidth = .6 + r() * 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + l * .3, y - 2, x + l * .7, y + 2, x + l, y);
      c.stroke();
    }
  }, {
    repeat: true
  });

  // soft blob texture
  const BLOB = canvasTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,.85)');
    g.addColorStop(.55, 'rgba(0,0,0,.4)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  const SHADOW_COLOR = new THREE.Color('#5a3618');
  function blobMesh(w, d, op = 0.35) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: BLOB,
      color: SHADOW_COLOR,
      transparent: true,
      opacity: op,
      depthWrite: false
    }));
    m.rotation.x = -Math.PI / 2;
    m.scale.set(w, d, 1);
    m.renderOrder = 1;
    return m;
  }

  /* ---------- 3. board tray ---------- */
  const BOARD = {
    group: new THREE.Group(),
    n: 4,
    S: 4.76,
    cs: 1,
    surf: 0.2,
    rail: 0.38
  };
  scene.add(BOARD.group);
  const woodTex = canvasTex(512, 512, (c, w, h) => {
    const r = rngFrom(5);
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#e0a463');
    g.addColorStop(1, '#c9853f');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      const y = r() * h,
        x = r() * w,
        l = 40 + r() * 200;
      c.strokeStyle = i % 4 ? `rgba(120,64,24,${.07 + r() * .1})` : `rgba(255,236,200,${.15 + r() * .15})`;
      c.lineWidth = .7 + r() * 2.2;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + l * .3, y - 3, x + l * .7, y + 3, x + l, y + 1);
      c.stroke();
    }
  }, {
    repeat: true
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.55,
    color: 0xffffff
  });
  const woodDark = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.6,
    color: 0x9a6a42
  });
  function insetTexture(n) {
    const S = 1024,
      s = S / n;
    return canvasTex(S, S, c => {
      c.fillStyle = '#f5e8d2';
      c.fillRect(0, 0, S, S);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const g = c.createRadialGradient(x * s + s * .45, y * s + s * .4, s * .05, x * s + s / 2, y * s + s / 2, s * .75);
        g.addColorStop(0, '#fbf3e6');
        g.addColorStop(1, '#eedcc0');
        c.fillStyle = g;
        c.fillRect(x * s + 4, y * s + 4, s - 8, s - 8);
      }
      c.strokeStyle = '#d2b68e';
      c.lineWidth = 7;
      for (let i = 0; i <= n; i++) {
        c.beginPath();
        c.moveTo(i * s, 0);
        c.lineTo(i * s, S);
        c.stroke();
        c.beginPath();
        c.moveTo(0, i * s);
        c.lineTo(S, i * s);
        c.stroke();
      }
      c.strokeStyle = 'rgba(255,255,255,.8)';
      c.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        c.beginPath();
        c.moveTo(i * s + 6, 0);
        c.lineTo(i * s + 6, S);
        c.stroke();
        c.beginPath();
        c.moveTo(0, i * s + 6);
        c.lineTo(S, i * s + 6);
        c.stroke();
      }
      const e = c.createLinearGradient(0, 0, 0, 60);
      e.addColorStop(0, 'rgba(120,70,30,.28)');
      e.addColorStop(1, 'rgba(120,70,30,0)');
      c.fillStyle = e;
      c.fillRect(0, 0, S, 60);
      const l = c.createLinearGradient(0, 0, 50, 0);
      l.addColorStop(0, 'rgba(120,70,30,.2)');
      l.addColorStop(1, 'rgba(120,70,30,0)');
      c.fillStyle = l;
      c.fillRect(0, 0, 50, S);
    }, {
      aniso: 8
    });
  }
  function roundedRectShape(w, h, r) {
    const s = new THREE.Shape(),
      x = -w / 2,
      y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function disposeGroup(g) {
    g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.userData.ownMat) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
          if (m.map && m.userData && m.userData.ownMap) m.map.dispose();
          m.dispose();
        });
      }
    });
    while (g.children.length) g.remove(g.children[0]);
  }
  const INSET = 4; // the play area is always this wide; more cells just means smaller cells
  function buildTray(n, group, withShadow = true, grid = null) {
    disposeGroup(group);
    const rail = BOARD.rail,
      S = INSET + rail * 2,
      h = INSET / 2;
    if (withShadow) {
      const shadow = blobMesh(S + 1.6, S + 1.8, 0.42);
      shadow.name = 'tray-shadow';
      shadow.position.set(0.12, 0.004, 0.25);
      group.add(shadow);
    }
    // The grid and rails form the lid. Keep only the sides and underside of the wood
    // so there is no second surface under the grid, even at low depth precision.
    const baseGeo = new THREE.BoxGeometry(S - 0.06, BOARD.surf, S - 0.06);
    const indices = Array.from(baseGeo.index.array);
    const lid = baseGeo.groups.find(g => baseGeo.attributes.normal.getY(indices[g.start]) > 0.5);
    indices.splice(lid.start, lid.count);
    baseGeo.clearGroups();
    baseGeo.setIndex(indices);
    const base = new THREE.Mesh(baseGeo, woodDark);
    base.position.y = BOARD.surf / 2;
    group.add(base);
    const insetMat = new THREE.MeshStandardMaterial({
      map: grid || insetTexture(n),
      roughness: 0.85
    });
    insetMat.userData.ownMap = true;
    const inset = new THREE.Mesh(new THREE.PlaneGeometry(INSET, INSET), insetMat);
    inset.userData.ownMat = true;
    inset.rotation.x = -Math.PI / 2;
    inset.position.y = BOARD.surf + 0.002;
    group.add(inset);
    const shape = roundedRectShape(S, S, 0.16);
    const hole = new THREE.Path();
    hole.moveTo(-h, -h);
    hole.lineTo(-h, h);
    hole.lineTo(h, h);
    hole.lineTo(h, -h);
    hole.lineTo(-h, -h);
    shape.holes.push(hole);
    const rg = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 6
    });
    rg.rotateX(-Math.PI / 2);
    const rails = new THREE.Mesh(rg, woodMat);
    rails.position.y = BOARD.surf;
    group.add(rails);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 16), new THREE.MeshStandardMaterial({
        color: 0xc27a43,
        roughness: .5
      }));
      peg.userData.ownMat = true;
      peg.position.set(sx * (S / 2 - rail / 2), BOARD.surf + 0.21, sz * (S / 2 - rail / 2));
      group.add(peg);
    }
    return group;
  }
  const RAIL_TOP = BOARD.surf + 0.205;
  function buildBoard(n, grid = null) {
    BOARD.n = n;
    BOARD.cs = INSET / n;
    BOARD.S = INSET + BOARD.rail * 2;
    buildTray(n, BOARD.group, true, grid);
    BOARD.group.position.set(0, 0, 0);
    BOARD.group.visible = true;
  }

  /* ---------- 4. the bin ---------- */
  const BIN = {
    root: new THREE.Group(),
    body: new THREE.Group(),
    lidPivot: new THREE.Group(),
    pile: new THREE.Group(),
    Ri: 1,
    depth: 3.0,
    H: 3.12,
    floorY: 0.12,
    scale: 1.4,
    open: 0,
    openV: 0,
    target: 0,
    led: null,
    ledMat: null,
    wobble: 0,
    wobbleV: 0,
    wobAxis: 0,
    jolt: 0,
    joltV: 0,
    sludge: null,
    sludgeY: 0.2
  };
  scene.add(BIN.root);
  BIN.root.add(BIN.body);
  BIN.body.add(BIN.pile);
  function binInnerR(y) {
    return lerp(0.93, BIN.Ri, clamp((y - BIN.floorY) / (BIN.H - BIN.floorY)));
  }
  function buildBin() {
    const H = BIN.H,
      Ri = BIN.Ri,
      Ro = 1.075;
    const steel = new THREE.MeshStandardMaterial({
      color: 0xaeb7bf,
      metalness: 0.78,
      roughness: 0.32,
      envMap: ENV,
      envMapIntensity: 0.62
    });
    const steelLid = new THREE.MeshStandardMaterial({
      color: 0xbfc8cf,
      metalness: 0.8,
      roughness: 0.24,
      envMap: ENV,
      envMapIntensity: 0.7
    });
    const plastic = new THREE.MeshStandardMaterial({
      color: 0x2d3236,
      roughness: 0.55,
      metalness: 0.1
    });
    BIN.steel = steel;
    BIN.steelLid = steelLid;
    // outer shell
    const outer = [V3(0.0, 0.0), V3(0.95, 0.0), V3(0.985, 0.04), V3(Ro - 0.01, H - 0.06), V3(Ro, H - 0.02), V3(Ro - 0.005, H)].map(v => new THREE.Vector2(v.x, v.y));
    const shell = new THREE.Mesh(new THREE.LatheGeometry(outer, 72), steel);
    BIN.body.add(shell);
    // inner wall: drawn from both sides so the far wall is never see-through when the lid is up
    const inn = [];
    for (let i = 0; i <= 10; i++) {
      const y = lerp(H, BIN.floorY, i / 10);
      inn.push(new THREE.Vector2(lerp(Ri, 0.93, i / 10), y));
    }
    const ig = new THREE.LatheGeometry(inn, 72);
    const ic = [];
    const ip = ig.attributes.position;
    const cc = new THREE.Color();
    for (let i = 0; i < ip.count; i++) {
      const t = clamp((ip.getY(i) - BIN.floorY) / (H - BIN.floorY));
      const k = Math.pow(t, 0.7);
      cc.setRGB(lerp(0.24, 0.68, k), lerp(0.25, 0.71, k), lerp(0.26, 0.74, k));
      ic.push(cc.r, cc.g, cc.b);
    }
    ig.setAttribute('color', new THREE.Float32BufferAttribute(ic, 3));
    const inner = new THREE.Mesh(ig, new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.45,
      envMap: ENV,
      envMapIntensity: 0.35,
      side: THREE.DoubleSide
    }));
    BIN.innerMat = inner.material;
    BIN.body.add(inner);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.93, 48), new THREE.MeshStandardMaterial({
      color: 0x2e3337,
      roughness: 0.7
    }));
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = BIN.floorY + 0.001;
    BIN.body.add(bottom);
    // what has rotted down: a murky layer on the floor
    const slTex = canvasTex(256, 256, (c, w, h) => {
      const r = rngFrom(4711);
      c.fillStyle = '#3a3424';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const x = r() * w,
          y = r() * h,
          rad = 10 + r() * 46;
        const g = c.createRadialGradient(x, y, 0, x, y, rad);
        const tint = ['92,74,40', '70,82,44', '40,36,26', '108,64,52', '58,70,72'][r() * 5 | 0];
        g.addColorStop(0, `rgba(${tint},.75)`);
        g.addColorStop(1, `rgba(${tint},0)`);
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, rad, 0, TAU);
        c.fill();
      }
      for (let i = 0; i < 160; i++) {
        const x = r() * w,
          y = r() * h,
          rad = 1 + r() * 4;
        c.fillStyle = r() < 0.5 ? 'rgba(20,16,10,.45)' : 'rgba(170,160,110,.22)';
        c.beginPath();
        c.arc(x, y, rad, 0, TAU);
        c.fill();
      }
    }, {
      repeat: true
    });
    BIN.sludgeMat = new THREE.MeshStandardMaterial({
      map: slTex,
      roughness: 0.3,
      metalness: 0.05,
      envMap: ENV,
      envMapIntensity: 0.3
    });
    BIN.sludge = new THREE.Mesh(new THREE.CircleGeometry(1, 48), BIN.sludgeMat);
    BIN.sludge.rotation.x = -Math.PI / 2;
    BIN.body.add(BIN.sludge);
    setSludge(BIN.floorY + 0.06);
    // rim lip
    const lip = new THREE.Mesh(new THREE.TorusGeometry(Ro - 0.035, 0.04, 10, 72), steelLid);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = H;
    BIN.body.add(lip);
    // base ring
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.99, 1.0, 0.16, 72, 1, true), plastic);
    baseRing.position.y = 0.08;
    BIN.body.add(baseRing);
    // lid
    BIN.lidPivot.position.set(0, H + 0.012, -Ro + 0.02);
    BIN.body.add(BIN.lidPivot);
    const lid = new THREE.Group();
    lid.position.z = Ro - 0.02;
    BIN.lidPivot.add(lid);
    const dome = [new THREE.Vector2(Ro + 0.035, -0.07)];
    for (let i = 12; i >= 0; i--) {
      const a = i / 12;
      dome.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a * Math.PI / 2) * (Ro + 0.035)), 0.24 * Math.cos(a * Math.PI / 2) + 0.03));
    }
    const domeMesh = new THREE.Mesh(new THREE.LatheGeometry(dome, 72), steelLid);
    lid.add(domeMesh);
    const under = new THREE.Mesh(new THREE.CircleGeometry(Ro + 0.02, 48), new THREE.MeshStandardMaterial({
      color: 0x9aa4ab,
      roughness: 0.55,
      side: THREE.DoubleSide
    }));
    under.rotation.x = Math.PI / 2;
    under.position.y = -0.05;
    lid.add(under);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(Ro + 0.045, Ro + 0.045, 0.085, 72, 1, true), plastic);
    band.position.y = -0.025;
    lid.add(band);
    // sensor window + LED on the front of the lid band
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.05), new THREE.MeshStandardMaterial({
      color: 0x101316,
      roughness: 0.15,
      metalness: 0.5,
      envMap: ENV
    }));
    win.position.set(0, -0.025, Ro + 0.05);
    lid.add(win);
    BIN.winMat = win.material;
    BIN.ledMat = new THREE.MeshBasicMaterial({
      color: 0x3b4146
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), BIN.ledMat);
    led.position.set(0.15, -0.025, Ro + 0.078);
    lid.add(led);
    BIN.lid = lid;
    // shadow
    const sh = blobMesh(3.4, 3.1, 0.5);
    sh.position.set(0.12, 0.005, 0.25);
    BIN.root.add(sh);
  }
  function setSludge(y) {
    BIN.sludgeY = y;
    const r = binInnerR(y) - 0.012;
    BIN.sludge.position.y = y;
    BIN.sludge.scale.set(r, r, 1);
  }
  buildBin();
  function setLed(state) {
    // 'off' | 'ready' | 'locked'
    const col = state === 'ready' ? 0x35e07a : state === 'locked' ? 0xff4d3a : 0x3b4146;
    BIN.ledMat.color.setHex(col);
  }

  /* ---------- 4b. friendly train ---------- */
  const TRAIN = {
    root: null,
    wagon: null,
    seats: null,
    deckY: 0.82,
    stackKey: ''
  };
  function trainMat(color, rough = 0.45) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      metalness: 0.04
    });
  }
  function buildFriendlyTrain() {
    if (!friendlyMode || TRAIN.root) return;
    for (const child of BIN.body.children) child.visible = false;
    for (const child of BIN.root.children) if (child !== BIN.body) child.visible = false;
    const train = new THREE.Group();
    const wagon = new THREE.Group();
    const engine = new THREE.Group();
    const seats = new THREE.Group();
    wagon.add(seats);
    const wood = trainMat(0xc9843a, 0.62);
    const teal = trainMat(0x1aa89a, 0.4);
    const cream = trainMat(0xffe7a8, 0.5);
    const coral = trainMat(0xe24b3c, 0.42);
    const gold = trainMat(0xf0b429, 0.38);
    function box(parent, mat, x, y, z, w, h, d) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    }
    function wheel(parent, x, z, r) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 18), coral);
      m.rotation.z = Math.PI / 2;
      m.position.set(x, r, z);
      parent.add(m);
    }
    box(wagon, wood, 0, 0.28, 0, 2.7, 0.22, 1.55);
    box(wagon, teal, 0, 0.52, 0, 2.85, 0.28, 1.68);
    const deck = box(wagon, cream, 0, TRAIN.deckY, 0, 2.55, 0.08, 1.42);
    deck.name = 'train-deck';
    for (const side of [-1, 1]) {
      box(wagon, teal, 0, 0.98, side * 0.78, 2.7, 0.28, 0.1);
      wheel(wagon, -0.85, side * 0.82, 0.28);
      wheel(wagon, 0.85, side * 0.82, 0.28);
    }
    box(engine, coral, 0, 0.42, 0, 1.7, 0.28, 1.35);
    box(engine, teal, 0.15, 0.85, 0, 1.85, 0.7, 1.28);
    box(engine, teal, -0.45, 1.45, 0, 0.95, 0.7, 1.05);
    box(engine, coral, -0.45, 1.88, 0, 1.1, 0.16, 1.15);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 16), gold);
    stack.position.set(0.45, 1.42, 0);
    engine.add(stack);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.55), new THREE.MeshBasicMaterial({
      color: 0xfff6e4
    }));
    face.position.set(-0.45, 1.48, 0.54);
    engine.add(face);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), trainMat(0x2a211b));
    const eyeR = eyeL.clone();
    eyeL.position.set(-0.58, 1.52, 0.56);
    eyeR.position.set(-0.32, 1.52, 0.56);
    engine.add(eyeL, eyeR);
    wheel(engine, -0.45, 0.72, 0.34);
    wheel(engine, 0.4, 0.72, 0.28);
    wheel(engine, -0.45, -0.72, 0.34);
    wheel(engine, 0.4, -0.72, 0.28);
    wagon.position.set(-1.35, 0, 0);
    engine.position.set(1.15, 0, 0);
    train.add(wagon, engine);
    train.rotation.y = 0.35;
    train.scale.setScalar(0.5);
    BIN.body.add(train);
    TRAIN.root = train;
    TRAIN.wagon = wagon;
    TRAIN.seats = seats;
    const shadow = blobMesh(4.6, 2.6, 0.42);
    shadow.position.set(0.1, 0.004, 0.2);
    BIN.root.add(shadow);
  }
  function syncTrainStack() {
    if (!TRAIN.seats) return;
    const key = BINS.items.map(it => it.p.uid).join(',');
    if (key === TRAIN.stackKey) return;
    TRAIN.stackKey = key;
    while (TRAIN.seats.children.length) {
      const m = TRAIN.seats.children.pop();
      TRAIN.seats.remove(m);
    }
    let top = TRAIN.deckY + 0.08;
    BINS.items.forEach((it, i) => {
      const p = it.p;
      if (!p.m) return;
      const mini = new THREE.Mesh(p.m.slab.geometry, Array.isArray(p.m.slab.material) ? p.m.slab.material[0] : p.m.slab.material);
      const scale = Math.min(0.55, 2.1 / Math.max(p.w, p.h));
      const side = i % 2 ? 1 : -1;
      mini.scale.set(scale, 0.7, scale);
      mini.rotation.y = side * 0.18;
      mini.position.set(side * 0.22, top, (i % 3 - 1) * 0.1);
      if (p.m.face) {
        const smile = new THREE.Mesh(FACE_GEO, faceMat('cheer', false));
        smile.position.set(p.face.cx, TOP + 0.01, p.face.cz);
        smile.scale.setScalar(p.face.w);
        mini.add(smile);
      }
      TRAIN.seats.add(mini);
      top += p.cells.length === 1 ? 0.28 : 0.36;
    });
  }
  buildFriendlyTrain();

  /* ---------- 5. block characters ---------- */
  const PALETTE = ['#ff5a48', '#ff9a2e', '#ffcd30', '#a2d83a', '#3fc868', '#1dbfae', '#36b2f2', '#4a78ff', '#7c66f2', '#bb68f0', '#ff5cad', '#d9365f'];
  const SLAB = {
    depth: 0.22,
    bevel: 0.05,
    y: 0.07
  };
  const TOP = SLAB.y + SLAB.depth + SLAB.bevel; // 0.34
  function cellsShape(cells, w, h) {
    const loops = outlineLoops(cells),
      inset = 0.06;
    function trace(points) {
      const pts = points.map(([x, y], i) => {
        const a = points[(i + points.length - 1) % points.length],
          d = points[(i + 1) % points.length];
        return new THREE.Vector2(x - w / 2 + (-Math.sign(y - a[1]) - Math.sign(d[1] - y)) * inset, -(y - h / 2 + (Math.sign(x - a[0]) + Math.sign(d[0] - x)) * inset));
      });
      const shape = new THREE.Shape(),
        r = 0.11;
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i],
          pv = pts[(i + pts.length - 1) % pts.length],
          nx = pts[(i + 1) % pts.length];
        const a = pv.clone().sub(cur).normalize().multiplyScalar(r).add(cur),
          e = nx.clone().sub(cur).normalize().multiplyScalar(r).add(cur);
        if (i) shape.lineTo(a.x, a.y);else shape.moveTo(a.x, a.y);
        shape.quadraticCurveTo(cur.x, cur.y, e.x, e.y);
      }
      shape.closePath();
      return shape;
    }
    const paths = loops.map(trace).sort((a, b) => Math.abs(THREE.ShapeUtils.area(b.getPoints())) - Math.abs(THREE.ShapeUtils.area(a.getPoints())));
    const shape = paths.shift();
    shape.holes.push(...paths);
    return shape;
  }
  function slabGeometry(p) {
    const shape = cellsShape(p.cells, p.w, p.h);
    p.shape = shape;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: SLAB.depth,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: SLAB.bevel,
      bevelThickness: SLAB.bevel,
      curveSegments: 4
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, SLAB.y, 0);
    return geo.index ? geo.toNonIndexed() : geo;
  }
  function pieceTopTexture(p, col) {
    const S = Math.max(p.w, p.h) >= 3 ? 512 : 256;
    return canvasTex(S, S, c => {
      const sx = S / p.w,
        sz = S / p.h;
      const r = rngFrom(hash32((p.texSeed || p.uid) * 31 + 7));
      const base = '#' + col.getHexString();
      c.fillStyle = base;
      c.fillRect(0, 0, S, S);
      const g = c.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, 'rgba(255,255,255,.22)');
      g.addColorStop(.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(60,20,0,.10)');
      c.fillStyle = g;
      c.fillRect(0, 0, S, S);
      for (let i = 0; i < 160 * Math.max(p.w, p.h); i++) {
        const y = r() * S,
          x = r() * S,
          l = (0.4 + r() * 1.6) * sx;
        c.strokeStyle = i % 5 ? `rgba(80,40,10,${.035 + r() * .05})` : `rgba(255,250,235,${.1 + r() * .12})`;
        c.lineWidth = .7 + r() * 1.5;
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x + l * .3, y - 2, x + l * .7, y + 2, x + l, y);
        c.stroke();
      }
      const keys = new Set(p.cells.map(q => q.join(',')));
      for (const [x, y] of p.cells) {
        if (keys.has(x + 1 + ',' + y)) {
          c.fillStyle = 'rgba(60,25,5,.22)';
          c.fillRect((x + 1) * sx - 2, y * sz + 0.14 * sz, 3, sz * .72);
          c.fillStyle = 'rgba(255,255,255,.28)';
          c.fillRect((x + 1) * sx + 1, y * sz + 0.14 * sz, 2, sz * .72);
        }
        if (keys.has(x + ',' + (y + 1))) {
          c.fillStyle = 'rgba(60,25,5,.22)';
          c.fillRect(x * sx + 0.14 * sx, (y + 1) * sz - 2, sx * .72, 3);
          c.fillStyle = 'rgba(255,255,255,.28)';
          c.fillRect(x * sx + 0.14 * sx, (y + 1) * sz + 1, sx * .72, 2);
        }
      }
    }, {
      aniso: 8
    });
  }
  // largest 4:3 face rectangle that sits inside the piece
  function faceRect(p) {
    const keys = new Set(p.cells.map(q => q.join(',')));
    const m = 0.15;
    const covered = (cx, cz, a) => {
      const hw = a + m,
        hh = a * 0.75 + m;
      for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
        for (let z = Math.floor(cz - hh); z < Math.ceil(cz + hh); z++) {
          if (!keys.has(x + ',' + z)) return false;
        }
      }
      return true;
    };
    const cands = [];
    for (let x = 0; x <= p.w * 2; x++) for (let z = 0; z <= p.h * 2; z++) cands.push([x / 2, z / 2]);
    const gx = p.cells.reduce((s, c) => s + c[0] + .5, 0) / p.cells.length,
      gz = p.cells.reduce((s, c) => s + c[1] + .5, 0) / p.cells.length;
    let best = null;
    for (const [cx, cz] of cands) {
      if (!covered(cx, cz, 0.12)) continue;
      let lo = 0.12,
        hi = 0.82;
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) / 2;
        if (covered(cx, cz, mid)) lo = mid;else hi = mid;
      }
      const score = lo - Math.hypot(cx - gx, cz - gz) * 0.04 + (cz > gz ? 0.004 : 0);
      if (!best || score > best.score) best = {
        cx,
        cz,
        a: lo,
        score
      };
    }
    if (!best) best = {
      cx: p.cells[0][0] + .5,
      cz: p.cells[0][1] + .5,
      a: 0.3
    };
    const w = Math.min(1.55, best.a * 2);
    return {
      cx: best.cx - p.w / 2,
      cz: best.cz - p.h / 2,
      w,
      cellX: Math.floor(best.cx - 1e-4 < 0 ? 0 : best.cx - 0.0001),
      cellZ: Math.floor(best.cz - 0.0001 < 0 ? 0 : best.cz - 0.0001)
    };
  }

  // face textures (shared by mood)
  const FACE = {
    W: 256,
    H: 192,
    eyeX: 52,
    eyeY: 86,
    rx: 32,
    ry: 36
  };
  const MOODS = {
    eager: {
      eyes: 'open',
      brows: 'up',
      mouth: 'grin',
      blush: 1
    },
    recognise: {
      eyes: 'open',
      brows: 'worry',
      mouth: 'smileWobble',
      tears: 0.8,
      pupil: 0.88,
      blush: 0.3
    },
    swallow: {
      eyes: 'big',
      brows: 'worry',
      mouth: 'flat',
      pupil: 0.73,
      tears: 0.9
    },
    watch: {
      eyes: 'open',
      brows: 'worry',
      mouth: 'flat',
      pupil: 0.82,
      pale: 0.16
    },
    tentative: {
      eyes: 'open',
      brows: 'worry',
      mouth: 'smileWobble',
      pupil: 1.08,
      blush: 0.5
    },
    startle: {
      eyes: 'big',
      brows: 'up',
      mouth: 'o',
      pupil: 0.84
    },
    flinch: {
      eyes: 'squeeze',
      brows: 'worry',
      mouth: 'grit',
      pale: 0.23
    },
    hope: {
      eyes: 'big',
      brows: 'up',
      mouth: 'smile',
      blush: 1,
      pupil: 1.18
    },
    run: {
      eyes: 'open',
      brows: 'push',
      mouth: 'pant',
      blush: 1
    },
    pant: {
      eyes: 'open',
      brows: 'up',
      mouth: 'pant',
      blush: 1
    },
    anxious: {
      eyes: 'open',
      brows: 'worry',
      mouth: 'wavy',
      blush: .5,
      pupil: .85
    },
    proud: {
      eyes: 'happy',
      brows: 'up',
      mouth: 'smile',
      blush: 1
    },
    cheer: {
      eyes: 'happy',
      brows: 'up',
      mouth: 'grin',
      blush: 1
    },
    shock: {
      eyes: 'wide',
      brows: 'high',
      mouth: 'o',
      blush: 0,
      pupil: .58
    },
    sad: {
      eyes: 'droop',
      brows: 'worry',
      mouth: 'frown',
      blush: .35,
      pupil: .95
    },
    scared: {
      eyes: 'wide',
      brows: 'worry',
      mouth: 'wavyOpen',
      blush: 0,
      pupil: .62
    },
    fall: {
      eyes: 'squeeze',
      brows: 'worry',
      mouth: 'scream',
      blush: 0
    },
    dizzy: {
      eyes: 'squeeze',
      brows: 'none',
      mouth: 'wavyOpen',
      blush: .3
    },
    // cut and discarded
    pain: {
      eyes: 'squeeze',
      brows: 'worry',
      mouth: 'grit',
      blush: 0,
      tears: 1
    },
    strain: {
      eyes: 'crush',
      brows: 'agony',
      mouth: 'gritWide',
      blush: 0,
      flush: .8,
      sweat: 1,
      lines: 1
    },
    agony: {
      eyes: 'crush',
      brows: 'agony',
      mouth: 'howl',
      blush: 0,
      flush: 1,
      tears: 1,
      squirt: 1
    },
    hurt: {
      eyes: 'droop',
      brows: 'worry',
      mouth: 'wavy',
      blush: .15,
      tears: .9,
      pupil: .9
    },
    bitter: {
      eyes: 'happy',
      brows: 'worry',
      mouth: 'smileWobble',
      blush: .35,
      tears: .75,
      sweat: 1
    },
    beg: {
      eyes: 'big',
      brows: 'worry',
      mouth: 'wavyOpen',
      blush: .25,
      tears: 1,
      pupil: 1.2
    },
    weak: {
      eyes: 'droop',
      brows: 'worry',
      mouth: 'frown',
      blush: 0,
      pupil: .8,
      tears: .45
    },
    faint: {
      eyes: 'half',
      brows: 'none',
      mouth: 'o',
      blush: 0,
      pupil: .72
    },
    doomed: {
      eyes: 'droop',
      brows: 'worry',
      mouth: 'frown',
      blush: 0,
      tears: 1,
      pupil: .8
    },
    // no room left for it
    rolled: {
      eyes: 'rolled',
      brows: 'worry',
      mouth: 'gape',
      blush: 0,
      pale: 1,
      tears: 1,
      sweat: 1
    },
    // past the scream: eyes gone back, jaw hanging, colour drained
    clouded: {
      eyes: 'clouded',
      brows: 'none',
      mouth: 'slack',
      blush: 0
    },
    dead: {
      eyes: 'dead',
      brows: 'none',
      mouth: 'slack',
      blush: 0
    },
    // down in the bin: thrown away once already, and it shows
    glare: {
      eyes: 'open',
      brows: 'push',
      mouth: 'grit',
      flush: 0.7,
      pupil: .85
    },
    gloom: {
      eyes: 'half',
      brows: 'none',
      mouth: 'flat',
      blush: 0,
      pupil: .78,
      pale: .3
    },
    sleep: {
      eyes: 'blink',
      brows: 'none',
      mouth: 'slack',
      blush: 0
    },
    beam: {
      eyes: 'happy',
      brows: 'up',
      mouth: 'beam',
      blush: 1.15,
      kira: 1
    },
    // the mould is full: only now, a real smile
    beamFlinch: {
      eyes: 'squeeze',
      brows: 'up',
      mouth: 'beam',
      blush: 1,
      kira: 1
    }
  };
  const OPEN_EYES = {
    open: 1,
    big: 1,
    wide: 1,
    droop: 1,
    half: 1
  };
  const faceCache = new Map();
  function drawFace(c, mood, blink) {
    const M = MOODS[mood];
    const {
      eyeX,
      eyeY
    } = FACE;
    const ink = '#2a1d15';
    c.save();
    c.translate(0, 32);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (M.bin) {
      drawFaceBin(c, M);
      c.restore();
      return;
    }
    if (M.flush) {
      // the whole face goes red
      softOval(c, 128, 104, 128, 88, [[0, `rgba(230,40,40,${0.32 * M.flush})`], [0.08, `rgba(230,40,40,${0.32 * M.flush})`], [1, 'rgba(230,40,40,0)']]); // inside the picture: its edge never cuts across it
    }
    if (M.pale) {
      // shock: the colour drains out of the face
      softOval(c, 128, 100, 128, 92, [[0, `rgba(214,226,210,${0.5 * M.pale})`], [0.08, `rgba(214,226,210,${0.5 * M.pale})`], [0.7, `rgba(190,206,196,${0.34 * M.pale})`], [1, 'rgba(190,206,196,0)']]);
      c.fillStyle = `rgba(110,80,110,${0.22 * M.pale})`;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(128 + s * FACE.eyeX, FACE.eyeY + 30, 34, 14, 0, 0, TAU);
        c.fill();
      } // dark under the eyes
    }
    if (M.blush) {
      c.fillStyle = `rgba(255,90,90,${0.45 * M.blush})`;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(128 + s * 92, 132, 20, 12, 0, 0, TAU);
        c.fill();
      }
    }
    const eyes = blink && OPEN_EYES[M.eyes] ? 'blink' : M.eyes;
    for (const s of [-1, 1]) {
      const x = 128 + s * eyeX,
        y = eyeY;
      if (OPEN_EYES[eyes]) {
        const rx = eyes === 'wide' ? 38 : eyes === 'big' ? 35 : 32,
          ry = eyes === 'wide' ? 42 : eyes === 'big' ? 39 : 36;
        c.fillStyle = '#ffffff';
        c.strokeStyle = ink;
        c.lineWidth = 5;
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, TAU);
        c.fill();
        c.stroke();
        if (eyes === 'droop' || eyes === 'half') {
          // heavy upper lid
          const drop = eyes === 'half' ? 12 : 0,
            tilt = eyes === 'half' ? 2 : 7;
          c.save();
          c.beginPath();
          c.ellipse(x, y, rx + 2, ry + 2, 0, 0, TAU);
          c.clip();
          c.globalCompositeOperation = 'destination-out';
          c.beginPath();
          c.moveTo(x - rx - 4, y - ry - 6);
          c.lineTo(x + rx + 4, y - ry - 6);
          c.lineTo(x + rx + 4, y - 2 + drop + s * tilt);
          c.lineTo(x - rx - 4, y - 2 + drop - s * tilt);
          c.closePath();
          c.fill();
          c.restore();
          c.strokeStyle = ink;
          c.lineWidth = 6;
          c.beginPath();
          c.moveTo(x - rx + 1 + (drop ? 3 : 0), y - 2 + drop - s * tilt);
          c.lineTo(x + rx - 1 - (drop ? 3 : 0), y - 2 + drop + s * tilt);
          c.stroke();
        }
      } else if (eyes === 'happy') {
        c.strokeStyle = ink;
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(x - 22, y + 8);
        c.quadraticCurveTo(x, y - 26, x + 22, y + 8);
        c.stroke();
      } else if (eyes === 'squeeze') {
        c.strokeStyle = ink;
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(x - s * 20, y - 16);
        c.lineTo(x + s * 14, y);
        c.lineTo(x - s * 20, y + 16);
        c.stroke();
      } else if (eyes === 'crush') {
        // shut as hard as it can: > <, with creases around
        c.strokeStyle = ink;
        c.lineWidth = 11;
        c.beginPath();
        c.moveTo(x + s * 27, y - 23);
        c.lineTo(x - s * 17, y + 1);
        c.lineTo(x + s * 27, y + 25);
        c.stroke();
        c.lineWidth = 4.5;
        for (const k of [-1, 0, 1]) {
          c.beginPath();
          c.moveTo(x + s * (33 + Math.abs(k) * 2), y + k * 15);
          c.lineTo(x + s * (47 + Math.abs(k) * 2), y + k * 22);
          c.stroke();
        }
        c.beginPath();
        c.moveTo(x - s * 6, y - 31);
        c.quadraticCurveTo(x + s * 8, y - 36, x + s * 20, y - 31);
        c.stroke();
      } else if (eyes === 'rolled') {
        // rolled back: all white and veined, the iris gone up under the lid
        const rx = 34,
          ry = 39;
        c.save();
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, TAU);
        c.clip();
        c.fillStyle = '#fbf5ea';
        c.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 2 + 4);
        const g = c.createRadialGradient(x, y + 8, 6, x, y + 2, rx + 8);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(226,118,116,.55)');
        c.fillStyle = g;
        c.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 2 + 4);
        const r = rngFrom(s > 0 ? 77 : 78);
        c.strokeStyle = 'rgba(196,36,48,.8)';
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * TAU + r() * 0.5,
            x0 = x + Math.cos(a) * rx,
            y0 = y + Math.sin(a) * ry;
          let px = x0,
            py = y0;
          c.lineWidth = 1.2 + r() * 1.2;
          c.beginPath();
          c.moveTo(px, py);
          for (let j = 0; j < 4; j++) {
            px += (x - px) * 0.22 + (r() - 0.5) * 9;
            py += (y - py) * 0.22 + (r() - 0.5) * 9;
            c.lineTo(px, py);
          }
          c.stroke();
        }
        c.fillStyle = '#4a3020';
        c.beginPath();
        c.arc(x + s * 5, y - ry - 6, 17, 0, TAU);
        c.fill(); // the bottom edge of the iris, just showing
        c.fillStyle = '#120c08';
        c.beginPath();
        c.arc(x + s * 5, y - ry - 10, 8, 0, TAU);
        c.fill();
        c.restore();
        c.strokeStyle = ink;
        c.lineWidth = 5;
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, TAU);
        c.stroke();
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(x - rx + 4, y - ry + 12);
        c.quadraticCurveTo(x, y - ry + 2, x + rx - 4, y - ry + 12);
        c.stroke(); // lid sagging over it
      } else if (eyes === 'blink') {
        c.strokeStyle = ink;
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(x - 24, y + 2);
        c.quadraticCurveTo(x, y + 14, x + 24, y + 2);
        c.stroke();
      } else if (eyes === 'clouded') {
        softOval(c, x, y + 5, 49, 38, [[0, 'rgba(22,17,19,.93)'], [.57, 'rgba(43,31,30,.77)'], [1, 'rgba(55,35,30,0)']]);
        const height = s < 0 ? 15 : 21;
        c.beginPath();
        c.ellipse(x, y + 4, 29, height, -s * .15, 0, TAU);
        c.fillStyle = '#a5a68a';
        c.fill();
        c.lineWidth = 5;
        c.strokeStyle = '#281f1a';
        c.stroke();
        c.save();
        c.clip();
        c.beginPath();
        c.ellipse(x - 6, y + 2, 15, 17, 0, 0, TAU);
        c.fillStyle = '#747c69';
        c.fill();
        softOval(c, x - 6, y, 16, 17, [[0, '#d7d7b9'], [.6, 'rgba(187,192,167,.82)'], [1, 'rgba(136,152,134,0)']]);
        c.restore();
        c.beginPath();
        c.moveTo(x - 28, y + 3);
        c.quadraticCurveTo(x, y - height - 4, x + 27, y + 3);
        c.lineWidth = 5;
        c.stroke();
      } else if (eyes === 'dead') {
        // sunken, shut
        c.fillStyle = 'rgba(70,45,45,.3)';
        c.beginPath();
        c.ellipse(x, y + 4, 31, 25, 0, 0, TAU);
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(x - 22, y - 1);
        c.quadraticCurveTo(x, y + 11, x + 22, y - 1);
        c.stroke();
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(x - 14, y + 13);
        c.quadraticCurveTo(x, y + 19, x + 14, y + 13);
        c.stroke();
      }
    }
    if (M.squirt) {
      for (const s of [-1, 1]) {
        const x0 = 128 + s * (eyeX + 20),
          y0 = eyeY + 4;
        c.strokeStyle = 'rgba(80,170,245,.9)';
        c.lineWidth = 9;
        c.beginPath();
        c.moveTo(x0, y0);
        c.quadraticCurveTo(x0 + s * 20, y0 - 24, x0 + s * 34, y0 - 4);
        c.stroke();
        c.strokeStyle = 'rgba(200,235,255,.9)';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(x0 + s * 3, y0 - 4);
        c.quadraticCurveTo(x0 + s * 19, y0 - 21, x0 + s * 30, y0 - 7);
        c.stroke();
        c.fillStyle = 'rgba(110,196,255,.95)';
        c.strokeStyle = 'rgba(40,120,200,.8)';
        c.lineWidth = 2.5;
        for (const [dx, dy, r] of [[38, 10, 6.5], [42, 28, 5], [30, 32, 4]]) {
          c.beginPath();
          c.arc(x0 + s * dx, y0 + dy, r, 0, TAU);
          c.fill();
          c.stroke();
        }
      }
    }
    if (M.tears && !M.squirt) {
      const closed = eyes === 'squeeze' || eyes === 'happy';
      c.fillStyle = `rgba(110,196,255,${0.88 * M.tears})`;
      c.strokeStyle = `rgba(40,120,200,${0.7 * M.tears})`;
      c.lineWidth = 2.5;
      for (const s of [-1, 1]) {
        const x = 128 + s * (eyeX + (closed ? 20 : 6)),
          y0 = eyeY + (closed ? 8 : 30);
        c.beginPath();
        c.moveTo(x - 5, y0);
        c.quadraticCurveTo(x - 8, y0 + 26, x - 4, y0 + 40);
        c.lineTo(x + 4, y0 + 40);
        c.quadraticCurveTo(x + 8, y0 + 26, x + 5, y0);
        c.closePath();
        c.fill();
        c.beginPath();
        c.arc(x, y0 + 44, 7.5, 0, TAU);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,.75)';
        c.beginPath();
        c.arc(x - 2.5, y0 + 41.5, 2.4, 0, TAU);
        c.fill();
        c.fillStyle = `rgba(110,196,255,${0.88 * M.tears})`;
      }
    }
    c.strokeStyle = ink;
    c.lineWidth = 8;
    for (const s of [-1, 1]) {
      const x = 128 + s * eyeX;
      c.beginPath();
      if (M.brows === 'up') {
        c.moveTo(x - 22, 34);
        c.quadraticCurveTo(x, 20, x + 22, 34);
      } else if (M.brows === 'high') {
        c.moveTo(x - 22, 24);
        c.quadraticCurveTo(x, 6, x + 22, 24);
      } else if (M.brows === 'worry') {
        c.moveTo(x + s * 24, 40);
        c.lineTo(x - s * 20, 21);
      } else if (M.brows === 'push') {
        c.moveTo(x + s * 22, 24);
        c.lineTo(x - s * 20, 38);
      } else if (M.brows === 'agony') {
        c.lineWidth = 10;
        c.moveTo(x + s * 30, 44);
        c.quadraticCurveTo(x, 34, x - s * 22, 12);
      }
      c.stroke();
      c.lineWidth = 8;
    }
    if (M.brows === 'agony') {
      c.lineWidth = 4.5;
      c.beginPath();
      for (const dx of [-7, 7]) {
        c.moveTo(128 + dx, 22);
        c.lineTo(128 + dx * 0.6, 46);
      }
      c.stroke();
    }
    const mx = 128,
      my = 154;
    c.lineWidth = 7;
    c.strokeStyle = ink;
    c.fillStyle = '#5a1f1a';
    if (M.mouth === 'smile') {
      c.beginPath();
      c.moveTo(mx - 24, my - 8);
      c.quadraticCurveTo(mx, my + 16, mx + 24, my - 8);
      c.stroke();
    } else if (M.mouth === 'grin' || M.mouth === 'pant' || M.mouth === 'scream') {
      c.beginPath();
      if (M.mouth === 'grin') {
        c.moveTo(mx - 30, my - 14);
        c.quadraticCurveTo(mx, my - 10, mx + 30, my - 14);
        c.quadraticCurveTo(mx + 26, my + 26, mx, my + 26);
        c.quadraticCurveTo(mx - 26, my + 26, mx - 30, my - 14);
      } else if (M.mouth === 'pant') c.ellipse(mx, my + 4, 21, 22, 0, 0, TAU);else c.ellipse(mx, my + 4, 17, 26, 0, 0, TAU);
      c.closePath();
      c.fill();
      c.stroke();
      c.save();
      c.clip();
      c.fillStyle = '#ff7b86';
      c.beginPath();
      c.ellipse(mx + (M.mouth === 'pant' ? 4 : 0), my + 26, 18, 14, 0, 0, TAU);
      c.fill();
      c.restore();
    } else if (M.mouth === 'o') {
      c.beginPath();
      c.ellipse(mx, my, 11, 14, 0, 0, TAU);
      c.fill();
      c.stroke();
    } else if (M.mouth === 'wavy' || M.mouth === 'wavyOpen') {
      if (M.mouth === 'wavyOpen') {
        c.beginPath();
        c.ellipse(mx, my + 2, 22, 11, 0, 0, TAU);
        c.fill();
      }
      c.beginPath();
      c.moveTo(mx - 28, my);
      for (let i = 1; i <= 4; i++) c.quadraticCurveTo(mx - 28 + i * 14 - 7, my + (i % 2 ? -8 : 8), mx - 28 + i * 14, my);
      c.stroke();
    } else if (M.mouth === 'frown') {
      c.beginPath();
      c.moveTo(mx - 22, my + 10);
      c.quadraticCurveTo(mx, my - 12, mx + 22, my + 10);
      c.stroke();
    } else if (M.mouth === 'grit') {
      // clenched teeth
      roundRectPath(c, mx - 34, my - 13, 68, 28, 11);
      c.fillStyle = '#fffdf6';
      c.fill();
      c.lineWidth = 6;
      c.stroke();
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(mx - 32, my + 1);
      c.lineTo(mx + 32, my + 1);
      for (const dx of [-17, 0, 17]) {
        c.moveTo(mx + dx, my - 11);
        c.lineTo(mx + dx, my + 13);
      }
      c.stroke();
    } else if (M.mouth === 'howl') {
      // wide open, lopsided, upper teeth and tongue showing
      c.beginPath();
      c.moveTo(mx - 34, my - 26);
      c.quadraticCurveTo(mx, my - 36, mx + 36, my - 30);
      c.quadraticCurveTo(mx + 50, my + 6, mx + 38, my + 34);
      c.quadraticCurveTo(mx, my + 46, mx - 40, my + 32);
      c.quadraticCurveTo(mx - 50, my, mx - 34, my - 26);
      c.closePath();
      c.fillStyle = '#4a1414';
      c.fill();
      c.lineWidth = 7.5;
      c.stroke();
      c.save();
      c.clip();
      c.fillStyle = '#fffdf6';
      c.beginPath();
      c.moveTo(mx - 44, my - 40);
      c.lineTo(mx + 44, my - 40);
      c.lineTo(mx + 42, my - 16);
      c.quadraticCurveTo(mx, my - 9, mx - 42, my - 14);
      c.closePath();
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 3;
      c.beginPath();
      for (const dx of [-22, -7, 8, 23]) {
        c.moveTo(mx + dx, my - 34);
        c.lineTo(mx + dx + 1, my - 12);
      }
      c.stroke();
      c.fillStyle = '#ff6f7e';
      c.beginPath();
      c.ellipse(mx + 4, my + 34, 30, 17, -0.08, 0, TAU);
      c.fill();
      c.strokeStyle = '#c8414f';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(mx + 4, my + 22);
      c.lineTo(mx + 4, my + 36);
      c.stroke();
      c.restore();
    } else if (M.mouth === 'gritWide') {
      // teeth clenched hard, lips pulled back
      roundRectPath(c, mx - 44, my - 17, 88, 34, 13);
      c.fillStyle = '#fffdf6';
      c.fill();
      c.lineWidth = 7;
      c.strokeStyle = ink;
      c.stroke();
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(mx - 42, my);
      c.lineTo(mx + 42, my);
      for (const dx of [-24, -8, 8, 24]) {
        c.moveTo(mx + dx, my - 15);
        c.lineTo(mx + dx, my + 15);
      }
      c.stroke();
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(mx - 50, my - 10);
      c.lineTo(mx - 58, my - 18);
      c.moveTo(mx + 50, my - 10);
      c.lineTo(mx + 58, my - 18);
      c.stroke();
    } else if (M.mouth === 'smileWobble') {
      // a smile that does not hold
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(mx - 31, my - 7);
      c.bezierCurveTo(mx - 20, my + 5, mx - 12, my + 1, mx - 5, my + 8);
      c.bezierCurveTo(mx + 2, my + 13, mx + 15, my + 3, mx + 31, my - 7);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(mx + 31, my - 7);
      c.lineTo(mx + 36, my - 12);
      c.moveTo(mx - 31, my - 7);
      c.lineTo(mx - 35, my - 3);
      c.stroke();
    } else if (M.mouth === 'gape') {
      // jaw hanging open, tongue lolling out of one corner, a string of drool
      c.beginPath();
      c.moveTo(mx - 27, my - 20);
      c.quadraticCurveTo(mx + 4, my - 27, mx + 31, my - 15);
      c.quadraticCurveTo(mx + 37, my + 12, mx + 9, my + 25);
      c.quadraticCurveTo(mx - 22, my + 26, mx - 33, my + 8);
      c.quadraticCurveTo(mx - 37, my - 8, mx - 27, my - 20);
      c.closePath();
      c.fillStyle = '#3c1010';
      c.fill();
      c.lineWidth = 7;
      c.strokeStyle = ink;
      c.stroke();
      c.fillStyle = '#f2707d';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(mx + 2, my + 8);
      c.quadraticCurveTo(mx + 10, my + 36, mx + 25, my + 34);
      c.quadraticCurveTo(mx + 37, my + 30, mx + 30, my + 4);
      c.closePath();
      c.fill();
      c.stroke();
      c.strokeStyle = '#c23e4c';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(mx + 17, my + 12);
      c.quadraticCurveTo(mx + 19, my + 24, mx + 23, my + 30);
      c.stroke();
      c.strokeStyle = 'rgba(160,205,240,.85)';
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(mx - 28, my + 10);
      c.quadraticCurveTo(mx - 33, my + 22, mx - 31, my + 31);
      c.stroke();
      c.fillStyle = 'rgba(190,225,250,.95)';
      c.strokeStyle = 'rgba(90,150,210,.8)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(mx - 31, my + 33, 5, 0, TAU);
      c.fill();
      c.stroke();
    } else if (M.mouth === 'flat') {
      c.lineWidth = 6.5;
      c.beginPath();
      c.moveTo(mx - 19, my + 3);
      c.quadraticCurveTo(mx + 2, my - 1, mx + 19, my + 7);
      c.stroke();
    } else if (M.mouth === 'beam') {
      // wide open, from ear to ear
      c.beginPath();
      c.moveTo(mx - 40, my - 16);
      c.quadraticCurveTo(mx, my - 9, mx + 40, my - 16);
      c.quadraticCurveTo(mx + 34, my + 34, mx, my + 35);
      c.quadraticCurveTo(mx - 34, my + 34, mx - 40, my - 16);
      c.closePath();
      c.fillStyle = '#5a1f1a';
      c.fill();
      c.lineWidth = 7;
      c.stroke();
      c.save();
      c.clip();
      c.fillStyle = '#fffdf6';
      c.fillRect(mx - 40, my - 20, 80, 12);
      c.fillStyle = '#ff7b86';
      c.beginPath();
      c.ellipse(mx, my + 34, 24, 16, 0, 0, TAU);
      c.fill();
      c.restore();
    } else if (M.mouth === 'slack') {
      c.beginPath();
      c.ellipse(mx + 5, my + 4, 13, 9, 0.25, 0, TAU);
      c.fill();
      c.lineWidth = 5;
      c.stroke();
    }
    if (M.lines) {
      c.strokeStyle = ink;
      c.lineWidth = 4.5;
      for (const s of [-1, 1]) for (const [y, l] of [[100, 16], [124, 22], [148, 16]]) {
        c.beginPath();
        c.moveTo(128 + s * 108, y - 6);
        c.quadraticCurveTo(128 + s * (112 + l * 0.4), y, 128 + s * 108, y + 6 + l * 0.2);
        c.stroke();
      }
    }
    if (M.kira) {
      // little glints beside the face
      const star = (x, y, r) => {
        c.beginPath();
        c.moveTo(x, y - r);
        c.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
        c.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
        c.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
        c.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
        c.closePath();
        c.fillStyle = '#fffbe2';
        c.fill();
        c.lineWidth = 3;
        c.strokeStyle = 'rgba(42,29,21,.8)';
        c.stroke();
      };
      star(24, 26, 20);
      star(236, 34, 15);
      star(244, 150, 10);
    }
    if (M.sweat) {
      const x = 222,
        y = 22;
      c.fillStyle = '#a9dcff';
      c.strokeStyle = '#3f8fd0';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x, y - 18);
      c.quadraticCurveTo(x + 13, y + 1, x + 9, y + 7);
      c.arc(x, y + 5, 10, 0.2, Math.PI - 0.2);
      c.quadraticCurveTo(x - 13, y + 1, x, y - 18);
      c.fill();
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.ellipse(x - 3.5, y + 3, 2.6, 4.5, -0.3, 0, TAU);
      c.fill();
    }
    c.restore();
  }
  function faceMat(mood, blink) {
    const key = mood + (blink ? '_b' : '');
    if (faceCache.has(key)) return faceCache.get(key);
    const tex = canvasTex(256, 256, c => {
      drawFace(c, mood, blink);
      clearFaceBorder(c);
    }, {
      aniso: 8
    });
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    faceCache.set(key, m);
    return m;
  }
  const FACE_GEO = (() => {
    const g = new THREE.PlaneGeometry(1, 0.75);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.125 + uv.getY(i) * 0.75);
    g.rotateX(-Math.PI / 2);
    return g;
  })();
  const PUPIL_GEO = (() => {
    const g = new THREE.CircleGeometry(1, 24);
    g.rotateX(-Math.PI / 2);
    return g;
  })();
  // pupils are drawn after the (transparent) face picture, otherwise its white eyes paint over them
  const PUPIL_MAT = new THREE.MeshBasicMaterial({
    color: 0x1e1510,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    depthWrite: false
  });
  const SHINE_MAT = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
    depthWrite: false
  });
  const LIMB_GEO = new THREE.CylinderGeometry(1, 1, 1, 10);
  LIMB_GEO.translate(0, 0.5, 0);
  const BALL_GEO = new THREE.SphereGeometry(1, 14, 10);
  const UP = V3(0, 1, 0);
  function shadowTexture(p) {
    const S = 128,
      pad = 1.1,
      W = p.w + pad * 2,
      Hh = p.h + pad * 2;
    const c = makeCanvas(S, S),
      ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    for (const [x, y] of p.cells) ctx.fillRect((x + pad + 0.06) / W * S, (y + pad + 0.06) / Hh * S, 0.88 / W * S, 0.88 / Hh * S);
    const img = ctx.getImageData(0, 0, S, S),
      a = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) a[i] = img.data[i * 4 + 3];
    const tmp = new Float32Array(S * S),
      rad = Math.max(2, Math.round(S * 0.42 / Math.max(W, Hh)));
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < S; y++) {
        let acc = 0;
        for (let x = -rad; x <= rad; x++) acc += a[y * S + clamp(x, 0, S - 1)];
        for (let x = 0; x < S; x++) {
          tmp[y * S + x] = acc / (2 * rad + 1);
          acc += a[y * S + Math.min(S - 1, x + rad + 1)] - a[y * S + Math.max(0, x - rad)];
        }
      }
      for (let x = 0; x < S; x++) {
        let acc = 0;
        for (let y = -rad; y <= rad; y++) acc += tmp[clamp(y, 0, S - 1) * S + x];
        for (let y = 0; y < S; y++) {
          a[y * S + x] = acc / (2 * rad + 1);
          acc += tmp[Math.min(S - 1, y + rad + 1) * S + x] - tmp[Math.max(0, y - rad) * S + x];
        }
      }
    }
    for (let i = 0; i < S * S; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 0;
      img.data[i * 4 + 3] = a[i];
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    keepPixels(t);
    return {
      tex: t,
      W,
      H: Hh
    };
  }

  /* ---------- 5b. the inside of a block (cut surface) ---------- */
  const fleshCache = new Map();
  const fleshColorCache = new Map();
  function fleshColors(ci) {
    if (fleshColorCache.has(ci)) return fleshColorCache.get(ci);
    const base = new THREE.Color(PALETTE[ci]),
      bh = {};
    base.getHSL(bh);
    const raw = base.clone().lerp(new THREE.Color('#d4243f'), 0.32),
      hsl = {};
    raw.getHSL(hsl);
    const out = {
      base,
      deep: new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.05 + 0.12), Math.max(0.13, hsl.l * 0.42)),
      mid: new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s + 0.12), Math.min(0.6, hsl.l * 0.8)),
      light: new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 0.9 + 0.12), Math.min(0.78, hsl.l * 1.0 + 0.08)),
      juice: new THREE.Color().setHSL(bh.h, Math.min(1, bh.s * 1.05 + 0.05), Math.max(0.3, Math.min(0.6, bh.l * 0.8)))
    };
    fleshColorCache.set(ci, out);
    return out;
  }
  // under the painted shell a block is built like meat: painted shell, skin with pores, a thick band of fat in lobes,
  // raw muscle cut across its bundles with a seam of fat through it, vessels and a nerve, and a rib in every cell.
  // One texture repeat is one cell along the cut (u) and the full height of the slab (v: 0 bottom → 1 top).
  // The same pass writes a height map: the cut face is built as real relief from it, and it drives the fine bump.
  function meatColors(ci) {
    const base = new THREE.Color(PALETTE[ci]),
      tint = (hex, k) => new THREE.Color(hex).lerp(base, k);
    return {
      base,
      shell: base.clone().multiplyScalar(0.86),
      dermis: tint('#d99a8c', 0.1),
      fat: tint('#f0d9a6', 0.07),
      fatEdge: tint('#c99a5c', 0.1),
      fatY: tint('#e3bd6e', 0.06),
      meat: tint('#93222f', 0.2),
      meatDark: tint('#4a0b17', 0.16),
      meatLight: tint('#c4474f', 0.18),
      fascia: tint('#e6cfc8', 0.05),
      bone: new THREE.Color('#efe5cf'),
      boneEdge: new THREE.Color('#c8b48c'),
      marrow: tint('#7e2a2c', 0.1),
      periost: tint('#d58c86', 0.12)
    };
  }
  const meatCache = new Map(),
    meatJobs = new Map();
  function meatTextures(ci) {
    // finish whatever is left of this colour right now
    if (meatCache.has(ci)) return meatCache.get(ci);
    const j = meatJob(ci);
    while (!j.done) j.step(1e9);
    return meatCache.get(ci);
  }
  function meatJob(ci) {
    if (!meatJobs.has(ci)) meatJobs.set(ci, makeMeatJob(ci));
    return meatJobs.get(ci);
  }
  // the meat is painted a few rows at a time while nothing else is happening, so the first cut never stalls
  const meatQueue = [];
  let meatPumping = false;
  function queueMeat(cis, front) {
    for (const ci of cis) {
      if (meatCache.has(ci)) continue;
      const i = meatQueue.indexOf(ci);
      if (i >= 0) {
        if (!front) continue;
        meatQueue.splice(i, 1);
      }
      front ? meatQueue.unshift(ci) : meatQueue.push(ci);
    }
    if (meatPumping || !meatQueue.length) return;
    meatPumping = true;
    const schedule = () => window.requestIdleCallback ? window.requestIdleCallback(tick, {
      timeout: 150
    }) : setTimeout(tick, 40);
    const tick = dl => {
      while (meatQueue.length && meatCache.has(meatQueue[0])) meatQueue.shift();
      if (!meatQueue.length) {
        meatPumping = false;
        return;
      }
      const j = meatJob(meatQueue[0]);
      j.step(dl && dl.timeRemaining ? clamp(dl.timeRemaining() - 1, 2, 7) : 4);
      if (j.done) meatQueue.shift();
      schedule();
    };
    schedule();
  }
  function makeMeatJob(ci) {
    const W = 512,
      HT = 256,
      VS = 0.32,
      M = meatColors(ci),
      J = fleshColors(ci).juice,
      r = rngFrom(ci * 131 + 17);
    const C = c => [c.r, c.g, c.b],
      mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
      mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
    const cMeat = C(M.meat),
      cDark = C(M.meatDark),
      cLight = C(M.meatLight),
      cFascia = C(M.fascia),
      cFat = C(M.fat),
      cFatE = C(M.fatEdge),
      cDerm = C(M.dermis),
      cShell = C(M.shell);
    const cBone = C(M.bone),
      cBoneE = C(M.boneEdge),
      cMarrow = C(M.marrow),
      cPeri = C(M.periost),
      cJuice = C(J),
      cPore = [0.38, 0.2, 0.17],
      cHole = [0.22, 0.05, 0.06],
      cYellow = [0.86, 0.68, 0.33];
    const cArt = [0.94, 0.78, 0.76],
      cVein = [0.45, 0.25, 0.38],
      cNerve = [0.95, 0.9, 0.72];
    const hn = (x, y) => {
      let h = x * 374761393 + y * 668265263 | 0;
      h = Math.imul(h ^ h >>> 13, 1274126177);
      return ((h ^ h >>> 16) >>> 0) / 4294967296;
    };
    function worley(cw0, ch, rows) {
      // jittered-grid cells, tiling across the cell width
      const cols = Math.max(1, Math.round(1 / cw0)),
        cw = 1 / cols,
        n = cols * rows,
        sx = new Float32Array(n),
        sy = new Float32Array(n),
        rv = new Float32Array(n);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        sx[k] = (i + 0.12 + r() * 0.76) * cw;
        sy[k] = (j + 0.12 + r() * 0.76) * ch;
        rv[k] = r();
      }
      const out = [0, 0, 0];
      return {
        cw,
        rv,
        f(X, Y) {
          const ci0 = Math.floor(X / cw),
            cj = Math.floor(Y / ch);
          let f1 = 1e9,
            f2 = 1e9,
            id = 0;
          for (let dj = -1; dj <= 1; dj++) {
            const j = cj + dj;
            if (j < 0 || j >= rows) continue;
            for (let di = -1; di <= 1; di++) {
              let i = ci0 + di,
                off = 0;
              if (i < 0) {
                i += cols;
                off = -1;
              } else if (i >= cols) {
                i -= cols;
                off = 1;
              }
              const k = j * cols + i,
                dx = sx[k] + off - X,
                dy = sy[k] - Y,
                d = dx * dx + dy * dy;
              if (d < f1) {
                f2 = f1;
                f1 = d;
                id = k;
              } else if (d < f2) f2 = d;
            }
          }
          out[0] = Math.sqrt(f1);
          out[1] = Math.sqrt(f2);
          out[2] = id;
          return out;
        }
      };
    }
    const WM = worley(0.075, 0.06, 6),
      WS = worley(0.024, 0.02, 17),
      WF = worley(0.03, 0.026, 13),
      WB = worley(0.011, 0.011, 30);
    function vnoise(period) {
      // value noise that tiles across the cell; Y in the same units (cell widths)
      const rows = Math.ceil(VS * period) + 3,
        g = new Float32Array(period * rows);
      for (let i = 0; i < g.length; i++) g[i] = r();
      return (X, Y) => {
        const fx = X * period,
          fy = Y * period,
          ix = Math.floor(fx),
          iy = Math.floor(fy),
          tx = fx - ix,
          ty = fy - iy,
          sx = tx * tx * (3 - 2 * tx),
          sy = ty * ty * (3 - 2 * ty);
        const x0 = (ix % period + period) % period,
          x1 = (x0 + 1) % period,
          y0 = Math.min(rows - 1, Math.max(0, iy)),
          y1 = Math.min(rows - 1, y0 + 1);
        const a = g[y0 * period + x0],
          b = g[y0 * period + x1],
          c = g[y1 * period + x0],
          d = g[y1 * period + x1],
          ab = a + (b - a) * sx;
        return ab + (c + (d - c) * sx - ab) * sy;
      };
    }
    const NZ = [vnoise(7), vnoise(15), vnoise(31), vnoise(63)],
      NM = [vnoise(40), vnoise(81)];
    const fbm = (X, Y) => NZ[0](X, Y) * 0.5 + NZ[1](X, Y) * 0.27 + NZ[2](X, Y) * 0.15 + NZ[3](X, Y) * 0.08;
    const marb = (X, Y) => NM[0](X, Y) * 0.65 + NM[1](X, Y) * 0.35;
    const cMeatD = C(M.meatDark),
      cFatY = C(M.fatY);
    // layer boundaries along the cell (they tile: whole numbers of waves per cell)
    const ph = [r() * 6, r() * 6, r() * 6, r() * 6, r() * 6];
    const wv = (u, k1, a1, k2, a2, p) => Math.sin(u * TAU * k1 + p) * a1 + Math.sin(u * TAU * k2 + p * 1.7) * a2;
    const shellT = new Float32Array(W),
      dermT = new Float32Array(W),
      fatT = new Float32Array(W),
      fatB = new Float32Array(W),
      dermB = new Float32Array(W),
      shellB = new Float32Array(W),
      seamV = new Float32Array(W),
      seamW = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      shellT[x] = 0.942 + wv(u, 5, 0.003, 11, 0.002, ph[0]) + (hn(x, 7) - 0.5) * 0.007;
      shellB[x] = 0.058 + wv(u, 4, 0.003, 13, 0.002, ph[1]) + (hn(x, 9) - 0.5) * 0.007;
      dermT[x] = 0.89 + wv(u, 2, 0.008, 7, 0.004, ph[2]);
      dermB[x] = 0.11 + wv(u, 3, 0.007, 6, 0.004, ph[3]);
      fatT[x] = 0.745 + wv(u, 1, 0.03, 3, 0.014, ph[4]);
      fatB[x] = 0.245 + wv(u, 1, 0.024, 2, 0.013, ph[1] + 2);
      seamV[x] = 0.53 + wv(u, 2, 0.03, 5, 0.01, ph[2] + 1);
      seamW[x] = 0.016 + 0.018 * Math.sin(u * TAU * 2 + ph[3]) + 0.006 * Math.sin(u * TAU * 7);
    }
    // the rib, its vessels and nerve, and beads of juice that have seeped out
    const bone = {
      x: 0.5 + (r() - 0.5) * 0.07,
      y: (0.49 + (r() - 0.5) * 0.04) * VS,
      rx: 0.072,
      ry: 0.058
    };
    const ves = []; // kind 0 artery (thick pale wall), 1 vein (thin dark wall, squashed), 2 small, 3 nerve
    const around = (a, d) => ({
      x: bone.x + Math.cos(a) * bone.rx * d,
      y: bone.y + Math.sin(a) * bone.ry * d
    });
    {
      const a = r() * TAU;
      const p1 = around(a, 1.55),
        p2 = around(a + 0.55, 1.75),
        p3 = around(a - 0.5, 1.6);
      ves.push(_objectSpread(_objectSpread({}, p1), {}, {
        k: 0,
        ro: 0.0155,
        ri: 0.0085,
        sq: 1
      }), _objectSpread(_objectSpread({}, p2), {}, {
        k: 1,
        ro: 0.019,
        ri: 0.0155,
        sq: 0.55
      }), _objectSpread(_objectSpread({}, p3), {}, {
        k: 3,
        ro: 0.0105,
        ri: 0,
        sq: 1
      }));
    }
    for (let i = 0; i < 2; i++) {
      const x = (i + 0.2 + r() * 0.6) / 2,
        y = (i ? 0.82 + r() * 0.04 : 0.16 + r() * 0.04) * VS;
      ves.push({
        x,
        y,
        k: 2,
        ro: 0.0095,
        ri: 0.0045,
        sq: 0.8
      });
    }
    {
      const x = (bone.x + 0.5 + r() * 0.2) % 1,
        y = (0.4 + r() * 0.1) * VS;
      ves.push({
        x,
        y,
        k: 1,
        ro: 0.014,
        ri: 0.011,
        sq: 0.6
      });
    }
    const beads = [];
    for (let i = 0; i < 26; i++) {
      const v = ves[r() * ves.length | 0];
      const a = r() * TAU,
        d = v.ro * (1.3 + r() * 2.6);
      beads.push({
        x: (v.x + Math.cos(a) * d + 1) % 1,
        y: v.y + Math.sin(a) * d * 0.8,
        rr: 0.0028 + r() * 0.0048
      });
    }
    for (let i = 0; i < 18; i++) beads.push({
      x: r(),
      y: (0.3 + r() * 0.42) * VS,
      rr: 0.002 + r() * 0.0035
    });
    const cv = makeCanvas(W, HT),
      cx = cv.getContext('2d'),
      img = cx.createImageData(W, HT),
      D = img.data,
      HF = new Float32Array(W * HT);
    let rowAt = 0;
    const job = {
      done: false,
      step(budget) {
        const t0 = performance.now();
        while (rowAt < HT) {
          row(rowAt++);
          if (performance.now() - t0 > budget) break;
        }
        if (rowAt >= HT && !job.done) {
          finish();
          job.done = true;
        }
      }
    };
    return job;
    function row(py) {
      const v = 1 - (py + 0.5) / HT,
        Y = v * VS;
      for (let px = 0; px < W; px++) {
        const X = (px + 0.5) / W,
          n1 = hn(px, py),
          n2 = hn(px + 911, py + 37);
        let col, h;
        // layers
        if (v >= shellT[px] || v <= shellB[px]) {
          const edge = Math.min(Math.abs(v - shellT[px]), Math.abs(v - shellB[px]));
          col = mul(cShell, 0.92 + 0.12 * (edge > 0.02 ? 1 : edge / 0.02));
          h = 0.4;
          if (edge < 0.004) {
            col = mix(col, [1, 1, 1], 0.35);
          }
        } else if (v >= dermT[px] || v <= dermB[px]) {
          col = mul(cDerm, 0.94 + n1 * 0.1);
          h = 0.5;
          const pg = 0.0105,
            gi = Math.floor(X / pg),
            gj = Math.floor(Y / pg),
            pr = hn(gi * 7 + 3, gj * 13 + 5); // pores, one in some of the grid cells
          if (pr < 0.55) {
            const cxp = (gi + 0.5 + (hn(gi, gj) - 0.5) * 0.5) * pg,
              cyp = (gj + 0.5 + (hn(gj, gi) - 0.5) * 0.5) * pg,
              d = Math.hypot(X - cxp, Y - cyp);
            if (d < 0.0022 + pr * 0.0018) {
              col = mix(col, cPore, 0.85);
              h = 0.28;
            } else if (d < 0.0042) col = mul(col, 0.9);
          }
        } else if (v >= fatT[px] || v <= fatB[px]) {
          // fat: greasy, blotchy yellow-white in soft lobes, a little pink where it is thin
          const f = WF.f(X, Y),
            gap = f[1] - f[0],
            dome = 1 - Math.min(1, f[0] / (WF.cw * 0.62)),
            nb = fbm(X + 3.1, Y);
          col = mix(cFat, cFatY, clamp((nb - 0.35) * 1.4) * 0.75);
          col = mix(col, cDerm, clamp((fbm(X + 7.7, Y + 1.3) - 0.62) * 3) * 0.35);
          col = mul(col, 0.93 + 0.07 * dome + 0.04 * n1);
          h = 0.58 + 0.05 * dome;
          if (gap < 0.0018) {
            col = mix(col, cFatE, 0.4 * (1 - gap / 0.0018));
            h -= 0.05;
          }
          if (n2 > 0.985) col = mix(col, [1, 1, 1], 0.75); // grease shine
          const bd = Math.min(Math.abs(v - fatT[px]), Math.abs(v - fatB[px]));
          if (bd < 0.014) {
            col = mix(col, cFascia, 0.7 * (1 - bd / 0.014));
            h = 0.46;
          } // the sheet between fat and muscle
        } else {
          // raw muscle cut across: dark wet bundles of every size, thin pale film between them, flecks of fat through it
          const f = WM.f(X, Y),
            id = f[2],
            gap = f[1] - f[0],
            f2 = WS.f(X, Y),
            gap2 = f2[1] - f2[0],
            dome = 1 - Math.min(1, f2[0] / (WS.cw * 0.7)),
            nb = fbm(X, Y);
          col = mix(cMeatD, cLight, clamp(0.12 + 0.62 * nb + 0.3 * (WM.rv[id] - 0.5) + 0.18 * (WS.rv[f2[2]] - 0.5)));
          col = mul(col, 0.86 + 0.16 * dome + 0.08 * (n1 - 0.5));
          h = 0.55 + 0.05 * dome + 0.03 * nb;
          if (gap2 < 0.0011) {
            col = mul(col, 0.78);
            h -= 0.04;
          }
          if (gap < 0.0017) {
            const k = 1 - gap / 0.0017;
            col = mix(col, cFascia, 0.42 * k);
            h -= 0.1 * k;
          }
          const mb = marb(X, Y);
          if (mb > 0.73) {
            const k = clamp((mb - 0.73) / 0.06);
            col = mix(col, cFat, k * 0.9);
            h += 0.03 * k;
          } // marbling
          if (n2 > 0.982 && dome > 0.45) col = mix(col, [1, 0.96, 0.96], 0.8); // wet glints on the bulges
          const sd = Math.abs(v - seamV[px]) * VS,
            sw = seamW[px] * VS * 0.5;
          if (sw > 0.0012 && sd < sw) {
            const k = sd / sw;
            col = mix(cFat, cFatE, 0.25 * k + 0.1 * n2);
            h = 0.6 - 0.05 * k;
          } else if (sw > 0.0012 && sd < sw + 0.0025) {
            col = mix(col, cFascia, 0.5);
            h = 0.47;
          }
          const bd = Math.min(Math.abs(v - fatT[px]), Math.abs(v - fatB[px]));
          if (bd < 0.014) {
            col = mix(col, cFascia, 0.6 * (1 - bd / 0.014));
            h = Math.min(h, 0.44 + bd * 6);
          }
        }
        // the rib
        const bx = X - bone.x,
          by = Y - bone.y,
          dB = Math.sqrt((bx / bone.rx) ** 2 + (by / bone.ry) ** 2);
        if (dB < 1.34) {
          if (dB < 0.6) {
            // marrow: spongy, dark, with yellow fat in it
            const f = WB.f(X, Y),
              hole = f[0] < WB.cw * 0.36;
            col = hole ? mix(cHole, cMarrow, 0.25 + n1 * 0.2) : mix(cMarrow, [0.78, 0.42, 0.36], 0.35 + 0.3 * WB.rv[f[2]]);
            if (!hole && WB.rv[f[2]] > 0.86) col = mix(col, cYellow, 0.7);
            h = hole ? 0.32 : 0.5;
          } else if (dB < 1.0) {
            // compact bone with fine rings
            const k = (dB - 0.6) / 0.4;
            col = mix(cBone, cBoneE, 0.2 + 0.5 * k * k);
            col = mul(col, 0.95 + 0.05 * Math.sin(dB * 70) + 0.04 * n1);
            h = 0.95 - 0.12 * k;
            if (dB < 0.64) col = mix(col, cBoneE, 0.6);
          } else if (dB < 1.1) {
            col = mix(cPeri, col, 0.15);
            h = 0.72;
          } else {
            col = mix(col, cDark, 0.35 * (1 - (dB - 1.1) / 0.24));
            h = Math.min(h, 0.5);
          }
        }
        // vessels and the nerve
        for (const q of ves) {
          let dx = X - q.x;
          if (dx > 0.5) dx -= 1;else if (dx < -0.5) dx += 1;
          const dy = (Y - q.y) / q.sq,
            d = Math.sqrt(dx * dx + dy * dy);
          if (d > q.ro * 1.9) continue;
          if (q.k === 3) {
            if (d < q.ro) {
              col = mix(cNerve, [0.8, 0.7, 0.5], hn(Math.floor(X / 0.0024), Math.floor(Y / 0.0024)) < 0.35 ? 0.55 : 0.1);
              h = 0.72;
            } else {
              col = mix(col, cFascia, 0.4 * (1 - (d - q.ro) / (q.ro * 0.9)));
            }
            continue;
          }
          if (d < q.ri) {
            // the open lumen: full of the block's own juice, glistening
            const hl = Math.hypot(dx + q.ri * 0.35, dy - q.ri * 0.35) < q.ri * 0.35;
            col = hl ? mix(cJuice, [1, 1, 1], 0.7) : mul(cJuice, 0.55 + 0.45 * (1 - d / q.ri));
            h = 0.14;
          } else if (d < q.ro) {
            col = q.k === 1 ? mul(cVein, 0.9 + n1 * 0.2) : mul(cArt, 0.92 + n1 * 0.1);
            h = q.k === 1 ? 0.56 : 0.76;
          } else {
            col = mix(col, mix(cJuice, cDark, 0.4), 0.45 * (1 - (d - q.ro) / (q.ro * 0.9)));
          } // juice bleeding into the meat around it
        }
        HF[py * W + px] = h;
        const o = (py * W + px) * 4;
        D[o] = clamp(col[0], 0, 1) * 255;
        D[o + 1] = clamp(col[1], 0, 1) * 255;
        D[o + 2] = clamp(col[2], 0, 1) * 255;
        D[o + 3] = 255;
      }
    }
    function finish() {
      // beads of juice standing on the surface
      for (const b of beads) {
        const x0 = b.x * W,
          y0 = (1 - b.y / VS) * HT,
          rx = b.rr * W,
          ry = b.rr / VS * HT;
        for (let py = Math.max(0, Math.floor(y0 - ry)); py <= Math.min(HT - 1, Math.ceil(y0 + ry)); py++) for (let pxx = Math.floor(x0 - rx); pxx <= Math.ceil(x0 + rx); pxx++) {
          const px = (pxx + W) % W,
            dx = (pxx + 0.5 - x0) / rx,
            dy = (py + 0.5 - y0) / ry,
            d = dx * dx + dy * dy;
          if (d > 1) continue;
          const o = (py * W + px) * 4,
            hl = (dx + 0.35) ** 2 + (dy + 0.35) ** 2 < 0.09,
            c = hl ? mix(cJuice, [1, 1, 1], 0.75) : mul(cJuice, 0.75 + 0.25 * (1 - d));
          D[o] = c[0] * 255;
          D[o + 1] = c[1] * 255;
          D[o + 2] = c[2] * 255;
          HF[py * W + px] = Math.max(HF[py * W + px], 0.62 + 0.06 * (1 - d));
        }
      }
      cx.putImageData(img, 0, 0);
      // fine red threads through the fat
      cx.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        const top = r() < 0.55,
          y0 = (1 - (top ? 0.79 + r() * 0.08 : 0.15 + r() * 0.07)) * HT;
        let x = r() * W,
          y = y0;
        cx.strokeStyle = `rgba(${150 + r() * 40 | 0},${40 + r() * 30 | 0},${50 + r() * 30 | 0},${0.35 + r() * 0.3})`;
        cx.lineWidth = 0.6 + r() * 1.1;
        cx.beginPath();
        cx.moveTo(x, y);
        for (let j = 0; j < 5; j++) {
          x += 8 + r() * 22;
          y += (r() - 0.5) * 7;
          cx.lineTo(x, y);
        }
        cx.stroke();
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = Math.min(8, MAX_ANISO);
      keepPixels(tex);
      // half-size height map: the relief of the cut face, and the fine bump on it
      const hw = W / 2,
        hh = HT / 2,
        H = new Float32Array(hw * hh),
        bc = makeCanvas(hw, hh),
        bx2 = bc.getContext('2d'),
        bimg = bx2.createImageData(hw, hh);
      for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
        const i = y * 2 * W + x * 2,
          hv = (HF[i] + HF[i + 1] + HF[i + W] + HF[i + W + 1]) / 4;
        H[y * hw + x] = hv;
        const o = (y * hw + x) * 4;
        bimg.data[o] = bimg.data[o + 1] = bimg.data[o + 2] = clamp(hv, 0, 1) * 255;
        bimg.data[o + 3] = 255;
      }
      bx2.putImageData(bimg, 0, 0);
      const bump = new THREE.CanvasTexture(bc);
      bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
      keepPixels(bump);
      const out = {
        tex,
        bump,
        H,
        hw,
        hh,
        vessels: ves.filter(q => q.k <= 1).map(q => ({
          u: q.x,
          v: q.y / VS
        })),
        bone: {
          u: bone.x,
          v: bone.y / VS,
          ru: bone.rx,
          rv: bone.ry / VS
        },
        all: ves.map(q => ({
          u: q.x,
          v: q.y / VS,
          k: q.k
        }))
      };
      meatCache.set(ci, out);
      meatJobs.delete(ci);
    }
  }
  function meatHeight(T, u, v) {
    // bilinear, u wraps per cell
    const x = (u % 1 + 1) % 1 * T.hw - 0.5,
      y = clamp((1 - v) * T.hh - 0.5, 0, T.hh - 1.001),
      x0 = Math.floor(x),
      y0 = Math.floor(y),
      fx = x - x0,
      fy = y - y0;
    const X0 = (x0 + T.hw) % T.hw,
      X1 = (x0 + 1 + T.hw) % T.hw,
      H = T.H,
      w = T.hw;
    return (H[y0 * w + X0] * (1 - fx) + H[y0 * w + X1] * fx) * (1 - fy) + (H[(y0 + 1) * w + X0] * (1 - fx) + H[(y0 + 1) * w + X1] * fx) * fy;
  }
  function fleshMat(ci) {
    if (fleshCache.has(ci)) return fleshCache.get(ci);
    const T = meatTextures(ci),
      M = meatColors(ci);
    const m = new THREE.MeshPhysicalMaterial({
      map: T.tex,
      bumpMap: T.bump,
      bumpScale: 0.026,
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      envMap: ENV,
      envMapIntensity: 0.45,
      emissive: M.meatDark.clone().multiplyScalar(0.1)
    });
    fleshCache.set(ci, m);
    return m;
  }
  const LIP_TEX = canvasTex(256, 32, (c, w, h) => {
    const r = rngFrom(31337);
    c.clearRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      const d = h * (0.4 + 0.5 * r()) * (0.75 + 0.25 * Math.sin(x * 0.11));
      const g = c.createLinearGradient(0, 0, 0, d);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, 'rgba(255,255,255,.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(x, 0, 2, d);
    }
    for (let i = 0; i < 90; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(80,80,80,.55)' : 'rgba(255,255,255,1)';
      c.fillRect(r() * w, r() * h * 0.5, 1 + r() * 2, 1 + r() * 2);
    }
  }, {
    repeat: true
  });
  const lipCache = new Map();
  function lipMat(ci) {
    // seen from above: the paint torn back from the cut, raw meat at the edge, fat and the underside of the skin further in
    if (lipCache.has(ci)) return lipCache.get(ci);
    const M = meatColors(ci),
      hex = col => '#' + col.getHexString();
    const tex = canvasTex(256, 64, (c, w, h) => {
      const r = rngFrom(ci * 97 + 5);
      c.clearRect(0, 0, w, h);
      const raw = [];
      for (let x = 0; x <= w + 4; x += 4) raw.push(0.42 + 0.36 * r() + (r() < 0.12 ? 0.2 : 0)); // the torn border: soft and uneven, deeper where a flap tore off
      const reach = raw.map((v, i) => {
        var _raw, _raw2;
        return h * Math.min(0.97, v * 0.5 + ((_raw = raw[i - 1]) !== null && _raw !== void 0 ? _raw : v) * 0.25 + ((_raw2 = raw[i + 1]) !== null && _raw2 !== void 0 ? _raw2 : v) * 0.25);
      });
      const path = () => {
        c.beginPath();
        c.moveTo(0, h + 1);
        for (let i = 0; i < reach.length; i++) c.lineTo(i * 4, h - reach[i]);
        c.lineTo(w + 4, h + 1);
        c.closePath();
      };
      c.save();
      path();
      c.clip();
      const g = c.createLinearGradient(0, h, 0, 0);
      g.addColorStop(0, hex(M.meatDark));
      g.addColorStop(0.14, hex(M.meat));
      g.addColorStop(0.36, hex(M.meat.clone().lerp(M.meatLight, 0.3)));
      g.addColorStop(0.55, hex(M.fat.clone().lerp(M.fatY, 0.4)));
      g.addColorStop(0.8, hex(M.dermis));
      g.addColorStop(1, hex(M.dermis.clone().multiplyScalar(0.9)));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.lineCap = 'round';
      for (let i = 0; i < 220; i++) {
        const x = r() * w,
          y = h * (0.45 + r() * 0.55),
          l = 4 + r() * 16;
        c.strokeStyle = r() < 0.5 ? 'rgba(70,10,20,.3)' : 'rgba(255,170,170,.25)';
        c.lineWidth = 0.6 + r() * 1.2;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + (r() - 0.5) * 3, y - l * 0.3);
        c.stroke();
      }
      for (let i = 0; i < 46; i++) {
        const x = r() * w,
          y = h * (0.3 + r() * 0.35),
          rx = 2 + r() * 5;
        c.fillStyle = `rgba(${M.fat.r * 255 | 0},${M.fat.g * 255 | 0},${M.fat.b * 255 | 0},${0.7 + r() * 0.3})`;
        c.beginPath();
        c.ellipse(x, y, rx, rx * 0.7, 0, 0, TAU);
        c.fill();
      }
      for (let i = 0; i < 70; i++) {
        c.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.45})`;
        c.fillRect(r() * w, h * (0.35 + r() * 0.65), 1 + r() * 2.2, 0.8 + r());
      }
      c.restore();
      c.strokeStyle = 'rgba(52,18,18,.6)';
      c.lineWidth = 1.8;
      c.beginPath();
      for (let i = 0; i < reach.length; i++) c.lineTo(i * 4, h - reach[i]);
      c.stroke();
    }, {
      repeat: true
    });
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      roughness: 0.2,
      metalness: 0,
      emissive: M.meatDark.clone().multiplyScalar(0.12),
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    m.visible = !classicFx;
    lipCache.set(ci, m);
    return m;
  }
  // mould and cracks for blocks that have been in the bin a long time
  const MOLD = [0, 1, 2].map(v => canvasTex(256, 256, (c, w, h) => {
    const r = rngFrom(900 + v * 17);
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const x = r() * w,
        y = r() * h,
        rad = 10 + r() * 34;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(48,34,16,.62)');
      g.addColorStop(1, 'rgba(48,34,16,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, rad, 0, TAU);
      c.fill();
    }
    for (let i = 0; i < 30; i++) {
      const x = r() * w,
        y = r() * h,
        rad = 5 + r() * 22;
      const tint = r() < 0.55 ? '226,236,212' : r() < 0.6 ? '158,178,96' : '104,128,70';
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${tint},.95)`);
      g.addColorStop(0.55, `rgba(${tint},.6)`);
      g.addColorStop(1, `rgba(${tint},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, rad, 0, TAU);
      c.fill();
      for (let j = 0; j < 10; j++) {
        const a = r() * TAU,
          d = rad * (0.4 + r() * 0.7);
        c.fillStyle = `rgba(${tint},.55)`;
        c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.5, 1.5);
      }
    }
    c.strokeStyle = 'rgba(28,18,8,.8)';
    c.lineWidth = 2.2;
    for (let i = 0; i < 8; i++) {
      let x = r() * w,
        y = r() * h;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 6; j++) {
        x += (r() - 0.5) * 44;
        y += (r() - 0.5) * 44;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  }, {
    repeat: true
  }));

  /* ---------- 5c. slicing a block mesh along one seam ---------- */
  function sliceBlock(src, geo, axis, k, parts, detail = 1, texture = null) {
    const at = axis === 'v' ? k - src.w / 2 : k - src.h / 2,
      ci = axis === 'v' ? 0 : 2;
    const owner = new Map();
    parts.forEach((pt, i) => pt.cells.forEach(([x, y]) => owner.set(x + pt.x0 + ',' + (y + pt.y0), i)));
    const partOf = (x, z, side) => {
      const cx = clamp(Math.floor(x + src.w / 2), 0, src.w - 1),
        cz = clamp(Math.floor(z + src.h / 2), 0, src.h - 1);
      const o = owner.get(cx + ',' + cz);
      if (o !== undefined && parts[o].side === side) return o;
      let best = parts.findIndex(pt => pt.side === side),
        bd = 1e9;
      parts.forEach((pt, i) => {
        if (pt.side !== side) return;
        for (const [px, py] of pt.cells) {
          const d = (px + pt.x0 + 0.5 - (x + src.w / 2)) ** 2 + (py + pt.y0 + 0.5 - (z + src.h / 2)) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
      });
      return best;
    };
    const P = geo.attributes.position.array,
      NN = geo.attributes.normal.array,
      UV = geo.attributes.uv.array;
    const buckets = parts.map(() => [[], [], [], []]),
      segs = [];
    const vert = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], NN[i * 3], NN[i * 3 + 1], NN[i * 3 + 2], UV[i * 2], UV[i * 2 + 1]];
    const lerpV = (a, b, t) => {
      const o = new Array(8);
      for (let j = 0; j < 8; j++) o[j] = a[j] + (b[j] - a[j]) * t;
      return o;
    };
    const emit = (poly, mat, side) => {
      if (poly.length < 3) return;
      let cx = 0,
        cz = 0;
      for (const v of poly) {
        cx += v[0];
        cz += v[2];
      }
      const out = buckets[partOf(cx / poly.length, cz / poly.length, side)][mat];
      for (let j = 1; j < poly.length - 1; j++) out.push(poly[0], poly[j], poly[j + 1]);
    };
    const groups = geo.groups.length ? geo.groups : [{
      start: 0,
      count: P.length / 3,
      materialIndex: 0
    }];
    const E = 1e-6;
    for (const g of groups) for (let i = g.start; i < g.start + g.count; i += 3) {
      const vs = [vert(i), vert(i + 1), vert(i + 2)],
        d = vs.map(v => v[ci] - at);
      if (!d.some(x => x > E)) {
        emit(vs, g.materialIndex, 0);
        continue;
      }
      if (!d.some(x => x < -E)) {
        emit(vs, g.materialIndex, 1);
        continue;
      }
      const neg = [],
        pos = [],
        cut = [];
      for (let j = 0; j < 3; j++) {
        const a = vs[j],
          b = vs[(j + 1) % 3],
          da = d[j],
          db = d[(j + 1) % 3];
        if (da <= E) neg.push(a);
        if (da >= -E) pos.push(a);
        if (Math.abs(da) <= E) cut.push(a);
        if (da < -E && db > E || da > E && db < -E) {
          const m = lerpV(a, b, da / (da - db));
          neg.push(m);
          pos.push(m);
          cut.push(m);
        }
      }
      emit(neg, g.materialIndex, 0);
      emit(pos, g.materialIndex, 1);
      if (cut.length === 2) segs.push(cut);
    }
    // chain the cut outline into loops (u along the seam, y up) and cap both sides
    const U = v => axis === 'v' ? v[2] : v[0];
    const key = (u, y) => Math.round(u * 2e3) + ',' + Math.round(y * 2e3);
    const adj = new Map();
    segs.forEach((s, i) => {
      for (const [a, b] of [[s[0], s[1]], [s[1], s[0]]]) {
        const kk = key(U(a), a[1]);
        if (!adj.has(kk)) adj.set(kk, []);
        adj.get(kk).push({
          i,
          b
        });
      }
    });
    const usedS = new Uint8Array(segs.length),
      drips = parts.map(() => []),
      faces = parts.map(() => []),
      spurts = parts.map(() => []),
      loopsOf = parts.map(() => []);
    const T = texture || meatTextures(src.color || 0),
      u0c = (axis === 'v' ? src.h : src.w) / 2;
    for (let s = 0; s < segs.length; s++) {
      if (usedS[s]) continue;
      usedS[s] = 1;
      const loop = [[U(segs[s][0]), segs[s][0][1]], [U(segs[s][1]), segs[s][1][1]]];
      const k0 = key(...loop[0]);
      for (let guard = 0; guard < 5000; guard++) {
        const cur = loop[loop.length - 1],
          nb = (adj.get(key(cur[0], cur[1])) || []).find(e => !usedS[e.i]);
        if (!nb) break;
        usedS[nb.i] = 1;
        const nxt = [U(nb.b), nb.b[1]];
        if (key(...nxt) === k0) break;
        loop.push(nxt);
      }
      if (loop.length < 3) continue;
      let uc = 0;
      for (const p of loop) uc += p[0];
      uc /= loop.length;
      const grid = capGrid(loop, detail);
      const tris = grid ? null : THREE.ShapeUtils.triangulateShape(loop.map(p => new THREE.Vector2(p[0], p[1])), []);
      for (const side of [0, 1]) {
        const pi = axis === 'v' ? partOf(at + (side ? 0.3 : -0.3), uc, side) : partOf(uc, at + (side ? 0.3 : -0.3), side);
        const nrm = side ? -1 : 1; // outward from that part
        const P3 = (u, y, d) => axis === 'v' ? [at + nrm * d, y, u] : [u, y, at + nrm * d];
        const mk = p => axis === 'v' ? [at, p[1], p[0], nrm, 0, 0, p[0] + u0c, (p[1] - 0.02) / 0.32] : [p[0], p[1], at, 0, 0, nrm, p[0] + u0c, (p[1] - 0.02) / 0.32];
        const flipped = (A, B, C) => {
          const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]],
            e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
          const nx = e1[1] * e2[2] - e1[2] * e2[1],
            nz = e1[0] * e2[1] - e1[1] * e2[0];
          return (axis === 'v' ? nx : nz) * nrm < 0;
        };
        if (grid) {
          // the cut face as real relief: meat swells out of the cut, the bone stands out of it, the vessels gape
          const {
              rows,
              cols,
              us,
              ys,
              fall,
              bulge
            } = grid,
            R = rows.length,
            Cn = cols,
            pos = new Array(R * Cn);
          for (let j = 0; j < R; j++) for (let i = 0; i < Cn; i++) {
            const u = us[j * Cn + i],
              y = ys[j],
              tv = (y - 0.02) / 0.32,
              h = meatHeight(T, u + u0c, tv);
            const d = (0.055 * (h - 0.5) + 0.014 * bulge[j * Cn + i]) * fall[j * Cn + i];
            pos[j * Cn + i] = P3(u, y, d);
          }
          const nAt = (i, j) => {
            const a = pos[j * Cn + Math.min(Cn - 1, i + 1)],
              b = pos[j * Cn + Math.max(0, i - 1)],
              c = pos[Math.min(R - 1, j + 1) * Cn + i],
              d = pos[Math.max(0, j - 1) * Cn + i];
            const tu = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
              ty = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
            let n = [tu[1] * ty[2] - tu[2] * ty[1], tu[2] * ty[0] - tu[0] * ty[2], tu[0] * ty[1] - tu[1] * ty[0]];
            const l = Math.hypot(n[0], n[1], n[2]) || 1;
            n = [n[0] / l, n[1] / l, n[2] / l];
            const along = axis === 'v' ? n[0] : n[2];
            if (along * nrm < 0) n = [-n[0], -n[1], -n[2]];
            if (l < 1e-9) n = axis === 'v' ? [nrm, 0, 0] : [0, 0, nrm];
            return n;
          };
          const V = (i, j) => {
            const q = pos[j * Cn + i],
              n = nAt(i, j);
            return [q[0], q[1], q[2], n[0], n[1], n[2], us[j * Cn + i] + u0c, (ys[j] - 0.02) / 0.32];
          };
          for (let j = 0; j < R - 1; j++) for (let i = 0; i < Cn - 1; i++) {
            const a = V(i, j),
              b = V(i + 1, j),
              c = V(i + 1, j + 1),
              d = V(i, j + 1);
            if (flipped(a, b, c)) buckets[pi][2].push(a, c, b, a, d, c);else buckets[pi][2].push(a, b, c, a, c, d);
          }
          // where the vessels open on this face: they pump juice out later
          const umin = Math.min(...loop.map(p => p[0])),
            umax = Math.max(...loop.map(p => p[0]));
          for (let c = Math.floor(umin + u0c); c < umax + u0c; c++) for (const vq of T.vessels) {
            const uu = c + vq.u - u0c,
              yy = 0.02 + vq.v * 0.32,
              sp = grid.spanAt(yy);
            if (!sp || uu < sp[0] + 0.05 || uu > sp[1] - 0.05) continue;
            spurts[pi].push({
              p: P3(uu, yy, 0.012),
              n: axis === 'v' ? [nrm, 0, 0] : [0, 0, nrm]
            });
          }
        } else for (const [a, b, c] of tris) {
          let A = mk(loop[a]),
            B = mk(loop[b]),
            C = mk(loop[c]);
          if (flipped(A, B, C)) {
            const t = B;
            B = C;
            C = t;
          }
          buckets[pi][2].push(A, B, C);
        }
        loopsOf[pi].push(loop.map(p => [p[0], p[1]]));
        for (const p of loop) {
          faces[pi].push([p[0], p[1]]);
          if (p[1] < 0.11) drips[pi].push(axis === 'v' ? [at, 0.06, p[0]] : [p[0], 0.06, at]);
        }
        // the raw edge on top, so the cut shows from above too
        let u0 = 1e9,
          u1 = -1e9;
        for (const p of loop) if (p[1] > TOP - 0.02) {
          u0 = Math.min(u0, p[0]);
          u1 = Math.max(u1, p[0]);
        }
        if (u1 > u0) {
          const inw = side ? 0.24 : -0.24,
            y = TOP + 0.004,
            lipNear = rawEdgeByFace(src, axis, at); // (narrow beside a face)
          const Q = (u, d, tv) => axis === 'v' ? [at + d, y, u, 0, 1, 0, u * 0.8, tv] : [u, y, at + d, 0, 1, 0, u * 0.8, tv];
          const up = (a, b, c) => {
            const ex = b[0] - a[0],
              ez = b[2] - a[2],
              fx = c[0] - a[0],
              fz = c[2] - a[2];
            return ez * fx - ex * fz > 0;
          };
          const nSeg = Math.max(1, Math.ceil((u1 - u0) / 0.05));
          for (let j = 0; j < nSeg; j++) {
            const ua = lerp(u0, u1, j / nSeg),
              ub = lerp(u0, u1, (j + 1) / nSeg);
            const A = Q(ua, 0, 0),
              B = Q(ub, 0, 0),
              C = Q(ub, inw * lipNear(ub), 1),
              D = Q(ua, inw * lipNear(ua), 1);
            if (up(A, B, C)) buckets[pi][3].push(A, B, C, A, C, D);else buckets[pi][3].push(A, C, B, A, D, C);
          }
        }
      }
    }
    // assemble one geometry per part, centred on the part
    return parts.map((pt, i) => {
      const dx = src.w / 2 - pt.x0 - pt.w / 2,
        dz = src.h / 2 - pt.y0 - pt.h / 2;
      const pos = [],
        nor = [],
        uv = [],
        g = new THREE.BufferGeometry();
      let start = 0;
      for (let m = 0; m < 4; m++) {
        const vs = buckets[i][m];
        for (const v of vs) {
          pos.push(v[0] + dx, v[1], v[2] + dz);
          nor.push(v[3], v[4], v[5]);
          uv.push(v[6], v[7]);
        }
        if (vs.length) g.addGroup(start, vs.length, m);
        start += vs.length;
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      // Compact representation of the old cut edge, one quad per connected run.
      const strips = [];
      for (const loop of loopsOf[i]) {
        let a = Infinity,
          b = -Infinity;
        for (const [u, y] of loop) if (y > TOP - 0.02) {
          a = Math.min(a, u);
          b = Math.max(b, u);
        }
        if (a < b) strips.push([a, b]);
      }
      if (strips.length) g.userData.classicEdge = {
        strips,
        dx,
        dz,
        at,
        axis,
        side: pt.side
      };
      const dr = drips[i].map(([x, y, z]) => V3(x + dx, y, z + dz));
      const sp = spurts[i].map(q => ({
        p: V3(q.p[0] + dx, q.p[1], q.p[2] + dz),
        n: V3(q.n[0], q.n[1], q.n[2])
      }));
      return {
        geo: g,
        drips: dr.length ? dr : [V3(0, 0.06, 0)],
        spurts: sp,
        offset: {
          x: -dx,
          z: -dz
        },
        cutU: faces[i],
        loops: loopsOf[i]
      };
    });
  }
  function capGrid(loop, detail) {
    const ysAll = [...new Set(loop.map(p => Math.round(p[1] * 1e5) / 1e5))].sort((a, b) => a - b);
    if (ysAll.length < 2) return null;
    const ymin = ysAll[0],
      ymax = ysAll[ysAll.length - 1],
      step = 0.32 / (detail >= 1 ? 24 : 9),
      rows = [];
    for (let i = 0; i < ysAll.length; i++) {
      if (i) {
        const a = ysAll[i - 1],
          b = ysAll[i],
          n = Math.ceil((b - a) / step - 1e-6);
        for (let j = 1; j < n; j++) rows.push(a + (b - a) * j / n);
      }
      rows.push(ysAll[i]);
    }
    const spanAt = y => {
      let lo = 1e9,
        hi = -1e9;
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i],
          b = loop[(i + 1) % loop.length];
        const da = a[1] - y,
          db = b[1] - y;
        if (da * db > 0) continue;
        if (Math.abs(a[1] - b[1]) < 1e-9) {
          lo = Math.min(lo, a[0], b[0]);
          hi = Math.max(hi, a[0], b[0]);
          continue;
        }
        const u = a[0] + (b[0] - a[0]) * (da / (da - db));
        lo = Math.min(lo, u);
        hi = Math.max(hi, u);
      }
      return hi >= lo ? [lo, hi] : null;
    };
    const spans = rows.map(spanAt);
    if (spans.some(sp => !sp)) return null;
    let w = 0;
    for (const sp of spans) w = Math.max(w, sp[1] - sp[0]);
    const cols = Math.max(4, Math.ceil(w * (detail >= 1 ? 34 : 12)) + 1);
    const R = rows.length,
      us = new Float32Array(R * cols),
      fall = new Float32Array(R * cols),
      bulge = new Float32Array(R * cols);
    for (let j = 0; j < R; j++) {
      const [lo, hi] = spans[j],
        y = rows[j];
      for (let i = 0; i < cols; i++) {
        const u = lo + (hi - lo) * i / (cols - 1),
          k = j * cols + i;
        us[k] = u;
        const dist = Math.min(u - lo, hi - u, y - ymin, ymax - y);
        fall[k] = smooth(clamp(dist / 0.045));
        bulge[k] = Math.sin(Math.PI * clamp((u - lo) / Math.max(1e-6, hi - lo))) * Math.sin(Math.PI * clamp((y - ymin) / (ymax - ymin)));
      }
    }
    return {
      rows,
      cols,
      us,
      ys: rows,
      fall,
      bulge,
      spanAt
    };
  }

  // severed vessels sticking out of a fresh cut: pale tubes, open at the end, full of the block's juice
  const STUB_GEO = (() => {
    const g = new THREE.CylinderGeometry(1, 1.18, 1, 12, 1, true);
    g.translate(0, 0.5, 0);
    return g;
  })();
  const STUB_CAP = (() => {
    const g = new THREE.CircleGeometry(1, 14);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 1, 0);
    return g;
  })();
  const STUB_MAT = new THREE.MeshStandardMaterial({
    color: 0xd8a2a6,
    roughness: 0.22,
    side: THREE.DoubleSide,
    emissive: 0x220606
  });
  const stubCapCache = new Map();
  function stubCapMat(ci) {
    if (!stubCapCache.has(ci)) stubCapCache.set(ci, new THREE.MeshStandardMaterial({
      color: fleshColors(ci).juice.clone().multiplyScalar(0.55),
      roughness: 0.08,
      emissive: fleshColors(ci).juice.clone().multiplyScalar(0.12)
    }));
    return stubCapCache.get(ci);
  }

  /* ---------- 5d. building a block (or a piece of one) ---------- */
  let UID = 1;
  const classicLipMats = new Map();
  function makeClassicEdge(desc, ci) {
    const {
        strips,
        dx,
        dz,
        at,
        axis,
        side
      } = desc,
      width = side ? 0.24 : -0.24;
    const pos = [],
      uv = [],
      idx = [];
    for (const [a, b] of strips) {
      const i = pos.length / 3;
      for (const [u, d, t] of [[a, 0, 0], [b, 0, 0], [b, width, 1], [a, width, 1]]) {
        pos.push(dx + (axis === 'v' ? at + d : u), TOP + 0.004, dz + (axis === 'v' ? u : at + d));
        uv.push(u * 0.8, t);
      }
      if (axis === 'v' === width > 0) idx.push(i, i + 1, i + 2, i, i + 2, i + 3);else idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (!classicLipMats.has(ci)) {
      const mat = lipMat(ci).clone();
      mat.visible = true;
      classicLipMats.set(ci, mat);
    }
    const mesh = new THREE.Mesh(g, classicLipMats.get(ci));
    mesh.layers.set(CLASSIC_FX);
    return mesh;
  }
  function buildModel(p, src, parent = scene, paintedTop = null) {
    p.uid = UID++;
    const col = new THREE.Color(PALETTE[p.color]);
    const root = new THREE.Group(),
      body = new THREE.Group();
    root.add(body);
    let geo, topTex;
    if (src) {
      geo = src.geo;
      topTex = src.topTex;
      topTex._refs = (topTex._refs || 0) + 1;
      p.shape = cellsShape(p.cells, p.w, p.h);
    } else {
      geo = slabGeometry(p);
      topTex = paintedTop || pieceTopTexture(p, col);
      topTex.repeat.set(1 / p.w, 1 / p.h);
      topTex.offset.set(0.5, 0.5);
      topTex._refs = 1;
    }
    const capMat = new THREE.MeshStandardMaterial({
      map: topTex,
      roughness: 0.48
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: col.clone().multiplyScalar(0.8),
      map: GRAIN,
      roughness: 0.58
    });
    const slab = new THREE.Mesh(geo, src ? [capMat, sideMat, fleshMat(p.color), lipMat(p.color)] : [capMat, sideMat]);
    slab.userData.piece = p;
    body.add(slab); // only a cut piece has an inside to show
    const fs = p.faceSpec || null,
      hasFace = fs ? !!fs.feats && p.hasFace !== false : p.hasFace !== false; // a cut piece wears what it has of its old face, on its skin
    const fr = p.face = fs ? {
      cx: fs.cx,
      cz: fs.cz,
      w: fs.w,
      cellX: fs.cellX,
      cellZ: fs.cellZ
    } : hasFace ? faceRect(p) : {
      cx: 0,
      cz: 0,
      w: 1,
      cellX: p.cells[0][0],
      cellZ: p.cells[0][1],
      none: true
    };
    const limbMat = new THREE.MeshStandardMaterial({
      color: col.clone().multiplyScalar(0.55),
      roughness: 0.55
    });
    const armMat = new THREE.MeshStandardMaterial({
      color: col.clone().multiplyScalar(0.92),
      roughness: 0.5
    });
    let face = null,
      pupils = [],
      legs = [],
      arms = [];
    if (fs) {
      face = faceDecal(geo, fs, src && src.rest, faceMat(hasFace ? 'hope' : 'hurt', false));
      body.add(face);
    }
    if (hasFace) {
      if (!fs) {
        face = new THREE.Mesh(FACE_GEO, faceMat('hope', false));
        face.position.set(fr.cx, TOP + 0.004, fr.cz);
        face.scale.set(fr.w, 1, fr.w);
        face.renderOrder = 2;
        body.add(face);
        face.userData.base = face.position.clone();
        face.userData.w = fr.w;
      }
      const eyeAt = fs ? fs.eyePos.filter(Boolean) : [-1, 1].map(s => ({
        x: fr.cx + s * FACE.eyeX / 256 * fr.w,
        z: fr.cz + (FACE.eyeY / 192 - 0.5) * 0.75 * fr.w
      }));
      pupils = eyeAt.map(e => {
        const g = new THREE.Group();
        g.position.set(e.x, TOP + 0.009, e.z);
        g.userData.base = g.position.clone();
        if (e.room !== undefined) g.userData.room = e.room;
        const d = new THREE.Mesh(PUPIL_GEO, PUPIL_MAT);
        d.renderOrder = 3;
        g.add(d);
        const sh = new THREE.Mesh(PUPIL_GEO, SHINE_MAT);
        sh.renderOrder = 4;
        sh.position.set(-0.32, 0.001, -0.34);
        sh.scale.setScalar(0.34);
        d.add(sh);
        const sh2 = new THREE.Mesh(PUPIL_GEO, SHINE_MAT);
        sh2.renderOrder = 4;
        sh2.position.set(0.3, 0.001, 0.32);
        sh2.scale.setScalar(0.15);
        d.add(sh2);
        body.add(g);
        return {
          g,
          d
        };
      });
      // legs: two at the front edge, two at the back edge
      const rows = {};
      for (const [x, z] of p.cells) (rows[z] = rows[z] || []).push(x);
      const zs = Object.keys(rows).map(Number),
        zf = Math.max(...zs),
        zb = Math.min(...zs);
      const addLeg = (cellX, cellZ, sx, front) => {
        const pivot = new THREE.Group();
        pivot.position.set(cellX + 0.5 - p.w / 2 + sx * 0.24, 0.16, (front ? cellZ + 1 - 0.16 : cellZ + 0.16) - p.h / 2);
        const leg = new THREE.Mesh(LIMB_GEO, limbMat);
        leg.scale.set(0.095, 0.3, 0.095);
        pivot.add(leg);
        const foot = new THREE.Mesh(BALL_GEO, limbMat);
        foot.scale.set(0.135, 0.085, 0.17);
        foot.position.y = 0.3;
        pivot.add(foot);
        const dir = V3(sx * 0.5, -0.62, front ? 0.62 : -0.62).normalize();
        pivot.quaternion.setFromUnitVectors(UP, dir);
        pivot.userData = {
          dir,
          sx,
          front,
          phase: (front ? 0 : Math.PI) + (sx > 0 ? Math.PI : 0)
        };
        body.add(pivot);
        legs.push(pivot);
      };
      const fx = rows[zf],
        bx = rows[zb];
      addLeg(Math.min(...fx), zf, -1, true);
      addLeg(Math.max(...fx), zf, 1, true);
      addLeg(Math.min(...bx), zb, -1, false);
      addLeg(Math.max(...bx), zb, 1, false);
      // arms beside the face (on a cut piece, the ones that were on its side of the cut)
      arms = (fs ? fs.arms : [-1, 1].map(s => ({
        s,
        x: clamp(fr.cx + s * (fr.w * 0.5 + 0.02), -p.w / 2 + 0.12, p.w / 2 - 0.12),
        z: fr.cz + fr.w * 0.1
      }))).map(({
        s,
        x,
        z
      }) => {
        const pivot = new THREE.Group();
        pivot.position.set(x, TOP - 0.02, z);
        pivot.userData = {
          s,
          base: pivot.position.clone()
        };
        const arm = new THREE.Mesh(LIMB_GEO, armMat);
        arm.scale.set(0.09, 0.55, 0.09);
        pivot.add(arm);
        const hand = new THREE.Mesh(BALL_GEO, armMat);
        hand.scale.setScalar(0.15);
        hand.position.y = 0.57;
        pivot.add(hand);
        body.add(pivot);
        return pivot;
      });
      if (fs) for (const pu of pupils) underRawEdge(pu);
    }
    // shadow
    const st = shadowTexture(p);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(st.W, st.H), new THREE.MeshBasicMaterial({
      map: st.tex,
      color: SHADOW_COLOR,
      transparent: true,
      opacity: 0.5,
      depthWrite: false
    }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.renderOrder = 1;
    parent.add(shadow, root);
    p.m = {
      root,
      body,
      slab,
      capMat,
      sideMat,
      face,
      pupils,
      legs,
      arms,
      shadow,
      limbMat,
      armMat,
      topTex,
      shTex: st.tex,
      geo,
      mold: null,
      col
    };
    if (src && geo.userData.classicEdge) {
      p.m.classicEdge = makeClassicEdge(geo.userData.classicEdge, p.color);
      body.add(p.m.classicEdge);
    }
  }
  function addMold(p, variant) {
    const m = p.m;
    if (m.mold) return m.mold;
    const g = new THREE.ShapeGeometry(p.shape, 4);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: MOLD[variant % MOLD.length],
      transparent: true,
      opacity: 0,
      depthWrite: false,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6
    });
    mat.map.repeat.set(0.42, 0.42);
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.y = TOP + 0.012;
    mesh.renderOrder = 5;
    m.body.add(mesh);
    m.mold = mesh;
    return mesh;
  }
  function disposeModel(p) {
    var _m$spots, _m$spots$dispose;
    const m = p.m;
    if (!m) return;
    clearBonds(p);
    (_m$spots = m.spots) === null || _m$spots === void 0 || (_m$spots$dispose = _m$spots.dispose) === null || _m$spots$dispose === void 0 || _m$spots$dispose.call(_m$spots);
    if (m.root.parent) m.root.parent.remove(m.root);
    if (m.shadow.parent) m.shadow.parent.remove(m.shadow);
    if (m.face && m.face.userData.decal) dropFaceDecal(m.face);
    if (m.faceDecals) {
      for (const d of m.faceDecals) dropFaceDecal(d);
      m.faceDecals = null;
    }
    m.geo.dispose();
    m.capMat.dispose();
    m.sideMat.dispose();
    m.limbMat.dispose();
    m.armMat.dispose();
    m.shTex.dispose();
    disposeFaceFx(m);
    dropDanglesOf(p);
    const t = m.topTex;
    t._refs = (t._refs || 1) - 1;
    if (t._refs <= 0) t.dispose();
    m.shadow.geometry.dispose();
    m.shadow.material.dispose();
    if (m.mold) {
      var _m$mold$material$map;
      if (m.mold.userData.ownsTexture) (_m$mold$material$map = m.mold.material.map) === null || _m$mold$material$map === void 0 || _m$mold$material$map.dispose();
      m.mold.geometry.dispose();
      m.mold.material.dispose();
    }
    if (m.rim) for (const g of m.rim) g.dispose();
    if (m.classicEdge) m.classicEdge.geometry.dispose();
    if (m.ghost) disposeGhost(p);
    p.m = null;
  }
  function disposeGhost(p) {
    if (p.m && p.m.ghost) {
      const g = p.m.ghost;
      scene.remove(g.group);
      g.fill.geometry.dispose();
      g.line.geometry.dispose();
      p.m.ghost = null;
    }
  }

  /* ---------- 6. game state ---------- */
  const G = {
    level: 1,
    mode: 'title',
    time: 0,
    paused: false,
    N: 4,
    pieces: [],
    rackScale: 0.6,
    moves: [],
    discarded: 0,
    hold: null,
    selected: null,
    guide: null,
    modeT: 0,
    layout: null,
    camFrom: null,
    camTo: null,
    camT: 1,
    camDur: 1,
    restartSweep: null,
    restartQueued: false,
    restartLidUntil: 0,
    sensorHold: 0,
    lidPrevTarget: 0,
    lidClosing: false,
    clearShown: false,
    picture: null,
    cutsLeft: 0,
    cutsTotal: 0,
    cut: null,
    plan: {},
    nextId: 0,
    clock: 0,
    frontier: 1,
    replay: false // clock: one tick per attempt, so what was thrown away keeps ageing even when a level is played again
  };
  const ELEV = 57 * Math.PI / 180;
  const BIN_AVAIL = 1.7,
    BIN_SHRINK = 0.72;
  const FLY_AGE = 5;
  const MAX_FLY_SOURCES = 6; // Six rotten blocks already give the full swarm with the lid open.
  const BINS = {
    items: [],
    merged: 0,
    sludgeDates: [],
    knockT: 5,
    knockQ: [],
    sobT: 9,
    whimperT: 2,
    flies: [],
    buzzLvl: 0
  };

  /* ---------- 7. bin geometry helpers ---------- */
  const ORIENTS = (() => {
    const r = rngFrom(4242),
      arr = [];
    for (let i = 0; i < 1100; i++) {
      const u1 = r(),
        u2 = r(),
        u3 = r();
      arr.push(new THREE.Quaternion(Math.sqrt(1 - u1) * Math.sin(TAU * u2), Math.sqrt(1 - u1) * Math.cos(TAU * u2), Math.sqrt(u1) * Math.sin(TAU * u3), Math.sqrt(u1) * Math.cos(TAU * u3)));
    }
    return arr;
  })();
  function pieceCorners(p) {
    const set = new Map();
    for (const [x, z] of p.cells) for (const dx of [0, 1]) for (const dz of [0, 1]) set.set(x + dx + ',' + (z + dz), [x + dx - p.w / 2, z + dz - p.h / 2]);
    const pts = [];
    for (const [x, z] of set.values()) for (const y of [0.03, TOP + 0.02]) pts.push(V3(x, y, z));
    return pts;
  }
  const _t = V3();
  function evalOrient(pts, q) {
    let minx = 1e9,
      maxx = -1e9,
      miny = 1e9,
      maxy = -1e9,
      minz = 1e9,
      maxz = -1e9;
    for (const v of pts) {
      _t.copy(v).applyQuaternion(q);
      if (_t.x < minx) minx = _t.x;
      if (_t.x > maxx) maxx = _t.x;
      if (_t.y < miny) miny = _t.y;
      if (_t.y > maxy) maxy = _t.y;
      if (_t.z < minz) minz = _t.z;
      if (_t.z > maxz) maxz = _t.z;
    }
    const cx = (minx + maxx) / 2,
      cz = (minz + maxz) / 2;
    let r = 0;
    for (const v of pts) {
      _t.copy(v).applyQuaternion(q);
      const d = Math.hypot(_t.x - cx, _t.z - cz);
      if (d > r) r = d;
    }
    return {
      cx,
      cz,
      miny,
      ext: maxy - miny,
      r
    };
  }
  function needFactor(p) {
    // bin scale per unit piece scale so this piece fits
    if (p.binFactor) return p.binFactor;
    const pts = pieceCorners(p);
    let best = 1e9;
    for (const q of ORIENTS) {
      const e = evalOrient(pts, q);
      const f = Math.max(e.r / (BIN.Ri - 0.08), e.ext / BIN_AVAIL);
      if (f < best) best = f;
    }
    p.binFactor = best;
    return best;
  }
  // height field of the pile, in bin-local units — new things always come to rest on top of old ones
  const HM_N = 32,
    hm = new Float32Array(HM_N * HM_N);
  function hmIdx(x, z) {
    const i = Math.floor((x / BIN.Ri + 1) * 0.5 * HM_N),
      j = Math.floor((z / BIN.Ri + 1) * 0.5 * HM_N);
    return i < 0 || j < 0 || i >= HM_N || j >= HM_N ? -1 : j * HM_N + i;
  }
  function pieceSamples(p, k, q, sy = 1) {
    const pts = [];
    for (const [cx, cz] of p.cells) for (const fx of [0.08, 0.36, 0.64, 0.92]) for (const fz of [0.08, 0.36, 0.64, 0.92]) for (const y of [0.02, TOP]) pts.push(V3(cx + fx - p.w / 2, y * sy, cz + fz - p.h / 2).multiplyScalar(k).applyQuaternion(q));
    return pts;
  }
  function restOn(pts, ox, oz) {
    let b = -1e9;
    for (const v of pts) {
      const i = hmIdx(v.x + ox, v.z + oz);
      b = Math.max(b, (i < 0 ? BIN.sludgeY : hm[i]) - v.y);
    }
    return b;
  }
  function maxY(pts) {
    let m = -1e9;
    for (const v of pts) if (v.y > m) m = v.y;
    return m;
  }
  function hmStamp(pts, ox, oy, oz) {
    const c = 2 * BIN.Ri / HM_N;
    for (const v of pts) {
      const x = v.x + ox,
        z = v.z + oz,
        y = v.y + oy;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const i = hmIdx(x + dx * c, z + dz * c);
        if (i >= 0 && hm[i] < y) hm[i] = y;
      }
    }
  }
  function choosePose(p, k) {
    const R = BIN.Ri - 0.09;
    const corners = pieceCorners(p).map(v => v.clone().multiplyScalar(k));
    let best = null;
    for (let t = 0; t < 70 && !best; t++) {
      const tilt = t < 45 ? 0.22 : 0.55;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(-tilt, tilt), rand(0, TAU), rand(-tilt, tilt), 'YXZ'));
      const e = evalOrient(corners, q);
      if (e.r <= R) best = {
        q,
        e
      };
    }
    if (!best) {
      let bf = 1e9;
      for (const q of ORIENTS) {
        const e = evalOrient(corners, q);
        if (e.r <= R && e.ext < bf) {
          bf = e.ext;
          best = {
            q: q.clone(),
            e
          };
        }
      }
    }
    if (!best) {
      const q = new THREE.Quaternion();
      best = {
        q,
        e: evalOrient(corners, q)
      };
    }
    const slack = Math.max(0, R - best.e.r),
      a = rand(0, TAU),
      rr = Math.sqrt(Math.random()) * slack;
    return {
      q: best.q,
      x: -best.e.cx + Math.cos(a) * rr,
      z: -best.e.cz + Math.sin(a) * rr
    };
  }

  /* ---------- 8. layout + camera ---------- */
  function packRack(order, s, regionW) {
    const gapX = 0.42,
      gapZ = 0.5;
    const rows = [];
    let row = null;
    for (const p of order) {
      const pw = p.w * s + 0.22,
        ph = p.h * s + 0.2;
      if (!row || row.w + gapX + pw > regionW && row.items.length) {
        row = {
          items: [],
          w: -gapX,
          h: 0
        };
        rows.push(row);
      }
      row.items.push({
        p,
        pw,
        ph
      });
      row.w += gapX + pw;
      row.h = Math.max(row.h, ph);
    }
    const H = rows.reduce((a, r) => a + r.h, 0) + gapZ * Math.max(0, rows.length - 1);
    return {
      rows,
      H,
      W: Math.max(...rows.map(r => r.w))
    };
  }
  function computeLayout(snap = true) {
    const w = Math.max(1, stageEl.clientWidth),
      h = Math.max(1, stageEl.clientHeight);
    const aspect = w / h;
    const portrait = aspect < 1.1;
    const S = INSET + BOARD.rail * 2;
    const order = G.rackOrder;
    let regionW, maxH;
    if (portrait) {
      regionW = G.rescue ? S * 1.15 : S * 1.24 + 0.3;
      maxH = Math.max(3.0, 0.95 * S);
    } else {
      regionW = Math.max(5.4, S * 0.92);
      maxH = S * 0.98;
    }
    let s = 0.62,
      pack = packRack(order, s, regionW);
    while (s > 0.3 && (pack.H > maxH || pack.W > regionW)) {
      s -= 0.01;
      pack = packRack(order, s, regionW);
    }
    G.rackScale = s;
    let rx0, rz0;
    if (portrait) {
      rx0 = -regionW / 2;
      rz0 = S / 2 + 0.85;
    } else {
      rx0 = S / 2 + 1.0;
      rz0 = -S / 2 + 0.15;
    }
    let z = rz0;
    for (const row of pack.rows) {
      let x = rx0 + (regionW - row.w) / 2;
      for (const it of row.items) {
        it.p.spot = V3(x + it.pw / 2, 0, z + row.h / 2);
        x += it.pw + 0.42;
      }
      z += row.h + 0.5;
    }
    const rackBottom = rz0 + pack.H;
    let bx = BIN.root.position.x,
      bz = BIN.root.position.z,
      binR = 1.08 * BIN.scale,
      binHw = BIN.H * BIN.scale;
    if (!G.rescue) {
      // bin: size fixed for the level, so it never jumps while things are inside
      let binScale = BIN.levelScale;
      if (snap || !binScale) {
        let factor = 0;
        for (const p of G.pieces) factor = Math.max(factor, needFactor(p));
        binScale = Math.max(s * factor * 1.03, 0.95, 0.17 * S);
        BIN.levelScale = binScale;
      }
      binR = 1.08 * binScale;
      binHw = BIN.H * binScale;
      const lift = (binHw * Math.cos(ELEV) + 0.25) / Math.sin(ELEV);
      if (portrait) {
        bx = Math.min(regionW / 2 - binR * 0.85, S / 2 - binR * 0.6);
        bz = rackBottom + binR + lift - 0.2;
      } else {
        bx = rx0 + regionW + binR * 0.75;
        bz = S / 2 - binR * 0.2;
      }
      BIN.tgt = {
        x: bx,
        z: bz
      };
      if (snap) {
        BIN.root.position.set(bx, 0, bz);
      }
      BIN.scale = binScale;
      BIN.root.scale.setScalar(binScale);
      BIN.root.rotation.y = -Math.PI * 0.42;
    }
    G.layout = {
      portrait,
      S,
      regionW,
      rx0,
      rz0,
      rackBottom,
      bx,
      bz,
      binR,
      binHw,
      aspect
    };
    const pts = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pts.push(V3(sx * S / 2, 0.45, sz * S / 2));
    for (const p of order) {
      const sp = p.spot;
      pts.push(V3(sp.x - p.w * s / 2 - 0.15, 0.5, sp.z - p.h * s / 2 - 0.1), V3(sp.x + p.w * s / 2 + 0.15, 0.5, sp.z + p.h * s / 2 + 0.15));
    }
    if (!G.rescue) {
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU;
        pts.push(V3(bx + Math.cos(a) * binR, binHw + 0.3 * BIN.scale, bz + Math.sin(a) * binR));
      }
      pts.push(V3(bx, binHw * 0.45, bz + binR));
    }
    if (G.rescue) {
      for (const side of [-1, 1]) pts.push(V3(rx0 + regionW * (1 + side) / 2 + 0.18 * side, 0, rackBottom + 0.32));
    }
    if (G.rescue) {
      // in the bin: keep its far wall (on a wide screen, the heap in front of it) in view, and room round the mould for the ones who live there
      const c = binStageCircle();
      pts.push(V3(c.cx, 0.9, c.cz - c.R * (portrait ? 0.91 : 0.55)));
      if (portrait) {
        const mx = S / 2 + 0.42;
        pts.push(V3(-mx, 0.3, -S / 2), V3(mx, 0.3, -S / 2), V3(-mx, 0.3, S / 2), V3(mx, 0.3, S / 2));
      } else {
        const x0 = -S / 2 - 0.85,
          x1 = rx0 + regionW + 0.25,
          zz = S / 2 + 0.42;
        pts.push(V3(x0, 0.3, -zz), V3(x0, 0.3, zz), V3(x1, 0.3, -zz), V3(x1, 0.3, zz));
      }
    }
    G.camGame = fitCamera(pts, G.rescue ? 68 * Math.PI / 180 : ELEV, portrait ? 30 : 24, aspect, portrait ? 0.035 : 0.05);
    if (G.rescue && BSTAGE.set && (G.rescue.phase === 'play' || G.rescue.phase === 'reset')) refreshWaitingArea();
    const introZ = S / 2 + 2.2;
    G.camIntro = {
      pos: V3(0, 7.2, introZ + 1.3),
      target: V3(0, 0.0, -24),
      fov: portrait ? 44 : 34
    };
  }
  function fitCamera(points, elev, fov, aspect, margin) {
    const target = V3();
    points.forEach(p => target.add(p));
    target.multiplyScalar(1 / points.length);
    target.y = 0;
    let dist = 24;
    const dir = V3(0, Math.sin(elev), Math.cos(elev));
    const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 900);
    const v = V3();
    for (let it = 0; it < 12; it++) {
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      let minx = 1e9,
        maxx = -1e9,
        miny = 1e9,
        maxy = -1e9;
      for (const p of points) {
        v.copy(p).project(cam);
        minx = Math.min(minx, v.x);
        maxx = Math.max(maxx, v.x);
        miny = Math.min(miny, v.y);
        maxy = Math.max(maxy, v.y);
      }
      const cx = (minx + maxx) / 2,
        cy = (miny + maxy) / 2;
      const k = Math.max((maxx - minx) / (2 - 4 * margin), (maxy - miny) / (2 - 4 * margin));
      const halfH = Math.tan(fov * Math.PI / 360) * dist,
        halfW = halfH * aspect;
      const right = V3().setFromMatrixColumn(cam.matrixWorld, 0),
        up = V3().setFromMatrixColumn(cam.matrixWorld, 1);
      target.addScaledVector(right, cx * halfW).addScaledVector(up, cy * halfH);
      dist *= lerp(1, k, 0.85);
    }
    return {
      pos: target.clone().addScaledVector(dir, dist),
      target: target.clone(),
      fov
    };
  }
  let camCur = {
    pos: V3(0, 10, 10),
    target: V3(),
    fov: 30
  };
  function setCam(pose) {
    camCur = {
      pos: pose.pos.clone(),
      target: pose.target.clone(),
      fov: pose.fov
    };
    applyCam();
  }
  function applyCam() {
    // At the distant main-board view, 0.1 makes a 16-bit depth buffer collapse
    // the preview, grid and their shadows into the same depth. Keep the near
    // plane well above the lid and held pieces, easing it back for close-ups.
    const mainBoard = !G.rescue && (G.mode === 'play' || G.mode === 'beat' || G.mode === 'dispose' || G.mode === 'restart' || G.mode === 'cleared' || G.mode === 'intro' && G.introCamStarted);
    camera.near = mainBoard ? clamp((camCur.pos.y - 10) * 0.65, 0.1, 12) : 0.1;
    camera.position.copy(camCur.pos);
    camera.lookAt(camCur.target);
    camera.fov = camCur.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
  }
  function camMove(to, dur, ease = smoother) {
    G.camFrom = {
      pos: camCur.pos.clone(),
      target: camCur.target.clone(),
      fov: camCur.fov
    };
    G.camTo = to;
    G.camT = 0;
    G.camDur = dur;
    G.camEase = ease;
  }
  function updateCam(dt) {
    if (G.camT < 1 && G.camTo) {
      G.camT = Math.min(1, G.camT + dt / G.camDur);
      const k = G.camEase(G.camT);
      camCur.pos.lerpVectors(G.camFrom.pos, G.camTo.pos, k);
      camCur.target.lerpVectors(G.camFrom.target, G.camTo.target, k);
      camCur.fov = lerp(G.camFrom.fov, G.camTo.fov, k);
    }
    applyCam();
  }
  function resize() {
    const w = Math.max(1, stageEl.clientWidth),
      h = Math.max(1, stageEl.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (G.pieces.length && !(BINW !== null && BINW !== void 0 && BINW.entering)) {
      computeLayout(false);
      BIN.root.position.set(BIN.tgt.x, 0, BIN.tgt.z);
      if (G.rescue && BSTAGE.set && BSTAGE.set.visible && G.rescue.phase === 'play') {
        fitBinStageSet();
        fillBinStageHeap(G.rescue);
        socPopulate(G.rescue.T);
      }
      for (const p of G.pieces) if ((p.state === 'rack' || p.state === 'pant') && p.m) {
        p.wp.copy(p.spot);
        p.sc = G.rackScale;
      }
      if (G.restartSweep) {
        for (const e of G.restartSweep.entries) if (!e.p.discarded) {
          if (e.onBoard) gridWorld(e.p, e.p.pos, e.from);else e.from.copy(e.p.spot);
        }
      }
      if (G.mode === 'title') setCam(G.camIntro);else if (G.mode === 'intro') {
        if (G.introCamStarted && G.camT < 1) G.camTo = G.camGame;else if (G.introCamStarted) setCam(G.camGame);else setCam(G.camIntro);
      } else if (G.mode === 'lift') {
        const tc = towerCam(TOWER.height + (G.lift && !G.lift.landed ? G.lift.d.h : 0));
        if (G.camT < 1) G.camTo = tc;else setCam(tc);
      } else if (G.mode === 'rescue') {
        var _G$rescue;
        if (((_G$rescue = G.rescue) === null || _G$rescue === void 0 ? void 0 : _G$rescue.phase) === 'fall') {
          fitBinStageSet();
          if (G.camT < 1) G.camTo = G.camGame;else setCam(G.camGame);
        } else if (BINW !== null && BINW !== void 0 && BINW.exiting) G.camTo = G.camGame;
      } else if (G.cut && G.cut.mode === 'anim' && G.cut.fx && !G.cut.fx.done && G.cut.fx.p && G.cut.fx.p.m) {
        G.camTo = null;
        G.camT = 1;
        setCam(woundCam(G.cut.fx.p));
        if (G.cut.fx.follow) G.cut.fx.follow.tgt = null;
      } else {
        G.camTo = null;
        G.camT = 1;
        setCam(G.camGame);
      }
    }
    applyCam();
    // a resized canvas is blank until it is drawn again: draw now, or the frame shows black
    try {
      if (!renderer.getContext().isContextLost()) renderer.render(scene, camera);
    } catch (e) {}
  }

  /* ---------- 9. particles, drips, puddles ---------- */
  const SPR = {
    sweat: canvasTex(64, 64, c => {
      c.fillStyle = '#9fd8ff';
      c.strokeStyle = '#3f8fd0';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(32, 6);
      c.quadraticCurveTo(52, 34, 46, 44);
      c.arc(32, 42, 15, 0.1, Math.PI - 0.1);
      c.quadraticCurveTo(12, 34, 32, 6);
      c.fill();
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.ellipse(26, 38, 4, 7, -0.3, 0, TAU);
      c.fill();
    }),
    dust: canvasTex(64, 64, c => {
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,250,240,.95)');
      g.addColorStop(.6, 'rgba(240,222,196,.55)');
      g.addColorStop(1, 'rgba(240,222,196,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
    spark: canvasTex(64, 64, c => {
      c.translate(32, 32);
      c.fillStyle = '#fff6c2';
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 6 : 30;
        const a = i * Math.PI / 4;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 14);
      g.addColorStop(0, '#fff');
      g.addColorStop(1, 'rgba(255,220,90,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 14, 0, TAU);
      c.fill();
    }),
    star: canvasTex(64, 64, c => {
      c.translate(32, 33);
      c.fillStyle = '#ffd23e';
      c.strokeStyle = '#e69512';
      c.lineWidth = 3;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 11 : 26;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
    }),
    drop: canvasTex(64, 64, c => {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(32, 4);
      c.quadraticCurveTo(50, 32, 47, 42);
      c.arc(32, 42, 15, 0.12, Math.PI - 0.12);
      c.quadraticCurveTo(14, 32, 32, 4);
      c.fill();
      c.fillStyle = 'rgba(0,0,0,.22)';
      c.beginPath();
      c.arc(36, 46, 9, 0, Math.PI);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,1)';
      c.beginPath();
      c.ellipse(26, 36, 4, 7, -0.3, 0, TAU);
      c.fill();
    }),
    blob: canvasTex(64, 64, c => {
      const g = c.createRadialGradient(28, 28, 2, 32, 32, 30);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.7, '#e8e8e8');
      g.addColorStop(1, 'rgba(220,220,220,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(32, 32, 30, 0, TAU);
      c.fill();
    }),
    fly: canvasTex(64, 64, c => {
      c.fillStyle = 'rgba(210,230,255,.75)';
      c.beginPath();
      c.ellipse(20, 22, 15, 9, -0.6, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(44, 22, 15, 9, 0.6, 0, TAU);
      c.fill();
      c.fillStyle = '#16120e';
      c.beginPath();
      c.ellipse(32, 36, 9, 13, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.arc(32, 24, 7, 0, TAU);
      c.fill();
      c.fillStyle = '#7a1e12';
      c.beginPath();
      c.arc(28, 22, 3, 0, TAU);
      c.arc(36, 22, 3, 0, TAU);
      c.fill();
    })
  };
  const particles = [];
  function spawn(kind, pos, vel, life, size, o = {}) {
    var _o$g, _o$grow;
    if (particles.length > 320) return;
    const mat = new THREE.SpriteMaterial({
      map: SPR[kind],
      transparent: true,
      depthWrite: false,
      opacity: o.op || 1,
      color: o.color || 0xffffff
    });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos);
    s.scale.setScalar(size);
    s.renderOrder = 6;
    scene.add(s);
    particles.push({
      s,
      vel: vel.clone(),
      life,
      t: 0,
      size,
      g: (_o$g = o.g) !== null && _o$g !== void 0 ? _o$g : 6,
      grow: (_o$grow = o.grow) !== null && _o$grow !== void 0 ? _o$grow : 0,
      spin: o.spin || 0,
      op: o.op || 1,
      land: o.land || null,
      ground: o.land ? surfAt(pos.x, pos.z) : 0,
      stretch: o.stretch || 0
    });
  }
  // Airborne effects use world coordinates and must not land on the other board.
  function clearSceneParticles() {
    clearBonds();
    for (const q of particles) {
      scene.remove(q.s);
      q.s.material.dispose();
    }
    for (const q of SHARDS) scene.remove(q.s);
    particles.length = SHARDS.length = FL.drops.length = FL.tears.length = 0;
    if (FL.im) FL.im.count = FL.old.count = FL.tim.count = 0;
  }
  function updateParticles(dt) {
    stretchBonds(dt);
    updateFluid(dt);
    updateShards(dt);
    updateDangles(dt);
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.t += dt;
      const k = q.t / q.life;
      if (q.land) {
        const sp = q.s.position,
          gy = juiceSurf(sp.x, sp.z);
        if (sp.y <= gy + 0.02 && sp.y > gy - 0.16 || sp.y <= 0.02) {
          q.land(sp);
          scene.remove(q.s);
          q.s.material.dispose();
          particles.splice(i, 1);
          continue;
        }
      }
      if (k >= 1) {
        scene.remove(q.s);
        q.s.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      q.vel.y -= q.g * dt;
      q.s.position.addScaledVector(q.vel, dt);
      if (q.stretch) {
        const sp = Math.min(2.2, 1 + Math.abs(q.vel.y) * q.stretch);
        q.s.scale.set(q.size / Math.sqrt(sp), q.size * sp, 1);
      } else q.s.scale.setScalar(q.size * (1 + q.grow * k));
      if (!q.land) q.s.material.opacity = q.op * (1 - smooth((k - 0.55) / 0.45));
      q.s.material.rotation += q.spin * dt;
    }
  }
  function dustBurst(pos, n = 5, sz = 0.5) {
    sz *= Math.max(0.55, G.rackScale * 1.4);
    for (let i = 0; i < n; i++) spawn('dust', pos.clone().add(V3(rand(-.3, .3), 0.1, rand(-.2, .2))), V3(rand(-1.2, 1.2), rand(0.4, 1.2), rand(-0.6, 0.8)), rand(0.45, 0.8), sz * rand(.7, 1.2), {
      g: 0.6,
      grow: 1.4,
      op: 0.85
    });
  }
  function sparkBurst(pos, n = 14, spread = 2, sz = 0.42) {
    for (let i = 0; i < n; i++) spawn(i % 3 ? 'spark' : 'star', pos.clone().add(V3(rand(-spread, spread), rand(0.2, 0.8), rand(-spread, spread))), V3(rand(-1, 1), rand(2.5, 4.5), rand(-1, 1)), rand(0.8, 1.3), sz * rand(.7, 1.3), {
      g: 5,
      spin: rand(-4, 4)
    });
  }
  // The preference is independent of the level, undo history and dried stains.
  let classicFx = false;
  try {
    classicFx = __bpStore.getItem('bp.splashStyle') === 'classic';
  } catch (_unused) {}
  const MODERN_FX = 1,
    CLASSIC_FX = 2;
  function effectLayer(obj, layer) {
    obj.traverse(child => child.layers.set(layer));
  }
  function syncEffectLayers() {
    camera.layers.disable(classicFx ? MODERN_FX : CLASSIC_FX);
    camera.layers.enable(classicFx ? CLASSIC_FX : MODERN_FX);
    for (const mat of lipCache.values()) mat.visible = !classicFx;
  }
  const effectsSetting = $('#effectsSetting');
  // coloured juice
  const PUD = [];
  const PUD_GEO = (() => {
    const g = new THREE.CircleGeometry(1, 22);
    g.rotateX(-Math.PI / 2);
    return g;
  })();
  const PUD_TEX = canvasTex(128, 128, c => {
    // a flat glossy pool: even colour, a darker rim, one soft glint
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, '#dedede');
    g.addColorStop(0.78, '#d6d6d6');
    g.addColorStop(0.9, '#b4b4b4');
    g.addColorStop(0.97, 'rgba(160,160,160,.9)');
    g.addColorStop(1, 'rgba(160,160,160,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(64, 64, 62, 0, TAU);
    c.fill();
    const h = c.createRadialGradient(46, 44, 1, 46, 44, 18);
    h.addColorStop(0, 'rgba(255,255,255,.95)');
    h.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = h;
    c.beginPath();
    c.ellipse(46, 44, 20, 12, -0.6, 0, TAU);
    c.fill();
  });
  function juiceColor(ci) {
    return fleshColors(ci).juice;
  }
  function juiceSurf(x, z) {
    var _G$rescue2;
    // where a drop comes to rest: the play area, the wooden frame around it, or the floor
    if (((_G$rescue2 = G.rescue) === null || _G$rescue2 === void 0 ? void 0 : _G$rescue2.phase) === 'rise') return 0; // the bin tray has left the floor
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m <= INSET / 2 + 0.05) return BOARD.surf;
    if (m <= BOARD.S / 2 + 0.03) return RAIL_TOP;
    return 0;
  }
  // dried juice: it soaks into the board and the frame and stays there, level after level
  const STAIN = {
    group: new THREE.Group(),
    list: []
  };
  scene.add(STAIN.group);
  const STAIN_TEX = [0, 1, 2].map(v => canvasTex(128, 128, (c, w, h) => {
    const r = rngFrom(4400 + v * 37),
      cx = w / 2,
      cy = h / 2,
      R = w * 0.4,
      n = 30,
      pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU,
        k = 0.76 + r() * 0.26 + 0.09 * Math.sin(a * 3 + v * 2);
      pts.push([cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k]);
    }
    const path = () => {
      c.beginPath();
      c.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
      for (let i = 0; i < n; i++) {
        const p = pts[i],
          q = pts[(i + 1) % n];
        c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      }
      c.closePath();
    };
    path();
    c.fillStyle = 'rgba(255,255,255,.42)';
    c.fill();
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU,
        d = r() * R * 0.7,
        rr = 3 + r() * 9;
      c.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.16})`;
      c.beginPath();
      c.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr, 0, TAU);
      c.fill();
    }
    c.save();
    path();
    c.clip();
    c.lineWidth = 10;
    c.strokeStyle = 'rgba(255,255,255,.95)';
    path();
    c.stroke();
    c.restore(); // it dries darkest at the edge
    for (let i = 0; i < 6; i++) {
      const a = r() * TAU,
        d = R * (1.02 + r() * 0.26),
        rr = 1.5 + r() * 3.5;
      c.fillStyle = 'rgba(255,255,255,.88)';
      c.beginPath();
      c.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr, 0, TAU);
      c.fill();
    }
  }));
  function stainColor(ci) {
    const j = fleshColors(ci).juice,
      hsl = {};
    j.getHSL(hsl);
    return new THREE.Color().setHSL(hsl.h, hsl.s * 0.82, hsl.l * 0.52);
  }
  function stainOpacity(st) {
    const age = Math.max(0, G.clock - st.ld);
    return 0.6 * (0.62 + 0.38 * Math.exp(-age / 8));
  } // fades a little, never goes
  function stainMesh(st) {
    const mat = new THREE.MeshBasicMaterial({
      map: STAIN_TEX[st.v % 3],
      color: stainColor(st.ci),
      transparent: true,
      opacity: stainOpacity(st),
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const m = new THREE.Mesh(PUD_GEO, mat);
    m.position.set(st.x, st.y + 0.004, st.z);
    m.rotation.y = st.rot;
    m.renderOrder = 0;
    STAIN.group.add(m);
    st.mesh = m;
    fitStain(st);
    return m;
  }
  function fitStain(st) {
    const k = st.r / 0.8;
    st.mesh.scale.set(k, 1, k * st.sq);
    st.mesh.material.opacity = stainOpacity(st);
  }
  function addStain(x, z, y, ci, r) {
    if (friendlyMode) return;
    for (const st of STAIN.list) if (st.ci === ci && Math.abs(st.y - y) < 0.05 && Math.hypot(st.x - x, st.z - z) < (st.r + r) * 0.85) {
      st.r = Math.min(st.max, Math.sqrt(st.r * st.r + r * r * 0.35));
      st.ld = G.clock;
      fitStain(st);
      return;
    }
    const st = {
      x,
      z,
      y,
      ci,
      r: Math.min(r, y > BOARD.surf + 0.05 ? 0.12 : 0.42),
      max: y > BOARD.surf + 0.05 ? 0.12 : 0.42,
      rot: rand(0, TAU),
      sq: rand(0.72, 1),
      v: Math.random() * 3 | 0,
      ld: G.clock
    };
    STAIN.list.push(st);
    stainMesh(st);
    while (STAIN.list.length > 72) {
      const o = STAIN.list.shift();
      STAIN.group.remove(o.mesh);
      o.mesh.material.dispose();
    }
  }
  function stainFrom(q) {
    if (G.rescue) return;
    const p = q.mesh.position;
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > BOARD.S / 2 + 0.03 || p.y < BOARD.surf - 0.05) return;
    addStain(p.x, p.z, p.y - 0.006, q.ci, q.r * 0.85);
  }
  function refreshStains() {
    for (const st of STAIN.list) st.mesh.material.opacity = stainOpacity(st);
  }
  function saveStains() {
    try {
      __bpStore.setItem(saveKey('bp.stains'), JSON.stringify({
        v: 1,
        s: STAIN.list.map(st => [+st.x.toFixed(3), +st.z.toFixed(3), +st.y.toFixed(3), st.ci, +st.r.toFixed(3), +st.rot.toFixed(2), +st.sq.toFixed(2), st.v, st.ld])
      }));
    } catch (e) {}
  }
  function loadStains() {
    if (friendlyMode) return;
    let d = null;
    try {
      d = JSON.parse(__bpStore.getItem(saveKey('bp.stains')) || 'null');
    } catch (e) {
      d = null;
    }
    if (!d || d.v !== 1 || !Array.isArray(d.s)) return;
    for (const a of d.s) {
      if (!Array.isArray(a) || a.length < 9) continue;
      const st = {
        x: a[0],
        z: a[1],
        y: a[2],
        ci: a[3] % PALETTE.length,
        r: a[4],
        rot: a[5],
        sq: a[6],
        v: a[7],
        ld: a[8],
        max: a[2] > BOARD.surf + 0.05 ? 0.12 : 0.42
      };
      STAIN.list.push(st);
      stainMesh(st);
    }
  }
  function juiceBurst(pos, ci, n, power = 1, size = 0.08) {
    if (friendlyMode) {
      sparkBurst(pos, Math.min(10, n), 0.35, 0.28);
      return;
    }
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU),
        sp = rand(0.6, 2.4) * power;
      juiceDrop(pos.clone().add(V3(rand(-0.05, 0.05), rand(0, 0.05), rand(-0.05, 0.05))), ci, V3(Math.cos(a) * sp, rand(1.2, 3.4) * power, Math.sin(a) * sp), size * rand(0.7, 1.5));
    }
  }
  function addStubs(q, list) {
    q.m.stubs = [];
    for (const s of list) {
      const g = new THREE.Group();
      g.position.copy(s.p);
      g.quaternion.setFromUnitVectors(UP, s.n);
      g.rotateX((Math.random() - 0.5) * 0.6);
      g.rotateZ((Math.random() - 0.5) * 0.6);
      const r = 0.024 + Math.random() * 0.01,
        len = 0.05 + Math.random() * 0.045;
      const tube = new THREE.Mesh(STUB_GEO, STUB_MAT);
      tube.scale.set(r, len, r);
      g.add(tube);
      const cap = new THREE.Mesh(STUB_CAP, stubCapMat(q.color));
      cap.scale.set(r * 0.78, len * 0.995, r * 0.78);
      g.add(cap);
      q.m.body.add(g);
      q.m.stubs.push({
        g,
        s,
        len,
        pulse: 0
      });
    }
  }
  function pumpSpurts(p, k) {
    const S = p.spurts,
      n = Math.min(S.length, 1 + Math.round(k * 2.2)),
      sz = Math.max(0.7, p.sc * 1.3);
    let w = null;
    p.m.body.updateWorldMatrix(true, false);
    if (p.m.stubs) for (const st of p.m.stubs) st.pulse = 1;
    for (let i = 0; i < n; i++) {
      const s = S[Math.random() * S.length | 0],
        st = p.m.stubs && p.m.stubs.find(x => x.s === s);
      w = p.m.body.localToWorld(s.p.clone().addScaledVector(s.n, st ? st.len : 0));
      const dir = s.n.clone().transformDirection(p.m.body.matrixWorld);
      const sp = (1.1 + Math.random() * 1.5) * k * sz;
      for (let j = 0, m = k > 0.45 ? 2 : 1; j < m; j++) juiceDrop(w.clone(), p.color, dir.clone().multiplyScalar(sp * rand(0.7, 1.15)).add(V3(rand(-0.25, 0.25), rand(0.7, 1.5) * k + 0.3, rand(-0.25, 0.25))), rand(0.05, 0.085) * sz);
    }
    if (w && k > 0.25 && Math.random() < 0.55) SND.drip && SND.drip(w);
  }
  function updateSpurts(p, dt) {
    var _p$beatT;
    if (p.m && p.m.stubs) for (const st of p.m.stubs) {
      st.pulse = Math.max(0, st.pulse - dt * 6);
      const k = st.pulse * st.pulse;
      st.g.scale.set(1 + 0.5 * k, 1 + 0.35 * k, 1 + 0.5 * k);
    }
    if (!p.spurts || !p.spurts.length || !p.m || !(p.state === 'cutfx' || p.state === 'rack' || p.state === 'tween' || p.state === 'board' || p.state === 'held')) return;
    const age = G.time - (p.cutAt || 0),
      press = p.hasFace ? Math.max(0.1, Math.exp(-age / 7)) : Math.exp(-age / 2.6);
    if (press < 0.04) return;
    const bpm = p.hasFace ? lerp(72, 150, Math.exp(-age / 6)) : 96; // the heart races, then slows but never stops
    p.beatT = ((_p$beatT = p.beatT) !== null && _p$beatT !== void 0 ? _p$beatT : rand(0, 0.2)) - dt;
    if (p.beatT <= 0) {
      p.beatT += 60 / bpm;
      pumpSpurts(p, press);
      p.dubAt = G.time + 0.15;
    }
    if (p.dubAt && G.time >= p.dubAt) {
      p.dubAt = 0;
      pumpSpurts(p, press * 0.5);
    }
  }
  // All paint transferred to a piece lives in its local frame. One small batch
  // per stained body, reused as old flecks are displaced. Never pickable.
  const dotMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.19,
    envMap: ENV,
    envMapIntensity: 0.56
  });
  const dotGeo = new THREE.SphereGeometry(1, 9, 6);
  function inkSpot(p, ci, x, y, z, rx, ry, rz) {
    const m = p.m;
    if (!m) return;
    if (!m.spots) {
      const mesh = m.spots = new THREE.InstancedMesh(dotGeo, dotMaterial, 26);
      mesh.setColorAt(0, wetInk(ci).color);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.userData.cursor = 0;
      mesh.layers.set(MODERN_FX);
      m.body.add(mesh);
    }
    const b = m.spots,
      i = b.userData.cursor++ % 26;
    b.setMatrixAt(i, new THREE.Matrix4().makeScale(rx, ry, rz).setPosition(x, y, z));
    b.setColorAt(i, wetInk(ci).color);
    b.count = Math.min(26, b.count + 1);
    b.instanceMatrix.needsUpdate = true;
    b.instanceColor.needsUpdate = true;
  }
  function speckle(p, ci, strength, cheek = false) {
    const r = rngFrom(hash32(p.id + Math.floor(G.time * 340) + 27)),
      m = p.m;
    if (!m) return;
    for (let i = 0; i < Math.ceil(8 * strength); i++) {
      const [u, v] = p.cells[r() * p.cells.length | 0],
        side = r() < 0.5 ? 1 : -1;
      let x = u + 0.5 - p.w / 2 + side * (0.22 + 0.15 * r()),
        z = v + 0.5 - p.h / 2 + 0.76 * (r() - 0.5);
      if (cheek && m.face && i < 3) {
        const px = 128 + side * (81 + 17 * r()),
          py = 121 + 31 * r();
        if (faceHas(p, px, py)) {
          const a = m.body.worldToLocal(faceWorld(p, px, py));
          x = a.x;
          z = a.z;
        }
      }
      const size = (i === 0 ? 0.11 : 0.024 + r() * 0.053) * (0.58 + strength * 0.42);
      inkSpot(p, ci, x, TOP + 0.012, z, size, 0.014, size * (0.53 + r() * 0.69));
    }
  }
  function cutFoot(p) {
    if (!p.isPart || !p.cut) return [];
    if (p.edges) return p.edges;
    const c = p.cut,
      vert = c.axis === 'v',
      sg = p.side ? -1 : 1,
      dx = vert ? sg : 0,
      dz = vert ? 0 : sg;
    const edges = p.edges = [];
    for (const [i, j] of p.cells) {
      const u = i + p.x0,
        v = j + p.y0;
      if ((vert ? u : v) !== c.k - (sg > 0 ? 1 : 0) || !c.srcCells.some(([x, z]) => x === u + dx && z === v + dz)) continue;
      edges.push({
        i,
        j,
        dx,
        dz,
        x: i + 0.5 - p.w / 2 + dx * 0.49,
        z: j + 0.5 - p.h / 2 + dz * 0.49
      });
    }
    return edges;
  }
  function stampEdge(p, origin, sc, fresh) {
    const edges = cutFoot(p);
    for (const e of edges) {
      const len = Math.min(0.26, sc * 0.31);
      for (const offset of [-0.31, 0.035, 0.32]) {
        const pos = origin.clone().add(V3(e.x + e.dz * offset, 0, e.z + e.dx * offset).multiplyScalar(sc));
        addPuddle(pos, p.color, len * (offset < 0 ? 0.78 : 1), null);
      }
      if (fresh) inkSpot(p, p.color, e.x, 0.075, e.z, e.dx ? 0.065 : 0.32, 0.058, e.dz ? 0.065 : 0.32);
    }
  }
  function landedOnBoard(q) {
    if (classicFx) return;
    const sc = BOARD.cs,
      origin = gridWorld(q, q.pos);
    // Enough dye travels with the next piece to show when it is lifted again.
    let taken = 0;
    for (let j = PUD.length - 1; j >= 0 && taken < 3; j--) {
      const pool = PUD[j];
      if (pool.tear || pool.dried || pool.ci === q.color) continue;
      const pos = pool.mesh.position;
      if (Math.abs(pos.y - BOARD.surf) > 0.04) continue;
      const x = (pos.x - origin.x) / sc,
        z = (pos.z - origin.z) / sc;
      const cell = q.cells.find(([u, v]) => Math.abs(x + q.w / 2 - u - 0.5) < 0.5 && Math.abs(z + q.h / 2 - v - 0.5) < 0.5);
      if (!cell) continue;
      const [u, v] = cell,
        cx = u + 0.5 - q.w / 2,
        cz = v + 0.5 - q.h / 2;
      const free = [[0, 1], [1, 0], [-1, 0], [0, -1]].filter(([a, b]) => !q.cells.some(([i, k]) => i === u + a && k === v + b));
      if (!free.length) continue;
      const [dx, dz] = free.sort(([a, b], [c, d]) => (c - a) * (x - cx) + (d - b) * (z - cz))[0];
      const r = clamp(pool.r / sc, 0.07, 0.25);
      inkSpot(q, pool.ci, dx ? cx + dx * 0.48 : x, 0.081, dz ? cz + dz * 0.48 : z, dx ? 0.04 : r, 0.06, dz ? 0.04 : r);
      taken++;
    }
    if (q.isPart) stampEdge(q, origin, sc, true);
    // The neighbour can have been placed first OR last.
    for (const p of G.pieces) if (p.pos && p.isPart && p.m) for (const e of cutFoot(p)) {
      const u = p.pos.x + e.i + e.dx,
        v = p.pos.y + e.j + e.dz;
      const other = G.pieces.find(o => o !== p && o.pos && o.m && (p === q || o === q) && o.cells.some(([x, z]) => x + o.pos.x === u && z + o.pos.y === v));
      if (!other) continue;
      for (const offset of [-0.2, 0.04, 0.21]) {
        const x = e.x + e.dz * offset,
          z = e.z + e.dx * offset;
        inkSpot(p, p.color, x, TOP - 0.019, z, e.dx ? 0.059 : 0.156, 0.052, e.dz ? 0.063 : 0.155);
        inkSpot(other, p.color, u - other.pos.x + 0.5 - other.w / 2 - e.dx * 0.475 + e.dz * offset, TOP - 0.042, v - other.pos.y + 0.5 - other.h / 2 - e.dz * 0.475 + e.dx * offset, e.dx ? 0.065 : 0.125, 0.063, e.dz ? 0.071 : 0.125);
      }
      other.startled = G.time;
      other.squeezed = p.m.root.position;
    }
  }
  const clinging = [];
  function clearBonds(p) {
    for (let i = clinging.length - 1; i >= 0; i--) {
      const b = clinging[i];
      if (p && p !== b.p) continue;
      scene.remove(b.rig);
      clinging.splice(i, 1);
    }
  }
  function liftEdge(p) {
    if (classicFx) return;
    if (!p.isPart || !p.m || !['board', 'rack'].includes(p.state)) return;
    const s = p.sc,
      origin = p.wp.clone().setY(p.state === 'board' ? BOARD.surf : 0);
    clearBonds(p);
    stampEdge(p, origin, s, false);
    for (const e of cutFoot(p).slice(0, 2)) {
      const local = V3(e.x, 0.073, e.z),
        foot = origin.clone().addScaledVector(local, s);
      foot.y = juiceSurf(foot.x, foot.z) + 0.012;
      const rig = new THREE.Group();
      scene.add(rig);
      for (let k = 0; k < 2; k++) {
        const tube = new THREE.Mesh(LIMB_GEO, wetInk(p.color)),
          drop = new THREE.Mesh(BALL_GEO, tube.material);
        rig.add(tube, drop);
      }
      effectLayer(rig, MODERN_FX);
      clinging.push({
        p,
        rig,
        local,
        foot,
        t: 0,
        s
      });
    }
  }
  function stretchBonds(dt) {
    for (let i = clinging.length - 1; i >= 0; i--) {
      const b = clinging[i];
      b.t += dt;
      if (!b.p.m || b.t > 0.30 || b.p.state === 'board' || b.p.state === 'bin') {
        scene.remove(b.rig);
        clinging.splice(i, 1);
        continue;
      }
      const a = b.foot,
        c = b.p.m.body.localToWorld(b.local.clone()),
        len = c.distanceTo(a);
      if (!b.breakAt && (len > 1.7 * b.s || b.t > 0.17)) b.breakAt = b.t;
      const k = b.breakAt ? clamp((b.t - b.breakAt) / 0.10) : 0;
      const mid = a.clone().lerp(c, 0.48);
      mid.y -= 0.054 * b.s;
      for (let h = 0; h < 2; h++) {
        const p = h ? c : a,
          tube = b.rig.children[h * 2],
          drop = b.rig.children[h * 2 + 1];
        const end = mid.clone().lerp(p, easeOut(k)),
          d = end.clone().sub(p);
        if (len > 2.1 * b.s) d.setLength(Math.min(d.length(), 0.24 * b.s * (1 - k)));
        const r = b.s * (0.056 - 0.031 * clamp(len / b.s)) * (1 - k);
        tube.position.copy(p);
        tube.scale.set(r, d.length(), r);
        tube.quaternion.setFromUnitVectors(UP, d.normalize());
        drop.position.copy(p).add(d);
        drop.scale.set(r * 1.24, r * 1.77, r * 1.24);
      }
    }
  }
  // Test only the descending crossing of a top face, never the rising spray.
  function splashBody(d, dt) {
    if (d.depth || d.v.y >= 0 || d.s0 < 0.045 || d.p.y < 0 || d.p.y > 1.9) return false;
    for (const p of G.pieces) {
      var _p$startled;
      if (!p.m || !p.m.root.visible || !(p.state === 'rack' || p.state === 'board') || p.color === d.ci) continue;
      const w = p.m.root.position,
        y = w.y + TOP * p.sc;
      if (d.p.y > y || d.p.y - d.v.y * dt < y) continue;
      const x = (d.p.x - w.x) / p.sc,
        z = (d.p.z - w.z) / p.sc;
      if (!p.cells.some(([u, v]) => Math.abs(x + p.w / 2 - u - 0.5) < 0.48 && Math.abs(z + p.h / 2 - v - 0.5) < 0.48)) continue;
      if (p.lastSpray && G.time - p.lastSpray < 0.14) return false;
      p.lastSpray = G.time;
      const r = clamp(d.s0 * 0.88, 0.04, 0.117);
      const s = Math.hypot(d.v.x, d.v.z) || 1,
        dx = d.v.x / s,
        dz = d.v.z / s;
      const inside = (x, z) => p.cells.some(([u, v]) => Math.abs(x + p.w / 2 - u - 0.5) < 0.48 && Math.abs(z + p.h / 2 - v - 0.5) < 0.48);
      const dab = (j, side, rx, rz) => {
        const tx = x + (j * dx - side * dz) * r,
          tz = z + (j * dz + side * dx) * r;
        if (inside(tx, tz)) inkSpot(p, d.ci, tx, TOP + 0.012, tz, rx * r, 0.019, rz * r);
      };
      dab(0, 0, 0.79 + 0.29 * Math.abs(dx), 0.73 + 0.23 * Math.abs(dz));
      if (r > 0.049) {
        dab(0.81, 0.19, 0.57, 0.59);
        dab(1.42, 0.16, 0.32, 0.28);
        if (s > 1.3) dab(2.31, 0.45, 0.18, 0.21);
      }
      if (G.time > ((_p$startled = p.startled) !== null && _p$startled !== void 0 ? _p$startled : -1) + 0.53) {
        p.startled = G.time;
        p.squeezed = null;
        if (!p.wasSprayed) {
          speckle(p, d.ci, 0.41);
          p.wasSprayed = true;
        }
      }
      return true;
    }
    return false;
  }
  function updateDrips(p, dt) {
    if (friendlyMode) return;
    updateSpurts(p, dt);
    if (!classicFx && p.drips && (p.state === 'board' || p.state === 'rack') && G.time > (p.oozeAgain || 0) && G.time - p.cutAt < 20) {
      p.oozeAgain = G.time + 1.85;
      stampEdge(p, p.wp.clone().setY(p.state === 'board' ? BOARD.surf : 0), p.sc, false);
    }
    if (!p.drips || p.state === 'bin' || p.state === 'drop' || p.state === 'gone' || !p.m) return;
    const age = G.time - p.cutAt,
      rate = 0.35 + 8 * Math.exp(-age / 10) * (p.state === 'held' ? 1.6 : 1);
    p.dripAcc = (p.dripAcc || 0) + rate * dt;
    while (p.dripAcc >= 1) {
      p.dripAcc -= 1;
      const lp = p.drips[Math.random() * p.drips.length | 0];
      const wp = p.m.body.localToWorld(lp.clone().add(V3(rand(-0.06, 0.06), 0, rand(-0.06, 0.06))));
      juiceDrop(wp, p.color, V3(rand(-0.15, 0.15), -0.2, rand(-0.15, 0.15)), rand(0.07, 0.11) * Math.max(0.7, p.sc * 1.3));
    }
  }

  /* ---------- 10. pieces: rules ---------- */
  const N = () => G.N;
  const cellCount = () => G.N * G.N - (G.rescue && G.rescue.dead ? G.rescue.dead.length : 0);
  const live = () => G.pieces.filter(p => !p.discarded && p.state !== 'gone');
  const filled = () => G.pieces.reduce((a, p) => a + (p.pos ? p.cells.length : 0), 0);
  const isFull = () => filled() === cellCount();
  function occupied(except) {
    const s = new Set();
    for (const p of G.pieces) if (p !== except && p.pos) for (const [u, v] of p.cells) s.add(p.pos.x + u + ',' + (p.pos.y + v));
    if (G.rescue && G.rescue.dead) for (const c of G.rescue.dead) s.add(c % G.N + ',' + (c / G.N | 0));
    return s;
  }
  function fits(p, x, y) {
    const occ = occupied(p),
      n = G.N;
    return p.cells.every(([u, v]) => x + u >= 0 && y + v >= 0 && x + u < n && y + v < n && !occ.has(x + u + ',' + (y + v)));
  }
  const samePlace = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;
  function localDrop(p, x, y, prev) {
    let best = null,
      bd = 0.9;
    const nx = Math.round(x),
      ny = Math.round(y);
    for (let r = ny - 1; r <= ny + 1; r++) for (let c = nx - 1; c <= nx + 1; c++) {
      const d = Math.hypot(c - x, r - y);
      if (d <= bd && fits(p, c, r)) {
        bd = d;
        best = {
          x: c,
          y: r
        };
      }
    }
    if (best && prev && !samePlace(best, prev)) {
      const pd = Math.hypot(prev.x - x, prev.y - y);
      if (pd <= .85 && pd - bd < .12 && fits(p, prev.x, prev.y)) return prev;
    }
    return best;
  }
  // The generator's solution is a fallback for hints.
  function targetOf(p) {
    const plan = G.plan[p.block];
    if (!plan) return {
      bad: true
    };
    if (!p.isPart) {
      if (plan.type === 'whole') return {
        pos: plan.pos
      };
      if (plan.type === 'decoy') return {
        pos: null
      };
      return {
        needCut: plan.seam
      };
    }
    if (plan.type !== 'cut' || plan.seam.axis !== p.cut.axis || plan.seam.k !== p.cut.k) return plan.type === 'decoy' ? {
      pos: null
    } : {
      bad: true
    };
    return {
      pos: plan.keep[p.side] || null
    };
  }
  function planHint(preferred) {
    const ps = live();
    const tg = new Map(ps.map(p => [p, targetOf(p)]));
    if ([...tg.values()].some(t => t.bad)) return null;
    const needCuts = ps.filter(p => tg.get(p).needCut);
    if (needCuts.length > G.cutsLeft) return null;
    const wrong = ps.filter(p => p.pos && !samePlace(p.pos, tg.get(p).pos));
    if (wrong.length) return {
      kind: 'remove',
      p: wrong.includes(preferred) ? preferred : wrong[wrong.length - 1]
    };
    // fill with what fits as it is; the scissors come up only once that is done
    const order = ps.slice().sort((a, b) => Number(b === preferred) - Number(a === preferred));
    for (const p of order) {
      const t = tg.get(p);
      if (!p.pos && t.pos && fits(p, t.pos.x, t.pos.y)) return {
        kind: 'place',
        p,
        pos: t.pos
      };
    }
    if (needCuts.length) {
      const p = needCuts.includes(preferred) ? preferred : needCuts[0];
      return {
        kind: 'cut',
        p,
        seam: tg.get(p).needCut
      };
    }
    return null;
  }
  function unitOf(p) {
    return solverUnit(p.cells, p.w, p.h, p.canCut ? true : 'part');
  }
  function findHint(preferred) {
    if (G.rescue) return rescueHint(preferred);
    const n = G.N,
      ps = live();
    const plan = planHint(preferred);
    // A plan that preserves the board is already a solution. Only search for
    // cheaper ones. Before suggesting a removal, try every allowed cut budget.
    const plannedCuts = ps.filter(p => targetOf(p).needCut).length;
    const maxCuts = plan && plan.kind !== 'remove' ? plannedCuts - 1 : G.cutsLeft;
    if (maxCuts < 0) return plan;
    const free = ps.filter(p => !p.pos),
      occ = new Uint8Array(n * n);
    for (const p of ps) if (p.pos) for (const [x, y] of p.cells) occ[(p.pos.y + y) * n + p.pos.x + x] = 1;
    const units = free.map(unitOf);
    for (let c = 0; c <= maxCuts; c++) {
      const r = solveTiling(n, occ, units, c, 90000);
      if (r.ok) {
        const whole = r.sol.filter(e => e.cut === undefined); // whole blocks first, the cut last
        const e = whole.find(e => free[e.ui] === preferred) || whole[0];
        if (e) return {
          kind: 'place',
          p: free[e.ui],
          pos: {
            x: e.x,
            y: e.y
          }
        };
        const cutE = r.sol.find(e => e.cut !== undefined);
        if (cutE) {
          const u = units[cutE.ui].cuts[cutE.cut];
          return {
            kind: 'cut',
            p: free[cutE.ui],
            seam: {
              axis: u.axis,
              k: u.k
            }
          };
        }
        return null;
      }
    }
    if (plan) return plan;
    const allU = ps.map(unitOf);
    for (let c = 0; c <= G.cutsLeft; c++) {
      const r = solveTiling(n, null, allU, c, 90000);
      if (r.ok) {
        const ok = new Set(r.sol.filter(e => e.cut === undefined && ps[e.ui].pos && ps[e.ui].pos.x === e.x && ps[e.ui].pos.y === e.y).map(e => ps[e.ui]));
        const w = ps.find(p => p.pos && !ok.has(p));
        if (w) return {
          kind: 'remove',
          p: w
        };
      }
      if (c === G.cutsLeft && (r.aborted || r.ok)) return {
        kind: 'unknown'
      };
    }
    return {
      kind: 'stuck'
    };
  }
  function gridWorld(p, pos, out = V3()) {
    const n = G.N,
      cs = BOARD.cs;
    return out.set((-n / 2 + pos.x + p.w / 2) * cs, BOARD.surf, (-n / 2 + pos.y + p.h / 2) * cs);
  }
  function overBoardXZ(x, z) {
    const h = INSET / 2 + 0.05;
    return Math.abs(x) <= h && Math.abs(z) <= h;
  }

  /* ---------- 11. character animation ---------- */
  const _v = V3(),
    _q = new THREE.Quaternion(),
    _e = new THREE.Euler();
  const FRIENDLY_MOOD = {
    pain: 'hope',
    agony: 'startle',
    hurt: 'hope',
    sad: 'watch',
    scared: 'startle',
    shock: 'startle',
    doomed: 'watch',
    dead: 'sleep',
    faint: 'sleep',
    rolled: 'hope',
    gloom: 'hope',
    weak: 'hope',
    beg: 'hope',
    clouded: 'hope',
    bitter: 'proud',
    strain: 'hope',
    fall: 'startle'
  };
  function setMood(p, mood, dur = 0) {
    if (friendlyMode) mood = FRIENDLY_MOOD[mood] || mood;
    if (dur > 0) {
      p.tmpMood = mood;
      p.tmpUntil = G.time + dur;
    } else p.mood = mood;
  }
  function curMood(p) {
    return p.tmpUntil > G.time ? p.tmpMood : p.mood;
  }
  // A reaction may briefly change a face, never the puzzle state or the
  // underlying mood. Only the mate of this particular offcut recognises it.
  function remembers(other, landed = false) {
    if (G.rescue || !other.isPart || G.mode === 'restart') return;
    for (const p of G.pieces) if (p !== other && p.isPart && p.pos && p.block === other.block && p.m && p.hasFace) {
      if (landed) {
        p.watchHalf = null;
        p.lostAt = G.time;
        p.winceAt = G.time + 4.2;
      } else p.watchHalf = other;
    }
  }
  function expression(p) {
    var _G$rescue3, _G$rescue4, _p$startled2, _p$body, _G$cut2, _G$hold2;
    const t = G.time,
      kind = p.state;
    if (kind === 'cutfx' || kind === 'drop' || kind === 'bin' || kind === 'tower' || kind === 'towerDone') return null;
    if (!G.rescue && kind === 'board' && p.isPart) {
      var _p$lostAt;
      const q = p.watchHalf;
      if (q) {
        if (q.m && (q.state === 'held' || q.state === 'drop') && G.mode === 'dispose') {
          p.look = q.m.root.position;
          return 'recognise';
        }
        p.watchHalf = null;
      }
      const since = t - ((_p$lostAt = p.lostAt) !== null && _p$lostAt !== void 0 ? _p$lostAt : -5);
      if (since < 0.24) return 'flinch';
      if (since < 0.6) {
        p.look = BIN.root.position;
        return 'swallow';
      }
      if (since < 1.25) {
        p.look = camera.position;
        return 'recognise';
      }
    }
    if (((_G$rescue3 = G.rescue) === null || _G$rescue3 === void 0 ? void 0 : _G$rescue3.phase) === 'pour' || ((_G$rescue4 = G.rescue) === null || _G$rescue4 === void 0 ? void 0 : _G$rescue4.phase) === 'rise') return null;
    const start = t - ((_p$startled2 = p.startled) !== null && _p$startled2 !== void 0 ? _p$startled2 : -1);
    if (start < 0.15) return 'flinch';
    if (start < 0.51 && p.squeezed) {
      p.look = p.squeezed;
      return 'anxious';
    }
    if (!G.rescue || G.rescue.phase !== 'play' || !p.hasFace) return null;
    const id = ((_p$body = p.body) !== null && _p$body !== void 0 ? _p$body : p.id) % 4;
    if (t > p.upAt && t < p.upUntil && kind !== 'held') {
      p.look = p.lookUp;
      return id % 2 ? 'startle' : 'shock';
    }
    if (kind === 'res') {
      var _G$cut, _G$hold;
      const R = p.res;
      if (R.kind === 'sleep' || R.leaving) return null;
      if (R.watchUntil > t) return id === 0 ? 'startle' : id === 2 ? 'weak' : 'watch';
      if ((_G$cut = G.cut) !== null && _G$cut !== void 0 && _G$cut.fx && id < 2) {
        if (id === 0) {
          p.look = V3(0, 0.2, 0);
          return 'scared';
        }
        p.look = V3(p.wp.x * 1.6, -1, p.wp.z);
        return 'flinch';
      }
      if ((_G$hold = G.hold) !== null && _G$hold !== void 0 && _G$hold.p && id === 3) {
        p.look = G.hold.p.m.root.position;
        return 'watch';
      }
      return null;
    }
    if (kind === 'held') {
      if (p.isPart) return null;
      const h = G.hold;
      if (h !== null && h !== void 0 && h.overBoard) {
        p.look = V3(p.wp.x, 0, p.wp.z);
        return h.cand ? 'tentative' : 'anxious';
      }
      return 'startle';
    }
    if (p === G.selected && !p.isPart) return 'tentative';
    if (!['board', 'rack'].includes(kind)) return null;
    if (p.doomed) {
      if ((t + p.seed) % 5.8 < 1.7) {
        p.look = V3(0, 0.4, 0);
        return 'beg';
      }
      return null;
    }
    if (p.tmpUntil > t && ['agony', 'pain', 'shock'].includes(p.tmpMood)) return null;
    const focus = (_G$cut2 = G.cut) === null || _G$cut2 === void 0 ? void 0 : _G$cut2.p,
      other = (_G$hold2 = G.hold) !== null && _G$hold2 !== void 0 && _G$hold2.moved && G.hold.p !== p ? G.hold.p : null;
    if (focus && focus !== p && (focus.m || G.cut.fx)) {
      var _focus$m;
      const fx = G.cut.fx;
      const dt = (fx === null || fx === void 0 ? void 0 : fx.t) || 0;
      const avert = id === 1 || id === 3;
      if (avert && dt > 0.85) {
        p.look = V3(p.wp.x * 1.5, -1, p.wp.z + 2);
        return id === 1 ? 'flinch' : 'weak';
      }
      p.look = ((_focus$m = focus.m) === null || _focus$m === void 0 ? void 0 : _focus$m.root.position) || V3(0, 1, 0);
      return fx ? 'scared' : id === 2 ? 'shock' : 'anxious';
    }
    if (other !== null && other !== void 0 && other.m) {
      if (id !== 2 || kind === 'board') {
        p.look = other.m.root.position;
        return p.isPart ? 'watch' : kind === 'board' ? 'anxious' : id === 0 ? 'beg' : 'startle';
      }
      p.look = V3(p.wp.x, -2, p.wp.z + 1.8);
      return 'weak';
    }
    if (t < p.lookBoardUntil && p.sawPlace) {
      p.look = p.sawPlace;
      return id === 1 ? 'watch' : id === 0 ? 'anxious' : 'sad';
    }
    if (kind === 'board' && t - p.placedAt < 1.04 && !p.isPart) {
      p.look = camera.position;
      return 'tentative';
    }
    if (p.isPart) return null;
    const phase = (t * 0.71 + p.seed * 3.1) % 6.2;
    if (phase < 1.47) {
      const peer = G.rackOrder[(G.rackOrder.indexOf(p) + 1) % G.rackOrder.length];
      p.look = peer !== null && peer !== void 0 && peer.m && !peer.discarded ? peer.m.root.position : V3(0, 0, 0);
      return ['watch', 'weak', 'anxious', 'startle'][id];
    }
    if (phase < 2.85 && id % 2 === 0) {
      p.look = V3(0, 0.2, 0);
      return 'watch';
    }
    return id === 1 ? 'faint' : id === 2 ? 'weak' : 'gloom';
  }
  // A tear gathers at the lower eyelid and follows the downhill side as
  // the body tilts. Its world-space drop takes over at the edge.
  const tearGlass = new THREE.MeshStandardMaterial({
    color: 0x9eddff,
    roughness: 0.04,
    envMap: ENV,
    envMapIntensity: 0.7
  });
  function tearTrail(p, M, dt) {
    var _G$rescue5;
    const m = p.m;
    if (!m.face || !m.pupils.length || ((_G$rescue5 = G.rescue) === null || _G$rescue5 === void 0 ? void 0 : _G$rescue5.phase) === 'pour' || !(M.tears || M.river) || !['board', 'rack', 'held', 'cutfx', 'res'].includes(p.state) || m.faceDecals) {
      if (m.tear) m.tear.visible = false;
      return;
    }
    const body = m.body,
      tilt = body.rotation.z,
      pitch = body.rotation.x;
    if (!m.tear) {
      m.tear = new THREE.Mesh(BALL_GEO, tearGlass);
      body.add(m.tear);
      p.tearPhase = 0.11 * (p.seed % 4);
      p.tearDX = p.tearDZ = 0;
    }
    const eye = tilt > 0 ? m.pupils[0] : m.pupils[m.pupils.length - 1],
      rad = p.face.w;
    const pos = eye.g.userData.base;
    p.tearPhase += dt * (0.35 + Math.min(1.4, Math.hypot(tilt, pitch) * 2.9));
    const a = p.tearPhase,
      run = smooth((a - 0.43) / 0.54);
    p.tearDX = lerp(p.tearDX, clamp(-tilt * 0.69, -0.23, 0.23), dt * 6);
    p.tearDZ = lerp(p.tearDZ, clamp(0.23 + pitch * 0.55, -0.2, 0.28), dt * 6);
    const bead = m.tear,
      x = pos.x + rad * run * p.tearDX,
      z = pos.z + rad * (0.114 + run * p.tearDZ);
    const r = Math.min(0.09, rad * 0.048) * smooth(a / 0.38);
    bead.visible = true;
    bead.position.set(x, TOP + 0.025, z);
    bead.scale.set(r, r * 0.55, r * (1.1 + run * 0.54));
    if (a >= 1 || !p.cells.some(([i, j]) => Math.abs(x + p.w / 2 - i - 0.5) <= 0.5 && Math.abs(z + p.h / 2 - j - 0.5) <= 0.5)) {
      if (a > 0.49 && (Math.hypot(tilt, pitch) > 0.07 || p.state === 'held')) {
        const wp = body.localToWorld(bead.position.clone());
        tearDrop(wp, V3(2.2 * p.tearDX, -0.1, 2.4 * p.tearDZ), 0.075 * p.sc);
      }
      p.tearPhase = 0;
      bead.visible = false;
    }
  }
  function updateFace(p, dt) {
    const m = p.m;
    if (!m || !m.face) return;
    const dec = !!m.face.userData.decal,
      torn = m.faceDecals; // on the skin: a cut piece's face, or the bits of it on the halves of one being cut
    let sx = 0,
      sz = 0;
    if (!dec) {
      if (p.faceSlide) {
        p.faceSlide.t += dt;
        const k = 1 - smooth(p.faceSlide.t / 0.5);
        sx = p.faceSlide.dx * k;
        sz = p.faceSlide.dz * k;
        if (p.faceSlide.t > 0.5) p.faceSlide = null;
      }
      m.face.position.set(m.face.userData.base.x + sx, m.face.userData.base.y, m.face.userData.base.z + sz);
    }
    // contortion: while it screams the face squeezes, stretches and jerks
    const cw = m.face.userData.w,
      ct = p.contort || 0;
    if (dec) contortDecal(m.face, p, ct);else if (torn) for (const d of torn) contortDecal(d, p, ct);else if (cw) {
      if (ct > 0.005) {
        const t = G.time,
          j = Math.sin(t * 53 + p.seed * 7) * 0.05 * ct,
          j2 = Math.sin(t * 41 + p.seed * 3) * 0.06 * ct,
          sq = 0.5 + 0.5 * Math.sin(t * 23 + p.seed);
        m.face.scale.set(cw * (1 + 0.05 * ct - 0.1 * ct * sq + j), 1, cw * (1 + 0.16 * ct + 0.06 * ct * sq + j2));
        m.face.rotation.y = Math.sin(t * 31 + p.seed) * 0.08 * ct;
      } else if (m.face.scale.x !== cw || m.face.rotation.y !== 0) {
        m.face.scale.set(cw, 1, cw);
        m.face.rotation.y = 0;
      }
    }
    if (ct > 0) p.contort = (p.contortHold || 0) > G.time ? ct : Math.max(0, ct - dt * 2.2);
    for (const a of m.arms) {
      const u = a.userData;
      stepMove(u, dt);
      const rd = rideOf(u);
      a.position.set(u.base.x + sx + (rd ? rd.x : 0), u.base.y + (rd ? rd.y : 0), u.base.z + sz + (rd ? rd.z : 0));
    }
    const mood = expression(p) || shownMood(p);
    const M = MOODS[mood];
    const open = !!OPEN_EYES[M.eyes];
    p.blinkIn -= dt;
    let blink = false;
    if (open && mood !== 'shock' && mood !== 'scared') {
      if (p.blinkIn < 0) {
        blink = true;
        if (p.blinkIn < -0.11) p.blinkIn = rand(1.8, 4.6);
      }
    }
    const mat = faceMat(mood, blink);
    if (m.face.material !== mat) m.face.material = mat;
    if (torn) for (const d of torn) d.material = mat;
    const showP = open && !blink;
    const big = M.eyes === 'wide' ? 1.22 : M.eyes === 'big' ? 1.1 : 1;
    const pr = 0.055 * p.face.w * (M.pupil || 1) * (M.eyes === 'big' ? 1.12 : 1);
    let ox = 0,
      oz = 0;
    if (p.look && m.pupils.length) {
      m.body.updateWorldMatrix(true, false);
      const tl = _v.copy(p.look);
      m.body.worldToLocal(tl);
      const cl = V3().copy(camera.position);
      m.body.worldToLocal(cl);
      const pg = m.pupils[0].g,
        e = V3().copy(pg.userData.base);
      if (pg.parent && pg.parent !== m.body) e.add(pg.parent.position); // (on the half it went with)
      const a = tl.sub(e).normalize(),
        b = cl.sub(e).normalize();
      ox = (a.x - b.x) * 1.5;
      oz = (a.z - b.z) * 1.5;
      const L = Math.hypot(ox, oz);
      if (L > 1) {
        ox /= L;
        oz /= L;
      }
    }
    if (M.eyes === 'droop') oz = oz * 0.4 + 0.55;
    if (M.eyes === 'half') {
      oz = oz * 0.25 + 0.8;
      ox *= 0.5;
    }
    p.pupX = lerp(p.pupX || 0, ox, clamp(dt * 12));
    p.pupZ = lerp(p.pupZ || 0, oz, clamp(dt * 12));
    if ((p.trNow || 0) > 0.05) {
      p.pupX = clamp(p.pupX + (Math.random() - 0.5) * 0.35 * p.trNow, -1, 1);
      p.pupZ = clamp(p.pupZ + (Math.random() - 0.5) * 0.35 * p.trNow, -1, 1);
    }
    const maxX = (big * 32 - (M.pupil || 1) * 14 - 3) / 256 * p.face.w,
      maxZ = (big * 36 - (M.pupil || 1) * 14 - 3) / 192 * 0.75 * p.face.w;
    for (const pu of m.pupils) {
      const u = pu.g.userData;
      stepMove(u, dt);
      pu.g.visible = showP;
      pu.d.scale.setScalar(pr);
      let dx = p.pupX * maxX,
        dz = p.pupZ * maxZ + (M.eyes === 'droop' ? 0.012 * p.face.w : 0);
      if (u.room !== undefined) {
        const L = Math.hypot(dx, dz);
        if (L > u.room) {
          dx *= u.room / L;
          dz *= u.room / L;
        }
      } // a torn eye does not look out over the edge
      const rd = rideOf(u);
      pu.g.position.set(u.base.x + sx + dx + (rd ? rd.x : 0), u.base.y + (rd ? rd.y : 0), u.base.z + sz + dz + (rd ? rd.z : 0));
    }
    updateFaceFx(p, mood, dt);
    tearTrail(p, M, dt);
  }
  const ARM = {
    rest: s => V3(s * 0.95, 0.14, 0.38),
    up: (s, t) => V3(s * 0.9, 0.55 + 0.55 * Math.sin(t * 16 + s * 1.3), 0.25),
    cheer: (s, t) => V3(s * (0.55 + 0.25 * Math.sin(t * 11 + s * 2)), 1, -0.05),
    half: (s, t) => V3(s * 0.8, 0.45 + 0.12 * Math.sin(t * 6 + s), 0.2),
    pump: (s, t, ph) => V3(s * 0.8, 0.3, 0.5 * Math.sin(ph + (s > 0 ? Math.PI : 0)) + 0.1),
    flail: (s, t) => V3(s * (0.6 + 0.4 * Math.sin(t * 19 + s)), 0.7 + 0.3 * Math.sin(t * 13), 0.3 * Math.cos(t * 17 + s)),
    droop: s => V3(s * 0.7, -0.25, 0.7),
    reach: (s, t) => V3(s * 0.35, 0.55, -1 + 0.15 * Math.sin(t * 9 + s)),
    beg: (s, t) => V3(s * (0.42 + 0.22 * Math.sin(t * 9 + s * 1.7)), 1, 0.25 + 0.25 * Math.sin(t * 13 + s * 2.3)),
    begSlow: (s, t) => V3(s * 0.6, 0.55 + 0.2 * Math.sin(t * 3.1 + s), 0.3),
    clutch: (s, t) => V3(s * 0.3, -0.05 + 0.05 * Math.sin(t * 20 + s), 0.95),
    scared: (s, t) => V3(s * 0.45, 0.85 + 0.05 * Math.sin(t * 30 + s), 0.55)
  };
  // The pads and the indentations share the same contact locations in the
  // undeformed slice. On separation each surviving hand follows its own lip.
  function tearContacts(F) {
    const S = F.split,
      t = F.t,
      bin = F.kind === 'tearBin';
    const run = F.dir > 0 ? F.runs[0] : F.runs[F.runs.length - 1];
    const anchor = F.dir > 0 ? run.u0 : run.u1;
    const slips = bin ? [1.34, 3.15, 5.83, 8.12] : [1.12];
    const hands = S.hands || (S.hands = [{}, {}]);
    for (let i = 0; i < 2; i++) {
      const hand = hands[i],
        sg = i ? 1 : -1;
      let slip = 0;
      for (let j = 0; j < slips.length; j++) {
        const k = (t - slips[j] - (i === j % 2 ? 0 : 0.09)) / (bin ? 0.52 : 0.38);
        if (k > 0 && k < 1) slip = Math.max(slip, (i === j % 2 ? 1 : 0.32) * smooth(k / 0.32) * (1 - smooth((k - 0.45) / 0.55)));
      }
      const pull = smooth(t / 0.3) * (1 - slip * 0.87) * (1 - smooth((t - (F.snapped || 1e5)) / 0.12));
      hand.n = sg * (0.132 + 0.125 * slip);
      hand.u = F.braceU ? F.braceU[i] - sg * slip * 0.095 : anchor + F.dir * (0.18 + 0.126 * i + slip * (bin ? 0.21 : 0.14));
      hand.s = slip;
      hand.press = pull;
    }
  }
  function catchLip(F, h, arm, p) {
    const S = F.split,
      index = arm.userData.s > 0 ? 1 : 0;
    const point = S.hands[index],
      split = !!h.q;
    if (split && p.m.arms.length > 1 && h.pt.side !== index) {
      var _other$q;
      const other = halfAt(S, index, point.u);
      if (other !== null && other !== void 0 && (_other$q = other.q) !== null && _other$q !== void 0 && _other$q.m) {
        const world = splitPoint(F, other, point.u, TOP, V3());
        const pad = V3(S.v ? other.sig * 0.115 : 0, 0.111, S.v ? 0 : other.sig * 0.115);
        world.add(pad.applyQuaternion(other.q.m.body.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(other.q.sc));
        p.m.body.updateWorldMatrix(true, false);
        p.grip[index].copy(p.m.body.worldToLocal(world));
        arm.userData.press = point.press;
        return;
      }
    }
    // A lone hand on a separate piece keeps the lip directly below it.
    const sg = split ? h.sig : index ? 1 : -1;
    const u = point.u,
      n = Math.abs(point.n) * sg;
    const D = splitShape(S, h, n, u, 1);
    const normal = S.at + n + sg * (D.n + (split ? 0 : S.st.rigid));
    const x = (S.v ? normal : u) - (split ? h.ox : 0),
      z = (S.v ? u : normal) - (split ? h.oz : 0);
    const gp = p.grip[index];
    gp.set(x, TOP + D.y + 0.103 + point.s * 0.089, z);
    arm.userData.press = point.press;
  }
  function moveGrips(F) {
    const S = F.split;
    if (!S.hands || F.snapped || F.parts && F.kind === 'tearBin') return;
    if (F.parts) {
      for (const h of S.halves) {
        var _h$q;
        if ((_h$q = h.q) !== null && _h$q !== void 0 && _h$q.grip) for (const a of h.q.m.arms) catchLip(F, h, a, h.q);
      }
    } else {
      for (const a of F.p.m.arms) {
        const i = a.userData.s > 0 ? 1 : 0;
        catchLip(F, halfAt(S, i, S.hands[i].u) || S.halves[i], a, F.p);
      }
    }
  }
  const wetInks = new Map();
  function wetInk(ci) {
    if (!wetInks.has(ci)) wetInks.set(ci, new THREE.MeshStandardMaterial({
      color: ci < 0 ? 0x574324 : juiceColor(ci).clone().multiplyScalar(0.62),
      roughness: ci < 0 ? 0.62 : 0.12,
      envMap: ENV,
      envMapIntensity: 0.56
    }));
    return wetInks.get(ci);
  }
  function wetPalm(p, a, amount) {
    if (amount <= 0.001) return;
    const u = a.userData;
    if (!u.stick) {
      const g = u.stick = new THREE.Group();
      a.children[1].add(g);
      for (const [x, y, z, r] of [[0, 0.72, 0, 0.75], [-0.58, 0.51, 0.36, 0.44], [0.49, 0.51, -0.52, 0.41], [-0.81, 0.05, -0.42, 0.24], [0.65, -0.3, 0.62, 0.22], [0.38, 0, 0.87, 0.31]]) {
        const spot = new THREE.Mesh(BALL_GEO, wetInk(p.color));
        spot.layers.set(MODERN_FX);
        spot.position.set(x, y, z);
        spot.scale.set(r, r * 0.65, r);
        g.add(spot);
      }
    }
    u.stick.scale.setScalar(0.58 + 0.48 * amount);
    u.stick.position.y = 0.03 * Math.sin(G.time * 17 + p.id);
  }
  function poseArms(p, mode, dt) {
    var _p$armVis;
    const m = p.m;
    if (!m.arms.length) return;
    const t = G.time;
    const vis = mode !== 'hide';
    p.armVis = lerp((_p$armVis = p.armVis) !== null && _p$armVis !== void 0 ? _p$armVis : 1, vis ? 1 : 0, clamp(dt * 14));
    for (const a of m.arms) {
      const s = a.userData.s;
      let d;
      const limb = a.children[0],
        hand = a.children[1],
        k = clamp(dt * 15);
      if (mode === 'grip' && p.grip) {
        var _a$userData;
        const F = G.cut.fx,
          t = F.t;
        ((_a$userData = a.userData).unshifted || (_a$userData.unshifted = V3())).copy(a.position);
        const hold = smooth(t / 0.26),
          press = a.userData.press || 0;
        d = gripLocal(p, a, p.grip[s > 0 ? 1 : 0]).sub(a.position);
        const len = d.length();
        // Slide the shoulder forward with the skin rather than stretch a long
        // arm straight across the eyes. updateFace sets its rest pose each frame.
        if (len > 0.8) {
          const shift = d.clone().multiplyScalar(hold * Math.min(0.39, len - 0.8) / len);
          shift.y *= 0.35;
          a.position.add(shift);
          d.sub(shift);
        }
        const reach = lerp(0.57, Math.max(0.055, d.length()), hold);
        limb.scale.y = Math.max(0.04, reach - 0.014);
        hand.position.y = reach;
        hand.scale.set(0.15 + press * 0.033, 0.15 - press * 0.022, 0.15 + press * 0.03);
        _q.setFromUnitVectors(UP, d.normalize());
        a.quaternion.slerp(_q, hold > 0.95 ? 1 : k);
        a.scale.setScalar(Math.max(hold, p.armVis, 0.001));
        a.visible = true;
        wetPalm(p, a, smooth(openLen(F) / 0.34));
        continue;
      }
      limb.scale.y = lerp(Math.min(0.83, limb.scale.y), 0.55, k);
      hand.position.y = lerp(Math.min(hand.position.y, 0.85), 0.57, k);
      hand.scale.lerp(_v.setScalar(0.15), k);
      if (mode === 'brace') {
        d = V3(s * 0.78, s < 0 ? -0.77 : -0.2, 0.4);
      } else if (mode === 'pump') d = ARM.pump(s, t, p.phase || 0);else if (ARM[mode]) d = ARM[mode](s, t + (p.seed || 0));else d = ARM.rest(s);
      const tr = p.trNow || 0;
      if (tr > 0.02) {
        d.x += (Math.random() - 0.5) * 0.9 * tr;
        d.y += (Math.random() - 0.5) * 0.9 * tr;
        d.z += (Math.random() - 0.5) * 0.7 * tr;
      }
      if (mode !== 'grip') keepOffCut(p, a, d);
      _q.setFromUnitVectors(UP, d.normalize());
      a.quaternion.slerp(_q, clamp(dt * (16 + 34 * tr)));
      a.scale.setScalar(Math.max(0.001, p.armVis));
      a.visible = p.armVis > 0.02;
    }
  }
  function poseLegs(p, mode, dt) {
    var _p$legVis;
    const m = p.m;
    if (!m.legs.length) return;
    const t = G.time;
    const vis = mode !== 'hide';
    p.legVis = lerp((_p$legVis = p.legVis) !== null && _p$legVis !== void 0 ? _p$legVis : 1, vis ? 1 : 0, clamp(dt * 14));
    for (const L of m.legs) {
      const u = L.userData;
      let swing = 0,
        lift = 0,
        splay = 0;
      if (mode === 'run') {
        const ph = (p.phase || 0) + u.phase;
        swing = Math.sin(ph) * 0.75;
        lift = Math.max(0, Math.cos(ph)) * 0.45;
      } else if (mode === 'tap') {
        swing = Math.sin(t * 22 + u.phase) * 0.18;
        lift = Math.max(0, Math.sin(t * 22 + u.phase)) * 0.35;
      } else if (mode === 'kick') {
        swing = Math.sin(t * 17 + u.phase * 1.3) * 0.7;
        lift = 0.4 + Math.sin(t * 13 + u.phase) * 0.3;
      } else if (mode === 'kickSlow') {
        swing = Math.sin(t * 5 + u.phase * 1.3) * 0.4;
        lift = 0.3 + Math.sin(t * 4 + u.phase) * 0.15;
      } else if (mode === 'brake') {
        swing = u.front ? -0.55 : 0.35;
        splay = 0.2;
      } else if (mode === 'limp') {
        lift = -0.1;
      } else if (mode === 'shuffle') {
        swing = Math.sin(t * 6 + u.phase) * 0.1;
      }
      const tr = p.trNow || 0;
      if (tr > 0.02) {
        swing += (Math.random() - 0.5) * 0.8 * tr;
        lift += (Math.random() - 0.5) * 0.6 * tr;
      }
      const dir = V3(u.sx * (0.5 + splay), -0.62 + lift * 0.9, u.front ? 0.62 : -0.62);
      _e.set(0, swing * u.sx * (u.front ? 1 : -1), 0);
      dir.applyEuler(_e);
      _q.setFromUnitVectors(UP, dir.normalize());
      L.quaternion.slerp(_q, clamp(dt * (20 + 30 * tr)));
      L.scale.setScalar(Math.max(0.001, p.legVis));
      L.visible = p.legVis > 0.02;
    }
  }
  function placeShadow(p, surfY, lift) {
    var _p$fade;
    const m = p.m;
    const sc = p.sc;
    m.shadow.visible = p.state !== 'bin' && p.state !== 'drop' && p.state !== 'gone';
    m.shadow.position.set(p.wp.x + 0.07 + lift * 0.18, surfY + 0.006, p.wp.z + 0.1 + lift * 0.28);
    m.shadow.scale.setScalar(sc * (1 + lift * 0.22));
    m.shadow.rotation.z = -p.heading;
    m.shadow.material.opacity = 0.5 * (1 - clamp(lift * 0.55, 0, 0.7)) * ((_p$fade = p.fade) !== null && _p$fade !== void 0 ? _p$fade : 1);
  }
  function surfAt(x, z) {
    return overBoardXZ(x, z) ? BOARD.surf : 0;
  }

  /* ---------- 12. level setup ---------- */
  function newPiece(o) {
    return Object.assign({
      id: G.nextId++,
      pos: null,
      discarded: false,
      state: 'rack',
      wp: V3(),
      sc: 0.6,
      heading: 0,
      seed: Math.random() * 10,
      mood: 'hope',
      tmpMood: null,
      tmpUntil: 0,
      blinkIn: rand(0.5, 3),
      look: null,
      canCut: false,
      isPart: false,
      hasFace: true
    }, o);
  }
  function clearPieces() {
    clearSelectionHalo();
    for (const p of G.pieces) if (p.state !== 'bin' && p.state !== 'tower' && p.state !== 'towerDone') disposeModel(p);
    G.pieces = [];
    G.moves = [];
    G.discarded = 0;
    G.hold = null;
    G.selected = null;
    G.guide = null;
    hideGuide();
    if (G.cut) {
      dropBinPrep(G.cut);
      clearCutPreview();
      removeStrands();
      if (SCI) SCI.visible = false;
      G.cut = null;
    }
  }
  function createLevelCast(L) {
    const spec = levelSpec(L),
      puz = buildPuzzle(spec);
    const r = rngFrom(spec.seed ^ 0x5bd1e995);
    const c0 = Math.floor(r() * PALETTE.length);
    const colors = PALETTE.map((_, i) => (c0 + i * 5) % PALETTE.length);
    const plan = {};
    const pieces = shuffled(puz.pieces, r).map((q, i) => {
      const p = newPiece({
        cells: q.cells,
        w: q.w,
        h: q.h,
        color: colors[i % colors.length],
        canCut: true,
        state: 'run',
        seed: r() * 10,
        texSeed: hash32(L * 131 + i)
      });
      p.block = p.id;
      plan[p.block] = q.mod ? {
        type: 'cut',
        seam: q.mod.seam,
        keep: q.mod.keep
      } : q.sol ? {
        type: 'whole',
        pos: q.sol
      } : {
        type: 'decoy'
      };
      return p;
    });
    return {
      spec,
      plan,
      pieces,
      n: puz.n,
      cuts: puz.cuts || 0
    };
  }
  // The lift lasts at least 3 s. Stage the unlock board off-scene in small
  // steps. Do not change the current board, save, clock, or bin availability.
  function* stageUnlockBoard(lift) {
    const cast = lift.cast = createLevelCast(BIN_UNLOCK_LEVEL);
    const detached = new THREE.Group();
    yield;
    for (const p of cast.pieces) {
      const paintedTop = pieceTopTexture(p, new THREE.Color(PALETTE[p.color]));
      yield;
      buildModel(p, null, detached, paintedTop);
      yield;
      needFactor(p);
      yield;
      renderer.initTexture(p.m.topTex);
      yield;
      renderer.initTexture(p.m.shTex);
      yield;
    }
    cast.grid = insetTexture(cast.n);
    yield;
    renderer.initTexture(cast.grid);
  }
  function discardCast(cast) {
    var _cast$grid;
    if (!cast) return;
    for (const p of cast.pieces) if (p.m) disposeModel(p);
    (_cast$grid = cast.grid) === null || _cast$grid === void 0 || _cast$grid.dispose();
  }
  function setupLevel(L, cast = null) {
    clearPieces();
    clearPuddles();
    G.level = L;
    cast = cast || createLevelCast(L);
    G.spec = cast.spec;
    G.N = cast.n;
    G.plan = cast.plan;
    G.pieces = cast.pieces;
    G.cutsTotal = G.cutsLeft = cast.cuts;
    G.rackOrder = G.pieces.slice();
    for (const p of G.pieces) {
      if (p.m) scene.add(p.m.shadow, p.m.root);else buildModel(p); // also covers a lift finished early by restart
    }
    queueMeat([...new Set(G.pieces.map(p => p.color))], true); // the colours on this level first
    buildBoard(G.N, cast.grid);
    BIN.levelScale = 0;
    computeLayout(true);
    displayLevelLabels(L);
    $('#redoBtn').classList.remove('nudge');
    updateCount();
    controls();
    G.picture = null;
    G.clearShown = false;
    syncBinLoad();
  }

  /* ---------- 13. intro: the crowd ---------- */
  function startIntro(fromTitle) {
    G.mode = 'intro';
    G.modeT = 0;
    G.introCamStarted = false;
    document.body.classList.add('cinema');
    G.clock++;
    saveClock();
    binLevelStart(); // one more attempt: everything in the bin is one step older
    const lay = G.layout,
      S = lay.S;
    for (const p of G.pieces) {
      p.state = 'run';
      p.sc = G.rackScale;
      p.fade = 1;
      const sp = p.spot;
      const r = Math.random;
      const x0 = lay.portrait ? rand(-8, 8) + sp.x * 0.3 : sp.x + rand(-7, 7),
        z0 = TOWER.Z - rand(16, 32);
      const side0 = Math.abs(x0) < 0.4 ? r() < 0.5 ? -1 : 1 : Math.sign(x0),
        pass = V3(side0 * rand(3.3, 4.6), 0, TOWER.Z); // round the tower
      let pts;
      if (lay.portrait) {
        let side = Math.sign(sp.x);
        if (Math.abs(sp.x) < 0.4) side = r() < 0.5 ? -1 : 1;
        const lane = side * (S / 2 + 0.8 + r() * 0.45);
        pts = [V3(x0, 0, z0), pass, V3(lerp(pass.x, lane, 0.55), 0, -S / 2 - 7 - r() * 3), V3(lane, 0, -S / 2 - 1.2), V3(lane, 0, S / 2 + 0.05), V3(sp.x, 0, sp.z)];
      } else {
        pts = [V3(x0, 0, z0), pass, V3(lerp(pass.x, sp.x, 0.6) + rand(-1, 1), 0, -S / 2 - 7 - r() * 3), V3(sp.x + rand(-.4, .4), 0, sp.z - 2.2), V3(sp.x, 0, sp.z)];
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      curve.arcLengthDivisions = 300;
      const Lc = curve.getLength();
      const late = fromTitle === 'tower' ? 0.5 : 0,
        d0 = rand(0.0, 0.55) + late,
        Ta = rand(3.6, 4.6) + late;
      const trip = r() < 0.33 ? {
        at: Lc * rand(0.3, 0.6),
        dur: 0.72,
        t: -1
      } : null;
      const v = Lc / (Ta - d0 - (trip ? trip.dur * 0.7 : 0));
      p.run = {
        curve,
        L: Lc,
        v,
        d0,
        trip,
        dist: 0,
        skid: -1,
        skidFrom: 0,
        sepX: 0,
        sepZ: 0,
        sweat: r() < 0.45,
        lastStep: 0
      };
      p.wp.copy(pts[0]);
      p.heading = 0;
      p.phase = r() * TAU;
      setMood(p, 'run');
      p.m.root.visible = true;
    }
    // newcomers that come close to the bin stop and stare at it for a moment; the fuller it is, the longer they stand
    G.binCued = false;
    const nBin = BINS.items.length;
    if (nBin) {
      const bc = BIN.tgt ? BIN.tgt : BIN.root.position,
        R0 = 1.08 * BIN.scale;
      const near = G.pieces.map(p => ({
        p,
        d: Math.hypot(p.spot.x - bc.x, p.spot.z - bc.z) - Math.max(p.w, p.h) * p.sc * 0.5
      })).sort((a, b) => a.d - b.d);
      const dur = 0.45 + 0.08 * Math.min(nBin, 10);
      near.forEach((c, i) => {
        if (i === 0 || i < 3 && c.d < R0 + 1.6) c.p.run.flinch = {
          dur: dur * rand(0.92, 1.08)
        };
      });
    }
    if (fromTitle === 'restart') {
      camMove(G.camIntro, 0.85, smoother);
      G.introCamAt = 1.0;
    } else if (fromTitle === 'tower') {
      camMove(G.camIntro, 1.5, smoother);
      G.introCamAt = 1.75;
    } else {
      if (fromTitle !== 'keepcam') setCam(G.camIntro);
      G.introCamAt = 0.75;
      G.camTo = null;
      G.camT = 1;
    }
    refreshStains();
    say('');
    controls();
  }
  function binCue() {
    // the bin answers the stare: knocking if anything in it still moves
    if (BINS.items.some(it => binAge(it) <= 2)) {
      const t = G.time + 0.12;
      BINS.knockQ.push(t, t + rand(0.17, 0.24), t + rand(0.4, 0.5));
      BINS.knockT = Math.max(BINS.knockT, 3);
    }
  }
  function updateRun(p, dt) {
    const R = p.run,
      t = G.modeT;
    if (t < R.d0) {
      placeRunner(p, 0, dt);
      return;
    }
    if (R.skid < 0) {
      let sp = R.v;
      if (R.trip && R.trip.t < 0 && R.dist >= R.trip.at) {
        R.trip.t = 0;
        setMood(p, 'dizzy');
        SND.trip && SND.trip(p);
      }
      if (R.trip && R.trip.t >= 0 && R.trip.t < R.trip.dur) {
        R.trip.t += dt;
        sp = R.v * (R.trip.t < 0.42 ? 0.55 : 0.05);
        if (R.trip.t >= R.trip.dur) {
          setMood(p, 'run');
        }
      }
      R.dist += sp * dt;
      if (R.dist >= R.L - 1.5) {
        R.skid = 0;
        R.skidFrom = R.dist;
        SND.skid && SND.skid(p);
        dustBurst(p.wp, 4, 0.55);
      }
    } else {
      R.skid += dt;
      const k = easeOut(R.skid / 0.5);
      R.dist = lerp(R.skidFrom, R.L, k);
      if (R.skid > 0.15 && R.skid < 0.4 && Math.random() < dt * 14) dustBurst(p.wp.clone().add(V3(0, 0, p.h * p.sc * 0.5)), 1, 0.4);
      if (k >= 1) {
        arrive(p);
        return;
      }
    }
    placeRunner(p, dt, dt);
  }
  function placeRunner(p, adv, dt) {
    const R = p.run;
    const u = clamp(R.dist / R.L);
    const pt = R.curve.getPointAt(u),
      tg = R.curve.getTangentAt(Math.min(0.999, u + 0.001));
    const sideX = tg.z,
      sideZ = -tg.x;
    const weave = R.skid < 0 && G.modeT > R.d0 ? Math.sin(G.time * 4.2 + p.seed * 3) * 0.16 * (1 - u * 0.8) : 0;
    p.wp.set(pt.x + sideX * weave + R.sepX, 0, pt.z + sideZ * weave + R.sepZ);
    R.sepX *= Math.exp(-dt * 2.5);
    R.sepZ *= Math.exp(-dt * 2.5);
    const want = Math.atan2(tg.x, tg.z) * (R.skid < 0 ? 1 : 1 - easeOut(R.skid / 0.5));
    p.heading = lerpAngle(p.heading, want, clamp(dt * 9));
    if (G.modeT >= R.d0) {
      const speed = R.skid < 0 ? R.v : 0;
      p.phase = (p.phase || 0) + dt * TAU * (R.skid < 0 ? 2.6 + speed * 0.16 : 0.5);
      const step = Math.floor(p.phase / Math.PI);
      if (step !== R.lastStep) {
        R.lastStep = step;
        if (R.skid < 0 && !(R.trip && R.trip.t >= 0 && R.trip.t < R.trip.dur)) SND.step && SND.step(p);
      }
      if (R.skid < 0 && !(R.trip && R.trip.t >= 0 && R.trip.t < R.trip.dur)) {
        R.dustT = (R.dustT || 0) - dt;
        if (R.dustT <= 0) {
          R.dustT = rand(0.07, 0.13);
          const back = V3(Math.sin(p.heading), 0, Math.cos(p.heading)).multiplyScalar(-p.h * p.sc * 0.5);
          spawn('dust', p.wp.clone().add(back).add(V3(rand(-.2, .2) * p.w * p.sc, 0.08, 0)), V3(rand(-.5, .5), rand(.3, .8), rand(-.3, .3)).add(back.clone().multiplyScalar(0.6)), rand(.35, .55), rand(.28, .42) * Math.max(.6, p.sc * 1.5), {
            g: 0.4,
            grow: 1.6,
            op: 0.7
          });
        }
      }
      if (R.sweat && R.skid < 0 && Math.random() < dt * 3.2) spawn('sweat', p.wp.clone().add(V3(rand(-.3, .3) * p.w * p.sc, 0.55, -p.h * p.sc * 0.3)), V3(rand(-1.4, 1.4), rand(1.8, 2.8), rand(-0.8, 0.4)), 0.6, 0.22, {
        g: 9
      });
    }
  }
  function lerpAngle(a, b, t) {
    let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a + d * t;
  }
  function arrive(p) {
    p.state = 'pant';
    p.pantT = 0;
    p.wp.copy(p.spot);
    setMood(p, 'pant');
    p.look = null;
    p.binStare = p.run && p.run.flinch ? {
      t: 0,
      dur: p.run.flinch.dur
    } : null;
    if (p.binStare) {
      setMood(p, 'shock');
      SND.gasp && SND.gasp(p);
      if (!G.binCued) {
        G.binCued = true;
        binCue();
      }
      for (let i = 0; i < 2; i++) spawn('sweat', p.wp.clone().add(V3((i ? 0.35 : -0.35) * p.w * p.sc, 0.55, -p.h * p.sc * 0.3)), V3((i ? 1 : -1) * rand(0.5, 1.1), rand(1.8, 2.6), rand(-0.4, 0.1)), 0.6, 0.2, {
        g: 8
      });
    } else SND.pant && SND.pant(p);
  }
  function separation(dt) {
    const runners = G.pieces.filter(p => p.state === 'run' && p.run && p.run.skid < 0 && G.modeT > p.run.d0);
    for (let i = 0; i < runners.length; i++) for (let j = i + 1; j < runners.length; j++) {
      const a = runners[i],
        b = runners[j];
      const ra = Math.max(a.w, a.h) * a.sc * 0.5,
        rb = Math.max(b.w, b.h) * b.sc * 0.5;
      const dx = b.wp.x - a.wp.x,
        dz = b.wp.z - a.wp.z,
        d = Math.hypot(dx, dz) || 0.01,
        min = (ra + rb) * 0.92;
      if (d < min) {
        const push = (min - d) * 0.5,
          nx = dx / d,
          nz = dz / d;
        a.run.sepX -= nx * push;
        a.run.sepZ -= nz * push * 0.4;
        b.run.sepX += nx * push;
        b.run.sepZ += nz * push * 0.4;
      }
    }
  }

  /* ---------- 14. per-frame piece animation ---------- */
  // A long, tilted piece pivots on its lowest foot or corner, not its centre.
  // Work in root-local units: the root only yaws and scales uniformly on the floor.
  function supportRunner(p, flip) {
    const m = p.m,
      body = m.body;
    body.updateMatrix();
    const e = body.matrix.elements,
      a = e[1],
      b = e[5],
      c = e[9];
    let ymin = Infinity;
    const base = b * (b < 0 ? TOP : SLAB.y - SLAB.bevel);
    for (const [x, z] of p.cells) {
      const y = base + a * (x - p.w / 2 + (a < 0 ? 1 : 0)) + c * (z - p.h / 2 + (c < 0 ? 1 : 0));
      ymin = Math.min(ymin, y);
    }
    // Project each ellipsoid and its limb onto the vertical axis, including the
    // current swing and squash. This avoids scanning the rendered mesh every tick.
    for (let i = 0; i < m.legs.length + m.arms.length; i++) {
      const joint = i < m.legs.length ? m.legs[i] : m.arms[i - m.legs.length];
      if (!joint.visible) continue;
      joint.updateMatrix();
      const q = joint.matrix.elements,
        limb = joint.children[0],
        end = joint.children[1];
      const y = a * q[12] + b * q[13] + c * q[14];
      const u = a * q[0] + b * q[1] + c * q[2],
        v = a * q[4] + b * q[5] + c * q[6],
        w = a * q[8] + b * q[9] + c * q[10];
      ymin = Math.min(ymin, y + Math.min(0, v * limb.scale.y) - Math.hypot(u * limb.scale.x, w * limb.scale.z), y + v * end.position.y - Math.hypot(u * end.scale.x, v * end.scale.y, w * end.scale.z));
    }
    const clearance = 0.003 - ymin;
    // A tumble already has its own arc. Keep the running bounce and startle hop.
    body.position.y = Math.max(clearance, body.position.y + (flip ? 0 : Math.max(0, clearance)));
  }
  function animatePiece(p, dt) {
    var _p$lostAt2, _p$startled3, _G$rescue7;
    const m = p.m;
    if (!m) return;
    const t = G.time;
    const body = m.body;
    let lift = 0,
      surf = 0,
      by = 0,
      rx = 0,
      rz = 0,
      sy = 1,
      sxz = 1,
      armMode = 'rest',
      legMode = 'idle';
    const hurt = p.isPart && p.hasFace,
      chunk = p.isPart && !p.hasFace;
    switch (p.state) {
      case 'run':
        {
          const R = p.run;
          const tripping = R.trip && R.trip.t >= 0 && R.trip.t < R.trip.dur;
          if (G.modeT < R.d0) {
            legMode = 'shuffle';
            armMode = 'rest';
            by = Math.abs(Math.sin(t * 6 + p.seed)) * 0.04;
            break;
          }
          if (tripping) {
            const k = R.trip.t;
            if (k < 0.42) {
              const f = k / 0.42;
              rx = f * TAU;
              by = Math.sin(f * Math.PI) * 0.75;
              armMode = 'flail';
              legMode = 'kick';
            } else if (k < 0.6) {
              sy = 0.7;
              sxz = 1.12;
              armMode = 'flail';
              legMode = 'limp';
              if (!R.trip.dusted) {
                R.trip.dusted = 1;
                dustBurst(p.wp, 5, 0.6);
                SND.bonk && SND.bonk(p);
              }
            } else {
              const f = (k - 0.6) / (R.trip.dur - 0.6);
              by = Math.sin(f * Math.PI) * 0.3;
              armMode = 'pump';
              legMode = 'run';
            }
          } else if (R.skid >= 0) {
            rx = -0.28 * (1 - easeOut(R.skid / 0.5));
            legMode = 'brake';
            armMode = 'flail';
          } else {
            by = Math.abs(Math.sin(p.phase)) * 0.24;
            rz = Math.sin(p.phase) * 0.12;
            rx = 0.16 + Math.sin(p.phase * 2) * 0.05;
            legMode = 'run';
            armMode = 'pump';
            sy = 1 + Math.sin(p.phase * 2) * 0.07;
            sxz = 1 - Math.sin(p.phase * 2) * 0.03;
          }
          p.look = null;
          break;
        }
      case 'pant':
        {
          const F = p.binStare;
          if (F && F.t < F.dur) {
            // the first thing it sees on arriving is the bin: it shrinks back from it and stares
            F.t += dt;
            const k = F.t,
              bp = BIN.root.position,
              dx = bp.x - p.wp.x,
              dz = bp.z - p.wp.z,
              dl = Math.hypot(dx, dz) || 1;
            const lean = 0.26 * Math.min(1, k / 0.1) * (k > F.dur - 0.2 ? (F.dur - k) / 0.2 : 1);
            rx = -lean * dz / dl;
            rz = lean * dx / dl + Math.sin(t * 36 + p.seed) * 0.025;
            by = k < 0.22 ? Math.sin(k / 0.22 * Math.PI) * 0.3 : 0;
            sy = 0.9 + Math.sin(t * 31 + p.seed) * 0.02;
            sxz = 1.04;
            p.heading = lerpAngle(p.heading, 0, clamp(dt * 7));
            armMode = 'scared';
            legMode = 'tap';
            p.look = bp.clone().setY(BIN.H * BIN.scale * 0.85);
            if (k > 0.3 && curMood(p) === 'shock') setMood(p, 'scared');
            if (F.t >= F.dur) {
              setMood(p, 'pant');
              SND.pant && SND.pant(p);
            }
            break;
          }
          p.pantT += dt;
          p.heading = lerpAngle(p.heading, 0, clamp(dt * 7));
          sy = 1 + Math.sin(t * 13 + p.seed) * 0.065;
          sxz = 1 - Math.sin(t * 13 + p.seed) * 0.025;
          legMode = 'shuffle';
          armMode = 'rest';
          p.look = p.pantT > 0.5 ? camera.position : null;
          if (p.pantT > 1.35) {
            p.state = 'rack';
            setMood(p, baseRackMood(p));
          }
          break;
        }
      case 'rack':
        {
          p.heading = lerpAngle(p.heading, 0, clamp(dt * 6));
          const mood = curMood(p);
          sy = 1 + Math.sin(t * 2.4 + p.seed) * 0.025;
          if (chunk) {
            const sp = twitch(p, dt);
            rx = sp * 0.16;
            by = sp * 0.06;
            sy = 1 - sp * 0.1;
            p.look = null;
            break;
          }
          if (G.rescue) {
            const R = G.rescue,
              left = p.doomed || R.phase !== 'play' && R.phase !== 'reset';
            if (left && p !== G.selected) {
              // no room for it: it sags and watches
              sy = 0.86 + Math.sin(t * 1.4 + p.seed) * 0.014;
              sxz = 1.05;
              rx = 0.06;
              armMode = hurt ? 'clutch' : 'droop';
              legMode = 'limp';
              p.look = R.lookAt || V3(p.wp.x, -2, p.wp.z + 2.5);
              if (p.doomSobAt && t >= p.doomSobAt) {
                p.doomSobAt = t + rand(6, 11);
                SND.sob && SND.sob(p, 0.35);
              }
              break;
            }
            if (p === G.selected) {
              by = 0.1 + Math.sin(t * 3 + p.seed) * 0.02;
              armMode = hurt ? 'clutch' : 'rest';
              legMode = 'limp';
              p.look = camera.position;
              break;
            }
            sy = 1 + Math.sin(t * 1.5 + p.seed) * 0.02;
            rx = 0.03;
            armMode = hurt ? 'clutch' : 'hide';
            legMode = 'idle';
            p.look = G.hold && G.hold.moved && G.hold.p !== p && G.hold.p.m ? G.hold.p.m.root.position : p.lookBoardUntil > t ? V3(0, 0.3, 0) : V3(p.wp.x + Math.sin(p.seed * 7) * 0.6, -1.2, p.wp.z + 1.4);
            break;
          }
          if (p.doomed && G.mode === 'play' && p !== G.selected) {
            // knows it is not going anywhere: sagging, arms hanging, staring at the bin
            sy = 0.84 + Math.sin(t * 1.3 + p.seed) * 0.012;
            sxz = 1.06;
            rx = 0.07;
            armMode = 'droop';
            legMode = 'limp';
            if (p.doomSobAt && t >= p.doomSobAt) {
              p.doomSobAt = t + rand(5, 9);
              SND.sob && SND.sob(p, 0.45);
            }
            p.look = (t + p.seed * 3) % 7 < 3.2 ? BIN.root.position.clone().setY(BIN.H * BIN.scale) : V3(p.wp.x, -2, p.wp.z + 2.5);
            break;
          }
          if (G.mode === 'dispose' || G.mode === 'beat' || G.mode === 'cleared') {
            if (G.mode === 'beat' && G.modeT < 1.25) {
              armMode = 'rest';
              legMode = 'idle';
              rx = -0.08;
            } else if (friendlyMode) {
              armMode = 'rest';
              legMode = 'idle';
            } else {
              sy = 0.86 + Math.sin(t * 1.6 + p.seed) * 0.015;
              sxz = 1.05;
              armMode = hurt ? 'clutch' : 'droop';
              legMode = 'limp';
              rx = 0.05;
            }
          } else if (hurt) {
            rz = Math.sin(t * 31 + p.seed) * 0.012;
            armMode = 'clutch';
            legMode = 'limp';
            sy = 0.95 + Math.sin(t * 9 + p.seed) * 0.02;
            if (G.hold && G.hold.moved && G.hold.p !== p) armMode = 'half';
          } else {
            const pm = p.pickMe;
            if (pm && t >= pm.start && t < pm.until) {
              const k = (t - pm.start) / 0.44;
              by = Math.abs(Math.sin(k * Math.PI)) * 0.42;
              armMode = 'up';
              legMode = 'kick';
              if (Math.floor(k) !== pm.hop) {
                pm.hop = Math.floor(k);
                if (pm.hop > 0) SND.hop && SND.hop(p);
              }
            } else if (G.hold && G.hold.moved && G.hold.p !== p && G.hold.p.state === 'held') {
              armMode = 'up';
              legMode = mood === 'anxious' ? 'tap' : 'shuffle';
              by = Math.abs(Math.sin(t * 7 + p.seed)) * 0.05;
            } else if (G.cut && G.cut.p && G.cut.p !== p && G.cut.mode !== 'choose') {
              armMode = 'scared';
              legMode = 'tap';
              rz = Math.sin(t * 27 + p.seed) * 0.015;
            } else if (mood === 'anxious') {
              legMode = 'tap';
              rz = Math.sin(t * 25 + p.seed) * 0.02;
              armMode = 'rest';
              if (Math.random() < dt * 0.35) spawn('sweat', p.wp.clone().add(V3(p.w * p.sc * 0.4, 0.5, -p.h * p.sc * 0.3)), V3(rand(.3, 1), rand(1.5, 2.2), rand(-.3, .2)), 0.6, 0.18, {
                g: 8
              });
            } else {
              legMode = 'idle';
              if (p.idleHop === undefined || t > p.idleHop + 0.5) {
                if (p.idleHop === undefined || Math.random() < dt * 0.12) p.idleHop = t;
              }
              if (p.idleHop !== undefined && t - p.idleHop < 0.4) by = Math.sin((t - p.idleHop) / 0.4 * Math.PI) * 0.18;
            }
            if (p === G.selected) {
              by += 0.12 + Math.sin(t * 6) * 0.04;
              armMode = 'up';
            }
          }
          if (hurt && p === G.selected) {
            by += 0.1;
          }
          p.look = rackLook(p);
          break;
        }
      case 'held':
        {
          const h = G.hold;
          lift = h && h.overBoard ? 0.55 : 0.5;
          rz = clamp(-(p.vel ? p.vel.x : 0) * 0.04, -0.3, 0.3) + (G.mode === 'dispose' ? Math.sin(t * 31) * 0.035 : 0);
          rx = clamp((p.vel ? p.vel.z : 0) * 0.03, -0.25, 0.25);
          if (chunk) {
            const sp = twitch(p, dt);
            rx += sp * 0.2;
          } else if (G.mode === 'dispose') {
            armMode = 'reach';
            legMode = 'kick';
            p.look = binNear(p) ? BIN.root.position.clone() : camera.position;
          } else if (hurt) {
            armMode = 'clutch';
            legMode = 'kickSlow';
            p.look = V3(0, 0, 0);
          } else if (G.rescue) {
            armMode = 'droop';
            legMode = 'limp';
            p.look = V3(0, 0, 0);
          } else {
            armMode = 'cheer';
            legMode = 'kick';
            p.look = V3(0, 0, 0);
          }
          break;
        }
      case 'tween':
        {
          const tw = p.tw;
          lift = tw.lift || 0;
          armMode = tw.arms || 'rest';
          legMode = 'kick';
          if (tw.toBoard) {
            armMode = G.rescue ? hurt ? 'clutch' : 'rest' : hurt ? 'half' : 'cheer';
          }
          if (chunk) {
            armMode = 'rest';
          }
          break;
        }
      case 'cutspot':
        {
          lift = Math.sin(t * 2.2) * 0.04;
          rz = Math.sin(t * 37 + p.seed) * 0.014;
          rx = Math.sin(t * 29) * 0.01;
          armMode = 'scared';
          legMode = 'kickSlow';
          p.look = camera.position;
          p.heading = lerpAngle(p.heading, 0, clamp(dt * 8));
          break;
        }
      case 'cutfx':
        {
          const F = G.cut && G.cut.fx;
          const sh = F ? F.shake || 0 : 0;
          p.heading = p.peelYaw || 0;
          rz = Math.sin(t * 43 + p.seed) * 0.03 * sh;
          rx = Math.sin(t * 37 + p.seed * 2) * 0.025 * sh;
          by = p.fxBy || 0;
          if (chunk) {
            const sp = twitch(p, dt);
            rx += sp * 0.2;
            by += sp * 0.04;
          }
          armMode = p.fxArms || 'scared';
          legMode = 'kick';
          p.look = camera.position;
          break;
        }
      case 'board':
        {
          surf = BOARD.surf;
          legMode = 'hide';
          const dtp = t - (p.placedAt || -10);
          if (dtp < 0.32) {
            const k = dtp / 0.32;
            sy = 1 - Math.sin(k * Math.PI) * 0.22 * (1 - k);
            sxz = 1 + Math.sin(k * Math.PI) * 0.1 * (1 - k);
          } else sy = 1 + Math.sin(t * 2 + p.seed) * 0.012;
          if (chunk) {
            const sp = twitch(p, dt) * 0.6;
            rx = sp * 0.06;
            by = sp * 0.02;
            armMode = 'hide';
            p.look = null;
            break;
          }
          if (hurt) {
            rz = Math.sin(t * 33 + p.seed) * 0.008;
            if (p.winceAt === undefined || t > p.winceAt) {
              p.winceAt = t + rand(4, 8);
              setMood(p, 'pain', 0.55);
              SND.sob && SND.sob(p, 0.5);
            }
          }
          if (p.cheerUntil > t) {
            const k = t - (p.cheerUntil - 1.45);
            by = p.cheerCalm ? 0 : Math.abs(Math.sin(k * 7.5)) * (hurt ? 0.1 : 0.22);
            armMode = hurt ? 'half' : 'cheer';
          } else armMode = 'hide';
          p.look = camera.position;
          break;
        }
      case 'trudge':
        {
          legMode = 'run';
          armMode = hurt ? 'clutch' : 'droop';
          by = Math.abs(Math.sin(p.phase || 0)) * 0.05;
          rz = Math.sin(p.phase || 0) * 0.06;
          rx = 0.12;
          p.look = null;
          break;
        }
      case 'drop':
        {
          armMode = chunk ? 'rest' : 'flail';
          legMode = 'kick';
          p.look = null;
          break;
        }
      case 'tower':
        {
          armMode = chunk ? 'hide' : hurt ? 'half' : 'cheer';
          legMode = 'hide';
          by = chunk ? 0 : Math.abs(Math.sin(t * 7 + p.seed)) * (hurt ? 0.03 : 0.08);
          p.look = camera.position;
          break;
        }
      case 'bin':
        {
          armMode = 'droop';
          legMode = 'limp';
          p.look = camera.position;
          break;
        }
      case 'depart':
        {
          const D = p.dep;
          legMode = 'run';
          armMode = hurt ? 'clutch' : 'cheer';
          by = D.hop > 0 ? Math.sin(clamp(D.hop) * Math.PI) * (hurt ? 0.35 : 0.8) : Math.abs(Math.sin(p.phase)) * (hurt ? 0.2 : 0.1);
          rz = Math.sin(p.phase) * (hurt ? 0.16 : 0.08);
          p.look = null;
          break;
        }
    }
    if (p.state !== 'drop' && p.state !== 'bin' && p.state !== 'tower') {
      m.root.position.set(p.wp.x, (p.wp.y || 0) + surf + lift, p.wp.z);
      m.root.scale.setScalar(p.sc);
      m.root.rotation.set(0, p.heading, 0);
    }
    if (p.tiltX || p.tiltZ) {
      rx += p.tiltX || 0;
      rz += p.tiltZ || 0;
      if (p.state !== 'cutfx') {
        const d = Math.exp(-dt * 3.5);
        p.tiltX = (p.tiltX || 0) * d;
        p.tiltZ = (p.tiltZ || 0) * d;
        p.peelLift = (p.peelLift || 0) * d;
      }
    }
    const tr = tremOf(p);
    p.trNow = tr;
    let jx = 0,
      jz = 0;
    if (tr > 0.005) {
      // 사시나무 떨듯: the whole body shudders, with sudden jerks on top
      const T = tremble(p, tr, dt),
        sp = T.sp * T.sp * T.spS,
        w = G.time * TAU,
        sd = p.seed || 0;
      const oa = Math.sin(w * 11.3 + sd * 5) * 0.65 + Math.sin(w * 7.1 + sd) * 0.35,
        ob = Math.sin(w * 12.7 + sd * 3) * 0.6 + Math.sin(w * 8.3 + sd * 2) * 0.4;
      rx += (T.a * 0.06 + oa * 0.07) * tr + sp * 0.08 * tr;
      rz += (T.b * 0.07 + ob * 0.085) * tr + sp * 0.16 * tr;
      jx = (T.c * 0.03 + ob * 0.03 + sp * 0.05) * tr;
      jz = (T.d * 0.025 + oa * 0.02) * tr;
      sy *= 1 + T.e * 0.05 * tr - T.sp * 0.06 * tr;
      by += Math.abs(T.e) * 0.02 * tr;
      if (p.isPart && p.hasFace) {
        const age = G.time - (p.cutAt || 0);
        sy *= 1 + 0.045 * Math.sin(G.time * TAU * lerp(1.4, 3.4, Math.exp(-age / 6))) * Math.max(0.25, Math.exp(-age / 8));
      } // panting, fast and shallow
    }
    if (p.pairedAt != null) {
      var _G$rescue6;
      const f = (t - p.pairedAt) / .42;
      if (f >= 1 || p.state !== 'board' || ((_G$rescue6 = G.rescue) === null || _G$rescue6 === void 0 ? void 0 : _G$rescue6.phase) !== 'play') delete p.pairedAt;else {
        const k = Math.sin(Math.PI * f);
        by += .14 * k;
        sy *= 1 - .17 * k;
        rz += .046 * k;
      }
    }
    const shock = t - Math.max((_p$lostAt2 = p.lostAt) !== null && _p$lostAt2 !== void 0 ? _p$lostAt2 : -5, (_p$startled3 = p.startled) !== null && _p$startled3 !== void 0 ? _p$startled3 : -5);
    if (shock < 0.31 && shock >= 0 && p.state !== 'cutfx') {
      const w = Math.sin(Math.PI * shock / 0.31);
      by += 0.11 * w;
      sy *= 1 - 0.14 * w;
      rz += w * 0.042;
    }
    if (((_G$rescue7 = G.rescue) === null || _G$rescue7 === void 0 ? void 0 : _G$rescue7.phase) === 'play' && p.state === 'rack' && p.hasFace && !p.doomed) {
      var _p$body2, _G$cut3, _G$hold3;
      const n = ((_p$body2 = p.body) !== null && _p$body2 !== void 0 ? _p$body2 : p.id) % 4;
      if (t > p.upAt && t < p.upUntil) {
        rx -= 0.14;
        armMode = 'half';
      } else if ((_G$cut3 = G.cut) !== null && _G$cut3 !== void 0 && _G$cut3.fx) {
        armMode = n % 2 ? 'clutch' : 'scared';
        legMode = n === 0 ? 'tap' : 'limp';
        rz += 0.016 * Math.sin(t * 22 + p.seed);
      } else if ((_G$hold3 = G.hold) !== null && _G$hold3 !== void 0 && _G$hold3.moved) {
        armMode = n === 0 ? 'half' : n === 2 ? 'droop' : 'rest';
        legMode = n % 2 ? 'tap' : 'shuffle';
      } else if (n === 2) {
        rz += Math.sin(t * 2.3 + p.seed) * 0.027;
        armMode = 'droop';
      } else if (n === 1 && Math.sin(t + p.seed) > 0.72) armMode = 'clutch';
    }
    if (p.armHide) armMode = 'hide';
    const PIN = p.state === 'cutfx' && G.cut && G.cut.fx && G.cut.fx.p === p && !G.cut.fx.parts ? G.cut.fx.pin : null; // held in the scissors: it can only rock about where they bite
    if (PIN) {
      rx *= 0.6;
      rz *= 0.6;
    }
    body.rotation.set(rx, 0, rz);
    body.scale.set(sxz, sy, sxz);
    if (PIN) {
      const pv = _pinV.copy(PIN).multiply(_pinS.set(sxz, sy, sxz)).applyEuler(body.rotation);
      body.position.set(PIN.x - pv.x + jx * 0.12, PIN.y - pv.y + by, PIN.z - pv.z + jz * 0.12);
    } else body.position.set(jx, by + (p.peelLift || 0), jz);
    if (armMode === 'grip') updateFace(p, dt);
    poseArms(p, armMode, dt);
    poseLegs(p, legMode, dt);
    if (armMode !== 'grip') updateFace(p, dt);
    if (!G.rescue && (p.state === 'run' || p.state === 'pant' || p.state === 'rack')) {
      const trip = p.state === 'run' && p.run.trip;
      supportRunner(p, trip && trip.t >= 0 && trip.t < 0.42);
    }
    if (p.state !== 'bin' && p.state !== 'drop' && p.state !== 'tower') placeShadow(p, p.state === 'board' ? BOARD.surf : surfAt(p.wp.x, p.wp.z), lift + by * 0.8 + Math.max(0, (p.wp.y || 0) - surfAt(p.wp.x, p.wp.z)));
  }
  function tremOf(p) {
    var _F$trem;
    const st = p.state;
    if (!p.m || st === 'bin' || st === 'drop' || st === 'tower' || st === 'towerDone' || st === 'gone' || st === 'run' || st === 'pant' || st === 'depart') return 0;
    const F = G.cut && G.cut.fx;
    if (st === 'cutfx') return F ? (_F$trem = F.trem) !== null && _F$trem !== void 0 ? _F$trem : 0.8 : 0.8;
    if (st === 'cutspot') return G.cut && G.cut.stroke ? 0.6 : 0.42;
    if (p.isPart) {
      const age = G.time - (p.cutAt || 0),
        k = p.hasFace ? 0.13 + 0.85 * Math.exp(-age / 4.5) : 0.6 * Math.exp(-age / 3);
      return st === 'board' ? k * 0.55 : k;
    }
    if (F && !F.done && p.hasFace && st === 'rack') return 0.16; // the others shake while they watch
    return 0;
  }
  function tremble(p, tr, dt) {
    const s = p.tj || (p.tj = {
        a: 0,
        b: 0,
        c: 0,
        d: 0,
        e: 0,
        sp: 0,
        spT: 0.4,
        spS: 1
      }),
      k = clamp(dt * 42),
      R = () => Math.random() * 2 - 1;
    s.a += (R() - s.a) * k;
    s.b += (R() - s.b) * k;
    s.c += (R() - s.c) * k;
    s.d += (R() - s.d) * k;
    s.e += (R() - s.e) * k;
    s.spT -= dt;
    if (s.spT <= 0 && tr > 0.3) {
      s.spT = rand(0.22, 0.7) / tr;
      s.sp = 1;
      s.spS = Math.random() < 0.5 ? -1 : 1;
    }
    s.sp = Math.max(0, s.sp - dt * 7);
    return s;
  }
  function twitch(p, dt) {
    var _p$twT;
    // a severed piece still jerks now and then
    const age = G.time - (p.cutAt || 0);
    p.twT = ((_p$twT = p.twT) !== null && _p$twT !== void 0 ? _p$twT : rand(0.2, 1)) - dt;
    if (p.twT <= 0) {
      p.twT = rand(0.5, 1.6) + Math.min(4, age * 0.06);
      p.twA = 1;
    }
    p.twA = Math.max(0, (p.twA || 0) - dt * 7);
    return Math.sin(p.twA * 18) * p.twA;
  }
  function baseRackMood(p) {
    if (friendlyMode) return 'hope';
    if (p && p.doomed) return 'doomed';
    if (G.rescue) return p && p.isPart ? 'hurt' : 'gloom';
    if (p && p.isPart) return 'hurt';
    const r = filled() / cellCount();
    return r >= 0.45 ? 'anxious' : 'hope';
  }
  // has this block still got anywhere on the board: as it is, or (while cuts are left) as one of its halves
  function fitsSomewhere(cells, w, h, occ) {
    const n = G.N;
    for (let y = 0; y <= n - h; y++) for (let x = 0; x <= n - w; x++) {
      let ok = true;
      for (const [u, v] of cells) if (occ[(y + v) * n + x + u]) {
        ok = false;
        break;
      }
      if (ok) return true;
    }
    return false;
  }
  function hasPlace(p, occ) {
    if (fitsSomewhere(p.cells, p.w, p.h, occ)) return true;
    if (G.cutsLeft > 0 && p.canCut && !p.isPart) for (const o of cutOptions(p.cells, p.w, p.h)) for (const pt of o.parts) if (fitsSomewhere(pt.cells, pt.w, pt.h, occ)) return true;
    return false;
  }
  let doomSig = '';
  function updateDoom() {
    if (friendlyMode || G.mode !== 'play') {
      doomSig = '';
      return;
    }
    let sig = G.cutsLeft + '|';
    for (const q of G.pieces) if (q.pos) sig += q.id + ':' + q.pos.x + ',' + q.pos.y + ';';else if (q.state === 'rack') sig += q.id + 'r;';
    if (sig === doomSig) return;
    doomSig = sig;
    const n = G.N,
      occ = new Uint8Array(n * n);
    for (const q of G.pieces) if (q.pos) for (const [u, v] of q.cells) occ[(q.pos.y + v) * n + q.pos.x + u] = 1;
    if (G.rescue && G.rescue.dead) for (const c of G.rescue.dead) occ[c] = 1;
    for (const p of G.pieces) {
      if (p.state !== 'rack' || p.pos || p.discarded || !p.hasFace || !p.m) continue;
      const doomed = !hasPlace(p, occ);
      if (doomed && !p.doomed) {
        // it sees there is no room left for it: a jolt, then it sags
        p.doomed = true;
        p.pickMe = null;
        if (G.rescue) {
          setMood(p, 'doomed');
          p.doomSobAt = G.time + 2.5;
        } else {
          setMood(p, 'shock', 0.6);
          setMood(p, 'doomed');
          p.doomSobAt = G.time + 0.7;
          SND.gasp && SND.gasp(p);
        }
      } else if (!doomed && p.doomed) {
        p.doomed = false;
        p.doomSobAt = 0;
        setMood(p, baseRackMood(p));
      }
    }
  }
  function rackLook(p) {
    if (G.mode === 'beat' && G.modeT < 1.3) return V3(0, 0.3, 0);
    if (G.mode === 'dispose' || G.mode === 'beat') {
      if (G.hold && G.hold.p !== p && G.hold.moved) return G.hold.p.m.root.position;
      if (G.dropping) return BIN.root.position.clone().add(V3(0, BIN.H * BIN.scale, 0));
      return V3(p.wp.x, -2, p.wp.z + 2.5);
    }
    if (G.cut && G.cut.p && G.cut.p !== p && G.cut.p.m) return G.cut.p.m.root.position;
    if (G.cut && G.cut.fx && G.cut.fx.parts) return V3(0, 1, 0);
    if (G.hold && G.hold.moved && G.hold.p !== p) return G.hold.p.m.root.position;
    if (G.mode === 'play' && p.lookBoardUntil > G.time) return V3(0, 0.3, 0);
    return camera.position;
  }
  function refreshRackMoods() {
    for (const p of G.pieces) if (p.state === 'rack' && G.mode === 'play') setMood(p, baseRackMood(p));
  }

  /* ---------- 15. input ---------- */
  const ray = new THREE.Raycaster(),
    _ndc = new THREE.Vector2();
  function rayAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    _ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(_ndc, camera);
    return ray;
  }
  function planeHit(cx, cy, y) {
    const r = rayAt(cx, cy);
    const pl = new THREE.Plane(UP, -y);
    return r.ray.intersectPlane(pl, V3());
  }
  function screenOf(v) {
    const r = canvas.getBoundingClientRect();
    const q = v.clone().project(camera);
    return {
      x: r.left + (q.x + 1) / 2 * r.width,
      y: r.top + (1 - q.y) / 2 * r.height
    };
  }
  function pickable(p) {
    if (p.discarded || !p.m) return false;
    if (G.mode === 'play') return p.state === 'rack' || p.state === 'board';
    if (G.mode === 'dispose') return p.state === 'rack' && !p.pos;
    return false;
  }
  function pickPiece(cx, cy, filter = pickable) {
    const meshes = G.pieces.filter(filter).map(p => p.m.slab);
    const hits = rayAt(cx, cy).intersectObjects(meshes, false);
    if (hits.length) return hits[0].object.userData.piece;
    let best = null,
      bd = G.rescue ? 23 : 40;
    for (const p of G.pieces) {
      if (!filter(p) || p.pos) continue;
      const s = screenOf(p.m.root.position);
      const d = Math.hypot(s.x - cx, s.y - cy);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }
  function binTapped(cx, cy) {
    if (!BIN.root.visible) return false;
    const ray = rayAt(cx, cy);
    if (ray.intersectObjects(G.pieces.filter(pickable).map(p => p.m.slab), false).length) return false;
    return ray.intersectObject(BIN.body, true).length > 0;
  }
  function canInput() {
    return !G.paused && (G.mode === 'play' || G.mode === 'dispose');
  }
  canvas.addEventListener('pointerdown', e => {
    SND.unlock && SND.unlock();
    if (!canInput() || G.hold || e.button !== undefined && e.button > 0) return;
    if (G.dropping) return;
    // A tap on a closed bin must not remove a selected piece or trigger a nearby rack pick.
    if (G.mode === 'play' && !G.rescue && (!binStage || G.level < BIN_UNLOCK_LEVEL) && (!G.cut || G.cut.mode === 'choose') && binTapped(e.clientX, e.clientY)) {
      if (G.level >= BIN_UNLOCK_LEVEL && !G.cut) retryBinOnTap();
      return;
    }
    if (G.cut) {
      cutPointerDown(e);
      return;
    }
    if (binStage && binStage.beginBinTap(e)) return;
    if (binStage) hideBinAsk();
    const p = pickPiece(e.clientX, e.clientY);
    if (!p) {
      if (G.selected && G.mode === 'play') {
        const hit = planeHit(e.clientX, e.clientY, BOARD.surf);
        if (hit && overBoardXZ(hit.x, hit.z) && (!isFull() || G.rescue && G.selected.pos)) {
          const n = G.N,
            cs = BOARD.cs;
          tapPlace(G.selected, Math.floor(hit.x / cs + n / 2), Math.floor(hit.z / cs + n / 2));
        } else if (G.selected.pos) removeFromBoard(G.selected, true);else deselect();
      }
      return;
    }
    if (G.mode === 'play' && isFull() && p.pos && !G.rescue) return;
    const r = p.m.root;
    const top = r.position.y + TOP * p.sc;
    const hit = planeHit(e.clientX, e.clientY, top) || r.position.clone();
    const grip = {
      x: (hit.x - r.position.x) / p.sc + p.w / 2,
      z: (hit.z - r.position.z) / p.sc + p.h / 2
    };
    G.hold = {
      p,
      pid: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      moved: false,
      grip,
      touch: e.pointerType === 'touch',
      from: p.pos ? _objectSpread({}, p.pos) : null,
      wasSelected: G.selected === p,
      prevState: p.state,
      cand: null,
      overBoard: false,
      lastX: e.clientX,
      lastY: e.clientY
    };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (er) {}
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (G.cut && G.cut.stroke) {
      cutPointerMove(e);
      return;
    }
    const h = G.hold;
    if (!h || h.pid !== e.pointerId) return;
    dragTo(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerup', e => {
    if (G.cut && G.cut.stroke) {
      cutPointerUp(e, false);
      return;
    }
    const h = G.hold;
    if (!h || h.pid !== e.pointerId) return;
    endDrag(e.clientX, e.clientY, false);
  });
  canvas.addEventListener('pointercancel', e => {
    if (G.cut && G.cut.stroke) {
      cutPointerUp(e, true);
      return;
    }
    const h = G.hold;
    if (!h || h.pid !== e.pointerId) return;
    endDrag(e.clientX, e.clientY, true);
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (G.cut && G.cut.stroke && G.cut.stroke.pid === e.pointerId) {
      cutPointerUp(e, true);
      return;
    }
    const h = G.hold;
    if (!h || h.pid !== e.pointerId) return;
    endDrag(h.lastX, h.lastY, true);
  });
  function startHoldVisual(p) {
    liftEdge(p);
    p.state = 'held';
    p.vel = V3();
    p.lastWp = p.wp.clone();
    SND.lift && SND.lift(p);
    if (G.mode === 'play') {
      if (p.isPart) {
        if (p.hasFace) {
          setMood(p, 'pain', 0.6);
          SND.sob && SND.sob(p, 0.7);
        }
      } else if (!G.rescue) setMood(p, 'cheer');
      if (!G.rescue) for (const q of G.pieces) if (q !== p && q.state === 'rack' && !q.isPart && !q.doomed) {
        q.pickMe = {
          start: G.time + rand(0, 0.22),
          until: G.time + rand(1.2, 1.7),
          hop: -1
        };
        q.look = p.m.root.position;
      }
    } else {
      remembers(p);
      setMood(p, 'scared');
      SND.whimper && SND.whimper(p);
    }
    if (G.guide && G.guide.p !== p) hideGuide();
  }
  function dragTo(cx, cy) {
    const h = G.hold;
    const p = h.p;
    h.lastX = cx;
    h.lastY = cy;
    const dist = Math.hypot(cx - h.sx, cy - h.sy);
    if (!h.moved) {
      if (dist < (h.touch ? 7 : 4)) return;
      h.moved = true;
      startHoldVisual(p);
      if (G.selected && G.selected !== p) deselect();
    }
    const n = G.N,
      cs = BOARD.cs;
    const off = h.touch ? Math.min(1, dist / 40) * Math.min(90, stageEl.clientHeight * 0.1) : 0;
    const lift = 0.55;
    const aim = planeHit(cx, cy - off, BOARD.surf + lift + TOP * cs);
    if (!aim) return;
    const gx = aim.x / cs + n / 2,
      gz = aim.z / cs + n / 2;
    const edge = Math.hypot(Math.max(0, -gx, gx - n), Math.max(0, -gz, gz - n));
    const full = isFull() && !(G.rescue && p.pos),
      blend = full ? 0 : smooth(1 - edge / 1.7);
    const home = G.rackScale;
    const sc = lerp(home, cs, blend);
    const yG = (overBoardXZ(aim.x, aim.z) ? BOARD.surf : 0) + lift + TOP * sc;
    const aim2 = planeHit(cx, cy - off, yG) || aim;
    h.overBoard = edge <= 0.75 && !full;
    const heldLift = h.overBoard ? 0.55 : 0.5;
    const gripX = (h.grip.x - p.w / 2) * sc,
      gripZ = (h.grip.z - p.h / 2) * sc;
    const low = aim2;
    low.x -= gripX;
    low.z -= gripZ;
    const reach = carryRadius(p, sc),
      hoverY = carryHeight(sc, reach);
    const high = planeHit(cx, cy - off, hoverY + TOP * sc);
    let rise = 0;
    if (high) {
      high.x -= gripX;
      high.z -= gripZ;
      // Any point on the viewing ray between hand heights could be inside the shell.
      // Finish lifting before even the edge of an off-centre piece reaches it.
      rise = smooth(1 - binPathGap(low, high, reach) / (1.08 * BIN.scale));
      low.lerp(high, rise);
    }
    const wx = low.x,
      wz = low.z;
    p.sc = sc;
    p.wp.set(wx, rise * (hoverY - heldLift), wz);
    p.m.root.position.set(wx, p.wp.y + heldLift, wz);
    p.m.root.scale.setScalar(sc);
    const x = (wx - p.w / 2 * sc) / cs + n / 2,
      y = (wz - p.h / 2 * sc) / cs + n / 2;
    h.cand = h.overBoard ? localDrop(p, x, y, h.cand) : null;
    const raw = h.overBoard ? {
      x: Math.round(x),
      y: Math.round(y)
    } : null;
    showGhost(p, h.cand || raw, !!h.cand);
    if (G.rescue) rescueWarn(p, raw, false); // the broken squares under it light up, even when it would slide over to a place next to them
  }
  function endDrag(cx, cy, cancelled) {
    const h = G.hold;
    if (!cancelled && h.moved && (cx !== h.lastX || cy !== h.lastY)) dragTo(cx, cy);
    G.hold = null;
    const p = h.p;
    try {
      canvas.releasePointerCapture(h.pid);
    } catch (er) {}
    hideGhost(p);
    const warned = !!(G.rescue && BOARD.warnOn);
    if (G.rescue) rescueWarn(null);
    for (const q of G.pieces) q.pickMe = null;
    if (!h.moved) {
      if (!cancelled) tapPiece(p, h);
      return;
    }
    if (cancelled) {
      returnHome(p, h);
      return;
    }
    const nearBin = binNear(p, true);
    if (nearBin) {
      if (G.mode === 'dispose' && !p.pos) {
        startDrop(p);
        return;
      }
      say('hint.fillFirst', true);
      SND.nope && SND.nope();
      setLockBlink();
      returnHome(p, h);
      return;
    }
    if (h.cand && G.mode === 'play') {
      putDown(p, h.cand, h);
      return;
    }
    if (h.overBoard && G.mode === 'play') {
      if (warned) {
        say('rescue.broken', true);
        defectBump();
      } else say('hint.adjust', true);
      SND.nope && SND.nope();
      returnHome(p, h);
      return;
    }
    if (h.from && G.mode === 'play') {
      removeFromBoard(p, false, h);
      return;
    }
    returnHome(p, h);
  }
  function tapPiece(p, h) {
    if (G.mode !== 'play') {
      if (G.mode === 'dispose') say(friendlyMode ? 'hint.dragToTrain' : 'hint.dragToBin');
      return;
    }
    if (h.wasSelected) {
      deselect();
      return;
    }
    if (G.selected) deselect();
    if (G.rescue) {
      // Anchor the second tap to the square the player actually picked up.
      const u = Math.floor(h.grip.x),
        v = Math.floor(h.grip.z);
      p.tapAnchor = p.cells.find(([x, z]) => x === u && z === v);
    }
    G.selected = p;
    SND.lift && SND.lift(p);
    if (!p.isPart && !G.rescue) setMood(p, 'eager');
    if (p.state === 'board') p.selBoard = true;
    say(p.pos ? 'hint.move' : 'hint.place');
  }
  function deselect() {
    if (!G.selected) return;
    const p = G.selected;
    G.selected = null;
    if (p.state === 'rack') setMood(p, baseRackMood(p));
    say();
  }
  function tapPlace(p, cx, cy) {
    var _G$guide;
    const anchor = G.rescue && p.tapAnchor || [p.face.cellX, p.face.cellZ];
    let pos = {
      x: cx - anchor[0],
      y: cy - anchor[1]
    };
    if (G.rescue && ((_G$guide = G.guide) === null || _G$guide === void 0 ? void 0 : _G$guide.kind) === 'place' && G.guide.p === p && p.cells.some(([x, y]) => G.guide.pos.x + x === cx && G.guide.pos.y + y === cy)) pos = G.guide.pos;
    if (!fits(p, pos.x, pos.y)) {
      say('hint.noFit', true);
      SND.nope && SND.nope();
      return;
    }
    G.selected = null;
    const h = {
      from: p.pos ? _objectSpread({}, p.pos) : null
    };
    liftEdge(p);
    if (p.state === 'board') p.state = 'held';
    putDown(p, pos, h, true);
  }
  function flyTo(p, to, toScale, dur, opt = {}) {
    var _opt$arc;
    const from = p.wp.clone();
    if (p.state === 'held' && !opt.toBoard) from.y += 0.5; // keep the height it had in the hand (tweens to the board carry their own lift)
    let carryY = 0;
    if (p.state === 'held') {
      const sc = Math.max(p.sc, toScale),
        reach = carryRadius(p, sc);
      if (binPathGap(from, to, reach) <= 0) {
        from.copy(p.m.root.position);
        carryY = Math.max(from.y, carryHeight(sc, reach));
      }
    }
    p.state = 'tween';
    p.tw = {
      from,
      to: to.clone(),
      s0: p.sc,
      s1: toScale,
      t: 0,
      dur,
      carryY,
      arc: (_opt$arc = opt.arc) !== null && _opt$arc !== void 0 ? _opt$arc : 0.6,
      lift: 0,
      done: opt.done,
      toBoard: opt.toBoard,
      arms: opt.arms
    };
  }
  function updateTween(p, dt) {
    const tw = p.tw;
    tw.t += dt;
    const k = clamp(tw.t / tw.dur),
      e = smooth(k);
    p.sc = lerp(tw.s0, tw.s1, e);
    if (tw.carryY) {
      // A cancelled or missed drop must clear the wall on the way home, too.
      const liftEnd = 0.25 * clamp((tw.carryY - tw.from.y) / tw.carryY);
      p.wp.lerpVectors(tw.from, tw.to, smooth((k - liftEnd) / (0.65 - liftEnd)));
      p.wp.y = k < liftEnd ? lerp(tw.from.y, tw.carryY, smooth(k / liftEnd)) : lerp(tw.carryY, tw.to.y, smooth((k - 0.65) / 0.35));
    } else {
      p.wp.lerpVectors(tw.from, tw.to, e);
      tw.lift = Math.sin(k * Math.PI) * tw.arc + (tw.toBoard ? (1 - e) * 0.55 : 0);
    }
    if (k >= 1) {
      const d = tw.done;
      p.tw = null;
      d && d();
    }
  }
  function returnHome(p, h) {
    if (h && h.from && p.pos) {
      const to = gridWorld(p, p.pos);
      flyTo(p, V3(to.x, 0, to.z), BOARD.cs, 0.22, {
        toBoard: true,
        arc: 0.3,
        done: () => {
          p.state = 'board';
          p.placedAt = G.time;
          setMood(p, boardMood(p));
          landedOnBoard(p);
        }
      });
      return;
    }
    if (!p.isPart) setMood(p, 'sad', 0.6);
    flyTo(p, p.spot, G.rackScale, 0.3, {
      arc: 0.7,
      done: () => {
        p.state = 'rack';
        setMood(p, G.mode === 'dispose' ? p.isPart ? 'hurt' : 'sad' : baseRackMood(p));
      }
    });
  }
  function boardMood(p) {
    if (friendlyMode) return p.beam ? 'beam' : 'proud';
    if (G.rescue) return p.beam ? 'beam' : p.isPart ? 'hurt' : 'gloom';
    return p.isPart ? 'bitter' : 'proud';
  }
  function putDown(p, pos, h, fromTap) {
    const prev = h ? h.from : p.pos;
    if (!samePlace(prev, pos)) G.moves.push({
      p,
      prev: prev ? _objectSpread({}, prev) : null
    });
    p.pos = _objectSpread({}, pos);
    hideGuide();
    const to = gridWorld(p, pos);
    const finish = () => {
      p.state = 'board';
      p.placedAt = G.time;
      setMood(p, boardMood(p));
      landedOnBoard(p);
      SND.place && SND.place(p);
      if (p.isPart && p.hasFace) {
        setMood(p, 'pain', 0.45);
        p.winceAt = G.time + rand(3, 6);
      }
      dustBurst(V3(to.x, BOARD.surf, to.z), 2, 0.4);
      for (const q of G.pieces) if (q.state === 'rack' && !q.isPart) {
        setMood(q, 'sad', 0.5);
        q.lookBoardUntil = G.time + 0.6;
      }
      if (G.rescue) {
        for (const q of G.pieces) if (q !== p && q.m && q.hasFace) {
          q.sawPlace = to;
          q.lookBoardUntil = G.time + 0.63 + q.id % 4 * 0.09;
        }
        moldKnock(p);
      }
      refreshRackMoods();
      updateCount();
      controls();
      say();
      if (G.mode === 'play' && G.rescue) rescuePlaced(p, isFull());else if (G.mode === 'play' && isFull()) startBeat();
    };
    if (fromTap || p.state !== 'held') {
      flyTo(p, V3(to.x, 0, to.z), BOARD.cs, 0.26, {
        toBoard: true,
        arc: 0.6,
        done: finish
      });
    } else {
      p.wp.set(to.x, 0, to.z);
      p.sc = BOARD.cs;
      p.state = 'board';
      finish();
    }
  }
  function removeFromBoard(p, fromTap, h) {
    if (!p.pos) {
      deselect();
      return;
    }
    if (isFull() && !G.rescue) return;
    liftEdge(p);
    G.moves.push({
      p,
      prev: _objectSpread({}, p.pos)
    });
    p.pos = null;
    G.selected = null;
    hideGuide();
    SND.lift && SND.lift(p);
    flyTo(p, p.spot, G.rackScale, 0.32, {
      arc: 0.8,
      done: () => {
        p.state = 'rack';
        setMood(p, baseRackMood(p));
      }
    });
    refreshRackMoods();
    updateCount();
    controls();
    say();
  }
  function undo() {
    if (!G.moves.length || G.discarded > 0 || !(G.mode === 'play' || G.mode === 'dispose' || G.mode === 'beat') || G.hold || G.dropping || G.cut) return;
    const wasFull = isFull();
    const {
      p,
      prev
    } = G.moves[G.moves.length - 1];
    if (prev && !fits(p, prev.x, prev.y)) {
      say('hint.occupied', true);
      return;
    }
    G.moves.pop();
    hideGuide();
    G.selected = null;
    SND.undo && SND.undo();
    if (wasFull) leaveBeat();
    liftEdge(p);
    p.pos = prev ? _objectSpread({}, prev) : null;
    if (prev) {
      const to = gridWorld(p, prev);
      flyTo(p, V3(to.x, 0, to.z), BOARD.cs, 0.28, {
        toBoard: true,
        arc: 0.5,
        done: () => {
          p.state = 'board';
          p.placedAt = G.time;
          setMood(p, boardMood(p));
          landedOnBoard(p);
        }
      });
    } else flyTo(p, p.spot, G.rackScale, 0.3, {
      arc: 0.7,
      done: () => {
        p.state = 'rack';
        setMood(p, baseRackMood(p));
      }
    });
    refreshRackMoods();
    updateCount();
    controls();
    say(prev ? 'hint.undoMove' : 'hint.undoPlace');
  }

  /* ghost + guide */
  // There is only one active drag. Geometry belongs to the piece, materials
  // belong to the renderer. A transparent outline must not mask other overlays.
  const dragFill = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false
  });
  const dragLine = new THREE.LineBasicMaterial({
    transparent: true,
    opacity: 0.95,
    depthWrite: false
  });
  function makeOutline(p, y) {
    return p.shape.getPoints(6).map(v => V3(v.x, y, -v.y));
  }
  function showGhost(p, at, ok) {
    if (!at) {
      if (p.m.ghost) p.m.ghost.group.visible = false;
      if (G.rescue) rescueWarn(null);
      return;
    }
    if (!p.m.ghost) {
      const sg = new THREE.ShapeGeometry(p.shape, 4);
      sg.rotateX(-Math.PI / 2);
      const fill = new THREE.Mesh(sg, dragFill);
      const lg = new THREE.BufferGeometry().setFromPoints(makeOutline(p, 0.004));
      const line = new THREE.LineLoop(lg, dragLine);
      const group = new THREE.Group();
      group.add(fill, line);
      fill.renderOrder = 1;
      scene.add(group);
      p.m.ghost = {
        group,
        fill,
        line
      };
    }
    const g = p.m.ghost;
    g.group.visible = true;
    const w = gridWorld(p, at);
    g.group.position.set(w.x, BOARD.surf + (G.rescue ? 0.004 : 0.006), w.z);
    g.group.scale.setScalar(BOARD.cs);
    g.fill.material.color.setHex(ok ? 0xfff6d8 : 0xff6a55);
    g.fill.material.opacity = ok ? 0.62 : 0.4;
    g.line.material.color.setHex(ok ? 0xffffff : 0xff3b2a);
  }
  function hideGhost(p) {
    if (p.m && p.m.ghost) {
      disposeGhost(p);
    }
  }
  let guideObjs = null,
    selHalo = null;
  function clearSelectionHalo() {
    if (!selHalo) return;
    dropMesh(selHalo);
    selHalo = null;
  }
  function haloMesh(p, color, op) {
    const sg = new THREE.ShapeGeometry(p.shape, 5);
    sg.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: op,
      depthWrite: false
    }));
    m.renderOrder = 0;
    scene.add(m);
    return m;
  }
  function dropMesh(m) {
    if (!m) return;
    if (m.parent) m.parent.remove(m);
    m.geometry.dispose();
    m.material.dispose();
  }
  function placeHalo(h, p, grow) {
    const r = p.m.root;
    const surf = p.state === 'board' ? BOARD.surf : surfAt(p.wp.x, p.wp.z);
    h.position.set(r.position.x, surf + 0.012, r.position.z);
    h.rotation.set(0, p.heading, 0);
    const s = p.sc * grow;
    h.scale.set(s, 1, s);
  }
  /* ---------- 15a. hints you can see: the block lights up from inside, a ring of light round it, an arrow bobbing over it;
     where it goes, a see-through copy of it already sits in the spot, ringed with marching dashes ---------- */
  const GUIDE_ARROW_TEX = canvasTex(128, 128, c => {
    c.clearRect(0, 0, 128, 128);
    c.lineJoin = 'round';
    const path = () => {
      c.beginPath();
      c.moveTo(64, 116);
      c.lineTo(18, 62);
      c.lineTo(44, 62);
      c.lineTo(44, 12);
      c.lineTo(84, 12);
      c.lineTo(84, 62);
      c.lineTo(110, 62);
      c.closePath();
    };
    path();
    c.lineWidth = 14;
    c.strokeStyle = 'rgba(70,40,10,.85)';
    c.stroke(); // dark edge so it shows on anything
    const g = c.createLinearGradient(0, 12, 0, 116);
    g.addColorStop(0, '#fff3b0');
    g.addColorStop(1, '#ffb000');
    path();
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = '#fffbe6';
    path();
    c.stroke();
  });
  const GUIDE_DASH_TEX = canvasTex(64, 16, c => {
    c.clearRect(0, 0, 64, 16);
    c.fillStyle = '#fff6d6';
    roundRectPath(c, 2, 2, 34, 12, 5);
    c.fill();
    c.fillStyle = '#ff9a1a';
    roundRectPath(c, 4, 4, 30, 8, 4);
    c.fill();
  }, {
    repeat: true
  });
  const guideArrowMat = new THREE.SpriteMaterial({
    map: GUIDE_ARROW_TEX,
    transparent: true,
    depthWrite: false,
    depthTest: false
  });
  const guideDashMat = new THREE.MeshBasicMaterial({
    map: GUIDE_DASH_TEX,
    transparent: true,
    depthWrite: false
  });
  function warmBoardOverlays() {
    // Compile the four input materials before the first tap, with the same
    // lighting and fog as the main scene, without drawing any extra frames.
    const stage = new THREE.Scene();
    stage.fog = scene.fog;
    const geo = new THREE.BufferGeometry();
    for (const child of scene.children) if (child.isLight && child.visible) stage.add(child.clone());
    stage.add(new THREE.Mesh(geo, dragFill), new THREE.LineLoop(geo, dragLine), new THREE.Mesh(geo, guideDashMat), new THREE.Sprite(guideArrowMat));
    renderer.compile(stage, camera);
    renderer.initTexture(GUIDE_ARROW_TEX);
    renderer.initTexture(GUIDE_DASH_TEX);
  }
  function guideBand(p, width) {
    // a strip of quads along the outline of a block's shape, in its own cell units, lying flat
    const pts = p.shape.getPoints(6),
      pos = [],
      uv = [];
    let run = 0;
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      area += a.x * b.y - b.x * a.y;
    }
    const sgn = area > 0 ? 1 : -1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length],
        dx = b.x - a.x,
        dy = b.y - a.y,
        l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const nx = dy / l * sgn,
        ny = -dx / l * sgn,
        w = width; // outward
      const A = [a.x - nx * w * 0.5, a.y - ny * w * 0.5],
        B = [b.x - nx * w * 0.5, b.y - ny * w * 0.5],
        C = [b.x + nx * w * 0.5, b.y + ny * w * 0.5],
        D = [a.x + nx * w * 0.5, a.y + ny * w * 0.5];
      for (const [q, u, v] of [[A, run, 0], [B, run + l, 0], [C, run + l, 1], [A, run, 0], [C, run + l, 1], [D, run, 1]]) {
        pos.push(q[0], 0, -q[1]);
        uv.push(u / 0.3, v);
      }
      run += l;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }
  function guideGlowOn(p, on, k, col) {
    // the block's own materials light up
    const m = p.m;
    if (!m) return;
    for (const mat of [m.capMat, m.sideMat, m.armMat, m.limbMat]) {
      if (!mat || !mat.emissive) continue;
      if (on) {
        mat.emissive.copy(col).multiplyScalar(k);
      } else mat.emissive.setRGB(0, 0, 0);
    }
  }
  function showGuide() {
    var _gd$p$m, _gd$pos, _gd$pos2, _gd$pos3;
    const gd = G.guide,
      cached = guideObjs;
    // Still solve every request. Only reuse the last placement's drawing if
    // the model and the destination have both survived unchanged.
    if (cached !== null && cached !== void 0 && cached.parked && (gd === null || gd === void 0 ? void 0 : gd.kind) === 'place' && gd.p === cached.p && ((_gd$p$m = gd.p.m) === null || _gd$p$m === void 0 ? void 0 : _gd$p$m.geo) === cached.ghost.geometry && ((_gd$pos = gd.pos) === null || _gd$pos === void 0 ? void 0 : _gd$pos.x) === cached.x && gd.pos.y === cached.y) {
      setPlacementVisible(cached, true);
      updateGuideObjs(G.time);
      $('#helpBtn').setAttribute('aria-pressed', 'true');
      return;
    }
    clearGuideVisuals();
    if (!gd || !gd.p || !gd.p.m) return;
    const p = gd.p,
      remove = gd.kind === 'remove';
    const halo = haloMesh(p, remove ? 0xff7040 : 0xffbc31, 0.4);
    halo.renderOrder = 6;
    const ring = new THREE.Mesh(guideBand(p, 0.11), new THREE.MeshBasicMaterial({
      color: remove ? 0xff926b : 0xffdf83,
      transparent: true,
      depthWrite: false,
      opacity: 0.8
    }));
    ring.renderOrder = 7;
    scene.add(ring);
    const arrow = new THREE.Sprite(guideArrowMat);
    arrow.renderOrder = 12;
    scene.add(arrow);
    arrow.material.rotation = remove ? Math.PI : 0;
    let target = null,
      tline = null,
      seam = null,
      ghost = null;
    if (gd.kind === 'place' && gd.pos) {
      const w = gridWorld(p, gd.pos);
      target = haloMesh(p, 0xf69122, 0.22);
      target.position.set(w.x, BOARD.surf + 0.006, w.z);
      target.scale.setScalar(BOARD.cs);
      tline = new THREE.Mesh(guideBand(p, 0.09), guideDashMat);
      tline.position.set(w.x, BOARD.surf + 0.014, w.z);
      tline.scale.setScalar(BOARD.cs);
      tline.renderOrder = 8;
      scene.add(tline);
      ghost = new THREE.Mesh(p.m.geo, new THREE.MeshBasicMaterial({
        color: 0xffb34d,
        transparent: true,
        opacity: 0.12,
        depthWrite: false
      }));
      ghost.position.set(w.x, BOARD.surf, w.z);
      ghost.scale.setScalar(BOARD.cs);
      ghost.renderOrder = 5;
      scene.add(ghost);
    }
    if (gd.kind === 'cut') {
      seam = seamRibbon(p, gd.seam, true);
      $('#cutBtn').classList.add('nudge');
    }
    guideObjs = {
      halo,
      ring,
      arrow,
      target,
      tline,
      seam,
      ghost,
      p,
      x: (_gd$pos2 = gd.pos) === null || _gd$pos2 === void 0 ? void 0 : _gd$pos2.x,
      y: (_gd$pos3 = gd.pos) === null || _gd$pos3 === void 0 ? void 0 : _gd$pos3.y,
      col: new THREE.Color(remove ? 0xff5a28 : 0xffc21a)
    };
    updateGuideObjs(G.time);
    $('#helpBtn').setAttribute('aria-pressed', 'true');
  }
  function setPlacementVisible(o, visible) {
    o.parked = !visible;
    for (const m of [o.halo, o.ring, o.arrow, o.target, o.tline, o.ghost]) m.visible = visible;
    if (!visible) guideGlowOn(o.p, false);
  }
  function clearGuideVisuals() {
    if (guideObjs) {
      const o = guideObjs;
      dropMesh(o.halo);
      dropMesh(o.target);
      dropMesh(o.ring);
      if (o.tline) {
        scene.remove(o.tline);
        o.tline.geometry.dispose();
      }
      scene.remove(o.arrow);
      if (o.ghost) {
        scene.remove(o.ghost);
        o.ghost.material.dispose();
      } // the geometry is the block's own
      if (o.seam) dropMesh(o.seam);
      if (o.p) guideGlowOn(o.p, false);
      guideObjs = null;
    }
    const cb = $('#cutBtn');
    if (cb) cb.classList.remove('nudge');
  }
  function updateGuideObjs(t) {
    const o = guideObjs,
      p = G.guide.p;
    if (!p.m) {
      hideGuide();
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    placeHalo(o.halo, p, 1.16 + pulse * 0.04);
    o.halo.material.opacity = 0.34 + 0.14 * pulse;
    const r = p.m.root,
      top = r.position.y + TOP * p.sc + 0.012;
    o.ring.position.set(r.position.x, top, r.position.z);
    o.ring.rotation.set(0, p.heading, 0);
    o.ring.scale.setScalar(p.sc);
    o.ring.material.opacity = 0.72 + 0.14 * pulse;
    guideGlowOn(p, true, 0.03 + 0.05 * pulse, o.col);
    const bob = Math.abs(Math.sin(t * 4.2)) * 0.28,
      size = clamp(0.5 + Math.max(p.w, p.h) * p.sc * 0.18, 0.5, 0.9);
    o.arrow.position.set(r.position.x, top + 0.45 + size * 0.5 + bob, r.position.z);
    o.arrow.scale.setScalar(size);
    if (o.target) o.target.material.opacity = 0.18 + 0.08 * pulse;
    if (o.tline) {
      GUIDE_DASH_TEX.offset.x = -t * 0.9;
      o.tline.material.opacity = 0.75 + 0.25 * pulse;
    }
    if (o.ghost) o.ghost.material.opacity = 0.10 + 0.04 * pulse;
    if (o.seam) o.seam.material.opacity = 0.65 + 0.35 * Math.sin(t * 7);
  }
  function hideGuide(toggle = false) {
    if (toggle && !G.rescue && guideObjs !== null && guideObjs !== void 0 && guideObjs.target) setPlacementVisible(guideObjs, false);else clearGuideVisuals();
    G.guide = null;
    const hb = $('#helpBtn');
    if (hb) hb.setAttribute('aria-pressed', 'false');
  }
  function updateGuide() {
    var _G$cut4;
    const t = G.time;
    const ribbon = (_G$cut4 = G.cut) === null || _G$cut4 === void 0 ? void 0 : _G$cut4.preview,
      flash = ribbon === null || ribbon === void 0 ? void 0 : ribbon.userData.pulse;
    if (flash) {
      const u = clamp((t - flash.start) / 0.21, 0, 1);
      const k = u < 1 ? Math.sin(Math.PI * u) : 0;
      ribbon.scale[flash.axis] = 1 + 0.30 * k;
      ribbon.material.color.setRGB(1, 1 + 0.66 * k, 1 + 0.24 * k);
      if (u === 1) delete ribbon.userData.pulse;
    }
    if (guideObjs && G.guide) {
      updateGuideObjs(t);
      if (!G.guide) return;
    }
    const sel = G.selected && G.selected.m && G.mode === 'play' ? G.selected : null;
    if (sel && (!selHalo || selHalo.userData.p !== sel)) {
      dropMesh(selHalo);
      selHalo = haloMesh(sel, 0xffffff, 0.9);
      selHalo.userData.p = sel;
    }
    if (!sel) clearSelectionHalo();
    if (selHalo) placeHalo(selHalo, sel, 1.14 + Math.sin(t * 8) * 0.03);
  }

  /* ---------- 15b. cutting ---------- */
  const DASH_TEX = canvasTex(64, 24, c => {
    c.clearRect(0, 0, 64, 24);
    c.fillStyle = 'rgba(40,8,4,.62)';
    roundRectPath(c, 1, 2, 42, 20, 8);
    c.fill();
    c.fillStyle = '#ff3324';
    roundRectPath(c, 4, 5, 36, 14, 6);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,.92)';
    c.fillRect(9, 8, 26, 3);
  }, {
    repeat: true
  });
  function seamLocalEnds(p, seam) {
    // full seam across the block, in block-local coords
    if (seam.axis === 'v') {
      const x = seam.k - p.w / 2;
      return [V3(x, 0, -p.h / 2 - 0.08), V3(x, 0, p.h / 2 + 0.08)];
    }
    const z = seam.k - p.h / 2;
    return [V3(-p.w / 2 - 0.08, 0, z), V3(p.w / 2 + 0.08, 0, z)];
  }
  const OLD_DASH = canvasTex(64, 16, c => {
    c.clearRect(0, 0, 64, 16);
    c.fillStyle = '#ff3324';
    roundRectPath(c, 2, 2, 36, 12, 5);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,.9)';
    c.fillRect(6, 5, 26, 2);
  }, {
    repeat: true
  });
  function classicRibbon(p, seam, guide) {
    const [a, b] = seamLocalEnds(p, seam),
      len = a.distanceTo(b);
    const g = new THREE.PlaneGeometry(len, 0.11);
    g.rotateX(-Math.PI / 2);
    const tex = OLD_DASH.clone();
    tex.needsUpdate = true;
    tex.repeat.set(len / 0.3, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: guide ? 0.9 : 1,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8
    });
    mat.userData.ownTex = tex;
    const mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = 7;
    mesh.position.set((a.x + b.x) / 2, TOP + 0.02, (a.z + b.z) / 2);
    if (seam.axis === 'v') mesh.rotation.y = Math.PI / 2;
    const dm = mesh.geometry.dispose.bind(mesh.geometry);
    mesh.geometry.dispose = () => {
      dm();
      tex.dispose();
    };
    p.m.body.add(mesh);
    return mesh;
  }
  function seamRibbon(p, seam, guide) {
    var _window$matchMedia, _window;
    if (classicFx) return classicRibbon(p, seam, guide);
    const v = seam.axis === 'v',
      at = seam.k - (v ? p.w : p.h) / 2,
      L = v ? p.h : p.w;
    const pos = [],
      uv = [],
      rgba = [],
      idx = [];
    // One unbroken dash rhythm. Only the thicker, opaque spans join actual cells.
    function span(a, b, joined) {
      if (b <= a) return;
      const half = joined ? 0.093 : 0.054,
        i0 = pos.length / 3;
      for (const [u, n, tv] of [[a, -half, 0], [b, -half, 0], [b, half, 1], [a, half, 1]]) {
        if (v) pos.push(n, 0, u);else pos.push(u, 0, n);
        uv.push((u + L / 2) * 3 - 0.16, tv);
        rgba.push(1, 1, 1, joined ? 1 : 0.61);
      }
      if (v) idx.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);else idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
    let edge = -L / 2 - 0.05;
    for (const r of seamRuns(p, seam)) {
      span(edge, r.u0, false);
      span(r.u0, r.u1, true);
      edge = r.u1;
    }
    span(edge, L / 2 + 0.05, false);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
    g.setIndex(idx);
    const tex = DASH_TEX.clone();
    tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: guide ? 0.9 : 1,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8
    });
    mat.userData.ownTex = tex;
    const mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = 7;
    mesh.position.set(v ? at : 0, TOP + 0.02, v ? 0 : at);
    if (!guide && !((_window$matchMedia = (_window = window).matchMedia) !== null && _window$matchMedia !== void 0 && _window$matchMedia.call(_window, '(prefers-reduced-motion: reduce)').matches)) {
      mesh.userData.pulse = {
        start: G.time,
        axis: v ? 'x' : 'z'
      };
    }
    const dm = g.dispose.bind(g);
    g.dispose = () => {
      dm();
      tex.dispose();
    };
    p.m.body.add(mesh);
    return mesh;
  }
  const CUT_Z = 0.7;
  function cutScale(p) {
    return clamp(Math.min(1, (INSET - 0.3) / Math.max(p.w, p.h)), G.rackScale * 1.2, 1);
  }
  function cutUI() {
    const b = $('#cutBtn');
    if (!b) return;
    b.hidden = !G.cutsTotal;
    const count = G.cutsLeft;
    b.dataset.left = count;
    gameText.bind($('#cutN'), 'cutsLeft', {
      count
    });
    gameText.bind(b, 'cutLabel', {
      count
    }, 'aria-label');
    const on = !!G.cut;
    b.disabled = !on && !(G.mode === 'play' && G.cutsLeft > 0 && (!isFull() || G.rescue) && !G.dropping);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function enterCutMode() {
    if (G.mode !== 'play' || G.cutsLeft <= 0 || isFull() && !G.rescue || G.hold || G.dropping) return;
    deselect();
    const gd = G.guide;
    hideGuide();
    G.cut = {
      mode: 'choose',
      p: null,
      stroke: null,
      preview: null,
      trail: null,
      guideSeam: gd && gd.kind === 'cut' ? {
        p: gd.p,
        seam: gd.seam
      } : null
    };
    SND.snipOpen && SND.snipOpen(0.5);
    say();
    cutUI();
    controls();
    if (G.cut.guideSeam) chooseCutTarget(G.cut.guideSeam.p);
  }
  function exitCutMode() {
    const c = G.cut;
    if (!c || c.mode === 'anim') return;
    dropBinPrep(c);
    clearCutPreview();
    if (c.p) returnFromCutSpot(c.p);
    G.cut = null;
    say();
    cutUI();
    controls();
  }
  function returnFromCutSpot(p) {
    flyTo(p, p.spot, G.rackScale, 0.32, {
      arc: 0.6,
      done: () => {
        p.state = 'rack';
        setMood(p, baseRackMood(p));
      }
    });
  }
  function chooseCutTarget(p) {
    const c = G.cut;
    if (!p.canCut) {
      say('hint.alreadyCut', true);
      SND.nope && SND.nope();
      return;
    }
    if (c.p && c.p !== p) returnFromCutSpot(c.p);
    clearCutPreview();
    c.p = p;
    c.mode = 'aim';
    c.sc = cutScale(p);
    c.hover = 0.9;
    if (G.rescue) beginBinPrep(c, p);
    flyTo(p, V3(0, BOARD.surf + c.hover, CUT_Z), c.sc, 0.38, {
      arc: 0.7,
      arms: 'scared',
      done: () => {
        p.state = 'cutspot';
        if (c.guideSeam && c.guideSeam.p === p && !c.preview) c.preview = seamRibbon(p, c.guideSeam.seam, true);
      }
    });
    setMood(p, 'scared');
    SND.whimper && SND.whimper(p);
    for (const q of G.pieces) if (q !== p && q.state === 'rack' && !q.isPart) setMood(q, 'scared', 1.2);
    say();
  }
  function pickRack(cx, cy, direct) {
    const ok = q => !q.discarded && q.m && q.state === 'rack' && !q.pos;
    if (!direct) return pickPiece(cx, cy, ok);
    const hits = rayAt(cx, cy).intersectObjects(G.pieces.filter(ok).map(q => q.m.slab), false);
    return hits.length ? hits[0].object.userData.piece : null;
  }
  function cutPlaneY() {
    const c = G.cut;
    return BOARD.surf + c.hover + TOP * c.sc;
  }
  function cutPointerDown(e) {
    const c = G.cut;
    if (c.mode === 'anim' || c.stroke) return;
    const hitP = pickRack(e.clientX, e.clientY, c.mode === 'aim');
    if (c.mode === 'choose') {
      if (hitP) chooseCutTarget(hitP);else say('hint.chooseCut', true);
      return;
    }
    if (c.p.state !== 'cutspot') {
      if (hitP && hitP !== c.p) chooseCutTarget(hitP);
      return;
    }
    if (hitP && hitP !== c.p) {
      chooseCutTarget(hitP);
      return;
    }
    const a = planeHit(e.clientX, e.clientY, cutPlaneY());
    if (!a) return;
    c.stroke = {
      pid: e.pointerId,
      a,
      b: a.clone(),
      sx: e.clientX,
      sy: e.clientY,
      seam: null
    };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (er) {}
    e.preventDefault();
  }
  function cutPointerMove(e) {
    const c = G.cut,
      s = c.stroke;
    if (!s || s.pid !== e.pointerId) return;
    const b = planeHit(e.clientX, e.clientY, cutPlaneY());
    if (!b) return;
    s.b = b;
    s.ex = e.clientX;
    s.ey = e.clientY;
    const seam = seamFromStroke(c.p, s.a, s.b);
    if (!seam || !s.seam || seam.axis !== s.seam.axis || seam.k !== s.seam.k) {
      clearCutPreview();
      if (seam) c.preview = seamRibbon(c.p, seam, false);
    }
    if (seam && c.prep) c.prep.prioritize(seam);
    s.seam = seam;
    drawTrail(s);
  }
  function cutPointerUp(e, cancelled) {
    const c = G.cut,
      s = c.stroke;
    if (!s || s.pid !== e.pointerId) return;
    c.stroke = null;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (er) {}
    const moved = Math.hypot(e.clientX - s.sx, e.clientY - s.sy);
    clearTrail();
    if (cancelled) {
      clearCutPreview();
      return;
    }
    clearCutPreview();
    const end = planeHit(e.clientX, e.clientY, cutPlaneY());
    const seam = end && seamFromStroke(c.p, s.a, end);
    if (seam) {
      seam.dir = strokeU(c.p, seam.axis, end) >= strokeU(c.p, seam.axis, s.a) ? 1 : -1;
      startCutFx(c.p, seam);
      return;
    }
    if (moved < 10) {
      const onIt = rayAt(e.clientX, e.clientY).intersectObject(c.p.m.slab, false).length > 0;
      if (!onIt) {
        dropBinPrep(c);
        returnFromCutSpot(c.p);
        c.p = null;
        c.mode = 'choose';
        say();
      }
      return;
    }
    say('hint.cutAcross', true);
    SND.nope && SND.nope();
  }
  function seamFromStroke(p, a, b) {
    const r = p.m.root.position,
      s = p.sc;
    const ua = (a.x - r.x) / s + p.w / 2,
      va = (a.z - r.z) / s + p.h / 2,
      ub = (b.x - r.x) / s + p.w / 2,
      vb = (b.z - r.z) / s + p.h / 2;
    const du = ub - ua,
      dv = vb - va;
    if (Math.hypot(du, dv) < 0.55) return null;
    const set = new Set(p.cells.map(c => c[0] + ',' + c[1]));
    if (Math.abs(du) >= Math.abs(dv)) {
      const k = Math.round((va + vb) / 2);
      if (k < 1 || k > p.h - 1) return null;
      const lo = Math.min(ua, ub) - 0.35,
        hi = Math.max(ua, ub) + 0.35;
      for (let x = 0; x < p.w; x++) if (set.has(x + ',' + (k - 1)) && set.has(x + ',' + k) && x + 0.5 >= lo && x + 0.5 <= hi) return {
        axis: 'h',
        k
      };
      return null;
    }
    const k = Math.round((ua + ub) / 2);
    if (k < 1 || k > p.w - 1) return null;
    const lo = Math.min(va, vb) - 0.35,
      hi = Math.max(va, vb) + 0.35;
    for (let y = 0; y < p.h; y++) if (set.has(k - 1 + ',' + y) && set.has(k + ',' + y) && y + 0.5 >= lo && y + 0.5 <= hi) return {
      axis: 'v',
      k
    };
    return null;
  }
  function clearCutPreview() {
    const c = G.cut;
    if (c && c.preview) {
      dropMesh(c.preview);
      c.preview = null;
    }
  }
  let trailMesh = null;
  function drawTrail(s) {
    const a = s.a,
      b = s.b,
      len = a.distanceTo(b);
    if (len < 0.02) return;
    if (!trailMesh) {
      const g = new THREE.PlaneGeometry(1, 1);
      g.rotateX(-Math.PI / 2);
      trailMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        depthTest: false
      }));
      trailMesh.renderOrder = 9;
      scene.add(trailMesh);
    }
    trailMesh.visible = !s.seam;
    trailMesh.position.set((a.x + b.x) / 2, a.y + 0.03, (a.z + b.z) / 2);
    trailMesh.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    trailMesh.scale.set(len, 1, 0.07);
  }
  function clearTrail() {
    if (trailMesh) trailMesh.visible = false;
  }
  function seamRuns(p, seam) {
    // stretches of the seam where the block is actually joined, in block-local "u" along the seam
    const set = new Set(p.cells.map(c => c[0] + ',' + c[1])),
      runs = [];
    let cur = null;
    const L = seam.axis === 'v' ? p.h : p.w;
    for (let j = 0; j < L; j++) {
      const joined = seam.axis === 'v' ? set.has(seam.k - 1 + ',' + j) && set.has(seam.k + ',' + j) : set.has(j + ',' + (seam.k - 1)) && set.has(j + ',' + seam.k);
      const u0 = j - L / 2;
      if (joined) {
        if (cur && cur.u1 === u0) cur.u1 = u0 + 1;else {
          cur = {
            u0,
            u1: u0 + 1
          };
          runs.push(cur);
        }
      }
    }
    return runs;
  }
  // the cut itself: scissors or the block tearing itself apart
  let SCI = null;
  // Use blade coordinates for both pairs, independent of the UVs on the steel.
  // The two halves share one atlas. Keep a snapshot underneath the growing patch.
  const SMEAR = {
    list: [],
    canvas: makeCanvas(384, 192),
    under: makeCanvas(384, 192)
  };
  SMEAR.tex = new THREE.CanvasTexture(SMEAR.canvas);
  SMEAR.tex.anisotropy = Math.min(4, MAX_ANISO);
  function bladeCoat(bg, material, side) {
    const g = bg.clone(),
      pos = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      // Do not stretch flecks across the blunt spine of the extrusion.
      const spine = g.attributes.normal.getZ(i) * side < -0.7;
      uv.setXY(i, (pos.getX(i) + 0.06) / 1.06, spine ? 0 : 0.5 - pos.getZ(i) * 2);
    }
    const m = new THREE.Mesh(g, material);
    m.renderOrder = 3;
    return m;
  }
  // A pressure mark starts at the nip. Uneven pools join up, then wick out
  // towards the back of the blade. Regenerate the same islands as they dry.
  function paintPickup(sm, fill, rusty) {
    const c = SMEAR.canvas.getContext('2d'),
      W = SMEAR.canvas.width,
      r = rngFrom(sm.s);
    const age = G.clock - sm.ld,
      fresh = age < 1;
    const ink = fresh ? juiceColor(sm.ci) : stainColor(sm.ci).lerp(new THREE.Color(0x54302a), 0.38);
    const shade = k => '#' + ink.clone().multiplyScalar(k).getHexString();
    const base = shade(0.82),
      rim = shade(0.46),
      glow = shade(1.26);
    const dab = (x, y, rx, ry, a, color, opacity) => {
      if (rx < 0.0006 || ry < 0.0006) return;
      c.fillStyle = color;
      c.globalAlpha = opacity;
      c.beginPath();
      c.ellipse(x, y, rx, ry, a, 0, TAU);
      c.fill();
    };
    for (const dir of [-1, 1]) {
      c.save();
      c.setTransform(W / 1.06, 0, 0, dir * W, 0.06 * W / 1.06, W / 4);
      c.beginPath();
      c.rect(0, 0, 1, 0.24);
      c.clip();
      const start = 0.16 + 0.16 * r(),
        end = 0.77 + 0.2 * r(),
        peak = 0.4 + 0.32 * r();
      const wave = TAU * r(),
        bulk = (rusty ? 1.22 : 1) * (fresh ? 1 : 0.64);
      const alpha = fresh ? 0.95 : 0.42 / (1 + 0.22 * age);
      // Variable pressure along the contact patch. Preserve little islands of metal.
      for (let j = 0; j < 13; j++) {
        const t = (j + 0.45 * r()) / 13,
          x = lerp(start, end, t);
        const f = smooth((fill - 0.63 * t) / 0.37),
          lobe = Math.pow(Math.cos(t * 7 + wave), 2);
        const width = (0.027 + 0.046 * lobe + 0.041 * r()) * bulk * f * (1.2 - 0.5 * t);
        const y = 0.006 + 0.02 * r() + 0.013 * t,
          rx = (0.034 + 0.026 * r()) * f;
        const a = (r() - 0.5) * 0.93;
        dab(x, y, rx, width * 0.63, a, rim, alpha * 0.59);
        dab(x, y, rx * 0.95, width * 0.52, a, base, alpha);
      }
      // A squeezed-out pool and offset beads. Their positions stay fixed while they spread.
      for (let j = 0; j < 21; j++) {
        const x = j === 0 ? peak : start - 0.065 + (end - start + 0.12) * r();
        const f = smooth((fill - 0.56 * clamp((x - start) / (end - start))) / 0.39);
        const y = j === 0 ? 0.049 : r() * 0.145;
        const ry = (j === 0 ? 0.049 : 0.0035 + 0.021 * r() ** 2) * bulk * f;
        const rx = ry * (j === 0 ? 1.36 : 0.75 + r()),
          a = r() * 0.64 - 0.32;
        dab(x, y, rx, ry, a, rim, alpha * 0.93);
        dab(x, y, rx * 0.92, ry * 0.87, a, base, alpha);
        if (fresh && ry > 0.01) {
          dab(x - 0.16 * rx, y + 0.24 * ry, rx * 0.68, ry * 0.46, a, glow, 0.75);
          dab(x - 0.29 * rx, y + 0.58 * ry, rx * 0.32, ry * 0.135, a, '#fff7ed', 0.82);
        }
      }
      c.restore();
    }
  }
  function drawSmears() {
    const cv = SMEAR.canvas;
    cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    for (const sm of SMEAR.list) paintPickup(sm, 1, !!G.rescue);
    SMEAR.tex.needsUpdate = true;
    if (classicTool) drawClassicCoat();
  }
  function addSmear(ci, mark) {
    SMEAR.list.push(mark || {
      ci,
      s: Math.floor(Math.random() * 1e9),
      ld: G.clock
    });
    if (SMEAR.list.length > 28) SMEAR.list.shift();
    drawSmears();
    if (!G.rescue) saveSmears();
  }
  function wetContact(F, i, pressure) {
    if (friendlyMode) return;
    if (!F.wet || F.wet.i !== i) {
      const cv = SMEAR.under,
        c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height);
      c.drawImage(SMEAR.canvas, 0, 0);
      const s = hash32((F.p.texSeed || 1) + G.clock * 307 + i * 37 + Math.floor(G.time * 97)) | 0;
      F.wet = {
        i,
        mark: {
          ci: F.color,
          s,
          ld: G.clock
        },
        rusty: F.kind === 'rusty',
        start: F.t,
        from: 0,
        to: 0,
        at: F.t,
        amount: 0,
        step: 0
      };
    }
    const w = F.wet;
    if (pressure <= w.to) return;
    w.from = w.amount;
    w.to = pressure;
    w.at = F.t;
    if (pressure === 1) {
      w.amount = 1;
      w.sealed = F.t;
      addSmear(F.color, w.mark);
    }
  }
  function spreadPickup(F, w) {
    if (w.sealed) return;
    w.amount = lerp(w.from, w.to, easeOut(clamp((F.t - w.at + 0.02) / (w.rusty ? 0.18 : 0.15))));
    const step = Math.round(w.amount * 20);
    if (step === w.step) return;
    w.step = step;
    const cv = SMEAR.canvas,
      c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    c.drawImage(SMEAR.under, 0, 0);
    paintPickup(w.mark, w.amount, w.rusty);
    SMEAR.tex.needsUpdate = true;
  }
  // Reusable, in the scissors' local frame. A film between the edges narrows
  // at the neck, parts, and pulls back to a bead on each side.
  function bladeJuiceRig(tool) {
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.13,
      metalness: 0.03,
      envMap: ENV,
      envMapIntensity: 0.53,
      side: THREE.DoubleSide
    });
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), mat, 24);
    beads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    beads.frustumCulled = false;
    const tube = new THREE.BufferGeometry(),
      N = 7,
      rings = 8,
      stride = (rings + 1) * N;
    const attr = new THREE.BufferAttribute(new Float32Array(6 * stride * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const idx = [];
    for (let n = 0; n < 6; n++) for (let j = 0; j < rings; j++) for (let k = 0; k < N; k++) {
      const a = n * stride + j * N + k,
        b = n * stride + j * N + (k + 1) % N;
      idx.push(a, b, a + N, b, b + N, a + N);
    }
    tube.setAttribute('position', attr);
    tube.setIndex(idx);
    const film = new THREE.Mesh(tube, mat);
    film.frustumCulled = false;
    beads.layers.set(MODERN_FX);
    film.layers.set(MODERN_FX);
    tool.add(beads, film);
    const point = V3(),
      matrix = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      size = V3(),
      down = V3(),
      axis = V3(0, 1, 0);
    const a = V3(),
      b = V3(),
      end = V3(),
      tip = V3(),
      world = V3(),
      inv = new THREE.Quaternion();
    let count = 0,
      tails = 0;
    function bead(p, r, stretch = 1) {
      if (r < 0.001) return;
      matrix.compose(p, q, size.set(r, r * stretch, r));
      beads.setMatrixAt(count++, matrix);
    }
    function thread(from, to, r, neck, bow) {
      const base = tails++ * stride;
      for (let i = 0; i <= rings; i++) {
        const t = i / rings;
        point.lerpVectors(from, to, t).addScaledVector(down, bow * t * (2 - t));
        const width = r * (0.46 + 0.54 * (1 - t) ** 4) * (1 - (1 - neck) * t * t);
        for (let k = 0; k < N; k++) {
          const w = k * TAU / N;
          attr.setXYZ(base + i * N + k, point.x + Math.cos(w) * width, point.y + Math.sin(w) * width, point.z);
        }
      }
    }
    function anchor(v, h, x, z) {
      const side = h ? 1 : -1;
      return v.set(x, side * (tool === SCI_R ? 0.018 : 0.014), side * (0.012 * x + z)).applyMatrix4(tool.userData.halves[h].matrix);
    }
    function reset() {
      beads.visible = film.visible = false;
    }
    reset();
    function update(F, w) {
      const rusty = w.rusty,
        t = F.t - w.start,
        s = w.mark.s,
        strength = w.amount;
      const thick = rusty ? 1.27 : 1,
        last = w.i === F.nSnip - 1;
      count = tails = 0;
      mat.color.copy(juiceColor(F.color)).multiplyScalar(0.86);
      down.set(0, -1, 0).applyQuaternion(inv.copy(tool.quaternion).conjugate());
      down.y *= Math.sign(tool.scale.y);
      q.setFromUnitVectors(axis, down);
      for (const h of tool.userData.halves) h.updateMatrix();
      const age = w.open == null ? -1 : F.t - w.open;
      const release = (last ? 0.26 : rusty ? 0.225 : 0.18) + 0.012 * ((s & 7) / 3.5 - 1);
      const settle = last ? 1 : 1 - 0.77 * smooth((age - release) / 0.13);
      // Small pools ride with each edge, even when the contact point is hidden.
      for (let h = 0; h < 2; h++) for (let j = 0; j < 4; j++) {
        const k = s >>> j * 5 + h * 2 & 31;
        const x = 0.265 + 0.152 * j + 0.085 * k / 31;
        const r = settle * thick * (0.012 + 0.016 * (k % 9) / 8) * smooth((strength - j * 0.12) * 1.65);
        bead(anchor(point, h, x, rusty ? 0.035 : 0.013), r, 1 + 0.17 * Math.sin(t * 7 + k));
      }
      if (w.sealed && age >= 0 && age < release + 0.16) {
        for (let j = 0; j < (rusty ? 3 : 2); j++) {
          const x = 0.43 + 0.25 * j - (rusty ? j * 0.077 : 0) + 0.074 * (s >>> j * 4 & 15) / 15;
          const z = rusty ? 0.029 : 0.002;
          anchor(a, 1, x, z);
          anchor(b, 0, x + 0.018, z);
          const splitAt = release - (j === 0 ? 0.049 : j === 2 ? 0.019 : 0);
          const pull = smooth(age / splitAt),
            recoil = easeOut(clamp((age - splitAt) / (rusty ? 0.125 : 0.088)));
          const rad = thick * (j === 1 ? 0.031 : 0.022) * (1 - 0.33 * pull);
          const sag = (rusty ? 0.055 : 0.034) * (1 - recoil);
          const neck = 0.97 - 0.85 * pull + recoil * 0.57;
          if (recoil >= 1) continue;
          for (const upper of [true, false]) {
            const source = upper ? a : b;
            end.lerpVectors(a, b, 0.45 + 0.06 * j).lerp(source, recoil);
            thread(source, end, rad, neck, sag);
            end.addScaledVector(down, sag);
            bead(end, rad * 1.08 * Math.sin(Math.PI * recoil), 1.22);
          }
        }
      }
      // The upper tip keeps its drop through the hesitation. Detach only
      // after the blades reopen; from here the normal world-space fluid takes over.
      if (w.sealed && !w.dropped) {
        const amount = smooth((F.t - w.sealed) / 0.32),
          k = smooth(age / (release + 0.03));
        const slide = smooth((F.t - w.sealed) / (rusty ? 0.66 : 0.54));
        const x = lerp(0.733, rusty ? 0.886 : 0.94, slide);
        anchor(tip, 1, x, rusty ? 0.022 : 0.009);
        const rad = thick * (last ? 0.038 : 0.03) * amount;
        point.copy(tip).addScaledVector(down, rad * (0.56 + 1.72 * k));
        end.lerpVectors(tip, point, 0.45);
        bead(end, rad * (0.71 - 0.31 * k), 1.1 + 2.35 * k);
        bead(point, rad * (1 - 0.14 * k), 1 + 0.48 * k);
        if (age >= release + 0.02) {
          w.dropped = true;
          tool.localToWorld(world.copy(point));
          juiceDrop(world.clone(), F.color, V3(0, -0.83, 0), rad * Math.abs(tool.scale.x) / 0.41);
        }
      }
      beads.visible = count > 0;
      beads.count = count;
      beads.instanceMatrix.needsUpdate = true;
      film.visible = tails > 0;
      if (tails) {
        attr.needsUpdate = true;
        tube.setDrawRange(0, tails * rings * N * 6);
        tube.computeVertexNormals();
      }
    }
    function residue(F) {
      const old = F.residue;
      count = 0;
      film.visible = false;
      if (old && !F.pay && F.t <= 0.54) {
        tool.userData.halves[1].updateMatrix();
        anchor(tip, 1, 0.88, 0.023);
        mat.color.copy(juiceColor(old.ci)).multiplyScalar(0.68);
        down.set(0, -1, 0).applyQuaternion(inv.copy(tool.quaternion).conjugate());
        down.y *= Math.sign(tool.scale.y);
        q.setFromUnitVectors(axis, down);
        const slide = smooth((F.t - 0.12) / 0.24);
        point.copy(tip).addScaledVector(down, 0.023 + 0.071 * slide);
        bead(point, 0.037, 1 + slide * 0.44);
        bead(end.lerpVectors(tip, point, 0.4), 0.022 - 0.012 * slide, 1 + slide * 2.4);
        if (F.t > 0.365) {
          F.pay = true;
          tool.localToWorld(world.copy(point));
          juiceDrop(world.clone(), old.ci, V3(0, -0.56, 0), 0.095 * Math.abs(tool.scale.x));
        }
      }
      beads.count = count;
      beads.visible = count > 0;
      beads.instanceMatrix.needsUpdate = true;
    }
    return {
      reset,
      update,
      residue
    };
  }
  function updateBladeJuice() {
    var _G$cut5;
    const F = (_G$cut5 = G.cut) === null || _G$cut5 === void 0 ? void 0 : _G$cut5.fx,
      w = F === null || F === void 0 ? void 0 : F.wet;
    if ((F === null || F === void 0 ? void 0 : F.style) !== 'scissors' || F.done || !(SCI !== null && SCI !== void 0 && SCI.visible)) return;
    if (classicFx) return;
    if (!w) {
      if (F.residue) SCI.userData.wet.residue(F);
      return;
    }
    spreadPickup(F, w);
    if (F.parts) w.open = F.tSep + 0.3;
    SCI.userData.wet.update(F, w);
  }
  function saveSmears() {
    try {
      __bpStore.setItem(saveKey('bp.sci'), JSON.stringify({
        v: 1,
        s: SMEAR.list.map(m => [m.ci, m.s, m.ld])
      }));
    } catch (e) {}
  }
  function loadSmears() {
    if (friendlyMode) return;
    let d = null;
    try {
      d = JSON.parse(__bpStore.getItem(saveKey('bp.sci')) || 'null');
    } catch (e) {
      d = null;
    }
    if (!d || d.v !== 1 || !Array.isArray(d.s)) return;
    for (const a of d.s) if (Array.isArray(a) && a.length >= 3) SMEAR.list.push({
      ci: a[0] % PALETTE.length,
      s: a[1] | 0,
      ld: a[2] | 0
    });
  }
  const OLD_COAT = {
    canvas: makeCanvas(256, 128),
    tex: null
  };
  OLD_COAT.tex = new THREE.CanvasTexture(OLD_COAT.canvas);
  OLD_COAT.tex.repeat.set(1 / 1.06, 2);
  OLD_COAT.tex.offset.set(0.06 / 1.06, 0.5); // blade outline coords → texture
  function drawClassicCoat() {
    const c = OLD_COAT.canvas.getContext('2d'),
      w = 256,
      h = 128;
    c.clearRect(0, 0, w, h);
    c.lineCap = 'round';
    for (const sm of SMEAR.list) {
      const r = rngFrom(sm.s),
        fresh = G.clock - sm.ld < 1,
        col = fresh ? fleshColors(sm.ci).juice.clone().multiplyScalar(0.9) : stainColor(sm.ci),
        hex = '#' + col.getHexString();
      c.strokeStyle = c.fillStyle = hex;
      for (const side of [-1, 1]) {
        // the edge of each blade is at the middle row of the texture
        c.globalAlpha = fresh ? 0.9 : 0.72;
        const x0 = 44 + r() * 80,
          len = 40 + r() * 120,
          y0 = 64 + side * (2.5 + r() * 9);
        c.lineWidth = 3 + r() * 6;
        c.beginPath();
        c.moveTo(x0, y0);
        c.bezierCurveTo(x0 + len * 0.3, y0 + side * r() * 5, x0 + len * 0.7, y0 + side * r() * 4, Math.min(238, x0 + len), y0 + side * r() * 7);
        c.stroke();
        c.globalAlpha *= 0.7;
        for (let i = 0; i < 3; i++) {
          const yy = y0 + side * (2 + r() * 10),
            xs = x0 + r() * len * 0.5;
          c.lineWidth = 0.8 + r() * 1.6;
          c.beginPath();
          c.moveTo(xs, yy);
          c.lineTo(Math.min(238, xs + 15 + r() * 60), yy + side * r() * 3);
          c.stroke();
        }
        for (let i = 0; i < 3; i++) {
          const x = x0 + r() * len,
            y = 64 + side * (2 + r() * 20),
            rr = 1.4 + r() * 3.2;
          c.beginPath();
          c.arc(Math.min(238, x), y, rr, 0, TAU);
          c.fill();
        }
      }
    }
    c.globalAlpha = 1;
    c.clearRect(0, 0, w, 3);
    c.clearRect(0, h - 3, w, 3);
    c.clearRect(0, 0, 3, h);
    c.clearRect(w - 3, 0, 3, h); // clean border for the clamped edges
    OLD_COAT.tex.needsUpdate = true;
  }
  function buildClassicScissors() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({
      color: 0xdfe4ea,
      metalness: 0.92,
      roughness: 0.2,
      envMap: ENV,
      envMapIntensity: 1.1
    });
    const gripM = new THREE.MeshStandardMaterial({
      color: 0xff6a3d,
      roughness: 0.42
    });
    const smearMat = new THREE.MeshStandardMaterial({
      map: OLD_COAT.tex,
      transparent: true,
      roughness: 0.38,
      metalness: 0.05,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const halves = [1, -1].map((s, i) => {
      const h = new THREE.Group();
      h.position.y = i * 0.042;
      const sh = new THREE.Shape();
      sh.moveTo(-0.06, 0);
      sh.lineTo(1.0, s * 0.012);
      sh.quadraticCurveTo(0.5, s * 0.22, -0.06, s * 0.16);
      sh.lineTo(-0.06, 0);
      const bg = new THREE.ExtrudeGeometry(sh, {
        depth: 0.04,
        bevelEnabled: false
      });
      bg.rotateX(-Math.PI / 2);
      h.add(new THREE.Mesh(bg, steel));
      const smear = new THREE.Mesh(bg, smearMat);
      smear.renderOrder = 3;
      h.add(smear);
      // Across the pivot from its own blade, each loop swings outward as the blades open.
      const ringRadius = 0.17,
        gripX = -0.46,
        gripZ = s * 0.225;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ringRadius, 0.05, 10, 26), gripM);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(gripX, 0.02, gripZ);
      h.add(ring);
      h.userData.grip = ring;
      const gripDistance = Math.hypot(gripX, gripZ),
        shankLength = gripDistance - ringRadius;
      const shank = new THREE.Mesh(new THREE.BoxGeometry(shankLength, 0.032, 0.06), gripM);
      const midpoint = shankLength / (2 * gripDistance);
      shank.position.set(gripX * midpoint, 0.02, gripZ * midpoint);
      shank.rotation.y = Math.atan2(gripZ, -gripX);
      h.add(shank);
      g.add(h);
      return h;
    });
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.11, 14), steel);
    screw.position.y = 0.041;
    g.add(screw);
    g.userData.halves = halves;
    g.visible = false;
    effectLayer(g, CLASSIC_FX);
    scene.add(g);
    return g;
  }
  let classicTool = null;
  function buildScissors() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({
      color: 0xdfe4ea,
      metalness: 0.92,
      roughness: 0.2,
      envMap: ENV,
      envMapIntensity: 1.1
    });
    const gripM = new THREE.MeshStandardMaterial({
      color: 0xff6a3d,
      roughness: 0.42
    });
    const smearMat = new THREE.MeshStandardMaterial({
      map: SMEAR.tex,
      transparent: true,
      roughness: 0.38,
      metalness: 0.05,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const halves = [1, -1].map((s, i) => {
      const h = new THREE.Group();
      h.position.y = i ? 0.001 : -0.029;
      const sh = new THREE.Shape();
      sh.moveTo(-0.06, 0);
      sh.lineTo(1.0, s * 0.012);
      sh.quadraticCurveTo(0.5, s * 0.22, -0.06, s * 0.16);
      sh.lineTo(-0.06, 0);
      const bg = new THREE.ExtrudeGeometry(sh, {
        depth: 0.028,
        bevelEnabled: false
      });
      bg.rotateX(-Math.PI / 2);
      h.add(new THREE.Mesh(bg, steel));
      h.add(bladeCoat(bg, smearMat, s));
      // Across the pivot from its own blade, each loop swings outward as the blades open.
      const ringRadius = 0.17,
        gripX = -0.46,
        gripZ = s * 0.225;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ringRadius, 0.04, 10, 26), gripM);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(gripX, -h.position.y, gripZ); // the loops on the cut line itself
      h.add(ring);
      h.userData.grip = ring;
      const gripDistance = Math.hypot(gripX, gripZ),
        shankLength = gripDistance - ringRadius;
      const shank = new THREE.Mesh(new THREE.BoxGeometry(shankLength, 0.028, 0.06), gripM);
      const midpoint = shankLength / (2 * gripDistance);
      shank.position.set(gripX * midpoint, -h.position.y + (i ? 0.007 : -0.007), gripZ * midpoint);
      shank.rotation.y = Math.atan2(gripZ, -gripX);
      h.add(shank);
      g.add(h);
      return h;
    });
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.09, 14), steel);
    screw.position.y = 0;
    g.add(screw);
    g.userData.halves = halves;
    g.visible = false;
    scene.add(g);
    return g;
  }
  function setScissors(open) {
    const [a, b] = SCI.userData.halves;
    a.rotation.y = open * 0.5;
    b.rotation.y = -open * 0.5;
  }
  let strands = [];
  const STRAND_GEO = (() => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 8);
    g.translate(0, 0.5, 0);
    return g;
  })();
  function buildClassicStrands(F) {
    const r = rngFrom(hash32((F.p.texSeed || 1) + F.seam.k));
    const M = meatColors(F.color); // sinew: pale and wet, with a little meat on it
    const mat = new THREE.MeshStandardMaterial({
      color: M.fat.clone().lerp(M.meat, 0.3),
      roughness: 0.22,
      emissive: M.meatDark.clone().multiplyScalar(0.15)
    });
    for (const run of F.runs) {
      const n = Math.max(2, Math.round((run.u1 - run.u0) * 2.2));
      for (let i = 0; i < n; i++) {
        const u = lerp(run.u0 + 0.12, run.u1 - 0.12, (i + r() * 0.8) / n),
          y = 0.1 + r() * 0.2;
        const neg = F.parts.find(q => q.side === 0 && partHasU(q, F, u)),
          pos = F.parts.find(q => q.side === 1 && partHasU(q, F, u));
        if (!neg || !pos) continue;
        const mesh = new THREE.Mesh(STRAND_GEO, mat);
        mesh.layers.set(CLASSIC_FX);
        mesh.renderOrder = 2;
        scene.add(mesh);
        strands.push({
          mesh,
          neg,
          pos,
          la: seamLocalIn(neg, F, u, y),
          lb: seamLocalIn(pos, F, u, y),
          r: 0.035 + r() * 0.035,
          broken: false
        });
      }
    }
    if (!strands.length) mat.dispose();
  }
  function partHasU(q, F, u) {
    const j = Math.floor(u + (F.seam.axis === 'v' ? F.srcH : F.srcW) / 2);
    const k = F.seam.k;
    return q.cells.some(([x, y]) => F.seam.axis === 'v' ? y + q.y0 === j && x + q.x0 === (q.side ? k : k - 1) : x + q.x0 === j && y + q.y0 === (q.side ? k : k - 1));
  }
  function seamLocalIn(q, F, u, y) {
    // seam point (src block coords) → part body coords
    const at = F.seam.axis === 'v' ? F.seam.k - F.srcW / 2 : F.seam.k - F.srcH / 2;
    const src = F.seam.axis === 'v' ? V3(at, y, u) : V3(u, y, at);
    return src.sub(V3(q.x0 + q.w / 2 - F.srcW / 2, 0, q.y0 + q.h / 2 - F.srcH / 2));
  }
  function updateClassicStrands(thick, snapT) {
    for (const s of strands) {
      if (!s.neg.m || !s.pos.m) {
        s.mesh.visible = false;
        continue;
      }
      const a = s.neg.m.body.localToWorld(s.la.clone()),
        b = s.pos.m.body.localToWorld(s.lb.clone());
      if (snapT !== undefined) {
        // snapped: each end springs back to its own side
        const k = clamp(snapT / 0.2);
        s.mesh.visible = k < 1;
        b.copy(a).lerp(b, 0.5 * (1 - k));
      }
      const d = b.clone().sub(a),
        L = d.length();
      s.mesh.position.copy(a);
      if (L > 1e-4) s.mesh.quaternion.setFromUnitVectors(UP, d.normalize());
      const r = s.r * G.cut.sc * (0.25 + 0.75 * clamp(thick));
      s.mesh.scale.set(Math.max(0.004, r), Math.max(1e-4, L), Math.max(0.004, r));
    }
  }
  function seamPointWorld(F, u, y = TOP) {
    // a point on the seam line of the (uncut) block, in world space
    const p = F.p,
      at = F.seam.axis === 'v' ? F.seam.k - p.w / 2 : F.seam.k - p.h / 2;
    const local = F.seam.axis === 'v' ? V3(at, y, u) : V3(u, y, at);
    return p.m.root.localToWorld(local);
  }
  // scissors: each bite opens, grinds in twice (드… 드득), snaps through (써걱), then stops while it shakes
  const BITE = {
    open: 0.28,
    j1: 0.11,
    s1: 0.2,
    j2: 0.11,
    s2: 0.15,
    snap: 0.07,
    pause: 0.95
  };
  const BITE_T = BITE.open + BITE.j1 + BITE.s1 + BITE.j2 + BITE.s2 + BITE.snap + BITE.pause;
  // tearing itself: strain, a first tear, stop; strain, it comes apart, stop; one last pull until the strands give
  const TEAR = {
    a1: 0.9,
    p1: 1.0,
    a2: 0.75,
    p2: 0.95,
    a3: 0.85
  };
  // the opening on top of the block, growing with each bite or each tear, before it comes apart
  let GASH_TEX = null;
  function gashTex() {
    if (GASH_TEX) return GASH_TEX;
    GASH_TEX = canvasTex(256, 64, (c, w, h) => {
      const r = rngFrom(4242);
      c.clearRect(0, 0, w, h);
      const cy = h / 2,
        top = [],
        bot = [];
      for (let x = 0; x <= w; x += 4) {
        const a = 5 + r() * 7 + 4 * Math.sin(x * 0.07),
          b = 5 + r() * 7 + 4 * Math.sin(x * 0.05 + 2);
        top.push([x, cy - a]);
        bot.push([x, cy + b]);
      }
      const lip = (pts, off) => {
        c.beginPath();
        c.moveTo(0, cy);
        for (const [x, y] of pts) c.lineTo(x, cy + (y - cy) * off);
        c.lineTo(w, cy);
        c.closePath();
      };
      c.fillStyle = 'rgba(190,64,72,.95)';
      lip(top, 1.9);
      c.fill();
      lip(bot, 1.9);
      c.fill(); // raw edges
      c.fillStyle = 'rgba(236,206,160,.9)';
      lip(top, 1.45);
      c.fill();
      lip(bot, 1.45);
      c.fill(); // fat showing
      c.fillStyle = '#5c0f18';
      lip(top, 1);
      c.fill();
      lip(bot, 1);
      c.fill(); // the dark gap
      c.fillStyle = '#25040a';
      c.fillRect(0, cy - 2, w, 4);
      for (let i = 0; i < 40; i++) {
        c.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.4})`;
        c.fillRect(r() * w, cy + (r() - 0.5) * 22, 1 + r() * 3, 1);
      }
    }, {
      repeat: true
    });
    return GASH_TEX;
  }
  function setGash(F, frac, wide, dt, exact) {
    if (!F.gash) {
      F.gash = new THREE.Group();
      F.p.m.body.add(F.gash);
      const g = new THREE.PlaneGeometry(1, 1);
      g.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        map: gashTex(),
        transparent: true,
        depthWrite: false,
        roughness: 0.22,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      });
      for (const run of F.runs) {
        const strip = new THREE.Mesh(g, mat);
        strip.renderOrder = 3;
        strip.layers.set(CLASSIC_FX);
        strip.rotation.y = F.split.v ? Math.PI / 2 : 0;
        F.gash.add(strip);
      }
      F.gashNow = frac;
    }
    F.gashNow = exact ? frac : lerp(F.gashNow, frac, clamp(dt * 9));
    const front = uAt(F, F.len * F.gashNow),
      at = F.split.at;
    const pulse = 1 + 0.12 * Math.max(0, Math.sin(G.time * 9));
    F.gash.children.forEach((strip, i) => {
      const run = F.runs[i],
        a = F.dir > 0 ? run.u0 : Math.max(front, run.u0);
      const b = F.dir > 0 ? Math.min(front, run.u1) : run.u1,
        u = (a + b) / 2;
      strip.visible = b - a > 0.01;
      strip.position.set(F.split.v ? at : u, TOP + 0.006, F.split.v ? u : at);
      strip.scale.set(Math.max(0.001, b - a), 1, wide * pulse);
    });
    gashTex().repeat.set(Math.max(0.3, F.len * F.gashNow * 1.3), 1);
  }
  function dropGash(F) {
    var _F$gash$parent;
    if (!F.gash) return;
    (_F$gash$parent = F.gash.parent) === null || _F$gash$parent === void 0 || _F$gash$parent.remove(F.gash);
    const m = F.gash.children[0];
    m.geometry.dispose();
    m.material.dispose();
    F.gash = null;
  }
  function oozeAt(F, u, dt, rate) {
    // juice welling out of the cut and running down
    if (Math.random() > dt * rate) return;
    const w = seamPointWorld(F, u + rand(-0.15, 0.15));
    w.y -= TOP * G.cut.sc * rand(0.2, 0.6);
    juiceDrop(w, F.p.color, V3(rand(-0.25, 0.25), rand(-0.2, 0.3), rand(-0.25, 0.25)), rand(0.05, 0.08) * Math.max(0.8, G.cut.sc));
  }
  function woundAftermath(F, k) {
    // after the scream the eyes roll back, the jaw drops, it convulses and gasps while it lies open
    const alive = F.parts.filter(q => q.hasFace && q.m);
    if (!alive.length) return;
    const fq = mainPart(alive); // every piece still alive goes through it
    if (k > 1.05 && !F.rolled) {
      F.rolled = true;
      for (const q of alive) {
        setMood(q, 'rolled');
        q.tmpUntil = 0;
        q.contort = 0.75;
        q.contortHold = G.time + 0.9 + (q === fq ? 0 : 0.25);
      }
      SND.sob && SND.sob(fq, 1);
    }
    if (F.rolled && k > 1.5 && !F.gasped) {
      F.gasped = true;
      SND.groan && SND.groan(fq);
    }
  }
  function separate(F, gentle) {
    const p = F.p,
      c = G.cut;
    dropGash(F);
    if (F.kind === 'clean') F.oldExit = seamPointWorld(F, uAt(F, F.len - F.len / F.nSnip - 0.12), (0.02 + TOP) / 2);
    const parts = performCut(p, F.seam);
    F.parts = parts;
    F.tSep = F.t;
    for (const q of parts) {
      if (F.style === 'tear') for (const a of q.m.arms) wetPalm(q, a, 1);
      q.state = 'cutfx';
      q.fxBase = q.wp.clone();
      q.fxArms = q.hasFace ? gentle ? 'grip' : 'flail' : 'rest';
      if (q.hasFace) {
        if (gentle) {
          setMood(q, 'pain');
          setMood(q, 'agony', 0.6);
          q.contort = 1;
          q.contortHold = G.time + 0.5;
        } else {
          setMood(q, 'pain');
          setMood(q, 'agony', 1.05);
          q.contort = 1;
          q.contortHold = G.time + 0.8;
        }
      }
      if (gentle && q.m.arms.length) q.grip = [V3(), V3()];
    }
    if (gentle) moveGrips(F);
    const fq = mainPart(parts);
    for (const q of parts) if (q !== fq && q.hasFace) {
      const qq = q;
      F.echo = {
        q: qq,
        at: F.t + rand(0.16, 0.3)
      };
    } // the other piece is alive too
    if (!gentle) {
      SND.scream && SND.scream(fq);
      splashAt(F, 16);
      startFollow(F);
    } else {
      SND.rip && SND.rip();
      SND.yelp && SND.yelp(fq, 1);
      splashAt(F, 8);
      startFollow(F);
    }
  }
  function splashAt(F, n) {
    for (const run of F.runs) {
      const pos = F.seamW(lerp(run.u0, run.u1, 0.5));
      juiceBurst(pos, F.color, Math.ceil(n / F.runs.length), 1.2, 0.085 * Math.max(0.8, G.cut.sc));
    }
  }
  function peelOf(F, q) {
    // how a half opens depends on where its cut face points: toward the camera, away from it, or sideways
    const g = G.camGame,
      ch = V3(g.pos.x - g.target.x, 0, g.pos.z - g.target.z).normalize();
    const n = F.seam.axis === 'v' ? V3(q.side ? -1 : 1, 0, 0) : V3(0, 0, q.side ? -1 : 1),
      a = n.dot(ch);
    if (a > 0.5) return {
      tilt: 0.55,
      gap: 0,
      yaw: 0
    }; // its wound already faces us: tip it up a little more
    if (a < -0.5) return {
      tilt: 0.1,
      gap: 0.55,
      yaw: 0
    }; // its wound faces away: stay low and get out of the way
    // sideways: the half with the face swings its wound round to the camera, so face and wound are seen together; the other just falls open
    return q.faceMain ? {
      tilt: 0.42,
      gap: 0.3,
      yaw: (q.side ? 1 : -1) * 1.05 * Math.sign(ch.z || 1)
    } : {
      tilt: 0.62,
      gap: 0.1,
      yaw: 0
    };
  }
  function pushApart(F, gap, jitter, peel) {
    for (const q of F.parts) {
      const dir = F.seam.axis === 'v' ? V3(q.side ? 1 : -1, 0, 0) : V3(0, 0, q.side ? 1 : -1);
      const P = peel === undefined ? null : q.peel || (q.peel = peelOf(F, q));
      const tilt = Math.max(P ? P.tilt * peel : clamp(gap / 0.3) * 0.34, (F.tiltBase || 0) * (1 - (peel || 0))),
        extra = P ? P.gap * peel : 0;
      q.peelYaw = P ? P.yaw * peel : 0;
      q.wp.copy(q.fxBase).addScaledVector(dir, (gap + extra + (F.gapBase || 0)) * G.cut.sc + (jitter ? Math.sin(G.time * 47 + q.seed) * jitter * G.cut.sc : 0));
      // the halves fall open like a split fruit, so the inside faces up at the camera
      if (F.seam.axis === 'h') {
        q.tiltX = q.side ? tilt : -tilt;
        q.tiltZ = 0;
      } else {
        q.tiltZ = q.side ? -tilt : tilt;
        q.tiltX = 0;
      }
      q.peelLift = Math.sin(Math.abs(tilt)) * (F.seam.axis === 'h' ? q.h : q.w) * 0.5 * 0.7; // lifted so the outer edge does not sink
    }
  }
  function woundPoint(F, q) {
    // the middle of a half's cut face, where it is now
    const um = (F.u0 + F.u1) / 2,
      cxp = q.x0 + q.w / 2 - F.srcW / 2,
      czp = q.y0 + q.h / 2 - F.srcH / 2;
    const local = F.seam.axis === 'v' ? V3(F.seam.k - F.srcW / 2 - cxp, TOP * 0.55, um - czp) : V3(um - cxp, TOP * 0.55, F.seam.k - F.srcH / 2 - czp);
    q.m.body.updateWorldMatrix(true, false);
    return q.m.body.localToWorld(local);
  }
  function startFollow(F) {
    // after the split the camera stays in close on the open wound, with the face in the frame
    for (const q of F.parts) q.peel = q.peel || peelOf(F, q);
    F.shown = F.seam.axis === 'v' ? mainPart(F.parts) : F.parts.slice().sort((a, b) => b.peel.tilt - a.peel.tilt)[0];
    if (!F.follow) F.follow = {
      t: 0,
      tgt: null,
      d: 0
    };
  }
  function followWound(F, dt) {
    // straight along the view the whole time: it slides and closes in, it never turns
    let fq, w;
    if (!F.parts) {
      fq = F.p;
      if (!fq.m) return;
      w = seamPointWorld(F, (F.u0 + F.u1) / 2);
    } else {
      fq = mainPart(F.parts);
      const sq = F.shown || fq;
      if (!fq.m || !sq.m) return;
      w = woundPoint(F, sq);
    }
    const face = fq.m.face ? faceWorld(fq, ...faceMid(fq)) : w.clone();
    const g = G.camGame,
      dir = g.pos.clone().sub(g.target).normalize(),
      D = g.pos.distanceTo(g.target);
    const tgt = w.clone().lerp(face, 0.4),
      span = Math.max((F.u1 - F.u0) * G.cut.sc + 0.9, w.distanceTo(face) * 1.35 + 0.95, 1.85);
    const halfFovTan = Math.tan(g.fov * Math.PI / 360);
    let d = clamp(span / (2 * halfFovTan * Math.min(1, camera.aspect || 0.5)) * 1.05, D * 0.22, D * 0.8);
    const Fo = F.follow || (F.follow = {
      t: 0,
      tgt: null,
      d: 0
    });
    Fo.t += dt;
    if (!Fo.tgt) {
      Fo.tgt = camCur.target.clone();
      Fo.d = camCur.pos.distanceTo(camCur.target);
    }
    const k = clamp(dt * 2.6);
    Fo.tgt.lerp(tgt, k);
    if (F.style === 'scissors' && !F.parts) {
      // Keep both finger loops inside the side edges of the close-up.
      const right = V3().setFromMatrixColumn(camera.matrixWorld, 0);
      const slope = halfFovTan * camera.aspect * 0.96;
      for (const half of SCI.userData.halves) {
        const grip = half.userData.grip,
          offset = grip.getWorldPosition(V3()).sub(Fo.tgt);
        const {
          radius,
          tube
        } = grip.geometry.parameters;
        const outerRadius = (radius + tube) * SCI.scale.x;
        d = Math.max(d, offset.dot(dir) + (Math.abs(offset.dot(right)) + outerRadius * Math.hypot(1, slope)) / slope);
      }
    }
    Fo.d = lerp(Fo.d, d, k);
    G.camTo = null;
    G.camT = 1;
    camCur.target.copy(Fo.tgt);
    camCur.pos.copy(Fo.tgt).addScaledVector(dir, Fo.d);
    camCur.fov = g.fov;
    applyCam();
  }
  function woundCam(p) {
    // straight in along the view, no turning: the cut fills the screen
    const g = G.camGame,
      dir = g.pos.clone().sub(g.target),
      D = dir.length();
    dir.normalize();
    const c = G.cut,
      sc = c ? c.sc : p.sc,
      tgt = V3(0, BOARD.surf + (c ? c.hover : 0.9) + TOP * sc * 0.5, CUT_Z);
    const span = Math.max(p.w, p.h, (c && c.fx ? Math.max(c.fx.srcW, c.fx.srcH) : 0) || 0, c && c.p ? Math.max(c.p.w, c.p.h) : 0) * sc + 1.7;
    const d = clamp(span / (2 * Math.tan(g.fov * Math.PI / 360) * Math.min(1, camera.aspect || 0.5)) * 1.08, D * 0.38, D * 0.82);
    return {
      pos: tgt.clone().addScaledVector(dir, d),
      target: tgt,
      fov: g.fov
    };
  }
  function toyCutFace(q) {
    if (!q.m || !Array.isArray(q.m.slab.material)) return;
    const mats = q.m.slab.material,
      col = new THREE.Color(PALETTE[q.color]);
    const inside = mats[1].clone();
    inside.color.copy(col);
    inside.map = GRAIN;
    inside.roughness = 0.5;
    const lip = mats[1].clone();
    lip.color.copy(col).multiplyScalar(0.94);
    q.m.slab.material = [mats[0], mats[1], inside, lip];
  }
  function performCut(p, seam) {
    const F = G.cut.fx,
      SP = F.split && !F.split.done ? F.split : null;
    const parts = SP ? SP.parts : partsFor(p.cells, seam.axis, seam.k);
    const sl = SP ? SP.sl : sliceBlock(p, p.m.geo, seam.axis, seam.k, parts);
    const faceIdx = SP ? SP.faceIdx : Math.max(0, parts.findIndex(pt => pt.cells.some(([x, y]) => x + pt.x0 === p.face.cellX && y + pt.y0 === p.face.cellZ)));
    F.srcW = p.w;
    F.srcH = p.h;
    F.color = p.color;
    F.gapBase = SP ? SP.st.rigid : 0;
    F.tiltBase = SP ? SP.st.tilt : 0;
    const rootW = p.m.root.position.clone(),
      sc = p.sc,
      faces = SP && SP.faces ? SP.faces : tornFaces(p.face, parts, p.w, p.h);
    const out = parts.map((pt, i) => {
      const q = newPiece({
        cells: pt.cells,
        w: pt.w,
        h: pt.h,
        color: p.color,
        block: p.block,
        isPart: true,
        canCut: false,
        hasFace: friendlyMode ? true : !!(faces[i] && faces[i].feats),
        faceSpec: friendlyMode ? null : faces[i] || null,
        faceMain: i === faces.main,
        side: pt.side,
        x0: pt.x0,
        y0: pt.y0,
        cut: {
          axis: seam.axis,
          k: seam.k,
          srcCells: p.cells,
          srcW: p.w,
          srcH: p.h,
          idx: i,
          texSeed: p.texSeed
        },
        cutAt: G.time,
        drips: friendlyMode ? null : sl[i].drips,
        spurts: friendlyMode ? [] : sl[i].spurts,
        texSeed: p.texSeed,
        seed: p.seed + i * 1.7
      });
      buildModel(q, {
        geo: sl[i].geo,
        topTex: p.m.topTex,
        rest: SP ? SP.halves[i].rest : null
      });
      if (SP) tornRide(q, SP, SP.halves[i]);
      if (friendlyMode) toyCutFace(q);else {
        if (sl[i].spurts.length) addStubs(q, sl[i].spurts.slice(0, 2));
        if (SP) splitGive(F, i, q);else tornRim(q, pt, p, seam.axis, seam.k, sl[i].loops, F.style);
      }
      q.sc = sc;
      q.heading = 0;
      const ox = (pt.x0 + pt.w / 2 - p.w / 2) * sc,
        oz = (pt.y0 + pt.h / 2 - p.h / 2) * sc;
      q.wp.set(p.wp.x + ox, p.wp.y || 0, p.wp.z + oz);
      q.m.root.position.set(q.wp.x, q.wp.y + (rootW.y - (p.wp.y || 0)), q.wp.z);
      q.m.root.scale.setScalar(sc);
      return q;
    });
    F.seamW = u => {
      const at = seam.axis === 'v' ? seam.k - p.w / 2 : seam.k - p.h / 2;
      const l = seam.axis === 'v' ? V3(at * sc, TOP * sc * 0.6, u * sc) : V3(u * sc, TOP * sc * 0.6, at * sc);
      return l.add(rootW);
    };
    // swap the block for its pieces
    const gi = G.pieces.indexOf(p),
      ri = G.rackOrder.indexOf(p);
    G.pieces.splice(gi, 1, ...out);
    G.rackOrder.splice(ri < 0 ? G.rackOrder.length : ri, ri < 0 ? 0 : 1, ...out);
    G.moves.length = 0; // A completed cut starts a new placement history.
    disposeModel(p);
    p.state = 'gone';
    F.p = mainPart(out);
    return out;
  }
  function finishCut(F) {
    F.done = true;
    removeStrands();
    splitEnd(F);
    if (SCI) SCI.visible = false;
    for (const q of F.parts) {
      q.fxArms = null;
      q.grip = null;
    }
    computeLayout(false);
    for (const q of G.pieces) {
      if (F.parts.includes(q)) {
        const qq = q;
        flyTo(q, q.spot, G.rackScale, 0.55, {
          arc: 0.9,
          done: () => {
            qq.state = 'rack';
            setMood(qq, 'hurt');
            if (qq.hasFace) setMood(qq, 'pain', 1.6);
          }
        });
      } else if (q.state === 'rack') {
        const qq = q;
        flyTo(q, q.spot, G.rackScale, 0.45, {
          arc: 0.25,
          done: () => {
            qq.state = 'rack';
            setMood(qq, baseRackMood(qq));
          }
        });
      }
    }
    camMove(G.camGame, 0.85, smoother);
    G.cut = null;
    cutUI();
    controls();
    say();
  }

  /* ---------- 16. sensor bin ---------- */
  function binHoverY(sc) {
    return BIN.root.position.y + BIN.H * BIN.scale + 0.75 * sc + 0.45;
  } // where a piece is held over the bin (its base)
  function carryRadius(p, sc) {
    return (Math.hypot(p.w, p.h) * 0.5 + 0.35) * sc;
  }
  function carryHeight(sc, reach) {
    return Math.max(binHoverY(sc), BIN.root.position.y + BIN.H * BIN.scale + 0.55 + reach * 0.5);
  }
  function binPathGap(from, to, reach) {
    if (G.rescue) return 1e9;
    const b = BIN.root.position,
      dx = to.x - from.x,
      dz = to.z - from.z;
    const t = clamp(((b.x - from.x) * dx + (b.z - from.z) * dz) / Math.max(1e-8, dx * dx + dz * dz));
    return Math.hypot(from.x + t * dx - b.x, from.z + t * dz - b.z) - 1.08 * BIN.scale - reach;
  }
  function binNear(p, forDrop) {
    if (G.rescue) return false;
    const b = BIN.root.position;
    const d = Math.hypot(p.wp.x - b.x, p.wp.z - b.z);
    const R = 1.08 * BIN.scale;
    if (forDrop) {
      if (d < R * 1.05) return true;
      const sc = screenOf(V3(b.x, BIN.H * BIN.scale, b.z)),
        ps = screenOf(p.m.root.position);
      const edge = screenOf(V3(b.x + R, BIN.H * BIN.scale, b.z));
      const rx = Math.abs(edge.x - sc.x) * 1.15,
        ry = rx * 0.62;
      return ((ps.x - sc.x) / rx) ** 2 + ((ps.y - sc.y) / ry) ** 2 < 1;
    }
    return d < R + 3.2 * Math.max(0.6, G.rackScale); // opens early enough that the lid is up before the piece is over it
  }
  let lockBlinkT = 0;
  function setLockBlink() {
    lockBlinkT = 0.9;
  }
  function binAge(it) {
    return Math.max(0, G.clock - it.ld);
  }
  function aliveInBin() {
    let n = 0;
    for (const it of BINS.items) if (binAge(it) <= 3) n++;
    return n;
  }
  function trainDeckWorld() {
    if (!TRAIN.wagon) return BIN.root.position.clone().setY(1.2);
    TRAIN.wagon.updateWorldMatrix(true, false);
    return TRAIN.wagon.localToWorld(V3(0, TRAIN.deckY + 0.08, 0));
  }
  function hideTrainCargo() {
    if (!friendlyMode) return;
    BIN.pile.visible = false;
    for (const it of BINS.items) if (it.p && it.p.m) {
      it.p.m.root.visible = false;
      if (it.p.m.shadow) it.p.m.shadow.visible = false;
    }
    syncTrainStack();
  }
  function updateFriendlyBin() {
    const entering = typeof BINW !== 'undefined' && BINW && (BINW.entering || BINW.exiting);
    if (G.mode === 'cleared' && !G.dropping) BIN.open = G.modeT > 0.35 ? 0 : 1;else if (G.mode === 'dispose' || G.dropping || G.restartSweep || G.peekLid || entering) BIN.open = 1;else BIN.open = 0;
    BIN.openV = 0;
    BIN.lidPivot.rotation.x = 0;
    BIN.body.rotation.x = 0;
    BIN.body.rotation.z = 0;
    BIN.body.scale.set(1, 1, 1);
    hideTrainCargo();
  }
  function updateBin(dt) {
    if (BIN.tgt) {
      BIN.root.position.x = lerp(BIN.root.position.x, BIN.tgt.x, clamp(dt * 5));
      BIN.root.position.z = lerp(BIN.root.position.z, BIN.tgt.z, clamp(dt * 5));
    }
    if (friendlyMode) {
      updateFriendlyBin();
      return;
    }
    const h = G.hold;
    if (BIN.tgt) {
      BIN.root.position.x = lerp(BIN.root.position.x, BIN.tgt.x, clamp(dt * 5));
      BIN.root.position.z = lerp(BIN.root.position.z, BIN.tgt.z, clamp(dt * 5));
    }
    const near = !!(h && h.moved && h.p && !h.p.pos && binNear(h.p));
    const armed = G.mode === 'dispose';
    if (armed && (near || G.dropping)) G.sensorHold = G.dropping ? 0.55 : 0.35;
    G.sensorHold -= dt;
    const target = armed && (near || G.dropping || G.sensorHold > 0) || G.restartSweep || G.time < G.restartLidUntil || G.peekLid ? 1 : 0;
    if (target !== G.lidPrevTarget) {
      if (target === 1) {
        SND.sensor && SND.sensor();
        SND.motor && SND.motor(true);
      } else {
        SND.motor && SND.motor(false);
        G.lidClosing = true;
      }
      G.lidPrevTarget = target;
    }
    const w = target ? 11 : 9,
      z = target ? 0.9 : 0.55;
    const acc = w * w * (target - BIN.open) - 2 * z * w * BIN.openV;
    BIN.openV += acc * dt;
    BIN.open += BIN.openV * dt;
    if (BIN.open < -0.02) {
      BIN.open = -0.02;
      if (BIN.openV < -0.4 && G.lidClosing) {
        SND.lidShut && SND.lidShut(Math.min(1, -BIN.openV / 3));
        G.lidClosing = false;
        binKick(0.02);
      }
      BIN.openV = Math.abs(BIN.openV) * 0.25;
    }
    if (BIN.open > 1.04) {
      BIN.open = 1.04;
      BIN.openV = 0;
    }
    // knocking from inside while the lid is shut
    const ja = -260 * BIN.jolt - 2 * 0.3 * 16 * BIN.joltV;
    BIN.joltV += ja * dt;
    BIN.jolt += BIN.joltV * dt;
    BIN.lidPivot.rotation.x = -(Math.max(0, BIN.open) * 1.92 + Math.max(0, BIN.jolt));
    const shut = BIN.open < 0.05 && !G.dropping && target === 0;
    if (shut && G.mode !== 'title' && G.mode !== 'lift' && !G.paused) {
      const alive = BINS.items.filter(it => binAge(it) <= 2).length;
      if (alive) {
        BINS.knockT -= dt;
        if (BINS.knockT <= 0) {
          BINS.knockT = rand(3.2, 7) / (1 + 0.12 * alive);
          const n = 2 + (Math.random() < 0.45 ? 1 : 0);
          for (let i = 0; i < n; i++) BINS.knockQ.push(G.time + i * rand(0.16, 0.24));
        }
        BINS.sobT -= dt;
        if (BINS.sobT <= 0) {
          BINS.sobT = rand(7, 13);
          SND.muffled && SND.muffled();
        }
      }
    }
    while (BINS.knockQ.length && G.time >= BINS.knockQ[0]) {
      BINS.knockQ.shift();
      BIN.joltV += rand(1.6, 2.6);
      binKick(0.01);
      SND.knock && SND.knock();
    }
    if (G.mode === 'title' || !shut) BINS.knockQ.length = 0;
    if (BIN.open < 0.03 && !G.dropping && target === 0 && G.lidClosing === false && G.needCompact) {
      binCompact(BIN.floorY + 2.0);
      G.needCompact = false;
      saveBin();
    }
    if (lockBlinkT > 0) {
      lockBlinkT -= dt;
      setLed(Math.floor(lockBlinkT * 8) % 2 ? 'locked' : 'off');
    } else setLed(armed || G.restartSweep ? 'ready' : 'off');
    const aw = 14,
      az = 0.35;
    const wa = -aw * aw * BIN.wobble - 2 * az * aw * BIN.wobbleV;
    BIN.wobbleV += wa * dt;
    BIN.wobble += BIN.wobbleV * dt;
    BIN.body.rotation.x = BIN.wobble;
    BIN.body.rotation.z = BIN.wobble * 0.6 * Math.sin(BIN.wobAxis);
    BIN.body.scale.set(1 + BIN.wobble * 0.3, 1 - Math.abs(BIN.wobble) * 0.6, 1 + BIN.wobble * 0.3);
    const visible = BIN.open > 0.02 || !!G.dropping;
    BIN.pile.visible = visible;
    if (visible) {
      for (const it of BINS.items) animateBinItem(it, dt);
      if (G.mode === 'dispose' || G.mode === 'cleared') {
        BINS.whimperT -= dt;
        if (BINS.whimperT <= 0) {
          BINS.whimperT = rand(1.2, 2.6);
          const al = BINS.items.filter(it => it.p.hasFace && binAge(it) <= 2);
          if (al.length) SND.whimper && SND.whimper(al[Math.random() * al.length | 0].p, 0.7);
        }
      }
    }
    updateFlies(dt, visible);
  }
  function binKick(a) {
    BIN.wobbleV += a * 40;
    BIN.wobAxis = Math.random() * TAU;
  }
  function updateFlies(dt, open) {
    let rotten = 0;
    for (const it of BINS.items) if (binAge(it) >= FLY_AGE) rotten++;
    for (const ld of BINS.sludgeDates) if (G.clock - ld >= FLY_AGE) rotten++;
    const lidUp = open && BIN.open > 0.35;
    // with the lid up they swarm over the opening; a shut lid still draws a few, which circle it and land on it
    const want = !rotten ? 0 : lidUp ? Math.min(8, 2 + rotten) : Math.min(3, 1 + (rotten - 1 >> 1));
    while (BINS.flies.length < want) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: SPR.fly,
        transparent: true,
        depthWrite: false,
        opacity: 0
      }));
      s.renderOrder = 8;
      BIN.root.add(s);
      BINS.flies.push({
        s,
        a: rand(0, TAU),
        r: rand(0.25, 0.95),
        h: rand(0.1, 0.9),
        sp: rand(2.5, 5) * (Math.random() < 0.5 ? -1 : 1),
        ph: rand(0, TAU),
        op: 0,
        leave: false,
        ro: rand(1.2, 1.62),
        ho: rand(-0.42, 0.5),
        out: lidUp ? 0 : 1,
        sit: 0,
        sitIn: rand(0.8, 3.5),
        sitA: 0,
        sitR: 0.6
      });
    }
    BINS.flies.forEach((f, i) => {
      f.leave = i >= want;
    });
    const domeR = 1.11;
    for (let i = BINS.flies.length - 1; i >= 0; i--) {
      const f = BINS.flies[i];
      f.ph += dt * 13;
      f.out = clamp(f.out + (lidUp ? -dt * 2.5 : dt * 2.5));
      f.op = clamp(f.op + (f.leave ? -dt * 3 : dt * 3));
      if (f.out > 0.9 && !f.leave) {
        if (f.sit > 0) {
          f.sit -= dt;
          f.sitA += Math.sin(f.ph * 0.27 + i) * dt * 0.22;
          if (f.sit <= 0) f.sitIn = rand(1.4, 4.5);
        } else {
          f.sitIn -= dt;
          if (f.sitIn <= 0) {
            f.sit = rand(0.8, 2.4);
            f.sitA = f.a;
            f.sitR = rand(0.3, 0.92);
          }
        }
      } else f.sit = 0;
      let x, y, z;
      if (f.sit > 0) {
        // sitting on the dome, crawling a little
        const rr = f.sitR * domeR;
        x = Math.cos(f.sitA) * rr;
        z = Math.sin(f.sitA) * rr;
        y = BIN.H + 0.045 + 0.24 * Math.sqrt(Math.max(0, 1 - f.sitR * f.sitR)) + 0.035;
        f.a = f.sitA;
      } else {
        f.a += f.sp * dt * lerp(1, 0.42, f.out);
        const r = lerp(f.r, f.ro + Math.sin(f.ph * 0.21 + i) * 0.12, f.out),
          hh = lerp(f.h, f.ho, f.out);
        x = Math.cos(f.a) * r + Math.sin(f.ph * 1.7) * 0.05;
        z = Math.sin(f.a) * r + Math.cos(f.ph * 1.3) * 0.05;
        y = BIN.H + hh + Math.sin(f.ph) * 0.08 + (f.leave ? -0.6 * (1 - f.op) : 0);
      }
      f.s.position.set(x, y, z);
      f.s.scale.setScalar(lerp(0.13, 0.16, f.out));
      f.s.material.opacity = f.op;
      f.s.material.rotation = f.sit > 0 ? -f.sitA + Math.sin(f.ph * 0.5) * 0.15 : Math.sin(f.ph) * 0.4;
      if (f.leave && f.op <= 0) {
        BIN.root.remove(f.s);
        f.s.material.dispose();
        BINS.flies.splice(i, 1);
      }
    }
    const lvl = BINS.flies.length && want ? lidUp ? want : -want : 0; // quieter through a shut lid
    if (lvl !== BINS.buzzLvl) {
      BINS.buzzLvl = lvl;
      SND.buzz && SND.buzz(lvl !== 0, Math.abs(lvl), lvl > 0 ? 1 : 0.42);
    }
  }

  /* ---------- 17. disposal + what stays in the bin ---------- */
  function mergeOldestBinPiece() {
    const oldest = BINS.items.shift();
    // The pile is FIFO, so later discarded blocks can never rot before these.
    if (BINS.sludgeDates.length < MAX_FLY_SOURCES) BINS.sludgeDates.push(oldest.ld);
    BINS.merged++;
    disposeModel(oldest.p);
    setSludge(Math.min(BIN.floorY + 0.5, BIN.floorY + 0.06 + BINS.merged * 0.01));
    binRestack();
  }
  function binLanding(p, k, pose, pts = pieceSamples(p, k, pose.q)) {
    let y = restOn(pts, pose.x, pose.z),
      guard = 0;
    while (y + maxY(pts) > BIN.H - 0.3 && BINS.items.length && guard++ < 40) {
      mergeOldestBinPiece();
      y = restOn(pts, pose.x, pose.z);
    }
    return {
      k,
      pose,
      pts,
      y
    };
  }
  function startTrainDrop(p) {
    const k = 0.22;
    const pose = {
      x: -1.35,
      z: 0,
      q: new THREE.Quaternion()
    };
    const pts = pieceSamples(p, k, pose.q);
    const y = TRAIN.deckY;
    remembers(p);
    p.state = 'drop';
    p.pos = null;
    setMood(p, 'hope');
    p.look = null;
    G.dropping = p;
    G.selected = null;
    hideGuide();
    controls();
    const root = p.m.root;
    root.updateMatrixWorld(true);
    const fromQ = root.getWorldQuaternion(new THREE.Quaternion());
    const deck = trainDeckWorld();
    const finalPos = deck.clone();
    finalPos.y += Math.min(1.1, BINS.items.length * 0.12);
    const from = root.position.clone();
    const above = V3(finalPos.x, Math.max(finalPos.y + 0.85, from.y), finalPos.z);
    p.drop = {
      t: 0,
      phase: 0,
      from,
      fromQ,
      above,
      finalPos,
      finalQ: fromQ.clone(),
      pose,
      y,
      k,
      pts,
      dur0: 0.22,
      hop: 0.28
    };
    if (G.pieces.every(q => q === p || q.pos || q.discarded || q.state === 'gone')) {
      const drop = p.drop,
        picture = finishedLayer(),
        bin = binSnapshot();
      bin.items.push(binRecord({
        p,
        k,
        pose,
        ld: G.clock
      }));
      bin.clearClock = G.clock;
      drop.picture = picture;
      drop.checkpoint = {
        clock: G.clock,
        frontier: Math.max(G.frontier, G.level + 1),
        tower: towerRecord(picture),
        bin
      };
      drop.saving = persistClear(drop.checkpoint).then(saved => {
        picture.saved = saved;
        drop.saving = null;
      });
    }
    p.m.shadow.visible = false;
    SND.whoosh && SND.whoosh();
  }
  function startDrop(p) {
    if (friendlyMode) {
      startTrainDrop(p);
      return;
    }
    const k = p.sc / BIN.scale * BIN_SHRINK;
    const {
      pose,
      pts,
      y
    } = binLanding(p, k, choosePose(p, k));
    remembers(p);
    p.state = 'drop';
    p.pos = null;
    setMood(p, 'fall');
    p.look = null;
    G.dropping = p;
    G.selected = null;
    hideGuide();
    controls();
    const root = p.m.root;
    root.updateMatrixWorld(true);
    const fromQ = root.getWorldQuaternion(new THREE.Quaternion());
    BIN.root.updateMatrixWorld(true);
    const binQ = BIN.body.getWorldQuaternion(new THREE.Quaternion());
    const finalQ = binQ.clone().multiply(pose.q);
    const finalPos = BIN.body.localToWorld(V3(pose.x, y, pose.z));
    const rimY = BIN.root.position.y + BIN.H * BIN.scale,
      from = root.position.clone(),
      high = from.y > rimY;
    const above = V3(finalPos.x, Math.max(binHoverY(p.sc), from.y), finalPos.z);
    const dur0 = high ? clamp(Math.hypot(above.x - from.x, above.z - from.z) / 7, 0.08, 0.22) : 0.24;
    p.drop = {
      t: 0,
      phase: 0,
      from,
      fromQ,
      above,
      finalPos,
      finalQ,
      pose,
      y,
      k,
      pts,
      dur0,
      hop: high ? 0 : 0.35
    };
    if (G.pieces.every(q => q === p || q.pos || q.discarded || q.state === 'gone')) {
      // The throw cannot be cancelled. Commit during the flight so landing never waits on the clear card.
      const drop = p.drop,
        picture = finishedLayer(),
        bin = binSnapshot();
      bin.items.push(binRecord({
        p,
        k,
        pose,
        ld: G.clock
      }));
      bin.clearClock = G.clock;
      drop.picture = picture;
      drop.checkpoint = {
        clock: G.clock,
        frontier: Math.max(G.frontier, G.level + 1),
        tower: towerRecord(picture),
        bin
      };
      drop.saving = persistClear(drop.checkpoint).then(saved => {
        picture.saved = saved;
        drop.saving = null;
      });
    }
    p.m.shadow.visible = false;
    SND.whoosh && SND.whoosh();
  }
  function updateDrop(p, dt) {
    const D = p.drop;
    const root = p.m.root;
    D.t += dt;
    if (D.phase === 0) {
      const k = clamp(D.t / D.dur0);
      const e = smooth(k);
      root.position.lerpVectors(D.from, D.above, e);
      root.position.y += Math.sin(k * Math.PI) * D.hop;
      root.quaternion.copy(D.fromQ).slerp(D.finalQ, e);
      root.scale.setScalar(p.sc);
      if (k >= 1 && BIN.open > 0.8) {
        D.phase = 1;
        D.t = 0;
      }
    } else if (D.phase === 1) {
      const k = clamp(D.t / 0.34);
      const e = k * k;
      root.position.lerpVectors(D.above, D.finalPos, e);
      root.quaternion.copy(D.finalQ);
      root.scale.setScalar(lerp(p.sc, D.k * BIN.scale, smooth(k)));
      if (k >= 1 && !D.saving) landInBin(p);
    }
  }
  function storeBinPiece(p, D) {
    const root = p.m.root;
    p.m.shadow.visible = false;
    BIN.pile.add(root);
    root.position.set(D.pose.x, D.y, D.pose.z);
    root.quaternion.copy(D.pose.q);
    root.scale.setScalar(D.k);
    hmStamp(D.pts, D.pose.x, D.y, D.pose.z);
    p.state = 'bin';
    p.discarded = true;
    p.drop = null;
    p.pos = null;
    const it = {
      p,
      ld: G.clock,
      k: D.k,
      pose: D.pose,
      y: D.y
    };
    BINS.items.push(it);
    binLook(it);
  }
  function trainBoardSound(last) {
    if (last) SND.whistle && SND.whistle();else SND.trainNote && SND.trainNote(BINS.items.length);
  }
  function landInBin(p) {
    const drop = p.drop;
    if (p !== G.dropping || !drop || drop.saving) return;
    remembers(p, true);
    storeBinPiece(p, drop);
    G.dropping = null;
    G.discarded++;
    if (friendlyMode) {
      hideTrainCargo();
      if (p.m) p.m.root.visible = false;
    }
    if (drop.picture) {
      G.mode = 'cleared';
      G.modeT = 0;
      G.picture = drop.picture;
      G.frontier = drop.checkpoint.frontier;
      clearClock = drop.checkpoint.clock;
      saveClearRecords(drop.checkpoint);
      say('');
    }
    saveBin();
    if (friendlyMode) trainBoardSound(G.mode === 'cleared' || !G.pieces.some(q => !q.pos && !q.discarded && q.state !== 'gone' && q !== p));else {
      binKick(0.035);
      SND.thud && SND.thud();
      if (p.hasFace) setTimeout(() => SND.whimper && SND.whimper(p, 1), 180);
    }
    for (const q of G.pieces) if (q.state === 'rack') {
      q.flinch = G.time;
    }
    controls();
    updateCount();
  }
  function settlePose(it) {
    // with time things slump flat, which leaves room for what comes later
    const age = binAge(it);
    if (age < 2 || it.settled === age) return;
    it.settled = age;
    const f = age >= 4 ? 0.12 : 0.45,
      R = BIN.Ri - 0.09,
      cs = pieceCorners(it.p).map(v => v.multiplyScalar(it.k));
    const e0 = evalOrient(cs, it.pose.q),
      eu = new THREE.Euler().setFromQuaternion(it.pose.q, 'YXZ');
    const q2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(eu.x * f, eu.y, eu.z * f, 'YXZ')),
      e2 = evalOrient(cs, q2);
    if (e2.r > R) return;
    let ox = it.pose.x + e0.cx,
      oz = it.pose.z + e0.cz;
    const L = Math.hypot(ox, oz),
      maxO = Math.max(0, R - e2.r);
    if (L > maxO) {
      ox *= maxO / L;
      oz *= maxO / L;
    }
    it.pose = {
      q: q2,
      x: -e2.cx + ox,
      z: -e2.cz + oz
    };
  }
  function binRestack() {
    hm.fill(BIN.sludgeY - 0.035);
    for (const it of BINS.items) {
      settlePose(it);
      const age = binAge(it),
        rot = clamp((age - 3) / 8),
        sy = 1 - 0.25 * rot;
      const pts = pieceSamples(it.p, it.k, it.pose.q, sy);
      const sink = age >= 4 ? Math.min(0.5, 0.09 * (age - 3)) * TOP * it.k * 2 : 0; // the dead settle into the muck
      it.y = restOn(pts, it.pose.x, it.pose.z) - sink;
      it.pts = pts;
      hmStamp(pts, it.pose.x, it.y, it.pose.z);
      const r = it.p.m.root;
      r.position.set(it.pose.x, it.y, it.pose.z);
      r.quaternion.copy(it.pose.q);
      r.scale.set(it.k, it.k * sy, it.k);
    }
  }
  function binTopNow() {
    let m = BIN.sludgeY;
    for (let i = 0; i < hm.length; i++) if (hm[i] > m) m = hm[i];
    return m;
  }
  function binCompact(maxTop) {
    binRestack();
    let guard = 0;
    while (BINS.items.length > 1 && (BINS.items.length > 20 || binTopNow() > maxTop) && guard++ < 60) {
      mergeOldestBinPiece();
    }
  }
  function binLook(it) {
    const p = it.p,
      m = p.m,
      age = binAge(it);
    if (!m) return;
    const rot = clamp((age - 3) / 8),
      mud = new THREE.Color('#8a7a55'),
      mud2 = new THREE.Color('#5a4c33');
    m.capMat.color.setRGB(1, 1, 1).lerp(mud, rot * 0.62);
    m.sideMat.color.copy(m.col).multiplyScalar(0.8).lerp(mud2, rot * 0.7);
    m.armMat.color.copy(m.col).multiplyScalar(0.92).lerp(mud, rot * 0.65);
    m.limbMat.color.copy(m.col).multiplyScalar(0.55).lerp(mud2, rot * 0.7);
    if (rot > 0.04) {
      if (binStage) binStage.ageSurface(p, it.ld, rot);else addMold(p, it.ld + (p.seed * 10 | 0)).material.opacity = clamp(.25 + rot * 1.1);
    }
    p.binAge = age;
    p.rot = rot;
    if (p.hasFace) p.mood = age <= 1 ? 'beg' : age === 2 ? 'weak' : age === 3 ? 'faint' : binStage && rot >= .5 ? 'clouded' : 'dead';
    p.tmpUntil = 0;
  }
  function animateBinItem(it, dt) {
    const p = it.p,
      m = p.m;
    if (!m) return;
    const t = G.time,
      age = binAge(it);
    const amp = [0.14, 0.1, 0.05, 0.018][age] || 0;
    let rx = 0,
      rz = 0,
      by = 0,
      armMode = 'droop',
      legMode = 'limp';
    if (age <= 3) {
      rx = Math.sin(t * 6.1 + p.seed * 3) * amp;
      rz = Math.sin(t * 7.3 + p.seed) * amp * 0.8;
      by = Math.abs(Math.sin(t * 5 + p.seed)) * amp * 0.4;
      if (p.hasFace) {
        armMode = age <= 1 ? 'beg' : age === 2 ? 'begSlow' : 'droop';
        legMode = age <= 1 ? 'kick' : age === 2 ? 'kickSlow' : 'limp';
      } else {
        const sp = twitch(p, dt) * (age <= 1 ? 1 : 0.4);
        rx += sp * 0.16;
        by += sp * 0.04;
      }
    }
    m.body.position.y = by;
    m.body.rotation.set(rx, 0, rz);
    if (p.hasFace) {
      p.look = camera.position;
      poseArms(p, armMode, dt);
      poseLegs(p, legMode, dt);
      updateFace(p, dt);
    }
  }
  function binRecord(it) {
    const p = it.p,
      q = it.pose.q;
    const base = {
      color: p.color,
      face: !!p.hasFace,
      fd: p.faceSpec && !p.hasFace ? 1 : undefined,
      ld: it.ld,
      k: +it.k.toFixed(4),
      x: +it.pose.x.toFixed(4),
      z: +it.pose.z.toFixed(4),
      q: [q.x, q.y, q.z, q.w].map(v => +v.toFixed(4)),
      ts: p.texSeed || 1
    };
    if (p.cut) return Object.assign(base, {
      cells: p.cut.srcCells,
      w: p.cut.srcW,
      h: p.cut.srcH,
      axis: p.cut.axis,
      ck: p.cut.k,
      idx: p.cut.idx
    });
    return Object.assign(base, {
      cells: p.cells,
      w: p.w,
      h: p.h
    });
  }
  let clearClock = 0;
  function binSnapshot() {
    const items = BINS.items.map(binRecord);
    // Restart is committed on confirmation, even if the tab closes before the last block lands.
    if (G.restartSweep) for (const entry of G.restartSweep.entries) if (!entry.p.discarded) items.push(binRecord(entry));
    return {
      v: 1,
      merged: BINS.merged,
      sludgeDates: BINS.sludgeDates,
      items,
      clearClock
    };
  }
  function saveBin() {
    try {
      __bpStore.setItem(saveKey('bp.bin'), JSON.stringify(binSnapshot()));
    } catch (e) {}
  }
  function binPieceFrom(r) {
    let p;
    if (r.axis) {
      const parts = partsFor(r.cells, r.axis, r.ck),
        pt = parts[r.idx];
      if (!pt) return null;
      const src = {
        cells: r.cells,
        w: r.w,
        h: r.h,
        texSeed: r.ts,
        color: r.color
      };
      const geo = slabGeometry(src),
        sl = sliceBlock(src, geo, r.axis, r.ck, parts, 0.4);
      geo.dispose();
      const topTex = pieceTopTexture(src, new THREE.Color(PALETTE[r.color]));
      topTex.repeat.set(1 / r.w, 1 / r.h);
      topTex.offset.set(0.5, 0.5);
      topTex._refs = 0;
      p = newPiece(_objectSpread(_objectSpread({
        cells: pt.cells,
        w: pt.w,
        h: pt.h,
        color: r.color
      }, friendlyMode ? {
        hasFace: true
      } : recFaceOpts(r, parts)), {}, {
        isPart: true,
        side: pt.side,
        x0: pt.x0,
        y0: pt.y0,
        cut: {
          axis: r.axis,
          k: r.ck,
          srcCells: r.cells,
          srcW: r.w,
          srcH: r.h,
          idx: r.idx
        },
        texSeed: r.ts
      }));
      buildModel(p, {
        geo: sl[r.idx].geo,
        topTex
      });
      if (friendlyMode) toyCutFace(p);else tornRim(p, pt, src, r.axis, r.ck, sl[r.idx].loops, 'old');
      sl.forEach((s, i) => {
        if (i !== r.idx) s.geo.dispose();
      });
    } else {
      p = newPiece({
        cells: r.cells,
        w: r.w,
        h: r.h,
        color: r.color,
        hasFace: true,
        texSeed: r.ts
      });
      buildModel(p);
    }
    p.state = 'bin';
    p.discarded = true;
    p.m.shadow.visible = false;
    return p;
  }
  function loadBin(data) {
    if (!data || data.v !== 1 || !Array.isArray(data.items)) return;
    BINS.merged = data.merged || 0;
    const tracked = Math.min(BINS.merged, MAX_FLY_SOURCES);
    BINS.sludgeDates = (Array.isArray(data.sludgeDates) ? data.sludgeDates : []).filter(Number.isSafeInteger).slice(0, tracked);
    if (BINS.sludgeDates.length < tracked) {
      // Older saves kept only the count. Compacted pieces are at least as old as the oldest survivor.
      const oldestSurvivor = data.items.reduce((ld, item) => Number.isSafeInteger(item === null || item === void 0 ? void 0 : item.ld) ? Math.min(ld, item.ld) : ld, G.clock);
      while (BINS.sludgeDates.length < tracked) BINS.sludgeDates.push(oldestSurvivor);
    }
    setSludge(Math.min(BIN.floorY + 0.5, BIN.floorY + 0.06 + BINS.merged * 0.01));
    for (const r of data.items) {
      try {
        const p = binPieceFrom(r);
        if (!p) continue;
        BIN.pile.add(p.m.root);
        BINS.items.push({
          p,
          ld: r.ld,
          k: r.k,
          pose: {
            x: r.x,
            z: r.z,
            q: new THREE.Quaternion(r.q[0], r.q[1], r.q[2], r.q[3])
          }
        });
      } catch (e) {}
    }
    hideTrainCargo();
  }
  function binLevelStart() {
    if (friendlyMode) {
      hideTrainCargo();
      saveBin();
      return;
    }
    for (const it of BINS.items) binLook(it);
    binCompact(BIN.floorY + 2.0);
    saveBin();
  }

  // One last look at the tray before the next cast arrives.
  function beginRestartSweep() {
    G.restartQueued = false;
    deselect();
    hideGuide();
    G.moves.length = 0;
    G.mode = 'restart';
    G.modeT = 0;
    document.body.classList.add('cinema');
    const entries = live().filter(p => p.m).map(p => {
      const onBoard = !!p.pos,
        root = p.m.root;
      const k = G.rackScale / BIN.scale * BIN_SHRINK,
        pose = choosePose(p, k);
      const pts = pieceSamples(p, k, pose.q);
      // Keep the lowest corner clear of even the raised lid while crossing the rim.
      const entryY = BIN.H + 2.4 - Math.min(0, evalOrient(pieceCorners(p), pose.q).miny * k);
      const reach = (Math.hypot(p.w, p.h) * 0.5 + 0.5) * p.sc;
      p.tw = null;
      p.state = 'sweep';
      p.tmpUntil = 0;
      if (p.hasFace) setMood(p, onBoard ? boardMood(p) : 'scared');
      return {
        p,
        onBoard,
        from: root.position.clone(),
        scale: p.sc,
        heading: p.heading,
        k,
        pose,
        pts,
        entryY,
        reach,
        ld: G.clock
      };
    });
    entries.sort((a, b) => a.from.distanceToSquared(BIN.root.position) - b.from.distanceToSquared(BIN.root.position));
    const shadow = BOARD.group.getObjectByName('tray-shadow');
    scene.add(shadow); // keep the shadow on the floor as the tray tips
    for (const q of PUD) if (q.mesh.position.y >= BOARD.surf) STAIN.group.add(q.mesh);
    G.restartSweep = {
      entries,
      shadow,
      tipped: false,
      nextThud: 0
    };
    lockBlinkT = 0;
    camMove(G.camGame, 0.45);
    saveBin();
    controls();
    say();
  }
  function updateRestartSweep(dt) {
    const sweep = G.restartSweep,
      t = G.modeT,
      bin = BIN.root.position;
    const tilt = 0.43 * smoother((t - 0.58) / 0.52);
    const axis = V3(bin.z, 0, -bin.x).normalize();
    BOARD.group.quaternion.setFromAxisAngle(axis, tilt);
    BOARD.group.position.y = BOARD.S * 0.5 * (Math.abs(axis.x) + Math.abs(axis.z)) * Math.sin(tilt);
    STAIN.group.quaternion.copy(BOARD.group.quaternion);
    STAIN.group.position.copy(BOARD.group.position);
    if (!sweep.tipped && tilt > 0) {
      sweep.tipped = true;
      SND.bonk();
      const witness = sweep.entries.find(e => e.onBoard && e.p.hasFace);
      if (witness) SND.gasp(witness.p);
    }
    for (const [i, e] of sweep.entries.entries()) {
      const p = e.p;
      if (p.discarded) continue;
      const u = clamp((t - 0.78 - 0.58 * i / Math.max(1, sweep.entries.length - 1)) / 1.32);
      const root = p.m.root,
        aware = !e.onBoard || sweep.tipped;
      if (p.hasFace) {
        setMood(p, aware ? u > 0.52 ? 'fall' : 'shock' : boardMood(p));
        p.look = aware ? bin : camera.position;
        poseArms(p, aware && u < 0.64 ? u ? 'flail' : 'scared' : 'hide', dt);
      }
      poseLegs(p, u >= 0.64 ? 'hide' : u ? 'kick' : e.onBoard ? 'hide' : 'brake', dt);
      root.position.copy(e.from);
      if (e.onBoard) root.position.applyQuaternion(BOARD.group.quaternion).add(BOARD.group.position);
      const rise = easeOut(u / 0.44),
        cross = smooth((u - 0.44) / 0.26),
        fall = easeIn((u - 0.70) / 0.30);
      let landed;
      let y = e.entryY + 0.25 * Math.sin(Math.PI * clamp(u / 0.70));
      if (fall > 0) {
        const landing = friendlyMode ? {
          k: e.k,
          pose: e.pose,
          pts: e.pts,
          y: TRAIN.deckY
        } : binLanding(p, e.k, e.pose, e.pts);
        y = lerp(e.entryY, landing.y, fall);
        if (u >= 1) landed = landing;
      }
      const target = friendlyMode ? trainDeckWorld() : BIN.body.localToWorld(V3(e.pose.x, y, e.pose.z));
      if (friendlyMode) target.y = trainDeckWorld().y;
      // Distant pieces can travel as they rise. Ones beside the bin must lift first.
      const dist = Math.hypot(root.position.x - target.x, root.position.z - target.z);
      const approach = clamp(1 - (2 * BIN.scale + e.reach) / Math.max(0.001, dist));
      const travel = lerp(approach * smooth(u / 0.54), 1, cross);
      root.position.x = lerp(root.position.x, target.x, travel);
      root.position.z = lerp(root.position.z, target.z, travel);
      root.position.y = lerp(root.position.y, target.y, rise);
      root.quaternion.setFromEuler(_e.set(0, e.heading, 0));
      if (e.onBoard) root.quaternion.premultiply(BOARD.group.quaternion);
      BIN.body.getWorldQuaternion(_q).multiply(e.pose.q);
      root.quaternion.slerp(_q, rise);
      p.sc = lerp(e.scale, e.k * BIN.scale, rise);
      root.scale.setScalar(p.sc);
      if (rise === 1) {
        p.m.body.position.set(0, 0, 0);
        p.m.body.rotation.set(0, 0, 0);
        p.m.body.scale.set(1, 1, 1);
      }
      p.wp.copy(root.position);
      updateFace(p, dt);
      placeShadow(p, 0, root.position.y);
      p.m.shadow.visible = u < 0.65 && (!e.onBoard || u > 0.32);
      if (landed) {
        storeBinPiece(p, landed);
        if (friendlyMode) {
          hideTrainCargo();
          trainBoardSound(false);
        } else if (t >= sweep.nextThud) {
          SND.thud();
          binKick(0.025);
          sweep.nextThud = t + 0.10;
        }
      }
    }
    if (sweep.entries.some(e => !e.p.discarded)) return;
    BOARD.group.rotation.set(0, 0, 0);
    BOARD.group.position.y = 0;
    BOARD.group.add(sweep.shadow);
    STAIN.group.rotation.set(0, 0, 0);
    STAIN.group.position.y = 0;
    for (const q of PUD) if (q.mesh.parent === STAIN.group) scene.add(q.mesh);
    G.restartSweep = null;
    G.restartLidUntil = G.time + 0.72; // the runners' first footsteps overlap the still-open lid
    setupLevel(G.level);
    startIntro('restart');
  }

  /* ---------- 18. beat (board complete) ---------- */
  function startBeat() {
    G.mode = 'beat';
    G.modeT = 0;
    hideGuide();
    G.selected = null;
    for (const p of G.pieces) {
      p.doomed = false;
      p.doomSobAt = 0;
    }
    SND.complete && SND.complete();
    sparkBurst(V3(0, BOARD.surf, 0), 22, INSET / 2, 0.5);
    for (const p of G.pieces) {
      if (p.discarded || p.state === 'gone') continue;
      if (p.pos) {
        p.cheerUntil = G.time + 1.45 + rand(0, .2);
        if (!p.isPart) setMood(p, 'cheer', 1.45);
      } else if (!p.isPart) {
        setMood(p, 'hope');
        p.shockAt = G.time + 0.18 + rand(0, .1);
      } else if (p.hasFace) {
        p.shockAt = G.time + 0.25;
      }
    }
    controls();
    cutUI();
    say('');
  }
  function updateBeat(dt) {
    if (friendlyMode) {
      if (G.modeT > 1.2) {
        G.mode = 'dispose';
        G.modeT = 0;
        for (const p of G.pieces) if (!p.pos && p.state === 'rack') setMood(p, 'hope');
        say();
        controls();
        cutUI();
      }
      return;
    }
    for (const p of G.pieces) {
      if (!p.pos && p.state === 'rack') {
        if (p.shockAt && G.time >= p.shockAt) {
          p.shockAt = 0;
          setMood(p, 'shock');
          SND.gasp && SND.gasp(p);
        }
        if (G.modeT > 1.3 && curMood(p) === 'shock') setMood(p, p.isPart ? 'hurt' : 'sad');
      }
    }
    if (G.modeT > 1.45) {
      G.mode = 'dispose';
      G.modeT = 0;
      for (const p of G.pieces) if (!p.pos && p.state === 'rack') setMood(p, p.isPart ? 'hurt' : 'sad');
      say();
      SND.armed && SND.armed();
      controls();
      cutUI();
    }
  }
  function leaveBeat() {
    G.mode = 'play';
    G.modeT = 0;
    for (const p of G.pieces) {
      p.cheerUntil = 0;
      p.shockAt = 0;
      if (p.state === 'rack') setMood(p, baseRackMood(p));
      if (p.pos) setMood(p, boardMood(p));
    }
    say();
    controls();
    cutUI();
  }

  /* ---------- 19. clear + next level ---------- */
  function showClear() {
    G.clearShown = true;
    if (!G.picture.saved) gameText.bind($('#clearSub'), 'saveUnconfirmed', {
      level: G.level
    });
    gameText.bind($('#nextBtn'), G.replay ? 'continueLevel' : 'nextLevel', {
      level: G.frontier
    });
    $('#clearDlg').classList.add('open');
    SND.fanfare && SND.fanfare();
    sparkBurst(V3(0, BOARD.surf, 0), 18, INSET / 2, 0.55);
  }
  function nextLevel() {
    if (!G.picture || G.lift) return;
    $('#clearDlg').classList.remove('open');
    G.mode = 'lift';
    G.modeT = 0;
    document.body.classList.add('cinema');
    const cs = BOARD.cs,
      layer = new THREE.Group();
    scene.add(layer);
    buildPlate(layer); // the finished picture leaves its frame on a thin wooden plate
    const y0 = BOARD.surf + BOT * cs - PLATE;
    layer.position.set(0, y0, 0);
    const {
      d,
      recs,
      placed
    } = G.picture;
    for (const p of placed) {
      layer.attach(p.m.root);
      p.m.shadow.visible = false;
      p.state = 'tower';
      if (p.hasFace) setMood(p, p.isPart ? 'bitter' : 'cheer');
    }
    const dur = clamp(1.5 + (TOWER.height - PLINTH) * 0.03, 1.5, 2.8);
    G.lift = {
      layer,
      pieces: placed,
      d,
      recs,
      t: 0,
      dur,
      y0,
      landed: false,
      landT: 0
    };
    if ((G.replay ? G.frontier : G.level + 1) === BIN_UNLOCK_LEVEL) {
      G.lift.prep = stageUnlockBoard(G.lift);
    }
    camMove(towerCam(TOWER.height + d.h), 0.55 + dur, smoother);
    SND.whoosh && SND.whoosh();
  }
  function updateLift(dt) {
    const L = G.lift;
    if (!L) return;
    L.t += dt;
    const landing = !L.landed && L.t >= 0.5 + L.dur;
    if (L.prep && !landing && L.prep.next().done) L.prep = null;
    const top = TOWER.height;
    if (L.t < 0.5) L.layer.position.set(0, L.y0 + easeOut(L.t / 0.5) * 0.8, 0);else if (!L.landed) {
      const k = clamp((L.t - 0.5) / L.dur),
        e = smoother(k);
      const P0 = V3(0, L.y0 + 0.8, 0),
        P2 = V3(0, top + 0.3, TOWER.Z),
        P1 = V3(0, Math.max(P0.y, P2.y) + 3.4, TOWER.Z * 0.5);
      const a = P0.clone().lerp(P1, e),
        b = P1.clone().lerp(P2, e);
      L.layer.position.copy(a.lerp(b, e));
      L.layer.rotation.z = Math.sin(k * Math.PI) * 0.07;
      L.layer.rotation.x = -Math.sin(k * Math.PI) * 0.05;
      if (k >= 1) landLayer(L);
    } else {
      const k = clamp((L.t - L.landT) / 0.14);
      L.layer.position.y = L.d.y + 0.3 * (1 - k * k);
      if (k >= 1 && !L.thud) {
        L.thud = true;
        SND.thud && SND.thud();
        const w = TOWER.root.localToWorld(V3(0, L.d.y, 0));
        for (const sx of [-1, 1]) dustBurst(w.clone().add(V3(sx * 2.2, 0, 2.3)), 4, 0.9);
      }
      if (L.t - L.landT > 1.0) finishLift();
    }
  }
  function landLayer(L) {
    if (L.landed) return;
    L.landed = true;
    L.landT = L.t;
    if (TOWER.top) {
      // the picture below is covered now: swap it for a light stand-in
      const T = TOWER.top;
      for (const p of T.pieces) disposeModel(p);
      disposeGroup(T.group);
      TOWER.root.remove(T.group);
      T.d.mesh = bakedLayer(T.d);
      T.d.mesh.position.y = T.d.y;
      TOWER.root.add(T.d.mesh);
    }
    TOWER.root.attach(L.layer);
    L.layer.rotation.set(0, 0, 0);
    L.layer.position.set(0, L.d.y + 0.3, 0);
    TOWER.layers.push(L.d);
    TOWER.height += L.d.h;
    TOWER.top = {
      group: L.layer,
      pieces: L.pieces,
      recs: L.recs,
      d: L.d
    };
    for (const p of L.pieces) {
      freezeTowerPiece(p);
      p.state = 'towerDone';
    }
  }
  function settleLift() {
    // restart pressed while the picture is still on its way: put it down at once
    const L = G.lift;
    if (!L) return;
    if (!L.landed) landLayer(L);
    L.layer.position.y = L.d.y;
    finishLift();
  }
  function finishLift() {
    const cast = G.lift.cast;
    G.lift = null;
    const L = G.replay ? G.frontier : G.level + 1; // a replayed level goes back to where the player had got to
    G.replay = false;
    setupLevel(L, cast);
    startIntro('tower');
  }

  /* ---------- 19b. the tower of finished pictures ---------- */
  // each finished picture goes on the pile with its plate; the pile stands on a low two-step plinth
  const PLATE = 0.1,
    PLINTH = 0.34,
    BOT = SLAB.y - SLAB.bevel;
  const TOWER = {
    root: new THREE.Group(),
    layers: [],
    top: null,
    height: PLINTH,
    Z: -18,
    shadow: null
  };
  scene.add(TOWER.root);
  TOWER.root.position.set(0, 0, TOWER.Z);
  TOWER.shadow = blobMesh(INSET + 3.4, INSET + 3.6, 0.45);
  TOWER.shadow.position.set(0.15, 0.004, 0.3);
  TOWER.root.add(TOWER.shadow);
  function roundedSlab(w, h, r) {
    // rounded square slab, bottom at y = 0
    const b = Math.min(0.03, h * 0.3);
    const g = new THREE.ExtrudeGeometry(roundedRectShape(w - b * 2, w - b * 2, r), {
      depth: h - b * 2,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 2,
      curveSegments: 6
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, b, 0);
    return g;
  }
  {
    const lo = new THREE.Mesh(roundedSlab(INSET + 1.3, 0.18, 0.14), woodDark);
    TOWER.root.add(lo);
    const hi = new THREE.Mesh(roundedSlab(INSET + 0.8, PLINTH - 0.18, 0.1), woodMat);
    hi.position.y = 0.18;
    TOWER.root.add(hi);
  }
  function buildPlate(group) {
    const m = new THREE.Mesh(roundedSlab(INSET + 0.16, PLATE, 0.07), woodMat);
    group.add(m);
    return m;
  }
  function layerHeight(n) {
    return PLATE + (TOP - BOT) * INSET / n + 0.004;
  }
  function towerCam(topY) {
    const aspect = Math.max(0.3, camera.aspect || 0.5),
      fov = aspect < 1.1 ? 46 : 34;
    const tv = Math.tan(fov * Math.PI / 360),
      th = tv * aspect,
      half = (INSET + BOARD.rail * 2) / 2 + 1.1;
    const dist = Math.max(half / th, 2.6 / tv, 9);
    const dir = V3(0, 0.36, 1).normalize(),
      target = V3(0, topY - 0.3, TOWER.Z);
    return {
      pos: target.clone().addScaledVector(dir, dist),
      target,
      fov
    };
  }
  function edgesOf(pieces, n) {
    // the ring of cells seen from each side: colour + 16 * piece, so the seams between pieces can be drawn
    const g = Array.from({
      length: n
    }, () => new Array(n).fill(-1));
    pieces.forEach((p, k) => {
      if (p.pos) for (const [x, y] of p.cells) {
        const X = p.pos.x + x,
          Y = p.pos.y + y;
        if (X >= 0 && Y >= 0 && X < n && Y < n) g[Y][X] = p.color + 16 * k;
      }
    });
    return {
      N: g[0].slice(),
      S: g[n - 1].slice(),
      W: g.map(r => r[0]),
      E: g.map(r => r[n - 1])
    };
  }
  const BAND_MAT = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55
  });
  function bakedLayer(d) {
    // a covered picture, seen only from the side: its plate and the outer ring of blocks
    const grp = new THREE.Group();
    buildPlate(grp);
    const band = Math.max(0.05, d.h - PLATE - 0.004),
      m = new THREE.Mesh(bandGeometry(d, INSET - 0.05, band), BAND_MAT);
    m.position.y = PLATE;
    grp.add(m);
    return grp;
  }
  function bandGeometry(d, w, hgt) {
    // flat-coloured quads, one per border cell, with dark seams where one piece meets the next (no texture, so nothing to lose on a GPU reset)
    const n = d.n,
      cs = w / n,
      h = w / 2,
      pos = [],
      col = [];
    const base = new THREE.Color(),
      top = new THREE.Color(),
      bot = new THREE.Color(),
      dark = new THREE.Color(),
      WHITE = new THREE.Color(1, 1, 1);
    const quad = (ax, az, bx, bz, ya, yb, ct, cb) => {
      // a = the viewer's left, b = the viewer's right, seen from outside
      pos.push(ax, ya, az, bx, ya, bz, bx, yb, bz, ax, ya, az, bx, yb, bz, ax, yb, az);
      for (const c of [cb, cb, ct, cb, ct, ct]) col.push(c.r, c.g, c.b);
    };
    // per side: the cell spanning t0..t1 along that side as [left x, left z, right x, right z], pushed out by o (for the seams)
    const sides = {
      N: (t0, t1, o) => [t1, -h - o, t0, -h - o],
      S: (t0, t1, o) => [t0, h + o, t1, h + o],
      W: (t0, t1, o) => [-h - o, t0, -h - o, t1],
      E: (t0, t1, o) => [h + o, t1, h + o, t0]
    };
    for (const k of ['N', 'S', 'W', 'E']) {
      const arr = d.edges[k] || [];
      for (let i = 0; i < n; i++) {
        const v = arr[i],
          t0 = -h + i * cs,
          t1 = t0 + cs;
        base.set(v >= 0 && v !== undefined ? PALETTE[v % 16] : '#e6d3b3');
        top.copy(base).lerp(WHITE, 0.2);
        bot.copy(base).multiplyScalar(0.8);
        const [ax, az, bx, bz] = sides[k](t0, t1, 0);
        quad(ax, az, bx, bz, 0, hgt, top, bot);
        if (i && arr[i - 1] !== v) {
          // seam at t0
          dark.copy(base).multiplyScalar(0.45);
          const s0 = t0 - 0.016,
            s1 = t0 + 0.016;
          const [sx, sz, ex, ez] = sides[k](s0, s1, 0.003);
          quad(sx, sz, ex, ez, 0, hgt, dark, dark);
        }
      }
    }
    const capc = new THREE.Color('#dcc39c'); // plain top, only seen if the pieces of the top picture could not be restored
    pos.push(-h, hgt, h, h, hgt, h, h, hgt, -h, -h, hgt, h, h, hgt, -h, -h, hgt, -h);
    for (let i = 0; i < 6; i++) col.push(capc.r, capc.g, capc.b);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  function pieceRecord(p) {
    const base = {
      color: p.color,
      face: !!p.hasFace,
      fd: p.faceSpec && !p.hasFace ? 1 : undefined,
      ts: p.texSeed || 1
    };
    if (p.cut) return Object.assign(base, {
      cells: p.cut.srcCells,
      w: p.cut.srcW,
      h: p.cut.srcH,
      axis: p.cut.axis,
      ck: p.cut.k,
      idx: p.cut.idx
    });
    return Object.assign(base, {
      cells: p.cells,
      w: p.w,
      h: p.h
    });
  }
  function freezeTowerPiece(p) {
    const m = p.m;
    if (!m) return;
    m.shadow.visible = false;
    m.body.position.set(0, 0, 0);
    m.body.rotation.set(0, 0, 0);
    m.body.scale.set(1, 1, 1);
    for (const a of m.arms) a.visible = false;
    for (const l of m.legs) l.visible = false;
    if (m.face) {
      p.mood = p.isPart ? 'bitter' : 'proud';
      p.tmpUntil = 0;
      m.face.material = faceMat(p.mood, false);
      m.face.position.copy(m.face.userData.base);
      if (m.face.userData.decal) contortDecal(m.face, p, 0);
      for (const pu of m.pupils) pu.g.visible = false;
    }
  }
  function finishedLayer() {
    // the picture on the board, as it will go on the tower
    const n = G.N,
      placed = G.pieces.filter(p => p.pos);
    return {
      placed,
      d: {
        n,
        h: layerHeight(n),
        edges: edgesOf(placed, n),
        y: TOWER.height
      },
      recs: placed.map(p => Object.assign(pieceRecord(p), {
        px: p.pos.x,
        py: p.pos.y
      }))
    };
  }
  function towerRecord(picture) {
    const layers = TOWER.layers.concat(picture.d);
    return {
      v: 2,
      layers: layers.map(d => ({
        n: d.n,
        h: +d.h.toFixed(4),
        e: [d.edges.N, d.edges.S, d.edges.W, d.edges.E]
      })),
      top: picture.recs
    };
  }
  function loadTower(data) {
    if (!data || data.v !== 2 || !Array.isArray(data.layers)) return;
    let y = PLINTH;
    data.layers.forEach((L, i) => {
      const e = Array.isArray(L.e) ? L.e : [];
      const d = {
        n: L.n,
        h: L.h,
        edges: {
          N: e[0] || [],
          S: e[1] || [],
          W: e[2] || [],
          E: e[3] || []
        },
        y
      };
      TOWER.layers.push(d);
      y += d.h;
      if (i < data.layers.length - 1 || !Array.isArray(data.top)) {
        d.mesh = bakedLayer(d);
        d.mesh.position.y = d.y;
        TOWER.root.add(d.mesh);
        return;
      }
      const grp = new THREE.Group();
      buildPlate(grp);
      grp.position.y = d.y;
      TOWER.root.add(grp);
      const cs = INSET / L.n,
        pieces = [];
      for (const r of data.top) {
        try {
          const q = binPieceFrom(r);
          if (!q) continue;
          q.state = 'towerDone';
          q.discarded = false;
          grp.add(q.m.root);
          q.m.root.position.set((-L.n / 2 + r.px + q.w / 2) * cs, PLATE - BOT * cs, (-L.n / 2 + r.py + q.h / 2) * cs);
          q.m.root.scale.setScalar(cs);
          freezeTowerPiece(q);
          pieces.push(q);
        } catch (e) {}
      }
      TOWER.top = {
        group: grp,
        pieces,
        recs: data.top,
        d
      };
    });
    TOWER.height = y;
  }

  // Only the last three rows of tiles show the old shapes through the glaze.
  function floorPartition(n, r) {
    // a square of n by n cells: a few pits, the rest in pieces of three to five
    const N = n * n,
      g = new Int16Array(N).fill(-2),
      nbs = c => {
        const x = c % n,
          y = c / n | 0,
          o = [];
        if (x > 0) o.push(c - 1);
        if (x < n - 1) o.push(c + 1);
        if (y > 0) o.push(c - n);
        if (y < n - 1) o.push(c + n);
        return o;
      };
    const pits = 1 + (r() * 3 | 0);
    for (let i = 0, t = 0; i < pits && t < 60; t++) {
      const c = r() * N | 0;
      if (g[c] === -2 && nbs(c).every(d => g[d] !== -1)) {
        g[c] = -1;
        i++;
      }
    }
    const order = [];
    for (let c = 0; c < N; c++) order.push(c);
    for (let i = N - 1; i > 0; i--) {
      const j = r() * (i + 1) | 0;
      [order[i], order[j]] = [order[j], order[i]];
    }
    let id = 0;
    for (const c0 of order) {
      if (g[c0] !== -2) continue;
      const want = 3 + (r() * 3 | 0),
        piece = [c0];
      g[c0] = id;
      while (piece.length < want) {
        const fr = [];
        for (const c of piece) for (const d of nbs(c)) if (g[d] === -2) fr.push(d);
        if (!fr.length) break;
        const d = fr[r() * fr.length | 0];
        g[d] = id;
        piece.push(d);
      }
      if (piece.length === 1) {
        const nb = nbs(c0).filter(d => g[d] >= 0 && g[d] !== id);
        if (nb.length) {
          g[c0] = g[nb[r() * nb.length | 0]];
          continue;
        }
      }
      id++;
    }
    return g;
  }
  const FLOOR_LINES = canvasTex(1024, 1024, (c, W) => {
    const T = 8,
      S = W / T,
      sp = S / 256,
      r = rngFrom(4141);
    c.clearRect(0, 0, W, W);
    c.lineCap = 'round';
    for (let ty = 0; ty < T; ty++) for (let tx = 0; tx < T; tx++) {
      const n = r() < 0.6 ? 7 : 6,
        g = floorPartition(n, r),
        m = 6 * sp,
        cs = (S - 2 * m) / n,
        ox = tx * S + m,
        oy = ty * S + m,
        wear = 0.65 + r() * 0.35;
      const line = (x0, y0, x1, y1) => {
        c.strokeStyle = `rgba(44,112,92,${0.15 * wear})`;
        c.lineWidth = 2.6 * sp;
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x1, y1);
        c.stroke();
        c.strokeStyle = `rgba(255,255,255,${0.2 * wear})`;
        c.lineWidth = 1.2 * sp;
        c.beginPath();
        c.moveTo(x0 + 1.3 * sp, y0 + 1.3 * sp);
        c.lineTo(x1 + 1.3 * sp, y1 + 1.3 * sp);
        c.stroke();
      };
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const v = g[y * n + x];
        if (v < 0) continue;
        if (x + 1 < n && g[y * n + x + 1] >= 0 && g[y * n + x + 1] !== v) line(ox + (x + 1) * cs, oy + y * cs + 3 * sp, ox + (x + 1) * cs, oy + (y + 1) * cs - 3 * sp);
        if (y + 1 < n && g[(y + 1) * n + x] >= 0 && g[(y + 1) * n + x] !== v) line(ox + x * cs + 3 * sp, oy + (y + 1) * cs, ox + (x + 1) * cs - 3 * sp, oy + (y + 1) * cs);
      }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (g[y * n + x] === -1) {
        const cx = ox + (x + 0.5) * cs,
          cy = oy + (y + 0.5) * cs,
          rad = cs * 0.28;
        const pg = c.createRadialGradient(cx - rad * 0.2, cy - rad * 0.25, rad * 0.1, cx, cy, rad);
        pg.addColorStop(0, `rgba(30,74,62,${0.34 * wear})`);
        pg.addColorStop(0.75, `rgba(46,104,88,${0.24 * wear})`);
        pg.addColorStop(1, 'rgba(46,104,88,0)');
        c.fillStyle = pg;
        c.beginPath();
        c.arc(cx, cy, rad, 0, TAU);
        c.fill();
        c.strokeStyle = `rgba(255,255,255,${0.3 * wear})`;
        c.lineWidth = 1.4 * sp;
        c.beginPath();
        c.arc(cx, cy, rad * 0.78, 0.15, Math.PI * 0.85);
        c.stroke();
      }
    }
  }, {
    repeat: true,
    aniso: 8
  });
  FLOOR_LINES.premultiplyAlpha = true; // blended premultiplied, so the faint lines do not pick up dark fringes where they fade out
  floorMat.onBeforeCompile = sh => {
    // the floor's own texture repeats every 8 units, this layer every 16: half the scale, same grid
    sh.uniforms.lineMap = {
      value: FLOOR_LINES
    };
    sh.fragmentShader = 'uniform sampler2D lineMap;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n\t{ vec4 ln = texture2D( lineMap, vUv * 0.5 ); ln *= 2.15 * smoothstep( 90.0, 95.0, vUv.x * 8.0 - 440.0 ); diffuseColor.rgb = diffuseColor.rgb * ( 1.0 - ln.a ) + ln.rgb; }');
  };
  floorMat.needsUpdate = true;

  /* ---------- 15b. the cut, up close: the blades and the block move together; torn edges that look torn ---------- */
  const _pinV = V3(),
    _pinS = V3(),
    _sciQ = new THREE.Quaternion();
  function seamLocal(F, u, y) {
    const p = F.p,
      at = F.seam.axis === 'v' ? F.seam.k - p.w / 2 : F.seam.k - p.h / 2;
    return F.seam.axis === 'v' ? V3(at, y, u) : V3(u, y, at);
  }
  // how the scissors sit for this cut. The blades stand exactly in the plane of the cut, one going up over the block and one down
  // under it, the face where they slide past each other lying on the cut line itself. The pivot sits level with the middle of the block.
  function sciGeom(F, p) {
    var _window$__sciPhi;
    if (F.sg) return F.sg;
    const S0 = F.split,
      fp = S0 && S0.parts ? S0.parts[S0.faceIdx] : null,
      sgF = fp && !fp.side ? -1 : 1; // the half that keeps the face
    // run toward the camera, the blades lean over, away from the face, or they would be seen edge-on
    const v = F.seam.axis === 'v',
      s = v ? V3(0, 0, 1) : V3(F.dir < 0 ? -1 : 1, 0, 0),
      lat = v ? V3(-sgF, 0, 0) : V3(0, 0, 1),
      phi = v ? (_window$__sciPhi = window.__sciPhi) !== null && _window$__sciPhi !== void 0 ? _window$__sciPhi : 0.66 : 0;
    const o = V3(0, Math.cos(phi), 0).addScaledVector(lat, Math.sin(phi)); // the way the blades open
    const y = o.clone().cross(s),
      q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, y, o));
    const yPiv = (0.02 + TOP) / 2,
      rise = TOP - yPiv,
      L = 0.98 * 1.45 * G.cut.sc / p.sc;
    // sig: the side of the cut the upper blade lies on. Leaned over, it lies on the side it leans to, its flat face on the cut line
    // (mirrored if need be: the blades swap sides).
    const nat = (v ? y.x : y.z) > 0 ? 1 : -1,
      sig = phi > 0.01 ? v ? lat.x : lat.z : nat,
      mir = sig * nat;
    return F.sg = {
      q,
      s,
      o,
      y,
      sig,
      mir,
      phi,
      yPiv,
      rise,
      L,
      scale: 1.45 * G.cut.sc,
      lat,
      latShift: -rise * Math.tan(phi),
      openMax: 0.95,
      reach: open => Math.min(L, rise / (Math.tan(Math.max(0.01, open) / 2) * Math.cos(phi))),
      // how far out from the pivot the blades meet the block
      openFor: d => d >= L ? 0.03 : 2 * Math.atan(rise / (Math.max(0.02, d) * Math.cos(phi)))
    }; // how far closed they must be to meet it that far out
  }
  // The scissors are placed in the block's own frame, after the block has moved this frame: when it shakes, rocks or is squeezed
  // down, the blades go with it and stay in the cut. Their own judder is only ever along the cut and up and down, never across it.
  function sciPose(F, p, piv, open, jit, sc) {
    const S = sciGeom(F, p),
      j = jit ? 0.01 * jit : 0,
      op = clamp(open, 0.02, 1);
    F.sciArgs = {
      piv,
      ja: j ? (Math.random() - 0.5) * j : 0,
      jb: j ? (Math.random() - 0.5) * j * 0.8 : 0
    };
    const k = S.scale * clamp(F.t / 0.25, 0.01, 1);
    SCI.scale.set(k, k * S.mir, k);
    setScissors(op);
    const Sp = F.split;
    if (Sp && !Sp.done) {
      // where the scissors are, for the flesh to make room (in the block's own units: the scissors are 1.45 times their model)
      const k = 1.45,
        al = op / 2,
        rusty = F.kind === 'rusty',
        tube = rusty ? 0.052 : 0.04;
      const dR = (-0.46 * Math.cos(al) + 0.225 * Math.sin(al)) * k,
        hR = (0.46 * Math.sin(al) + 0.225 * Math.cos(al)) * k,
        reach = S.reach(op);
      const ln = F.seam.axis === 'v' ? S.lat.x : S.lat.z; // which way along the cut's normal the blades lean
      Sp.sci = {
        w: 1,
        u: piv,
        dir: F.dir,
        n0: S.latShift * ln,
        y0: S.yPiv,
        sp: Math.sin(S.phi) * ln,
        cp: Math.cos(S.phi),
        sig: S.sig,
        tu: Math.tan(al + 0.012),
        reach,
        tU: (rusty ? 0.036 : 0.028) * k + 0.0015,
        tB: tube * k,
        rs: (rusty ? 0.045 : 0.04) * k,
        dR,
        hR,
        hw: 0.03 * k * Math.hypot(1, hR / dR),
        Rr: (0.17 + tube) * k,
        d0: Math.min(dR - (0.17 + tube) * k, -0.14) - 0.04,
        d1: reach + 0.12
      };
    }
    sciPlace();
  }
  function sciPlace() {
    const c = G.cut,
      F = c && c.fx;
    if (!F || F.style !== 'scissors' || F.parts || !F.sciArgs || !SCI || !F.p || !F.p.m) return;
    const p = F.p,
      A = F.sciArgs,
      S = sciGeom(F, p),
      body = p.m.body;
    const loc = seamLocal(F, A.piv, S.yPiv).addScaledVector(S.lat, S.latShift).addScaledVector(S.s, A.ja).addScaledVector(S.o, A.jb);
    body.updateWorldMatrix(true, false);
    SCI.position.copy(body.localToWorld(loc));
    SCI.quaternion.copy(body.getWorldQuaternion(_sciQ)).multiply(S.q);
  }

  // the edge of a cut face: paint and skin torn ragged, the layers under them torn a little shorter, fibres pulled out of the meat
  const RIM_MAT = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    metalness: 0,
    side: THREE.DoubleSide
  });
  const FIBRE_MAT = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.2,
    metalness: 0,
    side: THREE.DoubleSide,
    envMap: ENV,
    envMapIntensity: 0.4
  });
  ENV_USERS.push(FIBRE_MAT);
  function tornRim(q, pt, src, axis, k, loops, style) {
    var _src$color;
    if (!q || !q.m || !loops || !loops.length) return;
    const v = axis === 'v',
      at = v ? k - src.w / 2 : k - src.h / 2,
      dx = src.w / 2 - pt.x0 - pt.w / 2,
      dz = src.h / 2 - pt.y0 - pt.h / 2,
      nrm = pt.side ? -1 : 1;
    const P = (u, y, d) => v ? [at + nrm * d + dx, y, u + dz] : [u + dx, y, at + nrm * d + dz]; // (along the cut, up, out of the cut face) → this piece's own coordinates
    const r = rngFrom(hash32(Math.round((q.seed || 1) * 1000) + k * 131 + (pt.side ? 17 : 5) + (style === 'tear' ? 3 : style === 'tearBin' ? 9 : style === 'rusty' ? 13 : 0)));
    const M = meatColors((_src$color = src.color) !== null && _src$color !== void 0 ? _src$color : q.color),
      old = style === 'old',
      bin = style === 'tearBin',
      chewed = style === 'rusty',
      torn = style === 'tear' || bin;
    const cShell = M.shell.clone(),
      cPaint = M.base.clone().lerp(new THREE.Color('#fff4e6'), 0.45),
      cSkin = M.dermis.clone(),
      cFat = M.fat.clone(),
      cMeat = M.meat.clone(),
      cDark = M.meatDark.clone(),
      cFasc = M.fascia.clone();
    if (old) for (const c of [cShell, cPaint, cSkin, cFat, cMeat, cFasc]) c.lerp(new THREE.Color('#4a3a26'), 0.35).multiplyScalar(0.8); // long dried out
    if (chewed) for (const c of [cSkin, cFat, cMeat]) c.lerp(cDark, 0.22); // crushed, bruised
    const pos = [],
      col = [],
      anc = [],
      fp = [],
      fc = [],
      fa = [],
      tmp = new THREE.Color();
    const put = (P3, C3, A3, p, c, a) => {
      P3.push(p[0], p[1], p[2]);
      C3.push(c.r, c.g, c.b);
      A3.push(a[0], a[1], a[2]);
    };
    const step = bin ? 0.024 : torn ? 0.026 : chewed ? 0.028 : old ? 0.05 : 0.03;
    for (const loop of loops) {
      if (!loop || loop.length < 3) continue;
      let area = 0;
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i],
          b = loop[(i + 1) % loop.length];
        area += a[0] * b[1] - b[0] * a[1];
      }
      const pts = [];
      for (let i = 0; i < loop.length; i++) {
        // walked at an even step, with which way is out (in the plane of the face) at each point
        const a = loop[i],
          b = loop[(i + 1) % loop.length],
          du = b[0] - a[0],
          dy = b[1] - a[1],
          len = Math.hypot(du, dy);
        if (len < 1e-6) continue;
        const tu = du / len,
          ty = dy / len,
          nu = area > 0 ? ty : -ty,
          ny = area > 0 ? -tu : tu;
        for (let s = 0; s < len; s += step) pts.push({
          u: a[0] + tu * s,
          y: a[1] + ty * s,
          nu,
          ny
        });
      }
      for (let i = 0; i < pts.length; i++) {
        const A = pts[i],
          B = pts[(i + 1) % pts.length];
        if (Math.hypot(B.u - A.u, B.y - A.y) > step * 1.8) continue;
        const top = A.ny > 0.6,
          bottom = A.ny < -0.6;
        if (bottom && r() < 0.7) continue; // underneath it hardly shows
        if (old && !top && r() < 0.6) continue;
        const big = bin ? top ? 1.3 : 0.95 : torn ? top ? 1 : 0.75 : chewed ? top ? 0.85 : 0.6 : old ? 0.55 : 0.42,
          flap = (torn || chewed) && r() < (bin ? 0.26 : chewed ? 0.12 : 0.16);
        const len = (0.012 + r() * 0.042) * big + (flap ? 0.03 + r() * (bin ? 0.08 : 0.05) : 0),
          curl = (r() - 0.35) * (torn ? 2 : chewed ? 1.5 : 1.2);
        const out = len * (0.5 + 0.5 * r()),
          lift = len * curl * 0.7,
          mu = (A.u + B.u) / 2,
          my = (A.y + B.y) / 2;
        // paint and skin torn ragged: a jagged piece sticking out past the cut face, curled up off it or bent back over it
        const tA = P(A.u + (r() - 0.5) * step * 0.4 + A.nu * lift * 0.8, A.y + A.ny * lift * 0.8, out * (0.45 + 0.55 * r()));
        const tB = P(B.u + (r() - 0.5) * step * 0.4 + A.nu * lift, B.y + A.ny * lift, out),
          cTip = tmp.copy(cPaint).lerp(cSkin, r() * 0.6).clone();
        const bA = P(A.u, A.y, -0.004),
          bB = P(B.u, B.y, -0.004);
        put(pos, col, anc, bA, cShell, bA);
        put(pos, col, anc, bB, cShell, bB);
        put(pos, col, anc, tB, cTip, bB);
        put(pos, col, anc, bA, cShell, bA);
        put(pos, col, anc, tB, cTip, bB);
        put(pos, col, anc, tA, cTip, bA);
        if (r() < (torn ? 0.85 : chewed ? 0.75 : 0.5)) {
          // under it the skin and the fat, torn a little shorter
          const c2 = r() < 0.5 ? cSkin : cFat,
            l2 = len * (0.45 + r() * 0.4),
            inn = 0.012;
          const u1 = P(A.u - A.nu * inn, A.y - A.ny * inn, -0.002),
            u2 = P(B.u - B.nu * inn, B.y - B.ny * inn, -0.002),
            um = P(mu - A.nu * inn, my - A.ny * inn, -0.002);
          put(pos, col, anc, u1, c2, u1);
          put(pos, col, anc, u2, c2, u2);
          put(pos, col, anc, P(mu - A.nu * inn + (r() - 0.5) * step * 0.6, my - A.ny * inn, l2), tmp.copy(c2).lerp(cMeat, 0.35), um);
        }
      }
      // fibres pulled out of the meat: thin, wet, hanging; most of them near the edges, where it gave way last
      let umin = 1e9,
        umax = -1e9,
        ymin = 1e9,
        ymax = -1e9;
      for (const p of loop) {
        umin = Math.min(umin, p[0]);
        umax = Math.max(umax, p[0]);
        ymin = Math.min(ymin, p[1]);
        ymax = Math.max(ymax, p[1]);
      }
      const nF = Math.round((bin ? 44 : torn ? 30 : chewed ? 14 : old ? 3 : 8) * Math.max(0.6, umax - umin));
      for (let f = 0; f < nF; f++) {
        const edge = r() < 0.65,
          u0 = edge ? r() < 0.5 ? umin + 0.015 + r() * 0.06 : umax - 0.015 - r() * 0.06 : lerp(umin + 0.05, umax - 0.05, r());
        const y0 = edge ? lerp(ymin + 0.04, ymax - 0.03, r()) : r() < 0.45 ? ymax - 0.015 - r() * 0.05 : lerp(ymin + 0.05, ymax - 0.05, r());
        const L = (bin ? 0.04 + r() * 0.12 : torn ? 0.035 + r() * 0.09 : chewed ? 0.025 + r() * 0.05 : 0.018 + r() * 0.035) * (old ? 0.6 : 1),
          rad = torn ? 0.0045 + r() * 0.005 : 0.003 + r() * 0.003;
        const droop = 0.3 + r() * 0.8,
          sway = (r() - 0.5) * 0.7,
          kind = r();
        const c0 = kind < 0.45 ? cFasc : kind < 0.75 ? cMeat : kind < 0.9 ? cFat : cDark,
          c1 = c0.clone().lerp(cDark, 0.3);
        const SEG = 3,
          ring = [];
        for (let j = 0; j <= SEG; j++) {
          const t = j / SEG;
          ring.push({
            c: P(u0 + sway * L * t, y0 - droop * L * t * t * 0.9, L * t + 0.002),
            rr: rad * (1 - t * 0.85),
            col: t < 0.5 ? c0 : c1
          });
        }
        const root = ring[0].c;
        const off = (c, rr, a) => v ? [c[0], c[1] + Math.sin(a) * rr, c[2] + Math.cos(a) * rr] : [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr, c[2]];
        for (let j = 0; j < SEG; j++) for (let s3 = 0; s3 < 3; s3++) {
          const A = ring[j],
            B = ring[j + 1],
            a0 = s3 / 3 * TAU,
            a1 = (s3 + 1) / 3 * TAU;
          const p00 = off(A.c, A.rr, a0),
            p01 = off(A.c, A.rr, a1),
            p10 = off(B.c, B.rr, a0),
            p11 = off(B.c, B.rr, a1);
          put(fp, fc, fa, p00, A.col, root);
          put(fp, fc, fa, p10, B.col, root);
          put(fp, fc, fa, p01, A.col, root);
          put(fp, fc, fa, p01, A.col, root);
          put(fp, fc, fa, p10, B.col, root);
          put(fp, fc, fa, p11, B.col, root);
        }
      }
    }
    const mk = (P3, C3, A3, mat) => {
      if (!P3.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C3, 3));
      g.setAttribute('anchor', new THREE.Float32BufferAttribute(A3, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 1;
      m.frustumCulled = false;
      m.layers.set(MODERN_FX);
      q.m.body.add(m);
      (q.m.rim || (q.m.rim = [])).push(g);
    };
    mk(pos, col, anc, RIM_MAT);
    mk(fp, fc, fa, FIBRE_MAT);
  }

  // the strands still holding the two halves together while it tears: wet tissue that sags, goes thin in the middle as it is pulled,
  // and when it gives, breaks in the middle and each end springs back to its own side
  const STRAND_SEG = 10,
    STRAND_RAD = 6;
  const STRAND_IDX = (() => {
    const idx = [];
    for (let j = 0; j < STRAND_SEG; j++) for (let k = 0; k < STRAND_RAD; k++) {
      const a = j * STRAND_RAD + k,
        b = j * STRAND_RAD + (k + 1) % STRAND_RAD,
        c = a + STRAND_RAD,
        d = b + STRAND_RAD;
      idx.push(a, c, b, b, c, d);
    }
    return idx;
  })();
  const _sa = V3(),
    _sb = V3(),
    _sm = V3(),
    _st = V3(),
    _sn = V3(),
    _sbn = V3(),
    _sp = V3();

  /* ---------- 15c. the cut, for real ----------
     The block is split the moment the cut starts: both halves sit in the body exactly where the whole block was, their cut
     faces flat against each other inside it. Only behind the front of the cut do they come apart, so what opens is the
     actual inside of the block, and the raw edges, the torn skin and the strands of tissue appear only where it has opened.
     Outside on the board the scissors are sharp and go through in a few clean strokes; a tear goes in hard pulls.
     Down in the bin the scissors are rusted and blunt: they crush and chew before they cut. A tear there stalls, gives a
     little, closes up again, creeps, and stalls again. */
  const CUTK = {
    clean: {
      gap: 0.018,
      wedge: 0.026,
      taper: 0.1,
      rag: 0,
      Lw: 0.5,
      lamPeel: 0.5,
      lamFace: 0.24,
      faceShare: 0.45,
      lipW: 0.26,
      lipRamp: 0.05,
      rim: null,
      rimRamp: 0.1,
      strands: 0,
      stretch: 1
    },
    rusty: {
      gap: 0.032,
      wedge: 0.03,
      taper: 0.3,
      rag: 0.55,
      Lw: 0.5,
      lamPeel: 0.5,
      lamFace: 0.26,
      faceShare: 0.45,
      lipW: 1.15,
      lipRamp: 0.08,
      rim: 'rusty',
      rimRamp: 0.16,
      strands: 2.6,
      stretch: 1.6
    },
    tear: {
      gap: 0.2,
      wedge: 0,
      taper: 0.55,
      rag: 0.25,
      Lw: 0.65,
      lamPeel: 0.62,
      lamFace: 0.3,
      faceShare: 0.35,
      lipW: 1,
      lipRamp: 0.14,
      rim: 'tear',
      rimRamp: 0.3,
      strands: 5,
      stretch: 1
    },
    tearBin: {
      gap: 0.22,
      wedge: 0,
      taper: 0.45,
      rag: 0.7,
      Lw: 0.55,
      lamPeel: 0.6,
      lamFace: 0.3,
      faceShare: 0.42,
      lipW: 1.25,
      lipRamp: 0.16,
      rim: 'tearBin',
      rimRamp: 0.3,
      strands: 7.5,
      stretch: 1.7
    }
  };
  const uAt = (F, w) => F.ua + F.dir * w; // a distance along the cut, from where it starts, as a position on the seam
  const _cv = V3(),
    _cw = V3();

  // which half of the split holds this stretch of the seam, on one side of it
  function halfAt(S, side, u) {
    const j = Math.floor(u + (S.v ? S.srcH : S.srcW) / 2),
      k = S.k;
    return S.halves.find(h => h.pt.side === side && h.pt.cells.some(([x, y]) => S.v ? y + h.pt.y0 === j && x + h.pt.x0 === (side ? k : k - 1) : x + h.pt.x0 === j && y + h.pt.y0 === (side ? k : k - 1)));
  }
  // The block's surface sliced into small pieces along and across the line of the cut. Every slicing plane goes through the whole
  // block, so the two triangles either side of an edge are cut at the same points and nothing can crack open. The top of a block
  // is otherwise a few long triangles, with nothing along the cut line to bend: now the opening, the room the blades need and the
  // dent of a blunt blade take shape on the top itself.
  function refineNearSeam(geo, axis, at, u0, u1) {
    const v = axis === 'v',
      NI = v ? 0 : 2,
      UI = v ? 2 : 0,
      E = 1e-6;
    const P = geo.attributes.position.array,
      NN = geo.attributes.normal.array,
      UV = geo.attributes.uv.array;
    const planes = [];
    for (const c of [0.018, 0.04, 0.066, 0.1, 0.145, 0.2, 0.27, 0.36]) planes.push([NI, at - c], [NI, at + c]);
    for (let u = u0 - 0.12; u <= u1 + 0.12 + 1e-9; u += 0.06) planes.push([UI, u]);
    const vert = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], NN[i * 3], NN[i * 3 + 1], NN[i * 3 + 2], UV[i * 2], UV[i * 2 + 1]];
    const lerpV = (a, b, t) => {
      const o = new Array(8);
      for (let j = 0; j < 8; j++) o[j] = a[j] + (b[j] - a[j]) * t;
      return o;
    };
    const groups = geo.groups.length ? geo.groups : [{
      start: 0,
      count: P.length / 3,
      materialIndex: 0
    }];
    const pos = [],
      nor = [],
      uv = [],
      out = new THREE.BufferGeometry();
    for (const g of groups) {
      const start = pos.length / 3;
      for (let i = g.start; i < g.start + g.count; i += 3) {
        let polys = [[vert(i), vert(i + 1), vert(i + 2)]];
        if (!(polys[0].every(q => q[1] < 0.1) && polys[0][0][4] < -0.9)) for (const [ci, c] of planes) {
          // the underside is never seen: left whole
          const next = [];
          for (const poly of polys) {
            let lo = Infinity,
              hi = -Infinity;
            for (const q of poly) {
              if (q[ci] < lo) lo = q[ci];
              if (q[ci] > hi) hi = q[ci];
            }
            if (lo >= c - E || hi <= c + E) {
              next.push(poly);
              continue;
            }
            const A = [],
              B = [];
            for (let j = 0; j < poly.length; j++) {
              const a = poly[j],
                b = poly[(j + 1) % poly.length],
                da = a[ci] - c,
                db = b[ci] - c;
              if (da <= E) A.push(a);
              if (da >= -E) B.push(a);
              if (da < -E && db > E || da > E && db < -E) {
                const m = lerpV(a, b, da / (da - db));
                A.push(m);
                B.push(m);
              }
            }
            if (A.length >= 3) next.push(A);
            if (B.length >= 3) next.push(B);
          }
          polys = next;
        }
        for (const poly of polys) for (let j = 1; j < poly.length - 1; j++) for (const q of [poly[0], poly[j], poly[j + 1]]) {
          pos.push(q[0], q[1], q[2]);
          nor.push(q[3], q[4], q[5]);
          uv.push(q[6], q[7]);
        }
      }
      if (pos.length / 3 > start) out.addGroup(start, pos.length / 3 - start, g.materialIndex);
    }
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return out;
  }
  // Each face is a triangle soup. Coincident corners in the same material have
  // the same displacement, even when their normals or UVs differ. Leave the
  // original vertex order intact for the face decals, lip and collision code.
  function cutVertexPlan(g) {
    const p = g.attributes.position.array,
      count = p.length / 3;
    const bits = new Uint32Array(p.buffer, p.byteOffset, p.length);
    let size = 1;
    while (size < count * 2) size *= 2;
    const slots = new Uint32Array(size),
      copy = new Uint32Array(count * 2);
    let end = 0;
    for (const group of g.groups) {
      const first = group.start,
        last = first + group.count;
      for (let j = first; j < last; j++) {
        const i = j * 3;
        let h = Math.imul(bits[i], 73856093) ^ Math.imul(bits[i + 1], 19349663) ^ Math.imul(bits[i + 2], 83492791);
        h = (h ^ h >>> 16) & size - 1;
        while (true) {
          const a = slots[h] - 1;
          if (a < first) {
            slots[h] = j + 1;
            break;
          }
          const k = a * 3;
          if (p[k] === p[i] && p[k + 1] === p[i + 1] && p[k + 2] === p[i + 2]) {
            copy[end++] = i;
            copy[end++] = k;
            break;
          }
          h = h + 1 & size - 1;
        }
      }
    }
    return copy.slice(0, end);
  }

  // Reuse the exact same mesh functions in a worker. Only immutable inputs
  // cross the boundary. No scene, save state or decision about the cut lives
  // in the worker. A fast gesture can always use the synchronous path.
  function runBinSlice({
    data
  }) {
    const {
      id,
      src,
      geo,
      axis,
      k,
      parts,
      u0,
      u1,
      texture
    } = data;
    const fine = refineNearSeam(geo, axis, k - (axis === 'v' ? src.w : src.h) / 2, u0, u1);
    const slices = sliceBlock(src, fine, axis, k, parts, 1, texture);
    const transfer = [];
    for (const s of slices) {
      const g = s.geo,
        {
          position,
          normal,
          uv
        } = g.attributes;
      const copy = cutVertexPlan(g);
      s.geo = {
        p: position.array,
        n: normal.array,
        uv: uv.array,
        groups: g.groups,
        box: g.boundingBox,
        sphere: g.boundingSphere,
        userData: g.userData,
        copy
      };
      for (const a of [position.array, normal.array, uv.array, copy]) transfer.push(a.buffer);
    }
    postMessage({
      id,
      axis,
      k,
      slices
    }, transfer);
  }
  const cutKernels = [refineNearSeam, sliceBlock, meatHeight, capGrid, rawEdgeByFace, cutVertexPlan, runBinSlice];
  let sliceSerial = 0,
    workerUnavailable = false;
  function dropBinPrep(c) {
    if (!c || !c.prep) return;
    var worker = c.prep.worker;
    c.prep = null;
    if (!worker) return;
    try {
      if (typeof worker.offTerminate === 'function') worker.offTerminate();
    } catch (e) {}
    try {
      worker.terminate();
    } catch (e2) {}
  }
  function beginBinPrep(c, p) {
    dropBinPrep(c);
    if (!G.rescue || !p.m || typeof Worker !== 'function' || workerUnavailable) return;
    queueMeat([p.color], true);
    var id = ++sliceSerial;
    var available = cutOptions(p.cells, p.w, p.h);
    var preferred = c.guideSeam && c.guideSeam.p === p ? c.guideSeam.seam : G.rescue.P && G.rescue.P.bodies && p.body != null && G.rescue.P.bodies[p.body] && G.rescue.P.bodies[p.body].plan ? G.rescue.P.bodies[p.body].plan.seam : null;
    var prioritize = function (seam) {
      if (!seam) return;
      var i = available.findIndex(function (q) {
        return q.axis === seam.axis && q.k === seam.k;
      });
      if (i > 0) available.unshift(available.splice(i, 1)[0]);
    };
    prioritize(preferred);
    var fail = function (permanent) {
      if (c.prep && c.prep.id === id) dropBinPrep(c);
      if (permanent) workerUnavailable = true;
    };
    try {
      var worker = new Worker('slice-worker.js');
      var job = c.prep = {
        worker: worker,
        id: id,
        geo: p.m.geo,
        done: new Map(),
        prioritize: prioritize
      };
      var gone = function () {
        if (c.prep === job) dropBinPrep(c);
      };
      if (typeof worker.onTerminate === 'function') {
        worker.onTerminate(function (reason) {
          if (reason !== '\u4e3b\u52a8') gone();
        });
      }
      var next = function () {
        if (c.prep !== job) return;
        if (G.cut !== c || c.p !== p || !p.m || p.m.geo !== job.geo || c.mode !== 'aim') {
          dropBinPrep(c);
          return;
        }
        if (!available.length) {
          dropBinPrep(c);
          return;
        }
        var T = meatCache.get(p.color);
        if (!T || G.paused || document.hidden) {
          setTimeout(next, 50);
          return;
        }
        var step = available.shift(),
          axis = step.axis,
          k = step.k,
          parts = step.parts,
          runs = seamRuns(p, {
            axis: axis,
            k: k
          });
        if (!runs.length) {
          next();
          return;
        }
        var attrs = job.geo.attributes;
        var geo = {
          groups: job.geo.groups,
          attributes: {
            position: {
              array: attrs.position.array
            },
            normal: {
              array: attrs.normal.array
            },
            uv: {
              array: attrs.uv.array
            }
          }
        };
        var src = {
          w: p.w,
          h: p.h,
          face: p.face,
          color: p.color
        };
        var H = T.H,
          hw = T.hw,
          hh = T.hh,
          vessels = T.vessels;
        try {
          worker.postMessage({
            id: id,
            src: src,
            geo: geo,
            axis: axis,
            k: k,
            parts: parts,
            u0: runs[0].u0,
            u1: runs[runs.length - 1].u1,
            texture: {
              H: H,
              hw: hw,
              hh: hh,
              vessels: vessels
            }
          });
        } catch (_) {
          fail(true);
        }
      };
      worker.onerror = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        fail(true);
      };
      worker.onmessageerror = function () {
        fail(true);
      };
      worker.onmessage = function (ev) {
        var data = ev.data;
        if (c.prep !== job || data.id !== id) return;
        job.done.set(data.axis + data.k, data.slices);
        next();
      };
      next();
    } catch (err) {
      fail(err && (err.name === 'QuotaExceededError' || err.name === 'SecurityError') ? false : true);
    }
  }
  function takeBinSlice(p, seam) {
    const c = G.cut,
      prep = c === null || c === void 0 ? void 0 : c.prep;
    if (!prep) return;
    const result = c.p === p && prep.geo === p.m.geo && prep.done.get(seam.axis + seam.k);
    dropBinPrep(c);
    if (!result) return;
    for (const s of result) {
      const o = s.geo,
        g = s.geo = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(o.p, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(o.n, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(o.uv, 2));
      g.groups = o.groups;
      g.userData = o.userData;
      g.boundingBox = new THREE.Box3().copy(o.box);
      g.boundingSphere = new THREE.Sphere().copy(o.sphere);
      s.copy = o.copy;
      for (let j = 0; j < s.drips.length; j++) s.drips[j] = V3().copy(s.drips[j]);
      for (const q of s.spurts) {
        q.p = V3().copy(q.p);
        q.n = V3().copy(q.n);
      }
    }
    return result;
  }
  function splitStart(F) {
    const p = F.p,
      seam = F.seam,
      v = seam.axis === 'v',
      K = F.K;
    const parts = partsFor(p.cells, seam.axis, seam.k);
    let sl = G.rescue && takeBinSlice(p, seam);
    if (!sl) {
      const fine = refineNearSeam(p.m.geo, seam.axis, v ? seam.k - p.w / 2 : seam.k - p.h / 2, F.u0, F.u1);
      sl = sliceBlock(p, fine, seam.axis, seam.k, parts);
      fine.dispose();
    }
    const faceIdx = Math.max(0, parts.findIndex(pt => pt.cells.some(([x, y]) => x + pt.x0 === p.face.cellX && y + pt.y0 === p.face.cellZ)));
    const at = v ? seam.k - p.w / 2 : seam.k - p.h / 2;
    const mats = [p.m.capMat, p.m.sideMat, fleshMat(p.color), lipMat(p.color)];
    const r = rngFrom(hash32(Math.round(p.seed * 997) + seam.k * 31));
    const S = {
      parts,
      sl,
      faceIdx,
      at,
      v,
      k: seam.k,
      srcW: p.w,
      srcH: p.h,
      dir: F.dir,
      K,
      halves: [],
      strands: [],
      amp: 1,
      relax: -1,
      st: {
        front: F.ua,
        gap: 0,
        wedge: 0,
        wedgeU: F.ua,
        dimple: 0,
        pinch: 0,
        pinchU: F.ua,
        rigid: 0,
        tilt: 0
      },
      jag: [],
      jag0: Math.min(F.u0, F.u1) - 0.5
    };
    for (let i = 0; i < Math.ceil((F.u1 - F.u0 + 1) / 0.06) + 2; i++) S.jag.push(r() * 2 - 1); // how unevenly it tears, along the cut
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < S.jag.length - 1; i++) S.jag[i] = (S.jag[i - 1] + S.jag[i] * 2 + S.jag[i + 1]) / 4;
    parts.forEach((pt, i) => {
      const g = sl[i].geo,
        ox = pt.x0 + pt.w / 2 - p.w / 2,
        oz = pt.y0 + pt.h / 2 - p.h / 2;
      const mesh = new THREE.Mesh(g, mats);
      mesh.position.set(ox, 0, oz);
      mesh.userData.piece = p;
      p.m.body.add(mesh);
      const P = g.attributes.position.array,
        nv = P.length / 3,
        rest = Float32Array.from(P);
      const N = new Float32Array(nv),
        U = new Float32Array(nv),
        Y = new Float32Array(nv),
        L = new Uint8Array(nv),
        act = [];
      const lip = g.groups.find(gr => gr.materialIndex === 3);
      const copy = G.rescue ? sl[i].copy || cutVertexPlan(g) : null;
      sl[i].copy = null;
      const duplicate = copy && new Uint8Array(nv);
      if (copy) for (let j = 0; j < copy.length; j += 2) duplicate[copy[j] / 3] = 1;
      for (let j = 0; j < nv; j++) {
        const x = P[j * 3] + ox,
          y = P[j * 3 + 1],
          z = P[j * 3 + 2] + oz;
        N[j] = (v ? x : z) - at;
        U[j] = v ? z : x;
        Y[j] = clamp((y - 0.02) / 0.32);
        L[j] = lip && j >= lip.start && j < lip.start + lip.count ? 1 : 0;
        if ((!duplicate || !duplicate[j]) && (Math.abs(N[j]) < 2.6 || L[j])) act.push(j);
      }
      const h = {
        i,
        pt,
        g,
        mesh,
        rest,
        ox,
        oz,
        sig: pt.side ? 1 : -1,
        face: i === faceIdx,
        N,
        U,
        Y,
        L,
        copy,
        act: Uint32Array.from(act),
        rims: []
      };
      if (K.rim) {
        // the torn edges, folded away until the cut reaches them
        const fake = {
          m: {
            body: mesh,
            rim: []
          },
          seed: p.seed + i * 1.7,
          color: p.color
        };
        tornRim(fake, pt, p, seam.axis, seam.k, sl[i].loops, K.rim);
        for (const rg of fake.m.rim) {
          const A = rg.attributes.anchor.array,
            rr = {
              g: rg,
              rest: Float32Array.from(rg.attributes.position.array),
              nv: A.length / 3,
              N: new Float32Array(A.length / 3),
              U: new Float32Array(A.length / 3),
              Y: new Float32Array(A.length / 3)
            };
          for (let j = 0; j < rr.nv; j++) {
            const x = A[j * 3] + ox,
              y = A[j * 3 + 1],
              z = A[j * 3 + 2] + oz;
            rr.N[j] = (v ? x : z) - at;
            rr.U[j] = v ? z : x;
            rr.Y[j] = clamp((y - 0.02) / 0.32);
          }
          h.rims.push(rr);
        }
        h.rimMeshes = mesh.children.slice();
      }
      S.halves.push(h);
    });
    p.m.slab.visible = false;
    F.split = S;
    // strands of tissue across the cut: each one is caught when the cut passes it and stretches until it snaps
    if (K.strands > 0) {
      const n = Math.max(2, Math.round((F.u1 - F.u0) * K.strands));
      for (let i = 0; i < n; i++) {
        const u = lerp(F.u0 + 0.06, F.u1 - 0.06, (i + r() * 0.85) / n);
        const neg = halfAt(S, 0, u),
          pos = halfAt(S, 1, u);
        if (!neg || !pos) continue;
        S.strands.push({
          u,
          y: lerp(0.07, 0.31, r() ** 0.8),
          neg,
          pos,
          max: (0.035 + r() * 0.17) * K.stretch,
          r: lerp(0.014, 0.042, r()),
          sag: lerp(0.3, 1, r()),
          neck: lerp(0.55, 0.92, r()),
          flat: lerp(0.5, 1, r()),
          tw: r() * TAU,
          kind: r() * 3 | 0,
          on: false,
          snap: -1
        });
      }
    }
    // Keep the links visible during the pause before the last pull.
    if (F.kind === 'tear') {
      for (const s of S.strands) {
        s.hold = true;
        s.max = 0.96;
      }
    } else if (G.rescue && S.strands.length) {
      for (let i = 0; i < S.strands.length; i += 3) {
        S.strands[i].hold = true;
        S.strands[i].max = 0.9;
      }
    }
    // the face goes onto the skin of the halves, where it is, and tears with them (see splitFace)
    splitFace(p, S);
    for (const L of p.m.legs) L.userData.base0 = L.position.clone();
    if (F.kind === 'rusty' || F.kind === 'tearBin') {
      binGoreStart(F, S);
      for (const g of S.gore || []) effectLayer(g.obj, MODERN_FX);
    } else {
      // The original face and slab are still here. Keep the moving arms and eyes
      // on their current parents so neither mode creates a second set of limbs.
      p.m.slab.layers.set(CLASSIC_FX);
      p.m.slab.visible = true;
      if (p.m.faceDecals) {
        p.m.face.layers.set(CLASSIC_FX);
        p.m.face.visible = true;
      }
      for (const h of S.halves) {
        var _h$decal;
        h.mesh.layers.set(MODERN_FX);
        (_h$decal = h.decal) === null || _h$decal === void 0 || _h$decal.layers.set(MODERN_FX);
      }
    }
  }
  function jagAt(S, u) {
    const x = (u - S.jag0) / 0.06,
      i = clamp(Math.floor(x), 0, S.jag.length - 2),
      f = clamp(x - i);
    return lerp(S.jag[i], S.jag[i + 1], f);
  }
  // how far a point of the block has moved: n is across the cut (from its plane), u along it, yt up its thickness (0..1)
  const _sd = {
    n: 0,
    y: 0
  };
  function splitShape(S, h, n, u, yt) {
    const K = S.K,
      st = S.st,
      d = Math.abs(n),
      e = S.dir > 0 ? st.front - u : u - st.front;
    let dn = 0,
      dy = 0;
    if (e > 0 && st.gap > 0) {
      let w = e < K.Lw ? Math.sqrt(e / K.Lw) : 1 + 0.35 * (e - K.Lw) / K.Lw;
      w = Math.min(w, 1.6);
      if (K.rag) w *= Math.max(0.25, 1 + K.rag * jagAt(S, u));
      dn += st.gap * w * (1 - K.taper + K.taper * yt) * (h.face ? K.faceShare : 1) * Math.exp(-d / (h.face ? K.lamFace : K.lamPeel));
    }
    if (st.wedge > 0 && e > -0.05) {
      const q = (u - st.wedgeU) / 0.17;
      dn += st.wedge * Math.exp(-q * q) * Math.exp(-d / 0.22);
    }
    if (st.dimple > 0 && e < 0.08) {
      const q = e / 0.26;
      dy -= st.dimple * Math.exp(-q * q) * Math.exp(-d / 0.15) * (0.25 + 0.75 * yt);
    }
    if (st.pinch > 0) {
      const q = (u - st.pinchU) / 0.14,
        k = Math.exp(-q * q);
      dy -= st.pinch * k * Math.exp(-d / 0.12) * (yt - 0.35 * (1 - yt));
      dn += st.pinch * 0.55 * k * Math.exp(-d / 0.22) * (1 - Math.abs(2 * yt - 1));
    }
    if (S.hands && d < 0.54 && yt > 0.38) {
      const palm = S.hands[h.sig > 0 ? 1 : 0],
        d2 = (u - palm.u) ** 2 + (d - Math.abs(palm.n)) ** 2;
      if (d2 < 0.15) dy -= palm.press * 0.065 * Math.exp(-d2 / 0.027) * yt;
    }
    _sd.n = dn * S.amp;
    _sd.y = dy * S.amp;
    if (S.sci) {
      const c = sciClear(S.sci, h.sig, n, u, yt);
      if (c > _sd.n) _sd.n = c;
    }
    return _sd;
  }
  // Where the scissors are inside the block the flesh makes room for them: the upper blade, from its edge up, pushes aside the half
  // on its side; where the pivot and the upper handle have gone into the cut, both halves give way around them. Nothing of the
  // scissors ever shows through the block. (n, u, yt: the point at rest; side: which half.)
  function sciClear(C, side, n, u, yt) {
    const d = C.dir * (u - C.u);
    if (d < C.d0 || d > C.d1) return 0;
    const a = n - C.n0;
    if (a > 0.32 || a < -0.32) return 0;
    const b = 0.02 + yt * 0.32 - C.y0,
      hg = a * C.sp + b * C.cp,
      dy = C.sig * (a * C.cp - b * C.sp),
      mine = side === C.sig;
    const band = Math.abs(C.sp) > 0.01 && !mine ? smooth((yt - 0.62) / 0.3) : 1;
    if (band <= 0) return 0; // leaned over: below the top it is out of sight
    const gate = (x, w) => x <= 0 ? 0 : x >= w ? 1 : smooth(x / w);
    let need = 0;
    // the upper blade, on its own side of the cut, from its edge up
    if (mine && d > -0.1) {
      const w = gate(hg - (d * C.tu - 0.03), 0.03) * gate(d + 0.1, 0.04) * gate(C.reach + 0.06 - d, 0.06);
      if (w > 0) need = Math.max(need, w * (C.tU + 0.008 - dy) / C.cp);
    }
    // the pivot, and the upper handle where it dips into the block: both sides
    let wb = 0;
    if (d > -C.rs - 0.03 && d < C.rs + 0.03 && Math.abs(hg) < C.rs + 0.03) wb = 1;
    if (d < 0.02) {
      const dr = d - C.dR;
      let low = 1e9;
      if (d >= C.dR && d <= 0) low = C.hR * d / C.dR - C.hw;
      if (Math.abs(dr) < C.Rr) low = Math.min(low, C.hR - Math.sqrt(C.Rr * C.Rr - dr * dr));
      if (low < 1e8) wb = Math.max(wb, gate(hg - low + 0.03, 0.03));
    }
    if (wb > 0) need = Math.max(need, wb * (C.tB + 0.008 - (mine ? dy : -dy)) / C.cp);
    return need > 0 ? need * band * C.w : 0;
  }
  function syncCutCorners(h, arr) {
    const pairs = h.copy;
    if (!pairs) return;
    for (let j = 0; j < pairs.length; j += 2) {
      const i = pairs[j],
        k = pairs[j + 1];
      arr[i] = arr[k];
      arr[i + 1] = arr[k + 1];
      arr[i + 2] = arr[k + 2];
    }
  }
  function splitUpdate(F, dt) {
    const S = F.split;
    if (!S || S.done) return;
    const K = S.K,
      st = S.st,
      v = S.v,
      p = F.p;
    if (F.style === 'tear') tearContacts(F);
    if (S.relax >= 0) {
      S.relax += dt;
      S.amp = Math.exp(-S.relax / 0.2) * (1 + 0.22 * Math.sin(S.relax * 26));
    } // after it comes apart the flesh springs back with a wobble
    for (const h of S.halves) {
      const arr = h.g.attributes.position.array,
        rest = h.rest,
        act = h.act;
      for (let a = 0; a < act.length; a++) {
        const j = act[a],
          i = j * 3;
        let n = h.N[j];
        const u = h.U[j],
          e = S.dir > 0 ? st.front - u : u - st.front;
        if (h.L[j]) n *= K.lipW * (S.relax >= 0 ? 1 : smooth(e / K.lipRamp)) * (h.rec ? 0.7 + 0.6 * (0.5 + 0.5 * h.rec.n(u / 0.11, 6.5)) : 1); // the raw edge on top spreads out only where the cut has passed
        const D = splitShape(S, h, n, u, h.Y[j]);
        let dn = h.sig * D.n;
        if (h.Fl && h.Fl[j]) dn += h.sig * recessAt(S, h, u, h.Y[j]) * (S.relax >= 0 ? 1 : smooth(e / 0.12)); // the meat sinks back under the skin, unevenly
        if (v) {
          arr[i] = (h.L[j] ? S.at + n - h.ox : rest[i]) + dn;
          arr[i + 1] = rest[i + 1] + D.y;
          arr[i + 2] = rest[i + 2];
        } else {
          arr[i] = rest[i];
          arr[i + 1] = rest[i + 1] + D.y;
          arr[i + 2] = (h.L[j] ? S.at + n - h.oz : rest[i + 2]) + dn;
        }
      }
      syncCutCorners(h, arr);
      h.g.attributes.position.needsUpdate = true;
      for (const rr of h.rims) {
        // torn skin and fibres: folded flat into the seam until it opens there, then out, moving with their edge
        const A = rr.g.attributes.anchor.array,
          P = rr.g.attributes.position.array,
          R = rr.rest;
        for (let j = 0; j < rr.nv; j++) {
          const i = j * 3,
            u = rr.U[j],
            e = S.dir > 0 ? st.front - u : u - st.front;
          const show = S.relax >= 0 ? 1 : smooth((e - 0.02) / K.rimRamp) * clamp(st.gap > 0 ? 1 : 0.4),
            D = splitShape(S, h, rr.N[j], u, rr.Y[j]),
            dn = h.sig * D.n;
          P[i] = A[i] + (R[i] - A[i]) * show + (v ? dn : 0);
          P[i + 1] = A[i + 1] + (R[i + 1] - A[i + 1]) * show + D.y;
          P[i + 2] = A[i + 2] + (R[i + 2] - A[i + 2]) * show + (v ? 0 : dn);
        }
        rr.g.attributes.position.needsUpdate = true;
      }
      if (!h.q) {
        // still in the whole block's body: the halves can also come apart bodily, hinged at the bottom of the cut
        const be = -h.sig * st.tilt,
          cx = (v ? h.ox : h.oz) + h.sig * st.rigid - S.at,
          cy = -0.02,
          c = Math.cos(be),
          s = Math.sin(be); // tipped outward: its top falls away from the cut
        const nx = S.at + cx * c - cy * s,
          ny = 0.02 + cx * s + cy * c; // the part's origin turned about the hinge line
        if (v) {
          h.mesh.position.set(nx, ny, h.oz);
          h.mesh.rotation.set(0, 0, be);
        } else {
          h.mesh.position.set(h.ox, ny, nx);
          h.mesh.rotation.set(-be, 0, 0);
        }
      }
    }
    // the legs stay under their own half
    if (p.m && !S.halves[0].q) for (const L of p.m.legs) {
      const b = L.userData.base0;
      if (!b) continue;
      const n = (v ? b.x : b.z) - S.at,
        h = halfAt(S, n > 0 ? 1 : 0, v ? b.z : b.x) || S.halves[0];
      const D = splitShape(S, h, n, v ? b.z : b.x, 0.5),
        dn = (n > 0 ? 1 : -1) * (D.n + st.rigid);
      if (v) L.position.set(b.x + dn, b.y, b.z);else L.position.set(b.x, b.y, b.z + dn);
    }
    moveGrips(F);
    splitStrands(F, dt);
    if (S.gore) updateGore(F);
  }
  // a point on one half's cut face, where it is right now, in the world
  function splitPoint(F, h, u, y, out) {
    const S = F.split,
      yt = clamp((y - 0.02) / 0.32),
      D = splitShape(S, h, 0, u, yt),
      dn = h.sig * D.n;
    if (S.v) out.set(S.at + dn - h.ox, y + D.y, u - h.oz);else out.set(u - h.ox, y + D.y, S.at + dn - h.oz);
    const obj = h.q ? h.q.m.body : h.mesh;
    obj.updateWorldMatrix(true, false);
    return obj.localToWorld(out);
  }
  // the wound where it is open: for juice to come out of
  function woundAt(F, w) {
    const S = F.split;
    if (!S) return seamPointWorld(F, uAt(F, w));
    const u = uAt(F, w),
      h = halfAt(S, Math.random() < 0.5 ? 0 : 1, u) || S.halves[0];
    return splitPoint(F, h, u, rand(0.1, 0.3), V3());
  }
  function openLen(F) {
    const S = F.split;
    if (!S) return 0;
    return clamp(S.dir > 0 ? S.st.front - F.u0 : F.u1 - S.st.front, 0, F.u1 - F.u0);
  }
  function oozeOpen(F, dt, rate) {
    // juice welling out of the open part of the cut
    const L = openLen(F);
    if (L < 0.05 || Math.random() > dt * rate) return;
    const w = woundAt(F, rand(0.02, L - 0.02));
    juiceDrop(w, F.p.color, V3(rand(-0.25, 0.25), rand(-0.1, 0.35), rand(-0.25, 0.25)), rand(0.045, 0.075) * Math.max(0.8, G.cut.sc));
  }
  const STRAND_MATS = new Map();
  function strandMats(ci) {
    if (STRAND_MATS.has(ci)) return STRAND_MATS.get(ci);
    const M = meatColors(ci),
      m = [M.fascia.clone().lerp(M.meat, 0.2), M.meat.clone().lerp(M.meatLight, 0.45), M.fat.clone().lerp(M.fascia, 0.5)].map(c => {
        const mm = new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.16,
          metalness: 0,
          emissive: M.meatDark.clone().multiplyScalar(0.12),
          envMap: ENV,
          envMapIntensity: 0.45
        });
        ENV_USERS.push(mm);
        return mm;
      });
    STRAND_MATS.set(ci, m);
    return m;
  }
  function splitStrands(F, dt) {
    var _F$color;
    const S = F.split;
    if (!S || !S.strands.length) return;
    const sc = G.cut ? G.cut.sc : 1,
      mats = strandMats((_F$color = F.color) !== null && _F$color !== void 0 ? _F$color : F.p.color);
    for (const s of S.strands) {
      if (s.dead) continue;
      const e = S.dir > 0 ? S.st.front - s.u : s.u - S.st.front;
      if (!s.on) {
        if (e < 0.015) continue;
        s.on = true;
      }
      if (!s.mesh) {
        s.geo = new THREE.BufferGeometry();
        s.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((STRAND_SEG + 1) * STRAND_RAD * 3), 3));
        s.geo.setIndex(STRAND_IDX);
        s.mesh = new THREE.Mesh(s.geo, mats[s.kind]);
        s.mesh.renderOrder = 2;
        s.mesh.frustumCulled = false;
        if (F.kind === 'tear') s.mesh.layers.set(MODERN_FX);
        scene.add(s.mesh);
      }
      const a = splitPoint(F, s.neg, s.u, s.y, _sa),
        b = splitPoint(F, s.pos, s.u, s.y, _sb),
        L = a.distanceTo(b) / Math.max(1e-3, sc * (F.p.sc || 1));
      if (!s.hold && s.snap < 0 && L > s.max) snapOne(F, s, a, b);
      if (s.snap >= 0) {
        s.snap += dt;
        if (s.snap > 0.3) {
          s.dead = true;
          scene.remove(s.mesh);
          s.geo.dispose();
          continue;
        }
      }
      strandTube(s, a, b, 1 - clamp(L / s.max) * 0.85, s.snap < 0 ? -1 : clamp(s.snap / 0.24), sc);
    }
  }
  function snapOne(F, s, a, b) {
    var _F$color2;
    s.snap = 0;
    const m = _sm.copy(a).lerp(b, 0.5);
    if (F.kind === 'tear') {
      juiceBurst(m.clone(), F.color, 2, 0.9, 0.07);
      return;
    }
    if (Math.random() < 0.7) juiceBurst(m.clone(), (_F$color2 = F.color) !== null && _F$color2 !== void 0 ? _F$color2 : F.p.color, 1 + (Math.random() < 0.4 ? 1 : 0), 0.7, 0.05 * Math.max(0.8, G.cut.sc));
    SND.fiberPop && SND.fiberPop(F.kind === 'tearBin' || F.kind === 'rusty' ? 1.2 : 1);
  }
  function snapAllStrands(F) {
    const S = F.split;
    if (!S) return;
    for (const s of S.strands) if (s.on && s.snap < 0 && !s.dead && s.mesh) {
      const a = splitPoint(F, s.neg, s.u, s.y, V3()),
        b = splitPoint(F, s.pos, s.u, s.y, V3());
      snapOne(F, s, a, b);
    }
  }
  function strandTube(s, a, b, thick, k, sc) {
    // tissue between two points: it sags and goes thin as it is pulled; snapped, each end springs back to its side
    const L = a.distanceTo(b);
    _st.copy(b).sub(a);
    if (_st.lengthSq() < 1e-10) _st.set(1, 0, 0);
    _st.normalize();
    _sn.set(0, 1, 0).addScaledVector(_st, -_st.y);
    if (_sn.lengthSq() < 0.01) _sn.set(1, 0, 0);
    _sn.normalize();
    _sbn.copy(_st).cross(_sn);
    const arr = s.geo.attributes.position.array,
      R0 = s.r * sc * (0.35 + 0.65 * clamp(thick)),
      mid = _sm.copy(a).lerp(b, 0.5);
    for (let j = 0; j <= STRAND_SEG; j++) {
      const t = j / STRAND_SEG;
      let c, rr;
      if (k < 0) {
        c = _sp.copy(a).lerp(b, t);
        c.y -= s.sag * Math.sin(Math.PI * t) * Math.min(0.12 * sc, L * 0.3) * (0.4 + 0.6 * clamp(thick));
        rr = R0 * (1 - s.neck * (1 - clamp(thick)) * Math.sin(Math.PI * t) ** 2);
      } else {
        const half = t < 0.5,
          tip = half ? t / 0.5 : (1 - t) / 0.5,
          back = 1 - easeOut(k);
        c = _sp.copy(half ? a : b).lerp(mid, Math.min(0.98, tip) * back);
        c.y -= Math.sin(tip * Math.PI * 0.5) * 0.05 * sc * easeOut(k) * s.sag;
        rr = R0 * (j === Math.floor(STRAND_SEG / 2) || j === Math.ceil(STRAND_SEG / 2) ? 0 : 1 - 0.8 * tip);
      }
      rr *= 0.85 + 0.3 * Math.sin(t * 9 + s.tw);
      for (let m = 0; m < STRAND_RAD; m++) {
        const ang = m / STRAND_RAD * TAU,
          ca = Math.cos(ang) * rr,
          sa = Math.sin(ang) * rr * s.flat,
          o = (j * STRAND_RAD + m) * 3;
        arr[o] = c.x + _sn.x * sa + _sbn.x * ca;
        arr[o + 1] = c.y + _sn.y * sa + _sbn.y * ca;
        arr[o + 2] = c.z + _sn.z * sa + _sbn.z * ca;
      }
    }
    s.geo.attributes.position.needsUpdate = true;
    s.geo.computeVertexNormals();
    s.geo.computeBoundingSphere();
  }
  function removeStrands() {
    var _G$cut6;
    if (classicTool) classicTool.visible = false;
    if (strands.length) {
      for (const s of strands) scene.remove(s.mesh);
      strands[0].mesh.material.dispose();
      strands.length = 0;
    }
    if ((_G$cut6 = G.cut) !== null && _G$cut6 !== void 0 && _G$cut6.fx) dropGash(G.cut.fx);
    const F = G.cut && G.cut.fx,
      S = F && F.split;
    if (S) for (const s of S.strands) if (s.mesh && !s.dead) {
      s.dead = true;
      scene.remove(s.mesh);
      s.geo.dispose();
    }
  }
  // the halves become pieces of their own: same geometry, same place, the torn edges and strands go with them
  function splitGive(F, i, q) {
    const S = F.split,
      h = S.halves[i];
    if (!h) return;
    if (h.mesh.parent) h.mesh.parent.remove(h.mesh);
    if (h.rimMeshes) for (const m of h.rimMeshes) {
      h.mesh.remove(m);
      q.m.body.add(m);
    }
    if (S.gore) for (const g of S.gore) if (g.h === h) {
      h.mesh.remove(g.obj);
      q.m.body.add(g.obj);
    }
    q.m.rim = h.rims.map(rr => rr.g);
    h.q = q;
    q.binFace = F.p.binFace;
    q.crack = F.p.crack;
  }
  function splitEnd(F) {
    // back to its own shape for good
    const S = F && F.split;
    if (!S || S.done) return;
    S.done = true;
    for (const h of S.halves) {
      const arr = h.g.attributes.position.array;
      arr.set(h.rest);
      if (h.Fl) for (let a = 0; a < h.act.length; a++) {
        const j = h.act[a];
        if (!h.Fl[j]) continue;
        const d = h.sig * recessAt(S, h, h.U[j], h.Y[j]);
        if (S.v) arr[j * 3] += d;else arr[j * 3 + 2] += d;
      }
      if (h.rec) for (let a = 0; a < h.act.length; a++) {
        const j = h.act[a];
        if (!h.L[j]) continue;
        const n = h.N[j] * S.K.lipW * (0.7 + 0.6 * (0.5 + 0.5 * h.rec.n(h.U[j] / 0.11, 6.5)));
        if (S.v) arr[j * 3] = S.at + n - h.ox;else arr[j * 3 + 2] = S.at + n - h.oz;
      } else for (let a = 0; a < h.act.length; a++) {
        const j = h.act[a];
        if (!h.L[j]) continue;
        const n = h.N[j] * S.K.lipW;
        if (S.v) arr[j * 3] = S.at + n - h.ox;else arr[j * 3 + 2] = S.at + n - h.oz;
      }
      syncCutCorners(h, arr);
      h.g.attributes.position.needsUpdate = true;
      h.g.computeBoundingSphere();
      h.g.computeBoundingBox();
      for (const rr of h.rims) {
        rr.g.attributes.position.array.set(rr.rest);
        rr.g.attributes.position.needsUpdate = true;
        rr.g.computeBoundingSphere();
      }
      if (!h.q && h.mesh.parent) h.mesh.parent.remove(h.mesh);
      h.rest = h.N = h.U = h.Y = h.L = h.Fl = h.act = h.copy = null;
      for (const rr of h.rims) rr.rest = rr.N = rr.U = rr.Y = null;
    }
  }

  // While the block is being cut a hand that would reach across the cut, into the blades or into the other half, stays on its own
  // side: it cringes away from the cut instead.
  function keepOffCut(p, a, d) {
    const c = G.cut,
      F = c && c.fx;
    if (!F || F.p !== p || F.parts || !F.split || p.state !== 'cutfx') return;
    const S = F.split,
      h = a.userData.h,
      sg = h ? h.sig : S.parts[S.faceIdx].side ? 1 : -1; // each hand on its own side of the cut
    const base = sg * ((S.v ? a.position.x + (h ? h.ox : 0) : a.position.z + (h ? h.oz : 0)) - S.at);
    if (base > 0.78) return; // too far from the cut to reach it
    const dn = S.v ? d.x : d.z;
    if (sg * dn >= 0.12) return; // already reaching away from it
    if (S.v) d.x = sg * 0.12;else d.z = sg * 0.12;
    d.y = Math.max(d.y, 0.95); // held up beside the face instead, clear of the cut and of the face
  }
  /* ---- the scissors ---- */
  let SCI_C = null,
    SCI_R = null;
  // rusted, the edge nicked, the handles cracked and taped up: the ones they have down in the bin
  function rustTex() {
    return canvasTex(256, 128, (c, w, h) => {
      const r = rngFrom(9091);
      c.fillStyle = '#8c8478';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const x = r() * w,
          y = r() * h,
          s = 1 + r() * 2.2;
        c.fillStyle = `rgba(${150 + r() * 60},${140 + r() * 50},${120 + r() * 50},${0.15 + r() * 0.25})`;
        c.fillRect(x, y, s * 3, s * 0.6);
      }
      for (let i = 0; i < 46; i++) {
        // rust in blooms, thickest along the edge and at the pivot
        const edge = r() < 0.55,
          x = r() * w,
          y = edge ? h / 2 + (r() - 0.5) * 22 : r() * h,
          R = 4 + r() * 22;
        const g = c.createRadialGradient(x, y, 0, x, y, R);
        g.addColorStop(0, `rgba(${110 + r() * 40},${48 + r() * 22},${18 + r() * 12},${0.75 + r() * 0.2})`);
        g.addColorStop(0.6, `rgba(${150 + r() * 40},${72 + r() * 25},${30},${0.45})`);
        g.addColorStop(1, 'rgba(150,80,30,0)');
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(x, y, R * (1 + r()), R, r() * 3, 0, TAU);
        c.fill();
      }
      for (let i = 0; i < 260; i++) {
        c.fillStyle = `rgba(${40 + r() * 30},${20 + r() * 15},${10},${0.4 + r() * 0.5})`;
        c.beginPath();
        c.arc(r() * w, r() * h, 0.6 + r() * 1.8, 0, TAU);
        c.fill();
      } // pitting
      c.strokeStyle = 'rgba(220,210,190,.35)';
      for (let i = 0; i < 30; i++) {
        c.lineWidth = 0.6 + r() * 0.8;
        const x = r() * w,
          y = r() * h;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 10 + r() * 50, y + (r() - 0.5) * 6);
        c.stroke();
      } // old scratches
    });
  }
  function buildRustyScissors() {
    const g = new THREE.Group(),
      RT = rustTex();
    RT.wrapS = RT.wrapT = THREE.ClampToEdgeWrapping;
    const steel = new THREE.MeshStandardMaterial({
      map: RT,
      color: 0xd6cfc4,
      metalness: 0.38,
      roughness: 0.74,
      envMap: ENV,
      envMapIntensity: 0.45
    });
    ENV_USERS.push(steel);
    const gripM = new THREE.MeshStandardMaterial({
        color: 0x7d6f52,
        roughness: 0.86
      }),
      tape = new THREE.MeshStandardMaterial({
        color: 0x1d1c1b,
        roughness: 0.55,
        metalness: 0.05
      });
    const smearMat = new THREE.MeshStandardMaterial({
      map: SMEAR.tex,
      transparent: true,
      roughness: 0.38,
      metalness: 0.05,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const rr = rngFrom(5150);
    const halves = [1, -1].map((s, i) => {
      const h = new THREE.Group();
      h.position.y = i ? 0.001 : -0.037; // either side of the cut line
      const sh = new THREE.Shape(),
        edgeY = x => s * 0.012 * x;
      sh.moveTo(-0.06, 0);
      // pieces broken out of the edge all along it, big enough to see from anywhere: V chips, round bites, square chunks
      let x = 0.05,
        n = 0;
      while (x < 0.84) {
        x += 0.045 + rr() * 0.06;
        if (x > 0.84) break;
        if (rr() < 0.68 || n < 3) {
          const w = 0.04 + rr() * 0.05,
            d = 0.03 + rr() * 0.036,
            kind = rr();
          n++;
          sh.lineTo(x, edgeY(x));
          if (kind < 0.42) {
            sh.lineTo(x + w * (0.3 + rr() * 0.3), edgeY(x) + s * d);
            sh.lineTo(x + w, edgeY(x + w));
          } else if (kind < 0.78) sh.quadraticCurveTo(x + w * 0.5, edgeY(x) + s * d * 1.9, x + w, edgeY(x + w));else {
            sh.lineTo(x + w * 0.12, edgeY(x) + s * d);
            sh.lineTo(x + w * 0.78, edgeY(x) + s * d * (0.7 + rr() * 0.3));
            sh.lineTo(x + w, edgeY(x + w));
          }
          x += w;
        }
      }
      sh.lineTo(0.88, edgeY(0.88));
      sh.lineTo(0.93, s * 0.07); // the tip snapped off at a slant
      sh.quadraticCurveTo(0.5, s * 0.22, -0.06, s * 0.16);
      sh.lineTo(-0.06, 0);
      const bg = new THREE.ExtrudeGeometry(sh, {
        depth: 0.036,
        bevelEnabled: false
      });
      bg.rotateX(-Math.PI / 2);
      const uv = bg.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) + 0.06) / 1.06, 0.5 + uv.getY(k) * 2.2);
      h.add(new THREE.Mesh(bg, steel));
      h.add(bladeCoat(bg, smearMat, s));
      const ringRadius = 0.17,
        gripX = -0.46,
        gripZ = s * 0.225;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ringRadius, 0.045, 10, 26, i ? TAU : TAU - 0.9), gripM); // one of the loops has cracked open
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = i ? 0 : 2.2;
      ring.position.set(gripX, -h.position.y, gripZ);
      h.add(ring);
      h.userData.grip = ring; // the loops on the cut line itself
      if (!i) {
        const tp = new THREE.Mesh(new THREE.TorusGeometry(ringRadius, 0.052, 8, 10, 1.3), tape);
        tp.rotation.copy(ring.rotation);
        tp.rotation.z += -0.95;
        tp.position.copy(ring.position);
        h.add(tp);
      } // taped over the crack
      const gripDistance = Math.hypot(gripX, gripZ),
        shankLength = gripDistance - ringRadius;
      const shank = new THREE.Mesh(new THREE.BoxGeometry(shankLength, 0.03, 0.06), gripM),
        midpoint = shankLength / (2 * gripDistance);
      shank.position.set(gripX * midpoint, -h.position.y + (i ? 0.007 : -0.007), gripZ * midpoint);
      shank.rotation.y = Math.atan2(gripZ, -gripX);
      h.add(shank);
      const band = new THREE.Mesh(new THREE.BoxGeometry(shankLength * 0.42, 0.044, 0.074), tape);
      band.position.copy(shank.position);
      band.rotation.copy(shank.rotation);
      h.add(band);
      g.add(h);
      return h;
    });
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 10), new THREE.MeshStandardMaterial({
      color: 0x6a4228,
      roughness: 0.9,
      metalness: 0.2
    }));
    screw.position.y = 0;
    g.add(screw);
    g.userData.halves = halves;
    g.visible = false;
    scene.add(g);
    return g;
  }
  let warmingTool = false;
  function warmBinTool() {
    if (SCI_R || warmingTool || !G.rescue || !G.cutsLeft) return;
    warmingTool = true;
    const build = () => {
      warmingTool = false;
      if (!SCI_R && G.rescue && !G.paused && !document.hidden && G.cutsLeft && !G.cut) SCI_R = buildRustyScissors();
    };
    if (window.requestIdleCallback) requestIdleCallback(build, {
      timeout: 900
    });else setTimeout(build, 250);
  }
  function pickScissors(rusty) {
    if (rusty) {
      if (!SCI_R) SCI_R = buildRustyScissors();
      SCI = SCI_R;
      if (SCI_C) SCI_C.visible = false;
    } else {
      if (!SCI_C) SCI_C = buildScissors();
      SCI = SCI_C;
      if (SCI_R) SCI_R.visible = false;
    }
    SCI.userData.halves.forEach(hh => hh.rotation.y = 0);
    if (!SCI.userData.wet) {
      SCI.userData.wet = bladeJuiceRig(SCI);
      if (!rusty) effectLayer(SCI, MODERN_FX);
    }
    SCI.userData.wet.reset();
  }
  function startCutFx(p, seam) {
    var _window$__binFace;
    const c = G.cut;
    c.mode = 'anim';
    G.cutsLeft--;
    cutUI();
    controls();
    hideGuide();
    say('');
    const style = friendlyMode ? 'scissors' : window.__cutStyle || (Math.random() < 0.5 ? 'scissors' : 'tear');
    const runs = seamRuns(p, seam);
    p.state = 'cutfx';
    const F = c.fx = {
      style,
      t: 0,
      p,
      seam,
      runs,
      parts: null,
      shake: 0.4,
      snips: 0,
      done: false,
      u0: runs[0].u0,
      u1: runs[runs.length - 1].u1,
      trem: 0.6,
      srcW: p.w,
      srcH: p.h,
      fired: new Set(),
      follow: {
        t: 0,
        tgt: null,
        d: 0
      },
      color: p.color
    };
    try {
      __bpStore.setItem(saveKey(G.rescue ? 'bp.bin.cutKnown' : 'bp.cutKnown'), '1');
    } catch (e) {}
    F.kind = style === 'scissors' ? G.rescue && !friendlyMode ? 'rusty' : 'clean' : G.rescue ? 'tearBin' : 'tear';
    F.K = CUTK[F.kind];
    F.dir = style === 'scissors' && seam.axis === 'v' ? 1 : seam.dir < 0 ? -1 : 1; // it goes the way the finger went
    F.ua = F.dir > 0 ? F.u0 : F.u1;
    F.len = F.u1 - F.u0;
    p.binFace = G.rescue && !friendlyMode ? (_window$__binFace = window.__binFace) !== null && _window$__binFace !== void 0 ? _window$__binFace : Math.random() * 3 | 0 : -1;
    p.crack = 0; // down in the bin each one takes it its own way
    if (friendlyMode) {
      F.friendly = true;
      F.nSnip = clamp(Math.round(F.len / 0.7), 3, 5);
      pickScissors(false);
      SND.snipOpen && SND.snipOpen(0.8);
      setMood(p, 'watch');
      return;
    }
    splitStart(F);
    if (style === 'scissors') {
      pickScissors(F.kind === 'rusty');
      drawSmears();
      const old = SMEAR.list[SMEAR.list.length - 1];
      if (old && G.clock - old.ld <= 1) F.residue = old;
      if (F.kind === 'rusty') {
        F.nSnip = F.len > 1 ? 6 : 5;
        F.bites = rustyBites(F);
        SND.rustyCreak && SND.rustyCreak(0.8);
      } else {
        F.nSnip = clamp(Math.round(F.len / 0.75), 3, 4);
        SND.snipOpen && SND.snipOpen(1);
      }
      setMood(p, 'scared');
    } else {
      var _F$split$faces;
      setMood(p, 'strain');
      p.contort = 0.4;
      if (F.kind === 'tear') SND.tear(TEAR.a1);
      SND.groan(p);
      p.grip = [V3(), V3()];
      // Across a face, reaching both hands for the starting corner stretches
      // one arm along the seam. Brace the two lips near their own shoulders.
      if (seam.axis === 'h' && ((_F$split$faces = F.split.faces) === null || _F$split$faces === void 0 ? void 0 : _F$split$faces.filter(f => f === null || f === void 0 ? void 0 : f.feats).length) > 1) {
        const {
            cx,
            w
          } = p.face,
          run = runs.find(r => cx >= r.u0 && cx <= r.u1);
        if (run) F.braceU = [-1, 1].map(s => clamp(cx + s * w * 0.36, run.u0 + 0.16, run.u1 - 0.16));
      }
      p.fxArms = 'grip';
      if (F.kind === 'tear') return;
      F.steps = tearStepsBin(F);
      F.stepI = -1;
      F.from = {
        front: 0,
        gap: 0,
        rigid: 0,
        tilt: 0,
        dimple: 0
      };
    }
  }

  // The original two catches and the long pause run on game time. Each
  // catch advances the actual cut by the same amount as the edge of the blade.
  function sciClean(F, dt) {
    var _F$wet;
    const p = F.p,
      sc = G.cut.sc,
      S = sciGeom(F, p),
      st = F.split.st;
    const once = (k, fn) => {
      if (!F.fired.has(k)) {
        F.fired.add(k);
        fn();
      }
    };
    const T0 = 0.5,
      i = clamp(Math.floor((F.t - T0) / BITE_T), 0, F.nSnip - 1);
    const tau = F.t - T0 - i * BITE_T,
      bite = F.len / F.nSnip,
      from = i * bite;
    const b1 = BITE.open,
      b2 = b1 + BITE.j1,
      b3 = b2 + BITE.s1,
      b4 = b3 + BITE.j2,
      b5 = b4 + BITE.s2,
      b6 = b5 + BITE.snap;
    const pivot = from - S.reach(S.openMax),
      last = i === F.nSnip - 1;
    if (i && ((_F$wet = F.wet) === null || _F$wet === void 0 ? void 0 : _F$wet.i) === i - 1) F.wet.open = F.t - tau;
    const angle = k => S.openFor(from + bite * k - pivot);
    const o1 = angle(0.30),
      o2 = angle(0.62),
      end = last ? 0.03 : angle(1);
    let open,
      pv = pivot,
      jit = 0,
      pinch = 0;
    SCI.visible = true;
    if (tau < 0) {
      const e = smooth(F.t / T0);
      open = lerp(0.2, 0.6, e);
      pv = lerp(-1.6, pivot, e);
      F.trem = 0.55;
    } else if (tau < b1) {
      const e = smooth(tau / b1);
      open = lerp(i ? F.endOpen : 0.6, S.openMax, e);
      if (i) pv = lerp(pivot - bite, pivot, e);
      F.trem = 0.7;
    } else if (tau < b2) {
      open = lerp(S.openMax, o1, easeIn((tau - b1) / BITE.j1));
      F.trem = 0.8;
    } else if (tau < b3) {
      open = o1;
      jit = 1;
      pinch = 0.038;
      F.trem = 0.9;
      once('j1' + i, () => {
        wetContact(F, i, 0.48);
        SND.crunch(0.45);
        p.fxBy = -0.04;
        F.shake = 1.1;
        setMood(p, 'strain');
        p.contort = Math.max(p.contort || 0, 0.7);
        oozeAt(F, uAt(F, from + bite * 0.3), 1, 1);
      });
    } else if (tau < b4) {
      open = lerp(o1, o2, easeIn((tau - b3) / BITE.j2));
      F.trem = 0.9;
    } else if (tau < b5) {
      open = o2;
      jit = 1.3;
      pinch = 0.061;
      F.trem = 1;
      once('j2' + i, () => {
        wetContact(F, i, 0.82);
        SND.crunch(1);
        p.fxBy = -0.065;
        F.shake = 1.3;
        p.contort = 1;
        oozeAt(F, uAt(F, from + bite * 0.62), 1, 1);
      });
    } else if (tau < b6) {
      open = lerp(o2, end, easeIn((tau - b5) / BITE.snap));
      F.trem = 1;
    } else {
      open = F.endOpen = end;
      jit = 0.6;
      F.trem = 1;
      once('snap' + i, () => {
        F.snips = i + 1;
        SND.snip(p);
        F.shake = 1.5;
        wetContact(F, i, 1);
        p.fxBy = -0.07;
        juiceBurst(woundAt(F, Math.max(0.02, from + bite - 0.1)), p.color, 8, 0.85, 0.07 * Math.max(0.8, sc));
        if (last) {
          sciPose(F, p, uAt(F, pv), open, 0, sc);
          st.front = uAt(F, F.len);
          separate(F);
        } else {
          SND.yelp(p, i);
          setMood(p, 'agony', 0.55);
          p.contort = 1;
          p.contortHold = G.time + 0.4;
        }
      });
      if (F.parts) return;
      if (tau > b6 + 0.3) once('moan' + i, () => {
        SND.moan(p, 1);
        setMood(p, 'pain');
      });
      F.shake = Math.max(F.shake, 1.15);
      oozeAt(F, uAt(F, from + bite), dt, 7);
    }
    const contact = clamp(pv + S.reach(open), from, from + bite);
    F.cutW = tau < b1 ? from : Math.max(F.cutW || 0, contact);
    st.front = uAt(F, F.cutW);
    st.gap = F.K.gap;
    st.wedge = F.K.wedge * (tau >= b1 ? 1 : 0.35);
    st.wedgeU = st.front;
    st.pinch = lerp(st.pinch, pinch, clamp(dt * 18));
    st.pinchU = st.front;
    F.pin = seamLocal(F, st.front, S.yPiv);
    if (jit) open += (Math.random() - 0.5) * 0.03 * jit;
    sciPose(F, p, uAt(F, pv), open, jit, sc);
    F.shake = Math.max(0.35, F.shake - dt * 1.6);
    p.fxBy = lerp(p.fxBy || 0, 0, clamp(dt * 6));
  }

  // ---- blunt rusty scissors: they open with a squeal, press the block flat, chew at it, slip, and only then lurch through ----
  function rustyBites(F) {
    const out = [],
      stuck = 1 + Math.floor(Math.random() * (F.nSnip - 2));
    for (let i = 0; i < F.nSnip; i++) {
      const last = i === F.nSnip - 1,
        slips = i === stuck || F.nSnip === 6 && i === (stuck <= 2 ? 4 : 1);
      out.push({
        chews: last || slips ? 3 : 2,
        rest: last ? 1.48 : slips ? 0.71 : rand(0.42, 0.56),
        slip: slips
      });
    }
    return out;
  }
  const RUSTY_T = {
    open: 0.28,
    press: 0.42,
    chew: 0.205,
    slip: 0.48,
    lurch: 0.145
  };
  function sciRusty(F, dt) {
    var _F$wet2, _F$cutW, _F$cutW3;
    const p = F.p,
      sc = G.cut.sc,
      S = sciGeom(F, p),
      st = F.split.st,
      once = (k, fn) => {
        if (!F.fired.has(k)) {
          F.fired.add(k);
          fn();
        }
      };
    SCI.visible = true;
    const T0 = 0.55;
    if (!F.sched) {
      // when each bite starts
      let t = T0;
      F.sched = F.bites.map(bt => {
        const d = RUSTY_T.open + RUSTY_T.press + bt.chews * RUSTY_T.chew + (bt.slip ? RUSTY_T.slip : 0) + RUSTY_T.lurch + bt.rest;
        const o = {
          t0: t,
          d
        };
        t += d;
        return o;
      });
      F.sched.end = t;
    }
    let i = F.sched.findIndex(o => F.t < o.t0 + o.d);
    if (i < 0) i = F.nSnip - 1;
    const bt = F.bites[i],
      tau = F.t - F.sched[i].t0,
      b = F.len / F.nSnip,
      wFrom = i * b,
      last = i === F.nSnip - 1,
      wTo = last ? F.len * 0.94 : (i + 1) * b;
    if (i && ((_F$wet2 = F.wet) === null || _F$wet2 === void 0 ? void 0 : _F$wet2.i) === i - 1) F.wet.open = F.t - tau;
    const pv0 = wFrom - S.reach(S.openMax * 0.9),
      oTouch = S.openFor(wFrom + 0.05 - pv0),
      oEnd = last ? 0.04 : S.openFor(wTo - pv0);
    const tP = RUSTY_T.open,
      tC = tP + RUSTY_T.press,
      tS = tC + bt.chews * RUSTY_T.chew,
      tL = tS + (bt.slip ? RUSTY_T.slip : 0),
      tR = tL + RUSTY_T.lurch;
    let open,
      pv = pv0,
      jit = 0,
      prog = (_F$cutW = F.cutW) !== null && _F$cutW !== void 0 ? _F$cutW : 0,
      pinch = 0;
    if (F.t < T0) {
      const e = smooth(F.t / T0);
      open = lerp(0.3, S.openMax * 0.9, e);
      pv = lerp(-1.6, pv0, e);
      F.trem = 0.5;
    } else if (tau < tP) {
      var _F$endOpen;
      // opens with a squeal, slides on
      const phase = clamp(tau / RUSTY_T.open);
      const e = i ? 0.24 * smooth(phase / 0.28) + 0.76 * smoother((phase - 0.48) / 0.46) : smoother(phase),
        pPrev = i ? (i - 1) * b - S.reach(S.openMax * 0.9) : pv0;
      open = lerp(i ? (_F$endOpen = F.endOpen) !== null && _F$endOpen !== void 0 ? _F$endOpen : 0.2 : S.openMax * 0.9, S.openMax * 0.9, e);
      pv = lerp(pPrev, pv0, e);
      F.trem = 0.75;
      if (i) once('creak' + i, () => SND.rustyCreak && SND.rustyCreak(0.7 + Math.random() * 0.4));
      if (i) once('breath' + i, () => SND.binBreath(p, i));
    } else if (tau < tC) {
      // closes on it, and it does not cut: it presses the block down and squeezes it
      const e = (tau - tP) / RUSTY_T.press;
      open = lerp(S.openMax * 0.9, oTouch, smooth(e));
      pinch = 0.094 * smooth((e - 0.35) / 0.65);
      jit = 0.6;
      F.trem = 0.95;
      once('press' + i, () => {
        setMood(p, 'strain');
        p.contort = Math.max(p.contort || 0, 0.8);
      });
      if (e > 0.6) once('crush' + i, () => {
        wetContact(F, i, 0.38);
        SND.dullBite && SND.dullBite(0.8);
        F.shake = 1.2;
        p.fxBy = -0.08;
        crackMore(p, i === 0 ? 0.35 : 0.5);
      });
    } else if (tau < tS) {
      // chews at it: a little more each time, grinding
      const j = Math.floor((tau - tC) / RUSTY_T.chew),
        e = (tau - tC) % RUSTY_T.chew / RUSTY_T.chew,
        ph = Math.sin(e * Math.PI);
      open = oTouch - 0.05 * ph + 0.035 * Math.sin(e * TAU * 2);
      prog = lerp(wFrom, wTo, 0.16 * (j + smooth(e)));
      pinch = 0.09 + 0.035 * ph;
      jit = 1.6;
      F.trem = 1;
      once('chew' + i + '_' + j, () => {
        wetContact(F, i, 0.54 + 0.36 * (j + 1) / bt.chews);
        SND.grind && SND.grind(0.8 + j * 0.2);
        SND.dullBite && SND.dullBite(0.45 + 0.15 * j);
        F.shake = 1.35;
        p.fxBy = -0.07;
        p.contort = 1;
        if (j === 1 && Math.random() < 0.6) crackMore(p, 0.6);
        if (j === 0) {
          setMood(p, 'agony', 0.32);
          if (bt.slip || last) SND.groan(p);
        }
      });
    } else if (tau < tL) {
      var _F$cutW2;
      // it slips off: springs open, the block jerks, they bite again
      const e = (tau - tS) / RUSTY_T.slip;
      open = oTouch + (S.openMax * 0.55 - oTouch) * Math.sin(Math.min(1, e * 1.6) * Math.PI * 0.5) * (1 - smooth((e - 0.55) / 0.45));
      prog = (_F$cutW2 = F.cutW) !== null && _F$cutW2 !== void 0 ? _F$cutW2 : wFrom;
      pinch = 0.07 * smooth((e - 0.6) / 0.4);
      jit = 1.6;
      pv -= 0.18 * Math.sin(e * Math.PI); // recoils without advancing the cut
      once('slip' + i, () => {
        SND.slipSqueak && SND.slipSqueak();
        F.shake = 1.6;
        p.fxBy = 0.05;
        p.contort = 1;
        setMood(p, 'agony', 0.4);
        SND.yelp && SND.yelp(p, i);
      });
    } else if (tau < tR) {
      // and lurches through
      const e = (tau - tL) / RUSTY_T.lurch;
      open = lerp(oTouch - 0.04, oEnd, easeIn(e));
      prog = lerp(lerp(wFrom, wTo, 0.16 * bt.chews), wTo, easeOut(e));
      pinch = 0.07 * (1 - e);
      jit = 1;
      once('lurch' + i, () => {
        SND.dullBite && SND.dullBite(1.25);
        SND.wetSquelch && SND.wetSquelch(1);
        F.snips = i + 1;
        F.shake = 1.7;
        p.fxBy = -0.09;
        wetContact(F, i, 1);
        const tip = woundAt(F, Math.max(0.02, wTo - 0.06));
        juiceBurst(tip, p.color, 7, 0.9, 0.07 * Math.max(0.8, sc));
        if (!last) {
          setMood(p, 'agony', 0.6);
          p.contort = 1;
          p.contortHold = G.time + 0.45;
          SND.yelp && SND.yelp(p, i + 1);
        }
      });
    } else {
      // it stops there, shaking on the blades
      const e = tau - tR;
      open = oEnd;
      prog = wTo;
      jit = 0.5;
      F.trem = 1;
      F.endOpen = oEnd;
      if (!last && e > 0.29) once('cry' + i, () => {
        setMood(p, 'pain');
        if (bt.slip) SND.sobWail(p, 1.2);else SND.moan(p, 1.15);
      });
      if (last) {
        // the last of it will not cut: strands of it hold, it gets yanked off them
        const k = clamp(e / bt.rest);
        // It almost comes free, recoils, then catches once more before the last tug.
        st.rigid = 0.115 * smooth(k / 0.29) - 0.095 * smooth((k - 0.29) / 0.16) + 0.155 * easeIn(clamp((k - 0.58) / 0.4));
        jit = k < 0.45 ? 1.4 : k < 0.58 ? 0.1 : 1.85;
        F.shake = k < 0.45 ? 1.55 : k < 0.58 ? 0.45 : 1.95;
        once('yank', () => {
          setMood(p, 'strain');
          SND.stretchCreak(1);
          SND.yelp(p, i);
        });
        if (k >= 0.31) once('stuck', () => {
          setMood(p, 'pain');
          p.fxBy = -0.09;
          SND.moan(p, 1.3);
        });
        if (k >= 0.59) once('heave', () => {
          setMood(p, 'strain', 0.48);
          p.contort = 1;
          SND.stretchCreak(1.2);
        });
        if (k >= 0.96) once('free', () => {
          snapAllStrands(F);
          separate(F);
        });
      }
    }
    if (F.parts) return;
    F.cutW = Math.max((_F$cutW3 = F.cutW) !== null && _F$cutW3 !== void 0 ? _F$cutW3 : 0, Math.min(F.len, prog));
    const contact = pv + S.reach(Math.max(0.02, open));
    st.front = uAt(F, F.cutW);
    st.gap = F.K.gap;
    st.wedge = F.K.wedge * (tau > tP ? 1 : 0.4);
    st.wedgeU = uAt(F, clamp(F.cutW, 0, F.len));
    st.pinch = lerp(st.pinch, pinch, clamp(dt * 14));
    st.pinchU = uAt(F, clamp(Math.max(F.cutW, wFrom + 0.04), 0, F.len));
    if (jit) open += (Math.random() - 0.5) * 0.03 * jit;
    F.pin = seamLocal(F, uAt(F, clamp(contact, 0, F.len)), S.yPiv);
    sciPose(F, p, uAt(F, pv), open, jit, sc);
    F.shake = Math.max(0.4, F.shake - dt * 1.5);
    p.fxBy = lerp(p.fxBy || 0, 0, clamp(dt * 5));
    oozeOpen(F, dt, 5);
    if (st.pinch > 0.03 && Math.random() < dt * 4) {
      const w = woundAt(F, clamp(F.cutW + 0.02, 0.02, F.len - 0.02));
      juiceDrop(w, p.color, V3(rand(-0.5, 0.5), rand(0.2, 0.9), rand(-0.5, 0.5)), rand(0.04, 0.06) * Math.max(0.8, sc));
    } // squeezed out round the blades
  }
  function crackMore(p, chance) {
    // teeth ground so hard they crack, then break
    if (!G.rescue || p.binFace !== 0 || (p.crack || 0) >= 2 || Math.random() > chance) return;
    p.crack = (p.crack || 0) + 1;
    p.crackAt = G.time;
    SND.toothCrack && SND.toothCrack(p, p.crack);
    faceShards(p, p.crack);
  }

  // ---- tearing: a list of steps, each moving the front of the tear, how wide it stands open, and how far the halves have come apart ----
  // The halves part on the second pull, but are still linked until the last pull.
  function tearMain(F, dt) {
    const p = F.p,
      sc = G.cut.sc,
      st = F.split.st;
    const once = (k, fn) => {
      if (!F.fired.has(k)) {
        F.fired.add(k);
        fn();
      }
    };
    const tA2 = TEAR.a1 + TEAR.p1,
      tSplit = tA2 + TEAR.a2;
    const third = uAt(F, F.len * 0.33);
    if (!F.parts) {
      if (F.t < TEAR.a1) {
        // first pull: it strains against itself
        const k = F.t / TEAR.a1;
        F.shake = 0.5 + 0.9 * k;
        F.trem = 0.7 + 0.2 * k;
        p.contort = Math.max(p.contort || 0, 0.4 + 0.5 * k);
        if (F.t > 0.42) once('c1', () => {
          SND.crunch && SND.crunch(0.4);
          p.fxBy = -0.03;
        });
      } else if (F.t < tA2) {
        // 드득 — something gives; it stops, shaking
        once('t1', () => {
          SND.crunch && SND.crunch(1.05);
          SND.yelp && SND.yelp(p, 0);
          setMood(p, 'agony', 0.55);
          p.contort = 1;
          p.contortHold = G.time + 0.35;
          p.fxBy = -0.06;
          const w = seamPointWorld(F, third);
          w.y -= TOP * sc * 0.3;
          juiceBurst(w, p.color, 7, 0.8, 0.07 * Math.max(0.8, sc));
        });
        if (F.t > TEAR.a1 + 0.35) once('m1', () => {
          SND.moan && SND.moan(p, 1);
          setMood(p, 'pain');
        });
        F.trem = 1;
        F.shake = 1.15;
        oozeAt(F, third, dt, 6);
      } else {
        // second pull, until it comes apart
        const k = (F.t - tA2) / TEAR.a2;
        F.trem = 0.9;
        F.shake = 1 + 0.5 * k;
        p.contort = Math.max(p.contort || 0, 0.6 + 0.4 * k);
        once('a2', () => {
          setMood(p, 'strain');
          SND.tear && SND.tear(TEAR.a2);
        });
        if (k > 0.45) once('c2', () => {
          SND.crunch && SND.crunch(0.7);
          p.fxBy = -0.04;
        });
        if (F.t >= tSplit) {
          st.front = uAt(F, F.len);
          separate(F, true);
          F.tGap = F.t;
        }
      }
      p.fxBy = lerp(p.fxBy || 0, 0, clamp(dt * 6));
      if (!F.parts) {
        const gf = F.t < TEAR.a1 ? 0 : F.t < tA2 ? 0.38 + 0.1 * smooth((F.t - TEAR.a1) / TEAR.p1) : 0.48 + 0.47 * easeIn((F.t - tA2) / TEAR.a2);
        st.front = uAt(F, F.len * gf);
        st.dimple = gf ? 0.02 : 0.06 * smooth(F.t / TEAR.a1);
        st.gap = F.K.gap;
      }
      splitUpdate(F, dt);
      followWound(F, dt);
    } else {
      const g = F.t - F.tGap;
      if (F.echo && F.t >= F.echo.at) {
        SND.yelp(F.echo.q, 2);
        F.echo = null;
      }
      if (F.split.relax < 0) F.split.relax = 0;
      if (!F.split.done) {
        splitUpdate(F, dt);
        if (F.snapped && F.t - F.snapped > 0.34) splitEnd(F);
      }
      if (!F.snapped) {
        if (g < TEAR.p2) {
          // split, still held by strands: it stops again and shakes
          const gap = 0.07 * easeOut(g / 0.25);
          F.shake = 1.2;
          F.trem = 1;
          pushApart(F, gap, 0.02, 0.12 * easeOut(g / 0.25));
          if (g > 0.3) once('m2', () => {
            const fq = mainPart(F.parts);
            if (fq) {
              SND.moan && SND.moan(fq, 1.1);
              setMood(fq, 'pain');
            }
          });
          oozeOpen(F, dt, 8);
        } else {
          // the last pull: the strands stretch thin
          const k = clamp((g - TEAR.p2) / TEAR.a3),
            gap = 0.07 + 0.17 * easeIn(k);
          F.shake = 1.6;
          F.trem = 1;
          once('a3', () => {
            SND.tear && SND.tear(TEAR.a3);
            const fq = mainPart(F.parts);
            if (fq) {
              setMood(fq, 'strain');
              fq.contort = 0.9;
            }
          });
          pushApart(F, gap, 0.035, 0.12 + 0.33 * easeIn(k));
          if (k >= 1) {
            F.snapped = F.t;
            finishPull(F);
          }
        }
        followWound(F, dt);
      } else {
        const k = F.t - F.snapped;
        pushApart(F, 0.24 + 0.24 * easeOut(k / 0.25), 0, lerp(0.45, 1, smoother(k / 0.4)));
        F.shake = Math.max(0, 1.2 - k * 3);
        woundAftermath(F, k);
        followWound(F, dt);
        if (k > 1.8 && !F.done) finishCut(F);
      }
    }
  }
  function finishPull(F) {
    snapAllStrands(F);
    for (const q of F.parts) {
      q.fxArms = q.hasFace ? 'flail' : 'rest';
      if (!q.hasFace) continue;
      setMood(q, 'pain');
      setMood(q, 'agony', 1.05);
      q.contort = 1;
      q.contortHold = G.time + 0.8;
    }
    SND.rip();
    SND.scream(mainPart(F.parts));
  }
  function tearStepsBin(F) {
    const p = F.p,
      r = (a, b) => rand(a, b);
    const f1 = r(0.05, 0.09),
      f2 = r(0.24, 0.32),
      f3 = r(0.46, 0.56),
      f4 = r(0.8, 0.88);
    return [{
      d: r(0.9, 1.15),
      dimple: 0.055,
      ease: smooth,
      on: () => {
        setMood(p, 'strain');
        p.contort = 0.8;
        SND.stretchCreak && SND.stretchCreak(1);
        crackMore(p, 0.4);
      },
      shake: [0.5, 1.3]
    }, {
      d: 0.28,
      front: f1,
      gap: 0.34,
      dimple: 0.04,
      ease: easeOut,
      on: () => {
        SND.stretchCreak && SND.stretchCreak(0.6);
        SND.crunch && SND.crunch(0.35);
      },
      shake: [1.4, 1.2]
    },
    // barely: it will not go
    {
      d: 0.36,
      gap: 0.1,
      dimple: 0.03,
      ease: smooth,
      on: () => {
        setMood(p, 'pain');
      },
      shake: [1, 0.9]
    },
    // and closes up again
    {
      d: r(0.5, 0.7),
      on: () => {
        SND.sobWail ? SND.sobWail(p, 1) : SND.sob && SND.sob(p, 1.2);
      },
      shake: [0.9, 0.9]
    }, {
      d: 0.26,
      front: f2,
      gap: 0.55,
      ease: easeOut,
      on: () => {
        SND.tteudeukWet && SND.tteudeukWet(0.9);
        SND.yelp && SND.yelp(p, 0);
        setMood(p, 'agony', 0.5);
        p.contort = 1;
        tearSplash(F, 7);
      },
      shake: [1.6, 1.2]
    }, {
      d: 0.4,
      gap: 0.42,
      ease: smooth,
      on: () => {
        SND.moan && SND.moan(p, 1.1);
        setMood(p, 'pain');
      },
      ooze: 6,
      shake: [1.1, 1]
    }, {
      d: r(0.5, 0.7),
      on: () => {
        SND.sniffle && SND.sniffle(p);
        SND.binBreath(p, 1);
      },
      ooze: 5,
      shake: [1, 1]
    }, {
      d: r(1.0, 1.3),
      front: f3,
      gap: 0.7,
      creep: 4 + (Math.random() * 3 | 0),
      on: () => {
        setMood(p, 'strain');
        SND.groan && SND.groan(p);
        crackMore(p, 0.7);
      },
      ooze: 7,
      shake: [1.3, 1.4]
    },
    // creeps: it gives a bit at a time
    {
      d: r(0.4, 0.55),
      on: () => {
        setMood(p, 'pain');
        SND.sobWail ? SND.sobWail(p, 1.1) : SND.sob && SND.sob(p, 1.3);
      },
      ooze: 6,
      shake: [1.1, 1]
    }, {
      d: 0.3,
      front: f4,
      gap: 1,
      ease: easeOut,
      on: () => {
        SND.tteudeukWet && SND.tteudeukWet(1.35, 1);
        SND.yelp && SND.yelp(p, 2);
        setMood(p, 'agony', 0.7);
        p.contort = 1;
        p.contortHold = G.time + 0.5;
        tearSplash(F, 10);
        crackMore(p, 0.8);
      },
      shake: [1.8, 1.3]
    }, {
      d: r(0.35, 0.5),
      gap: 0.94,
      on: () => {
        SND.moan && SND.moan(p, 1.2);
      },
      ooze: 8,
      shake: [1.3, 1.1]
    }, {
      d: 0.42,
      front: 1,
      rigid: 0.05,
      gap: 1,
      ease: easeOut,
      on: () => {
        SND.binBreath(p, 2);
        SND.tteudeukWet && SND.tteudeukWet(1);
        setMood(p, 'strain');
        tearSplash(F, 6);
      },
      shake: [1.6, 1.3]
    }, {
      d: 0.57,
      rigid: 0.17,
      tilt: 0.09,
      ease: easeIn,
      on: () => {
        SND.stretchCreak(1.1);
        SND.groan(p);
      },
      ooze: 8,
      shake: [1.3, 1.65]
    }, {
      d: 0.18,
      rigid: 0.035,
      tilt: 0.01,
      gap: 0.65,
      ease: easeOut,
      on: () => {
        SND.yelp(p, 3);
        SND.tteudeukWet(0.72);
        p.fxBy = -0.08;
        setMood(p, 'agony', 0.4);
        p.contort = 1;
      },
      shake: [2, 0.65]
    }, {
      d: 1.03,
      on: () => {
        SND.sobWail(p, 1.3);
        SND.binBreath(p, 3, 0.37);
        setMood(p, 'pain');
      },
      ooze: 7,
      shake: [0.85, 0.35]
    }, {
      d: 0.68,
      rigid: 0.13,
      tilt: 0.06,
      gap: 1,
      ease: smooth,
      on: () => {
        SND.stretchCreak(1.15);
        SND.groan(p);
        setMood(p, 'strain');
        p.contortHold = G.time + 0.95;
        p.contort = 1;
      },
      ooze: 8,
      shake: [0.6, 1.75]
    }, {
      d: 0.61,
      rigid: 0.29,
      tilt: 0.11,
      ease: easeIn,
      end: () => {
        snapAllStrands(F);
        separate(F);
      },
      shake: [1.7, 2.1]
    }];
  }
  function tearSplash(F, n) {
    const L = openLen(F);
    if (L < 0.04) return;
    for (let i = 0; i < 2; i++) {
      const w = woundAt(F, rand(Math.max(0.02, L - 0.5), L - 0.01));
      juiceBurst(w, F.p.color, Math.ceil(n / 2), 0.95, 0.07 * Math.max(0.8, G.cut.sc));
    }
  }
  function tearRun(F, dt) {
    const p = F.p,
      st = F.split.st,
      steps = F.steps;
    let t = F.t,
      i = 0,
      t0 = 0;
    for (; i < steps.length; i++) {
      if (t < t0 + steps[i].d) break;
      t0 += steps[i].d;
    }
    if (i !== F.stepI) {
      // step boundaries: whatever the last one reached is where the next starts
      for (let j = Math.max(0, F.stepI); j < Math.min(i, steps.length); j++) {
        const s = steps[j];
        for (const k of ['front', 'gap', 'rigid', 'tilt', 'dimple']) if (s[k] !== undefined) F.from[k] = s[k];
        if (s.end) s.end();
        if (F.parts) return;
      }
      F.stepI = i;
      if (i >= steps.length) return;
      if (steps[i].on) steps[i].on();
    }
    if (i >= steps.length || F.parts) return;
    const s = steps[i],
      k = clamp((t - t0) / s.d),
      ease = s.ease || smooth;
    let e = ease(k);
    if (s.creep) {
      const n = s.creep,
        x = k * n,
        m = Math.floor(x),
        f = x - m;
      e = Math.min(1, (m + smooth((f - 0.72) / 0.28)) / n); // a bit at a time
      if (f > 0.75) F.fired.has('cr' + i + '_' + m) || (F.fired.add('cr' + i + '_' + m), SND.fiberPop && SND.fiberPop(1.4), SND.crunch && SND.crunch(0.3), p.fxBy = -0.03, F.shake = 1.5);
    }
    const val = key => s[key] === undefined ? F.from[key] : lerp(F.from[key], s[key], e);
    const front = val('front');
    st.front = uAt(F, front * F.len);
    st.gap = val('gap') * F.K.gap;
    st.rigid = val('rigid');
    st.tilt = val('tilt');
    st.dimple = val('dimple');
    if (s.dimple === undefined && F.from.dimple > 0) st.dimple = F.from.dimple * (1 - e) + 0.015 * e; // the dimple stays at the front of the tear, smaller
    if (s.shake) F.shake = lerp(s.shake[0], s.shake[1], k);
    F.trem = clamp(0.75 + 0.2 * k);
    p.contort = Math.max(p.contort || 0, 0.45);
    if (s.ooze) oozeOpen(F, dt, s.ooze);
    p.fxBy = lerp(p.fxBy || 0, 0, clamp(dt * 6));
  }

  // A second view of the same cut (ec502be). This only samples time. The
  // existing timeline still owns sounds, contact, separation and completion.
  function drawClassicCut(F, dt) {
    if (F.kind === 'tear') {
      if (!F.parts) {
        const f = clamp((F.split.st.front - F.ua) * F.dir / F.len);
        setGash(F, f, 0.22, dt, !dt);
      } else {
        const elapsed = F.t - F.tGap;
        if (!strands.length && (!F.snapped || F.t - F.snapped < 0.2)) buildClassicStrands(F);
        if (strands.length) updateClassicStrands(1 - clamp((elapsed - TEAR.p2) / TEAR.a3), F.snapped ? F.t - F.snapped : undefined);
      }
      return;
    }
    if (F.kind !== 'clean') return;
    if (!classicTool) {
      classicTool = buildClassicScissors();
      drawClassicCoat();
    }
    const tool = classicTool,
      sc = G.cut.sc;
    const v = F.seam.axis === 'v',
      t = F.t,
      entry = 0.5;
    let open,
      scale = 1.45 * sc;
    tool.visible = true;
    tool.rotation.set(Math.PI / 4, v ? -Math.PI / 2 : F.dir < 0 ? Math.PI : 0, 0, 'YXZ');
    if (F.parts) {
      const k = clamp((t - F.tSep) / 0.5),
        d = easeIn(k) * sc;
      if (k >= 1) {
        tool.visible = false;
        return;
      }
      tool.position.copy(F.oldExit);
      tool.position.y += d * 0.9;
      if (v) tool.position.z -= d * 1.4;else tool.position.x -= F.dir * d * 1.4;
      open = lerp(0.03, 0.6, smooth(k * 2));
      scale *= 1 - k * 0.5;
    } else {
      const i = clamp(Math.floor((t - entry) / BITE_T), 0, F.nSnip - 1);
      const tau = t - entry - i * BITE_T,
        bite = F.len / F.nSnip;
      const b1 = BITE.open,
        b2 = b1 + BITE.j1,
        b3 = b2 + BITE.s1,
        b4 = b3 + BITE.j2,
        b5 = b4 + BITE.s2,
        b6 = b5 + BITE.snap;
      let piv = i * bite - 0.12,
        close = 0,
        jit = 0;
      if (tau < 0) {
        const k = smooth(t / entry);
        open = lerp(0.2, 0.6, k);
        piv = lerp(-1.6, piv, k);
      } else if (tau < b1) {
        const k = smooth(tau / b1);
        open = lerp(i ? 0.03 : 0.6, 0.95, k);
        if (i) piv -= bite * (1 - k);
      } else if (tau < b2) {
        const k = easeIn((tau - b1) / BITE.j1);
        open = lerp(0.95, 0.7, k);
        close = 0.3 * k;
      } else if (tau < b3) {
        open = 0.7;
        close = 0.3;
        jit = 1;
      } else if (tau < b4) {
        const k = easeIn((tau - b3) / BITE.j2);
        open = lerp(0.7, 0.42, k);
        close = 0.3 + 0.32 * k;
      } else if (tau < b5) {
        open = 0.42;
        close = 0.62;
        jit = 1.3;
      } else if (tau < b6) {
        const k = (tau - b5) / BITE.snap;
        open = lerp(0.42, 0.03, k);
        close = 0.62 + 0.38 * k;
      } else {
        open = 0.03;
        close = 1;
        jit = 0.6;
      }
      tool.position.copy(seamPointWorld(F, uAt(F, piv), (0.02 + TOP) / 2));
      // Reuse the shake phase, even when switching multiple times while paused.
      tool.position.x += Math.sin(t * 137) * 0.008 * jit * sc;
      tool.position.y += Math.sin(t * 193) * 0.006 * jit * sc;
      tool.position.z += Math.sin(t * 109) * 0.008 * jit * sc;
      open += Math.sin(t * 179) * 0.015 * jit;
      scale *= clamp(t / 0.25, 0.01, 1);
      setGash(F, (i + close) / F.nSnip, 0.15, dt, true);
    }
    tool.scale.setScalar(scale);
    const [a, b] = tool.userData.halves;
    a.rotation.y = clamp(open, 0.02, 1) * 0.5;
    b.rotation.y = -a.rotation.y;
  }
  function refreshCutArt() {
    var _G$guide2;
    const c = G.cut;
    if (guideObjs !== null && guideObjs !== void 0 && guideObjs.seam && (_G$guide2 = G.guide) !== null && _G$guide2 !== void 0 && (_G$guide2 = _G$guide2.p) !== null && _G$guide2 !== void 0 && _G$guide2.m) {
      dropMesh(guideObjs.seam);
      guideObjs.seam = seamRibbon(G.guide.p, G.guide.seam, true);
    }
    if (c !== null && c !== void 0 && c.preview) {
      var _c$stroke, _c$guideSeam, _c$p;
      const seam = ((_c$stroke = c.stroke) === null || _c$stroke === void 0 ? void 0 : _c$stroke.seam) || ((_c$guideSeam = c.guideSeam) === null || _c$guideSeam === void 0 ? void 0 : _c$guideSeam.seam);
      if (seam && (_c$p = c.p) !== null && _c$p !== void 0 && _c$p.m) {
        clearCutPreview();
        c.preview = seamRibbon(c.p, seam, !c.stroke);
      }
    }
    if (classicFx && c !== null && c !== void 0 && c.fx) drawClassicCut(c.fx, 0);
  }
  function separateFriendly(F) {
    const parts = performCut(F.p, F.seam);
    F.parts = parts;
    F.tSep = F.t;
    for (const q of parts) {
      q.state = 'cutfx';
      q.fxBase = q.wp.clone();
      q.fxArms = 'rest';
      if (q.hasFace) setMood(q, 'cheer', 0.9);
    }
    const at = parts[0] && parts[0].wp ? parts[0].wp.clone() : V3(0, BOARD.surf, 0);
    sparkBurst(at.clone().setY(BOARD.surf + 0.45), 18, 0.45, 0.38);
    SND.chime && SND.chime();
  }
  function updateFriendlyCut(F, dt) {
    const p = F.p;
    if (!F.parts) {
      if (!p || !p.m) return;
      const travel = clamp((F.t - 0.18) / 0.95);
      const u = lerp(F.ua, F.dir > 0 ? F.u1 : F.u0, travel);
      const open = 0.18 + 0.55 * (0.5 + 0.5 * Math.sin(F.t * 16));
      if (SCI) SCI.visible = true;
      sciPose(F, p, u, open, 0, G.cut.sc);
      if (SCI) SCI.scale.multiplyScalar(1.7);
      const snipAt = Math.floor(travel * F.nSnip);
      if (snipAt > F.snips && snipAt <= F.nSnip) {
        F.snips = snipAt;
        SND.snip && SND.snip(p);
        SND.plip && SND.plip();
        sparkBurst(seamPointWorld(F, u), 6, 0.18, 0.28);
      }
      if (travel >= 1) separateFriendly(F);
      return;
    }
    const kk = F.t - F.tSep;
    if (SCI) {
      SCI.position.y += dt * 1.4;
      if (kk > 0.35) SCI.visible = false;
    }
    pushApart(F, 0.22 * easeOut(kk / 0.28), 0, 0);
    if (kk > 0.8 && !F.done) finishCut(F);
  }
  function updateCutFx(dt) {
    const c = G.cut;
    if (!c || c.mode !== 'anim') return;
    const F = c.fx;
    F.t += dt;
    if (F.friendly) {
      updateFriendlyCut(F, dt);
      return;
    }
    if (F.kind === 'tear') {
      tearMain(F, dt);
      return;
    }
    if (!F.parts) {
      if (F.style === 'scissors') {
        if (F.kind === 'rusty') sciRusty(F, dt);else sciClean(F, dt);
      } else tearRun(F, dt);
      if (!F.parts) {
        splitUpdate(F, dt);
        followWound(F, dt);
        return;
      }
    }
    // apart: the halves fall open like a split fruit and it screams
    const kk = F.t - F.tSep,
      k = clamp(kk / 0.5),
      sc = c.sc;
    if (F.style === 'scissors' && SCI) {
      // out of the cut the way they are standing, up through the gap, and only then back and away
      if (!F.sciOut) F.sciOut = {
        pos: SCI.position.clone(),
        lift: V3(0, 0, 1).applyQuaternion(SCI.quaternion),
        back: V3(-1, 0, 0).applyQuaternion(SCI.quaternion),
        mir: F.sg && F.sg.mir || 1
      }; // straight up the blades' own plane, then back the way they came
      const up = easeOut(clamp(kk / 0.32)) * 1.05 * sc,
        back = easeIn(clamp((kk - 0.24) / 0.5)) * 1.4 * sc;
      SCI.position.copy(F.sciOut.pos).addScaledVector(F.sciOut.lift, up).addScaledVector(F.sciOut.back, back).add(V3(0, back * 0.35, 0));
      setScissors(lerp(0.03, 0.6, smooth((kk - 0.3) / 0.3)));
      {
        const k = sc * 1.45 * (1 - 0.5 * clamp((kk - 0.3) / 0.5));
        SCI.scale.set(k, k * F.sciOut.mir, k);
      }
      if (kk > 0.85) SCI.visible = false;
    }
    pushApart(F, 0.44 * easeOut(kk / 0.35), 0, smoother(kk / 0.45));
    F.trem = 1;
    if (F.split && F.split.sci) {
      F.split.sci.w = 1 - smooth(kk / 0.22);
      if (F.split.sci.w <= 0) F.split.sci = null;
    } // the halves have fallen apart: the room for the blades is no longer needed
    if (F.split && !F.split.done) {
      if (F.split.relax < 0) F.split.relax = 0;
      splitUpdate(F, dt);
      if (F.split.relax > 1.1) splitEnd(F);
    }
    if (F.style === 'tear' && kk < 0.5) oozeOpen(F, dt, 10);
    if (F.echo && F.t >= F.echo.at) {
      if (F.echo.q.m) SND.yelp(F.echo.q, 2);
      F.echo = null;
    }
    const after = kk - (G.rescue ? 0.4 : 0);
    woundAftermath(F, after);
    followWound(F, dt);
    if (after > 2 && !F.done) finishCut(F);
  }

  // how far along the seam a point the finger touched lies (for which way the cut goes)
  function strokeU(p, axis, pt) {
    const r = p.m.root.position,
      s = p.sc;
    return axis === 'v' ? (pt.z - r.z) / s : (pt.x - r.x) / s;
  }

  /* ---------- 9c. faces down in the bin: the same drawing, but nothing held back ----------
     Only a block being cut in the bin wears these. Each one takes it its own way: one grinds its teeth until they crack and
     break, one sobs with tears and snot running, one screams itself into fainting with its eyes rolled back. */
  Object.assign(MOODS, {
    clench0: {
      bin: 1,
      eyes: 'crushHard',
      brows: 'knit',
      mouth: 'clench',
      crack: 0,
      flush: 1,
      vein: 1,
      wrinkle: 1,
      sweat: 1
    },
    clench1: {
      bin: 1,
      eyes: 'crushHard',
      brows: 'knit',
      mouth: 'clench',
      crack: 1,
      flush: 1,
      vein: 1,
      wrinkle: 1,
      sweat: 1
    },
    clench2: {
      bin: 1,
      eyes: 'crushHard',
      brows: 'knit',
      mouth: 'clench',
      crack: 2,
      flush: 1,
      vein: 1,
      wrinkle: 1,
      sweat: 1
    },
    howl: {
      bin: 1,
      eyes: 'crushHard',
      brows: 'knit',
      mouth: 'howlBig',
      flush: 1,
      vein: 1,
      wrinkle: 1,
      fling: 1
    },
    sob: {
      bin: 1,
      eyes: 'sobShut',
      brows: 'sobBrow',
      mouth: 'wail',
      flush: 0.85,
      nose: 1,
      wet: 1,
      river: 1,
      snot: 1
    },
    sniff: {
      bin: 1,
      eyes: 'sobShut',
      brows: 'sobBrow',
      mouth: 'quiver',
      flush: 0.45,
      nose: 1,
      wet: 0.7,
      river: 0.55,
      snot: 0.6
    },
    rollback: {
      bin: 1,
      eyes: 'rolledHard',
      brows: 'none',
      mouth: 'foam',
      pale: 1,
      sweat: 1,
      foamFx: 1,
      twitch: 0
    },
    rollback2: {
      bin: 1,
      eyes: 'rolledHard',
      brows: 'none',
      mouth: 'foam',
      pale: 1,
      sweat: 1,
      foamFx: 1,
      twitch: 1
    }
  });
  // which face a block cut in the bin shows for what the cut makes it feel
  function binMood(p, mood) {
    if (!G.rescue || !(p.binFace >= 0)) return mood;
    const f = p.binFace,
      cr = Math.min(2, p.crack || 0);
    if (mood === 'strain') return f === 0 ? 'clench' + cr : 'clench0';
    if (mood === 'agony') return 'howl';
    if (mood === 'pain') return f === 2 && (p.painN = p.painN || 0) >= 0 && Math.sin(G.time * 0.7 + p.seed) > 0.2 ? 'rollback' : f === 0 && cr ? 'clench' + cr : 'sob';
    if (mood === 'rolled') return 'rollback';
    if (mood === 'hurt' || mood === 'bitter' || mood === 'weak') return 'sniff';
    return mood;
  }
  function shownMood(p) {
    let m = binMood(p, curMood(p));
    if (m === 'rollback' && (G.time * 7.3 + (p.seed || 0) * 3) % 4 < 0.55) m = 'rollback2'; // the lids twitch
    return m;
  }
  function drawFaceBin(c, M) {
    const {
        eyeX,
        eyeY
      } = FACE,
      ink = '#2a1d15',
      mx = 128,
      my = 154;
    if (M.flush) softOval(c, 128, 101, 128, 91, [[0, `rgba(226,34,40,${0.36 * M.flush})`], [0.08, `rgba(226,34,40,${0.36 * M.flush})`], [0.75, `rgba(226,34,40,${0.2 * M.flush})`], [1, 'rgba(226,34,40,0)']]);
    if (M.pale) {
      softOval(c, 128, 100, 128, 92, [[0, 'rgba(206,222,204,.6)'], [0.08, 'rgba(206,222,204,.6)'], [0.7, 'rgba(184,204,192,.4)'], [1, 'rgba(184,204,192,0)']]);
      c.fillStyle = 'rgba(96,62,104,.3)';
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(128 + s * eyeX, eyeY + 32, 36, 15, 0, 0, TAU);
        c.fill();
      }
    }
    // eyes
    for (const s of [-1, 1]) {
      const x = 128 + s * eyeX,
        y = eyeY;
      if (M.eyes === 'crushHard') {
        // shut as hard as it can go, the whole eye pulled into creases
        c.strokeStyle = ink;
        c.lineWidth = 13;
        c.beginPath();
        c.moveTo(x + s * 29, y - 24);
        c.lineTo(x - s * 18, y + 1);
        c.lineTo(x + s * 29, y + 26);
        c.stroke();
        c.lineWidth = 4.5;
        for (const k of [-1.5, -0.5, 0.5, 1.5]) {
          c.beginPath();
          c.moveTo(x + s * (36 + Math.abs(k) * 2), y + k * 12);
          c.lineTo(x + s * (52 + Math.abs(k) * 3), y + k * 19);
          c.stroke();
        } // crow's feet
        c.lineWidth = 4;
        for (const d of [34, 42]) {
          c.beginPath();
          c.moveTo(x - s * 22, y + d - 6);
          c.quadraticCurveTo(x + s * 4, y + d + 4, x + s * 26, y + d - 4);
          c.stroke();
        } // the cheek shoved up under it
        c.beginPath();
        c.moveTo(x - s * 8, y - 33);
        c.quadraticCurveTo(x + s * 8, y - 39, x + s * 22, y - 33);
        c.stroke();
      } else if (M.eyes === 'sobShut') {
        // squeezed shut, crying: the lid bowed down hard, tears welling along it
        c.strokeStyle = ink;
        c.lineWidth = 11;
        c.beginPath();
        c.moveTo(x - 27, y + 4);
        c.quadraticCurveTo(x, y - 18, x + 27, y + 4);
        c.stroke();
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(x - 20, y + 16);
        c.quadraticCurveTo(x, y + 6, x + 20, y + 16);
        c.stroke();
        for (const k of [-1, 0, 1]) {
          c.beginPath();
          c.moveTo(x + s * 32, y + 2 + k * 10);
          c.lineTo(x + s * 44, y + 4 + k * 15);
          c.stroke();
        }
        if (M.wet) {
          // the wet line of tears along the lashes, catching the light
          c.fillStyle = `rgba(120,200,255,${0.75 * M.wet})`;
          c.beginPath();
          c.ellipse(x, y + 8, 28, 8, 0, 0, TAU);
          c.fill();
          c.fillStyle = 'rgba(255,255,255,.85)';
          c.beginPath();
          c.ellipse(x - 10, y + 6, 7, 2.6, -0.2, 0, TAU);
          c.fill();
          c.beginPath();
          c.arc(x + 12, y + 9, 2.2, 0, TAU);
          c.fill();
        }
      } else if (M.eyes === 'rolledHard') {
        // gone back: all white and bloodshot, the lids fluttering
        const rx = 35,
          ry = 40,
          lid = M.twitch ? s > 0 ? 18 : 6 : s > 0 ? 8 : 12;
        c.save();
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, TAU);
        c.clip();
        c.fillStyle = '#fbf3e6';
        c.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 2 + 4);
        const g = c.createRadialGradient(x, y + 8, 5, x, y + 2, rx + 8);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(222,96,96,.7)');
        c.fillStyle = g;
        c.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 2 + 4);
        const r = rngFrom(s > 0 ? 177 : 178);
        c.strokeStyle = 'rgba(190,30,44,.85)';
        for (let i = 0; i < 13; i++) {
          const a = i / 13 * TAU + r() * 0.4;
          let px = x + Math.cos(a) * rx,
            py = y + Math.sin(a) * ry;
          c.lineWidth = 1.3 + r() * 1.4;
          c.beginPath();
          c.moveTo(px, py);
          for (let j = 0; j < 5; j++) {
            px += (x - px) * 0.2 + (r() - 0.5) * 10;
            py += (y - py) * 0.2 + (r() - 0.5) * 10;
            c.lineTo(px, py);
          }
          c.stroke();
        }
        if (M.twitch) {
          c.fillStyle = '#4a3020';
          c.beginPath();
          c.arc(x + s * 8, y - ry - 2, 14, 0, TAU);
          c.fill();
        } // a flicker of the iris coming back down
        c.fillStyle = 'rgba(70,40,40,.25)';
        c.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, lid + 4);
        c.restore();
        c.strokeStyle = ink;
        c.lineWidth = 5;
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, TAU);
        c.stroke();
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(x - rx + 3, y - ry + lid + 4);
        c.quadraticCurveTo(x, y - ry + lid - 6, x + rx - 3, y - ry + lid + 4);
        c.stroke();
      }
    }
    // brows
    c.strokeStyle = ink;
    for (const s of [-1, 1]) {
      const x = 128 + s * eyeX;
      c.beginPath();
      if (M.brows === 'knit') {
        c.lineWidth = 12;
        c.moveTo(x + s * 32, 40);
        c.bezierCurveTo(x + s * 12, 34, x - s * 4, 30, x - s * 24, 16);
      } else if (M.brows === 'sobBrow') {
        c.lineWidth = 9;
        c.moveTo(x + s * 30, 44);
        c.lineTo(x + s * 18, 36);
        c.lineTo(x + s * 8, 38);
        c.lineTo(x - s * 4, 28);
        c.lineTo(x - s * 18, 14);
      } // shaking, the inner ends pulled right up
      c.stroke();
    }
    if (M.brows === 'knit') {
      c.lineWidth = 4.5;
      c.beginPath();
      for (const dx of [-9, 0, 9]) {
        c.moveTo(128 + dx, 14 + Math.abs(dx));
        c.lineTo(128 + dx * 0.7, 44);
      }
      c.stroke();
    }
    if (M.wrinkle) {
      c.lineWidth = 4;
      c.beginPath();
      for (const [y, w] of [[100, 12], [109, 16], [118, 11]]) {
        c.moveTo(128 - w, y);
        c.quadraticCurveTo(128, y - 4, 128 + w, y);
      }
      c.stroke();
    } // the nose screwed up
    if (M.vein) {
      // a vein standing out on the temple
      const vx = s => 128 + s * 104;
      c.lineCap = 'round';
      for (const [col, w] of [['rgba(110,40,120,.9)', 7], ['rgba(170,90,190,.7)', 3]]) {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(vx(1) - 2, 4);
        c.bezierCurveTo(vx(1) + 8, 18, vx(1) - 10, 26, vx(1) + 2, 44);
        c.moveTo(vx(1) + 2, 24);
        c.quadraticCurveTo(vx(1) + 14, 30, vx(1) + 16, 40);
        c.stroke();
      }
    }
    // nose: only a crying face has one, red and running
    if (M.nose) {
      c.fillStyle = 'rgba(235,70,80,.55)';
      c.beginPath();
      c.ellipse(128, 122, 20, 14, 0, 0, TAU);
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(118, 112);
      c.quadraticCurveTo(114, 128, 124, 130);
      c.moveTo(138, 112);
      c.quadraticCurveTo(142, 128, 132, 130);
      c.stroke();
      c.fillStyle = '#3a1a14';
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(128 + s * 8, 128, 4.5, 3.2, 0, 0, TAU);
        c.fill();
      }
    }
    // mouth
    c.lineJoin = 'round';
    c.strokeStyle = ink;
    if (M.mouth === 'clench') {
      // lips pulled right back, both rows of teeth ground together, the gums showing
      const L = mx - 58,
        R = mx + 58,
        T = my - 26,
        B = my + 24;
      roundRectPath(c, L, T, R - L, B - T, 18);
      c.fillStyle = '#4a1414';
      c.fill();
      c.save();
      roundRectPath(c, L, T, R - L, B - T, 18);
      c.clip();
      c.fillStyle = '#e98a93';
      c.fillRect(L, T, R - L, 11);
      c.fillRect(L, B - 10, R - L, 10); // gums
      const r = rngFrom(4321),
        up = [],
        lo = [];
      for (let i = 0; i < 8; i++) {
        const x0 = L + 4 + i * 13.6,
          w = 13;
        up.push([x0, T + 9, w, my - 1 - (T + 9) + (r() - 0.5) * 2]);
        lo.push([x0 + 3, my + 1, w, B - 9 - (my + 1) + (r() - 0.5) * 2]);
      }
      const tooth = ([x, y, w, h], top) => {
        c.beginPath();
        if (top) {
          c.moveTo(x, y);
          c.lineTo(x + w, y);
          c.lineTo(x + w - 1, y + h - 3);
          c.quadraticCurveTo(x + w / 2, y + h + 1, x + 1, y + h - 3);
        } else {
          c.moveTo(x + 1, y + 3);
          c.quadraticCurveTo(x + w / 2, y - 1, x + w - 1, y + 3);
          c.lineTo(x + w, y + h);
          c.lineTo(x, y + h);
        }
        c.closePath();
        c.fillStyle = '#fbf6e8';
        c.fill();
        c.lineWidth = 1.8;
        c.strokeStyle = 'rgba(90,60,50,.55)';
        c.stroke();
      };
      up.forEach(t => tooth(t, true));
      lo.forEach(t => tooth(t, false));
      if (M.crack >= 1) {
        // cracked: hairlines across the front teeth
        c.strokeStyle = 'rgba(40,24,18,.9)';
        c.lineWidth = 2;
        for (const [x, y, w, h] of [up[2], up[5], lo[3]]) {
          c.beginPath();
          c.moveTo(x + w * 0.3, y + 1);
          c.lineTo(x + w * 0.6, y + h * 0.35);
          c.lineTo(x + w * 0.35, y + h * 0.6);
          c.lineTo(x + w * 0.7, y + h - 1);
          c.moveTo(x + w * 0.6, y + h * 0.35);
          c.lineTo(x + w * 0.95, y + h * 0.5);
          c.stroke();
        }
        c.fillStyle = '#4a1414';
        c.beginPath();
        c.moveTo(up[4][0] + 13, up[4][1] + up[4][3] - 7);
        c.lineTo(up[4][0] + 6, up[4][1] + up[4][3] + 1);
        c.lineTo(up[4][0] + 13, up[4][1] + up[4][3] + 1);
        c.fill(); // a corner chipped off
      }
      if (M.crack >= 2) {
        // broken: a front tooth snapped in half, another split, blood at the gum
        c.fillStyle = '#4a1414';
        const [x, y, w, h] = up[3];
        c.beginPath();
        c.moveTo(x - 1, y + h * 0.38);
        c.lineTo(x + w * 0.35, y + h * 0.52);
        c.lineTo(x + w * 0.6, y + h * 0.3);
        c.lineTo(x + w + 1, y + h * 0.45);
        c.lineTo(x + w + 1, y + h + 2);
        c.lineTo(x - 1, y + h + 2);
        c.closePath();
        c.fill();
        const [x2, y2, w2, h2] = lo[5];
        c.beginPath();
        c.moveTo(x2 + w2 * 0.5, y2 - 1);
        c.lineTo(x2 + w2 * 0.2, y2 + h2 * 0.6);
        c.lineTo(x2 + w2 * 0.55, y2 + h2 + 1);
        c.lineTo(x2 + w2 * 0.75, y2 + h2 * 0.4);
        c.closePath();
        c.fill();
        c.fillStyle = 'rgba(196,22,40,.9)';
        c.beginPath();
        c.ellipse(x + w / 2, T + 9, 11, 5, 0, 0, TAU);
        c.fill(); // blood where it broke
        c.beginPath();
        c.moveTo(x + w * 0.4, y + 4);
        c.quadraticCurveTo(x + w * 0.2, my + 8, x + w * 0.5, B - 4);
        c.lineWidth = 4;
        c.strokeStyle = 'rgba(196,22,40,.85)';
        c.stroke();
      }
      c.fillStyle = 'rgba(20,6,6,.9)';
      c.fillRect(L, my - 1.5, R - L, 3); // the line where they grind
      c.restore();
      c.lineWidth = 7;
      roundRectPath(c, L, T, R - L, B - T, 18);
      c.stroke();
      c.lineWidth = 5;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(mx + s * 62, my - 12);
        c.lineTo(mx + s * 72, my - 24);
        c.moveTo(mx + s * 62, my + 12);
        c.lineTo(mx + s * 73, my + 26);
      }
      c.stroke(); // strain lines at the corners
    } else if (M.mouth === 'howlBig') {
      // screaming with everything: jaw dropped as far as it goes
      c.beginPath();
      c.moveTo(mx - 34, my - 34);
      c.quadraticCurveTo(mx, my - 44, mx + 34, my - 34);
      c.quadraticCurveTo(mx + 58, my + 4, mx + 44, my + 36);
      c.quadraticCurveTo(mx, my + 50, mx - 44, my + 36);
      c.quadraticCurveTo(mx - 58, my + 4, mx - 34, my - 34);
      c.closePath();
      c.fillStyle = '#360c0c';
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = '#fbf6e8';
      c.beginPath();
      c.moveTo(mx - 40, my - 46);
      c.lineTo(mx + 40, my - 46);
      c.lineTo(mx + 38, my - 26);
      c.quadraticCurveTo(mx, my - 19, mx - 38, my - 26);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(90,60,50,.6)';
      c.lineWidth = 2;
      c.beginPath();
      for (const dx of [-24, -9, 6, 21]) {
        c.moveTo(mx + dx, my - 42);
        c.lineTo(mx + dx + 1, my - 23);
      }
      c.stroke();
      c.fillStyle = '#e87483';
      c.beginPath();
      c.moveTo(mx - 6, my - 24);
      c.quadraticCurveTo(mx, my - 6, mx + 6, my - 24);
      c.fill(); // the uvula
      c.fillStyle = '#ff6f7e';
      c.beginPath();
      c.ellipse(mx + 2, my + 38, 34, 18, -0.05, 0, TAU);
      c.fill();
      c.strokeStyle = '#c03c4e';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(mx + 2, my + 24);
      c.lineTo(mx + 2, my + 40);
      c.stroke();
      c.fillStyle = '#fbf6e8';
      for (const dx of [-30, 18]) {
        c.fillRect(mx + dx, my + 30, 11, 9);
      } // a couple of lower teeth
      c.restore();
      c.lineWidth = 8;
      c.strokeStyle = ink;
      c.stroke();
      c.strokeStyle = 'rgba(170,215,245,.85)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(mx - 30, my - 28);
      c.quadraticCurveTo(mx - 36, my + 4, mx - 31, my + 30);
      c.stroke(); // spit strung across
    } else if (M.mouth === 'wail') {
      // 으아앙: wide at the bottom, the lower lip shaking
      c.beginPath();
      c.moveTo(mx - 26, my - 16);
      c.quadraticCurveTo(mx, my - 24, mx + 26, my - 16);
      c.lineTo(mx + 42, my + 22);
      for (let i = 0; i <= 6; i++) c.lineTo(mx + 42 - i * 14, my + 26 + (i % 2 ? 5 : 0));
      c.closePath();
      c.fillStyle = '#3c1010';
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = '#fbf6e8';
      c.beginPath();
      c.moveTo(mx - 28, my - 26);
      c.lineTo(mx + 28, my - 26);
      c.lineTo(mx + 27, my - 10);
      c.quadraticCurveTo(mx, my - 5, mx - 27, my - 10);
      c.closePath();
      c.fill();
      c.fillStyle = '#ff6f7e';
      c.beginPath();
      c.ellipse(mx, my + 26, 28, 13, 0, 0, TAU);
      c.fill();
      c.restore();
      c.lineWidth = 7.5;
      c.strokeStyle = ink;
      c.stroke();
      c.strokeStyle = 'rgba(180,220,250,.9)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(mx + 20, my - 14);
      c.quadraticCurveTo(mx + 24, my + 2, mx + 27, my + 20);
      c.stroke();
    } else if (M.mouth === 'quiver') {
      // pressed shut and wobbling, about to go again
      c.lineWidth = 6.5;
      c.beginPath();
      c.moveTo(mx - 26, my + 8);
      for (let i = 1; i <= 6; i++) c.quadraticCurveTo(mx - 26 + i * 8.7 - 4.3, my + (i % 2 ? -6 : 4) - Math.sin(i / 6 * Math.PI) * 8, mx - 26 + i * 8.7, my + 2 - Math.sin(i / 6 * Math.PI) * 9);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(mx - 12, my + 14);
      c.quadraticCurveTo(mx, my + 20, mx + 12, my + 14);
      c.stroke();
    } else if (M.mouth === 'foam') {
      // jaw hanging, frothing at the mouth
      c.beginPath();
      c.ellipse(mx + 4, my + 4, 30, 22, 0.08, 0, TAU);
      c.fillStyle = '#3c1010';
      c.fill();
      c.lineWidth = 7;
      c.strokeStyle = ink;
      c.stroke();
      const r = rngFrom(66);
      c.lineWidth = 2.2;
      c.strokeStyle = 'rgba(150,170,190,.8)';
      for (let i = 0; i < 26; i++) {
        const a = r() * TAU,
          d = 24 + r() * 10,
          x = mx + 4 + Math.cos(a) * d * 1.05,
          y = my + 4 + Math.sin(a) * d * 0.75;
        c.fillStyle = `rgba(255,255,255,${0.8 + r() * 0.2})`;
        c.beginPath();
        c.arc(x, y, 3 + r() * 6, 0, TAU);
        c.fill();
        c.stroke();
      }
      c.fillStyle = 'rgba(255,255,255,.95)';
      c.beginPath();
      c.ellipse(mx - 22, my + 24, 9, 14, 0.3, 0, TAU);
      c.fill();
    }
    if (M.sweat) {
      const x = 226,
        y = 20;
      c.fillStyle = '#a9dcff';
      c.strokeStyle = '#3f8fd0';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x, y - 18);
      c.quadraticCurveTo(x + 13, y + 1, x + 9, y + 7);
      c.arc(x, y + 5, 10, 0.2, Math.PI - 0.2);
      c.quadraticCurveTo(x - 13, y + 1, x, y - 18);
      c.fill();
      c.stroke();
    }
  }

  /* ---- what runs, bubbles and flies off a face in the bin, in 3D on top of the drawing ---- */
  const FFX = {
    tear: new THREE.MeshStandardMaterial({
      color: 0xa6dbff,
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.78,
      envMap: ENV,
      envMapIntensity: 1.3,
      emissive: 0x0c2a44,
      depthWrite: false
    }),
    snot: new THREE.MeshStandardMaterial({
      color: 0xc8d98c,
      roughness: 0.06,
      metalness: 0,
      transparent: true,
      opacity: 0.86,
      envMap: ENV,
      envMapIntensity: 1.1,
      emissive: 0x1a2208
    }),
    bubble: new THREE.MeshStandardMaterial({
      color: 0xeef6d0,
      roughness: 0.02,
      metalness: 0,
      transparent: true,
      opacity: 0.38,
      envMap: ENV,
      envMapIntensity: 1.8,
      depthWrite: false
    }),
    foam: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0
    }),
    shard: new THREE.MeshStandardMaterial({
      color: 0xfbf4e2,
      roughness: 0.3,
      metalness: 0,
      envMap: ENV,
      envMapIntensity: 0.5
    })
  };
  ENV_USERS.push(FFX.tear, FFX.snot, FFX.bubble, FFX.shard);
  const TUBE_SEG = 14,
    TUBE_RAD = 6;
  const TUBE_IDX = (() => {
    const idx = [];
    for (let j = 0; j < TUBE_SEG; j++) for (let k = 0; k < TUBE_RAD; k++) {
      const a = j * TUBE_RAD + k,
        b = j * TUBE_RAD + (k + 1) % TUBE_RAD,
        c = a + TUBE_RAD,
        d = b + TUBE_RAD;
      idx.push(a, c, b, b, c, d);
    }
    return idx;
  })();
  function fpx(x, y) {
    return [x / 256 - 0.5, (y / 192 - 0.5) * 0.75];
  } // face picture px → face plane coords
  function newTube(mat, g) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((TUBE_SEG + 1) * TUBE_RAD * 3), 3));
    geo.setIndex(TUBE_IDX);
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = 3;
    g.add(m);
    return m;
  }
  // a flattened wet tube lying on the face along a curve, thicker where a drop is running down it
  function layTube(m, path, radAt, flat) {
    const arr = m.geometry.attributes.position.array;
    for (let j = 0; j <= TUBE_SEG; j++) {
      const t = j / TUBE_SEG,
        [x, z] = path(t),
        [x2, z2] = path(Math.min(1, t + 0.02)),
        [x1, z1] = path(Math.max(0, t - 0.02));
      let tx = x2 - x1,
        tz = z2 - z1;
      const l = Math.hypot(tx, tz) || 1;
      tx /= l;
      tz /= l;
      const nx = -tz,
        nz = tx,
        r = radAt(t);
      for (let k = 0; k < TUBE_RAD; k++) {
        const a = k / TUBE_RAD * TAU,
          ca = Math.cos(a) * r,
          sa = Math.max(-0.2, Math.sin(a)) * r * flat,
          o = (j * TUBE_RAD + k) * 3;
        arr[o] = x + nx * ca;
        arr[o + 1] = 0.002 + sa + r * flat * 0.2;
        arr[o + 2] = z + nz * ca;
      }
    }
    m.geometry.attributes.position.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }
  const BALL = new THREE.SphereGeometry(1, 12, 9);
  // the face, or the bits of it on the halves of a block being cut: each carries its own tears and the rest
  function faceHosts(m) {
    return m.faceDecals || (m.face ? [m.face] : []);
  }
  function hostFrame(f) {
    // where the face picture lies, in the frame of what the face is on
    const u = f.userData;
    if (u.decal) {
      const s = u.spec,
        k = u.cur;
      return {
        x: s.cx,
        z: s.cz,
        sx: s.w * k.sx,
        sz: s.w * k.sz,
        rot: k.rot,
        spec: s
      };
    }
    return {
      x: f.position.x,
      z: f.position.z,
      sx: f.scale.x,
      sz: f.scale.z,
      rot: f.rotation.y,
      spec: null
    };
  }
  // how far along a path on the face it stays on the piece (all the way, on a whole face)
  function pathOn(sp, path, m) {
    if (!sp) return 1;
    for (let k = 0; k <= 20; k++) {
      const q = k / 20,
        [u, v] = path(q);
      if (!sp.clearUV(u, v, m)) return k ? (k - 1) / 20 : 0;
    }
    return 1;
  } // (it stops short of the cut)
  function faceFxOf(p, f) {
    const u = f.userData;
    if (u.ffx) return u.ffx;
    const g = new THREE.Group();
    (f.parent || p.m.body).add(g);
    const X = u.ffx = {
      g,
      amt: {
        river: 0,
        snot: 0,
        foam: 0
      },
      t: Math.random() * 10,
      rivers: [],
      snot: [],
      pools: [],
      bubble: null,
      bubR: 0,
      foam: [],
      fling: 0
    };
    for (const s of [-1, 1]) {
      X.rivers.push(newTube(FFX.tear, g));
      const pool = new THREE.Mesh(BALL, FFX.tear);
      pool.renderOrder = 3;
      g.add(pool);
      X.pools.push(pool);
      X.snot.push(newTube(FFX.snot, g));
    }
    X.bubble = new THREE.Mesh(BALL, FFX.bubble);
    X.bubble.renderOrder = 4;
    g.add(X.bubble);
    const r = rngFrom(hash32(Math.round((p.seed || 1) * 1000)));
    for (let i = 0; i < 16; i++) {
      const fm = new THREE.Mesh(BALL, FFX.foam);
      const side = i < 7 ? -1 : i < 14 ? 1 : 0,
        [x, z] = fpx(128 + side * (24 + r() * 10) + (side ? 0 : (r() - 0.5) * 20), 156 + (r() - 0.5) * 22);
      fm.userData = {
        x,
        z,
        r: 0.008 + r() * 0.016,
        ph: r() * TAU
      };
      g.add(fm);
      X.foam.push(fm);
    }
    return X;
  }
  function updateFaceFx(p, mood, dt) {
    const M = MOODS[mood] || {},
      m = p.m,
      want = {
        river: M.river || 0,
        snot: M.snot || 0,
        foam: M.foamFx || 0
      };
    for (const f of faceHosts(m)) {
      if (!f.userData.ffx && !want.river && !want.snot && !want.foam && !M.fling) continue;
      const F = faceFxOf(p, f);
      F.t += dt;
      for (const k of ['river', 'snot', 'foam']) F.amt[k] = lerp(F.amt[k], want[k], clamp(dt * (want[k] > F.amt[k] ? 2.6 : 0.35))); // what has run down stays a while
      const fr = hostFrame(f),
        sp = fr.spec;
      F.g.position.set(fr.x, TOP + 0.004, fr.z);
      F.g.rotation.y = fr.rot;
      F.g.scale.set(fr.sx, 1, fr.sz);
      const t = F.t,
        ar = F.amt.river,
        as = F.amt.snot,
        af = F.amt.foam;
      F.rivers.forEach((tube, i) => {
        // tears running down from the corners of the eyes, a drop at a time down each stream; only as far as the piece goes
        const s = i ? 1 : -1,
          a = fpx(128 + s * (FACE.eyeX + 16), FACE.eyeY + 14),
          b = fpx(128 + s * (FACE.eyeX + 34), FACE.eyeY + 62),
          e = fpx(128 + s * (FACE.eyeX + 24), 188);
        const path0 = q => {
          const u = 1 - q;
          return [u * u * a[0] + 2 * u * q * b[0] + q * q * e[0], u * u * a[1] + 2 * u * q * b[1] + q * q * e[1]];
        };
        const end = sp ? sp.eyes[i] ? pathOn(sp, path0, 0.3) : 0 : 1,
          vis = ar > 0.02 && end > 0.15;
        tube.visible = vis;
        F.pools[i].visible = vis;
        if (!vis) return;
        const path = q => path0(q * end);
        layTube(tube, path, q => {
          let bump = 0;
          for (let k = 0; k < 3; k++) {
            const c = (t * 0.55 + k / 3 + i * 0.17) % 1,
              d = (q - c) / 0.07;
            bump += Math.exp(-d * d);
          }
          return (0.011 + 0.012 * bump) * ar * (0.7 + 0.3 * Math.min(1, q * 4));
        }, 0.55);
        const pe = path(1),
          pr = (0.028 + 0.012 * Math.sin(t * 3 + i)) * ar;
        F.pools[i].position.set(pe[0], 0.003, pe[1]);
        F.pools[i].scale.set(pr * 1.3, pr * 0.32, pr);
      });
      F.snot.forEach((tube, i) => {
        // snot run down from both nostrils, over the lip
        const s = i ? 1 : -1,
          len = (i ? 0.75 : 1) * (0.55 + 0.45 * as) * (0.85 + 0.15 * Math.sin(t * 2.3 + i)),
          a = fpx(128 + s * 8, 128),
          e = fpx(128 + s * (11 + 4 * len), 130 + 34 * len);
        const path0 = q => [lerp(a[0], e[0], q) + Math.sin(q * 3 + t) * 0.004, lerp(a[1], e[1], q)],
          end = pathOn(sp, path0, 0.3),
          vis = as > 0.02 && end > 0.2;
        tube.visible = vis;
        if (!vis) return;
        layTube(tube, q => path0(q * end), q => (0.012 + 0.008 * Math.sin(q * 9 + t * 4)) * as * (1 - 0.35 * q) + (q > 0.85 && end > 0.99 ? 0.01 * as : 0), 0.7);
      });
      // a snot bubble at one nostril: it swells with each sob and pops
      const bub = F.bubble,
        bubOn = !sp || sp.clearUV(...fpx(120, 132), 0.3);
      if (as > 0.5 && bubOn) {
        const cyc = t * 0.9 % 1;
        F.bubR = cyc < 0.85 ? lerp(0.006, 0.05, smooth(cyc / 0.85)) * as : 0;
        if (cyc > 0.85 && !F.popped) {
          F.popped = true;
          SND.snotPop && SND.snotPop(p);
        }
        if (cyc < 0.85) F.popped = false;
      } else F.bubR = lerp(F.bubR, 0, clamp(dt * 8));
      bub.visible = F.bubR > 0.004;
      if (bub.visible) {
        const c = fpx(120, 132);
        bub.position.set(c[0] - F.bubR * 0.3, F.bubR * 0.8, c[1] + F.bubR * 0.2);
        bub.scale.set(F.bubR, F.bubR * 0.92, F.bubR);
      }
      F.foam.forEach(fm => {
        const u = fm.userData,
          r = u.r * af * (0.85 + 0.2 * Math.sin(t * 6 + u.ph));
        fm.visible = r > 0.002 && (!sp || sp.clearUV(u.x, u.z, 0.28));
        if (fm.visible) {
          fm.position.set(u.x, r * 0.6, u.z + Math.sin(t * 2 + u.ph) * 0.003);
          fm.scale.setScalar(r);
        }
      });
      if (M.fling && p.state === 'cutfx') {
        // screaming: tears thrown off sideways, from whichever eyes it still has
        F.fling -= dt;
        if (F.fling <= 0) {
          F.fling = rand(0.07, 0.16);
          F.g.updateWorldMatrix(true, false);
          for (const s of [-1, 1]) {
            if (sp && !sp.eyes[s > 0 ? 1 : 0]) continue;
            const [x, z] = fpx(128 + s * (FACE.eyeX + 30), FACE.eyeY + 2);
            if (sp && !sp.clearUV(x, z, 0.2)) continue;
            const w = F.g.localToWorld(V3(x, 0.026, z)),
              out = V3(s, 0, 0).transformDirection(F.g.matrixWorld);
            tearDrop(w, out.multiplyScalar(rand(1.2, 2.4)).add(V3(rand(-0.3, 0.3), rand(1, 2.2), rand(-0.2, 0.5))), rand(0.03, 0.05));
          }
        }
      }
    }
  }
  function disposeFaceFx(m) {
    if (!m) return;
    for (const f of [m.face, ...(m.faceDecals || [])]) {
      const X = f && f.userData.ffx;
      if (!X) continue;
      for (const o of [...X.rivers, ...X.snot]) o.geometry.dispose();
      if (X.g.parent) X.g.parent.remove(X.g);
      f.userData.ffx = null;
    }
  }
  // teeth breaking: bits of tooth fly out of the mouth, and some blood
  const SHARDS = [];
  const SHARD_GEO = (() => {
    const g = new THREE.TetrahedronGeometry(1, 0);
    g.scale(1, 0.7, 0.55);
    return g;
  })();
  function faceShards(p, stage) {
    const m = p.m;
    if (!m || !m.face) return;
    const f = faceHosts(m).find(f => !f.userData.spec || f.userData.spec.mouth);
    if (!f) return; // no mouth left to break them out of
    const fr = hostFrame(f),
      sp = fr.spec,
      sc = Math.max(0.6, p.sc || 1),
      [x, z] = fpx(128, 150);
    if (sp && !sp.hasUV(x, z)) return;
    (f.parent || m.body).updateWorldMatrix(true, false);
    const w = (f.parent || m.body).localToWorld(V3(fr.x + x * fr.sx, TOP + 0.03, fr.z + z * fr.sz));
    for (let i = 0; i < (stage >= 2 ? 7 : 4); i++) {
      const s = new THREE.Mesh(SHARD_GEO, FFX.shard);
      s.scale.setScalar(rand(0.012, 0.028) * sc * (stage >= 2 ? 1.3 : 1));
      s.position.copy(w);
      s.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
      scene.add(s);
      SHARDS.push({
        s,
        v: V3(rand(-1.6, 1.6), rand(1.4, 3.2), rand(-0.4, 1.8)).multiplyScalar(sc),
        spin: V3(rand(-20, 20), rand(-20, 20), rand(-20, 20)),
        t: 0,
        rest: false
      });
    }
    if (stage >= 2) juiceBurst(w.clone(), p.color, 3, 0.6, 0.05 * sc);
  }
  function updateShards(dt) {
    for (let i = SHARDS.length - 1; i >= 0; i--) {
      const q = SHARDS[i];
      q.t += dt;
      if (!q.rest) {
        q.v.y -= 9.5 * dt;
        q.s.position.addScaledVector(q.v, dt);
        q.s.rotation.x += q.spin.x * dt;
        q.s.rotation.y += q.spin.y * dt;
        q.s.rotation.z += q.spin.z * dt;
        const gy = juiceSurf(q.s.position.x, q.s.position.z) + 0.01;
        if (q.s.position.y < gy) {
          q.s.position.y = gy;
          if (q.v.y < -1.2) {
            q.v.y *= -0.32;
            q.v.x *= 0.5;
            q.v.z *= 0.5;
            q.spin.multiplyScalar(0.4);
            SND.shardTick && SND.shardTick();
          } else q.rest = true;
        }
      }
      if (q.t > 6) {
        const k = clamp((q.t - 6) / 1.5);
        q.s.scale.multiplyScalar(1 - k * 0.2);
        if (q.t > 7.5) {
          scene.remove(q.s);
          SHARDS.splice(i, 1);
        }
      }
    }
  }

  /* ---------- 19g. a face cut through ----------
     A whole block wears its face as a picture laid on its top. Once a cut starts, the face is drawn straight onto the skin instead:
     the top of the block itself, mapped with the face picture where the face was. It is the same skin, so when the block tears the
     face tears with it, along the same ragged line, and it never moves off the cut. Afterwards each piece keeps the part of the face
     that was on it, where it was. Every piece left with an eye or its mouth is still alive: it still makes faces, looks about,
     cries, has its legs, and only the original arms attached to its side of the cut. */

  // The face picture only shows its middle 256 x 192. Clear what is drawn around that, so a face mapped onto a whole slab (which
  // reaches past the picture on every side) shows nothing outside it.
  function clearFaceBorder(c) {
    c.clearRect(0, 0, 256, 32);
    c.clearRect(0, 224, 256, 32);
    c.clearRect(0, 0, 1, 256);
    c.clearRect(255, 0, 1, 256);
  }
  const FACE_PTS = {
    eyes: [[128 - FACE.eyeX, FACE.eyeY], [128 + FACE.eyeX, FACE.eyeY]],
    mouth: [[128, 154], [100, 150], [156, 150]]
  };
  const DIR16 = Array.from({
    length: 16
  }, (_, k) => [Math.cos(k / 16 * TAU), Math.sin(k / 16 * TAU)]);
  function softOval(c, cx, cy, rx, ry, stops) {
    c.save();
    c.translate(cx, cy);
    c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [o, col] of stops) g.addColorStop(o, col);
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, rx, 0, TAU);
    c.fill();
    c.restore();
  }
  function partKeys(pt) {
    return new Set(pt.cells.map(c => c[0] + ',' + c[1]));
  }
  function onPart(keys, pt, x, z) {
    return keys.has(Math.floor(x + pt.w / 2) + ',' + Math.floor(z + pt.h / 2));
  } // x, z from the piece's middle
  // a point put on the piece (onto its nearest cell if it is off it), then moved in from the piece's edge until it is m inside
  function intoPart(keys, pt, x, z, m) {
    if (!onPart(keys, pt, x, z)) {
      let bx = x,
        bz = z,
        bd = Infinity;
      for (const [cx, cz] of pt.cells) {
        const x0 = cx - pt.w / 2,
          z0 = cz - pt.h / 2,
          qx = clamp(x, x0 + 0.002, x0 + 0.998),
          qz = clamp(z, z0 + 0.002, z0 + 0.998),
          d = (qx - x) ** 2 + (qz - z) ** 2;
        if (d < bd) {
          bd = d;
          bx = qx;
          bz = qz;
        }
      }
      x = bx;
      z = bz;
    }
    for (let it = 0; it < 16; it++) {
      let mx = 0,
        mz = 0;
      for (const [dx, dz] of DIR16) if (!onPart(keys, pt, x + dx * m, z + dz * m)) {
        mx -= dx;
        mz -= dz;
      }
      const l = Math.hypot(mx, mz);
      if (l < 1e-6) break;
      x += mx / l * m * 0.2;
      z += mz / l * m * 0.2;
    }
    return [x, z];
  }
  // The face of a cut block as it lies on one of its pieces. fr: the face on the whole block; ox, oz: where the piece's middle was on
  // the block. Null if none of the face is on it.
  function partFace(fr, pt, ox, oz) {
    if (!fr || fr.none) return null;
    const cx = fr.cx - ox,
      cz = fr.cz - oz,
      w = fr.w,
      keys = partKeys(pt);
    const hasUV = (u, v) => onPart(keys, pt, cx + u * w, cz + v * w);
    const has = (px, py) => {
      const q = fpx(px, py);
      return hasUV(q[0], q[1]);
    };
    const inUV = (u, v, m) => {
      const x = cx + u * w,
        z = cz + v * w;
      return onPart(keys, pt, x, z) && onPart(keys, pt, x + m, z) && onPart(keys, pt, x - m, z) && onPart(keys, pt, x, z + m) && onPart(keys, pt, x, z - m);
    };
    let touch = false;
    for (let i = 0; i <= 8 && !touch; i++) for (let j = 0; j <= 6 && !touch; j++) touch = has(8 + i * 30, 6 + j * 30);
    if (!touch) return null;
    const eyes = FACE_PTS.eyes.map(([x, y]) => has(x, y)),
      mouth = FACE_PTS.mouth.some(([x, y]) => has(x, y));
    // a pupil near the torn edge sits in off it, and is not let look out over it
    const rp = 0.08 * w;
    const eyePos = FACE_PTS.eyes.map(([x, y], i) => {
      if (!eyes[i]) return null;
      const q = fpx(x, y),
        [ex, ez] = intoPart(keys, pt, cx + q[0] * w, cz + q[1] * w, rp);
      let room = 0.12 * w;
      for (const [dx, dz] of DIR16) for (let d = rp; d <= rp + 0.12 * w + 1e-6; d += 0.012 * w) if (!onPart(keys, pt, ex + dx * d, ez + dz * d)) {
        room = Math.min(room, Math.max(0, d - rp));
        break;
      }
      return {
        x: ex,
        z: ez,
        room
      };
    });
    const feat = FACE_PTS.eyes.filter((e, i) => eyes[i]).concat(FACE_PTS.mouth.filter(([x, y]) => has(x, y)));
    let mid = feat.length ? [feat.reduce((s, f) => s + f[0], 0) / feat.length, feat.reduce((s, f) => s + f[1], 0) / feat.length] : [128, 96];
    if (feat.length && !has(mid[0], mid[1])) mid = feat[0];
    // the cell it is picked up by: the one under what is left of the face
    const mq = fpx(mid[0], mid[1]),
      mx = cx + mq[0] * w,
      mz = cz + mq[1] * w;
    let cell = pt.cells[0],
      cd = Infinity;
    for (const [x, z] of pt.cells) {
      const d = Math.hypot(x + 0.5 - pt.w / 2 - mx, z + 0.5 - pt.h / 2 - mz);
      if (d < cd) {
        cd = d;
        cell = [x, z];
      }
    }
    return {
      cx,
      cz,
      w,
      eyes,
      mouth,
      feats: eyes[0] || eyes[1] || mouth,
      eyePos,
      has,
      hasUV,
      inUV,
      keys,
      pt,
      mid,
      arms: [],
      cellX: cell[0],
      cellZ: cell[1]
    };
  }
  // the face of a block, as each of the pieces a cut makes of it will have it: which bits, which pupils, which arms where
  function tornFaces(fr, parts, srcW, srcH) {
    const offs = parts.map(pt => [pt.x0 + pt.w / 2 - srcW / 2, pt.y0 + pt.h / 2 - srcH / 2]);
    const specs = parts.map((pt, i) => partFace(fr, pt, offs[i][0], offs[i][1]));
    specs.main = -1;
    if (!specs.some(Boolean)) return specs;
    // near the cut: where the raw edge lies over the skin. Anything running down the face (tears, snot) stops short of it
    const src = new Set();
    for (const pt of parts) for (const [x, y] of pt.cells) src.add(x + pt.x0 + ',' + (y + pt.y0));
    specs.forEach((sp, i) => {
      if (!sp) return;
      const [ox, oz] = offs[i],
        inSrc = (x, z) => src.has(Math.floor(x + ox + srcW / 2) + ',' + Math.floor(z + oz + srcH / 2));
      sp.clearUV = (u, v, m) => {
        const x = sp.cx + u * sp.w,
          z = sp.cz + v * sp.w;
        if (!onPart(sp.keys, sp.pt, x, z)) return false;
        for (const f of [0.5, 1]) for (let k = 0; k < 16; k += 2) {
          const qx = x + DIR16[k][0] * m * f,
            qz = z + DIR16[k][1] * m * f;
          if (!onPart(sp.keys, sp.pt, qx, qz) && inSrc(qx, qz)) return false;
        }
        return true;
      };
    });
    const alive = specs.map(s => !!(s && s.feats)),
      where = (x, z) => parts.findIndex((pt, i) => onPart(specs[i] ? specs[i].keys : partKeys(pt), pt, x - offs[i][0], z - offs[i][1]));
    let main = where(fr.cx, fr.cz);
    if (main < 0 || !alive[main]) main = alive.indexOf(true);
    specs.main = main;
    for (const s of [-1, 1]) {
      // the arms were beside the face: each stays on the piece it was on, if that piece is still alive
      const ax = clamp(fr.cx + s * (fr.w * 0.5 + 0.02), -srcW / 2 + 0.12, srcW / 2 - 0.12),
        az = fr.cz + fr.w * 0.1;
      let i = where(ax, az),
        moved = false;
      if (i < 0 || !alive[i]) {
        i = main;
        moved = true;
      } // on a piece with nothing of the face: it goes over to the one with the face
      if (i < 0) continue;
      const sp = specs[i],
        [ox, oz] = offs[i],
        [x, z] = intoPart(sp.keys, sp.pt, ax - ox, az - oz, 0.13);
      sp.arms.push({
        s,
        x,
        z,
        from: moved || Math.hypot(x - (ax - ox), z - (az - oz)) > 0.01 ? [ax - ox, az - oz] : null
      });
    }
    // A second living face can still react without inheriting a shoulder.
    return specs;
  }
  // what a block kept in the bin or on the tower, or made up for the bin, has of its face. r: its record; pt: the piece it is
  function recFace(r, parts) {
    const src = {
        cells: r.cells,
        w: r.w,
        h: r.h
      },
      fs = tornFaces(faceRect(src), parts, r.w, r.h)[r.idx] || null;
    const show = !!fs && (r.face !== false || !!r.fd);
    return {
      spec: show ? fs : null,
      alive: show && fs.feats && r.face !== false
    };
  }
  function recFaceOpts(r, parts) {
    const f = recFace(r, parts);
    return {
      hasFace: f.alive,
      faceSpec: f.spec
    };
  }
  function mainPart(ps) {
    return ps.find(q => q.faceMain && q.hasFace) || ps.find(q => q.hasFace) || ps[0];
  }

  // The face drawn onto a slab's top: the slab's own vertices (so it moves and tears with them), the top of its caps only, mapped
  // with the face picture. rest: the slab as it was before anything moved it, for working out where on the face each point is.
  function faceDecal(geo, spec, rest, mat) {
    const P = rest || geo.attributes.position.array,
      N = geo.attributes.normal.array,
      nv = P.length / 3,
      idx = [],
      used = new Uint8Array(nv);
    const U = j => (P[j * 3] - spec.cx) / spec.w,
      V = j => (P[j * 3 + 2] - spec.cz) / spec.w,
      R = 0.75; // (the picture squeezed and stretched while it screams stays inside this)
    for (const g of geo.groups) {
      if (g.materialIndex !== 0) continue;
      for (let j = g.start; j + 2 < g.start + g.count; j += 3) {
        if (P[j * 3 + 1] < TOP - 0.03 || P[j * 3 + 4] < TOP - 0.03 || P[j * 3 + 7] < TOP - 0.03 || N[j * 3 + 1] < 0.7) continue; // the caps hold the underside too
        const u0 = U(j),
          u1 = U(j + 1),
          u2 = U(j + 2),
          v0 = V(j),
          v1 = V(j + 1),
          v2 = V(j + 2);
        if (Math.max(u0, u1, u2) < -R || Math.min(u0, u1, u2) > R || Math.max(v0, v1, v2) < -R || Math.min(v0, v1, v2) > R) continue; // nowhere near the face
        idx.push(j, j + 1, j + 2);
        used[j] = used[j + 1] = used[j + 2] = 1;
      }
    }
    const verts = [];
    for (let j = 0; j < nv; j++) if (used[j]) verts.push(j);
    const uvA = new THREE.BufferAttribute(new Float32Array(nv * 2), 2),
      d = new THREE.BufferGeometry();
    d.setAttribute('position', geo.attributes.position);
    d.setAttribute('normal', geo.attributes.normal);
    d.setAttribute('uv', uvA);
    d.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    const m = new THREE.Mesh(d, mat);
    m.renderOrder = -3;
    m.frustumCulled = false; // before the raw edge along the cut, which lies over it
    m.userData = {
      decal: true,
      spec,
      base: V3(),
      w: 0,
      rest: P,
      verts: Uint32Array.from(verts),
      uv: uvA,
      cur: {
        sx: 1,
        sz: 1,
        rot: 0
      },
      warp: 1
    };
    warpDecal(m, 1, 1, 0);
    return m;
  }
  // where on the face picture each point of the skin is: squeezed and turned while it screams, just as the picture on a whole block is
  function warpDecal(m, sx, sz, rot) {
    const u = m.userData,
      s = u.spec,
      P = u.rest,
      uv = u.uv.array,
      c = Math.cos(rot),
      sn = Math.sin(rot),
      kx = 1 / (s.w * sx),
      kz = 1 / (s.w * sz);
    for (const j of u.verts) {
      const dx = P[j * 3] - s.cx,
        dz = P[j * 3 + 2] - s.cz,
        rx = dx * c - dz * sn,
        rz = dx * sn + dz * c;
      uv[j * 2] = 0.5 + rx * kx;
      uv[j * 2 + 1] = 0.5 - rz * kz;
    }
    u.uv.needsUpdate = true;
    u.cur.sx = sx;
    u.cur.sz = sz;
    u.cur.rot = rot;
  }
  function contortDecal(m, p, ct) {
    const u = m.userData;
    if (ct > 0.005) {
      const t = G.time,
        j = Math.sin(t * 53 + p.seed * 7) * 0.05 * ct,
        j2 = Math.sin(t * 41 + p.seed * 3) * 0.06 * ct,
        sq = 0.5 + 0.5 * Math.sin(t * 23 + p.seed);
      warpDecal(m, 1 + 0.05 * ct - 0.1 * ct * sq + j, 1 + 0.16 * ct + 0.06 * ct * sq + j2, Math.sin(t * 31 + p.seed) * 0.08 * ct);
      u.warp = 1;
    } else if (u.warp) {
      warpDecal(m, 1, 1, 0);
      u.warp = 0;
    }
  }
  // let go of a face on the skin, without taking the skin's own buffers with it
  function dropFaceDecal(m) {
    if (!m || !m.userData.decal) return;
    const X = m.userData.ffx;
    if (X) {
      for (const o of [...X.rivers, ...X.snot]) o.geometry.dispose();
      if (X.g.parent) X.g.parent.remove(X.g);
      m.userData.ffx = null;
    }
    const g = m.geometry;
    g.deleteAttribute('position');
    g.deleteAttribute('normal');
    g.dispose();
    if (m.parent) m.parent.remove(m);
  }
  // where a point of the face picture is now, in the world; and which part of the face is the middle of what a piece has of it
  function faceHas(p, px, py) {
    const s = p.m && p.m.face && p.m.face.userData.spec;
    return !s || s.has(px, py);
  } // is this bit of the face picture on it
  function faceMid(p) {
    const s = p.m && p.m.face && p.m.face.userData.spec;
    return s ? s.mid : [128, 96];
  }
  function faceWorld(p, px = 128, py = 96, out = V3()) {
    const f = p.m.face,
      [u, v] = fpx(px, py);
    f.updateWorldMatrix(true, false);
    if (f.userData.decal) {
      const s = f.userData.spec;
      return f.localToWorld(out.set(s.cx + u * s.w, TOP, s.cz + v * s.w));
    }
    return f.localToWorld(out.set(u, 0, v));
  }
  // The face of a block about to be cut goes onto the skin of its halves, so it tears with them. Each pupil goes with the half its eye
  // is on and rides on the skin under it; each arm goes with the half it will be on once the block is in pieces.
  // the top of a slab: the points of its skin, for something to ride on
  function topVerts(g, rest) {
    const P = rest || g.attributes.position.array,
      N = g.attributes.normal.array,
      out = [];
    for (const gr of g.groups) {
      if (gr.materialIndex !== 0) continue;
      for (let j = gr.start; j < gr.start + gr.count; j++) if (P[j * 3 + 1] > TOP - 0.03 && N[j * 3 + 1] > 0.7) out.push(j);
    }
    return out;
  }
  function rideOn(S, h, x, z) {
    const V = h.topV || (h.topV = topVerts(h.g, h.rest)),
      R = h.rest;
    let best = -1,
      bd = Infinity;
    for (const j of V) {
      const dx = R[j * 3] - x,
        dz = R[j * 3 + 2] - z,
        dd = dx * dx + dz * dz;
      if (dd < bd) {
        bd = dd;
        best = j;
      }
    }
    return best < 0 ? null : {
      S,
      h,
      j: best
    };
  }
  function splitFace(p, S) {
    const m = p.m;
    if (!m.face || !p.face || p.face.none) return;
    const faces = S.faces = tornFaces(p.face, S.parts, S.srcW, S.srcH),
      decs = [];
    S.halves.forEach((h, i) => {
      const sp = faces[i];
      if (!sp) return;
      const d = faceDecal(h.g, sp, h.rest, m.face.material);
      h.mesh.add(d);
      h.decal = d;
      decs.push(d);
    });
    if (!decs.length) return;
    m.face.visible = false;
    m.faceDecals = decs;
    if (m.face.userData.ffx) m.face.userData.ffx.g.visible = false; // (anything running down the whole face goes with it)
    m.pupils.forEach((pu, i) => {
      const k = S.halves.findIndex((h, n) => faces[n] && faces[n].eyes[i]);
      if (k < 0) return;
      const h = S.halves[k],
        ep = faces[k].eyePos[i],
        b = pu.g.userData.base,
        from = V3(b.x - h.ox, b.y, b.z - h.oz),
        to = V3(ep.x, b.y, ep.z);
      h.mesh.add(pu.g);
      pu.g.userData.base = from.clone();
      pu.g.position.copy(from);
      pu.g.userData.room = ep.room;
      underRawEdge(pu);
      if (from.distanceTo(to) > 0.004) pu.g.userData.mv = {
        t: 0,
        dur: 0.22,
        from,
        to
      };else pu.g.userData.base.copy(to);
      pu.g.userData.ride = rideOn(S, h, ep.x, ep.z);
    });
    m.arms.forEach(a => {
      const s = a.userData.s,
        k = faces.findIndex(f => f && f.arms.some(q => q.s === s));
      if (k < 0) return;
      const h = S.halves[k],
        q = faces[k].arms.find(q => q.s === s),
        b = a.userData.base,
        to = V3(q.x, b.y, q.z);
      const from = V3(b.x - h.ox, b.y, b.z - h.oz); // from where it was on the whole block over to its place on this half, if that is somewhere else
      h.mesh.add(a);
      a.userData.base = from.clone();
      a.position.copy(from);
      a.userData.h = h;
      a.userData.ride = rideOn(S, h, q.x, q.z);
      if (from.distanceTo(to) > 0.004) a.userData.mv = {
        t: 0,
        dur: 0.32,
        from,
        to
      };else a.userData.base.copy(to);
    });
  }
  // Where a cut runs through or close by the face, the raw edge along it (torn paint, meat, fat) is kept narrow, so what is left of
  // the face beside the cut still shows: a 0..1 factor on its width at each point along the cut (u, from the block's middle).
  function rawEdgeByFace(src, axis, at) {
    const fr = src.face ? src.face.none ? null : src.face : src.hasFace === false ? null : faceRect(src);
    if (!fr) return () => 1;
    const across = axis === 'v' ? Math.abs(at - fr.cx) - fr.w * 0.5 : Math.abs(at - fr.cz) - fr.w * 0.375;
    if (across > 0.3) return () => 1;
    const c = axis === 'v' ? fr.cz : fr.cx,
      h = axis === 'v' ? fr.w * 0.375 : fr.w * 0.5;
    return u => 1 - 0.75 * smooth(clamp((h + 0.16 - Math.abs(u - c)) / 0.16));
  }
  // a pupil on a torn face goes under the raw edge along the cut too, like the rest of the face
  function underRawEdge(pu) {
    pu.d.renderOrder = -2;
    for (const c of pu.d.children) c.renderOrder = -1;
  }
  // pupils of a piece that came off a block mid-split: they ride on the skin under them until the flesh has settled
  function tornRide(q, S, h) {
    if (!q.m || !h.rest) return;
    for (const o of [...q.m.pupils.map(pu => pu.g), ...q.m.arms]) {
      const b = o.userData.base;
      o.userData.ride = rideOn(S, h, b.x, b.z);
    }
  }
  // a point held in the block's frame (where a hand grips the wound), in the frame of the half an arm is on
  function gripLocal(p, a, g) {
    const v = g.clone(),
      m = p.m;
    if (!a.parent || a.parent === m.body) return v;
    m.body.updateWorldMatrix(true, false);
    a.parent.updateWorldMatrix(true, false);
    return a.parent.worldToLocal(m.body.localToWorld(v));
  }
  // how far the skin under a pupil has been pushed about by the cut
  const _rideV = V3();
  function rideOf(u) {
    const R = u.ride;
    if (!R) return null;
    if (R.S.done || !R.h.rest) {
      u.ride = null;
      return null;
    }
    const A = R.h.g.attributes.position.array,
      P = R.h.rest,
      j = R.j * 3;
    return _rideV.set(A[j] - P[j], A[j + 1] - P[j + 1], A[j + 2] - P[j + 2]);
  }
  // an arm or a pupil sliding over to where it now belongs
  function stepMove(u, dt) {
    const mv = u.mv;
    if (!mv) return;
    mv.t += dt;
    u.base.lerpVectors(mv.from, mv.to, smoother(Math.min(1, mv.t / mv.dur)));
    if (mv.t >= mv.dur) u.mv = null;
  }

  /* ---------- 14b. juice that behaves like a liquid ----------
     Round glossy drops with a tail, stretched by their speed. They hit, throw up a few smaller droplets, and spread out into a
     wet pool that is thick in the middle, catches the light at its rounded edge, and has spatters round it. */
  const FL = {
    drops: [],
    tears: [],
    cap: 360,
    im: null,
    tim: null,
    m4: new THREE.Matrix4(),
    qt: new THREE.Quaternion(),
    sc: V3(),
    up: V3(0, 1, 0),
    dv: V3(),
    col: new THREE.Color()
  };
  const DROP_GEO = (() => {
    const pts = [[0, -1], [0.52, -0.86], [0.86, -0.5], [1, 0], [0.92, 0.38], [0.66, 0.74], [0.34, 1.02], [0.12, 1.2], [0, 1.26]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, 10);
    g.computeVertexNormals();
    return g;
  })();
  function flInit() {
    if (FL.im) return;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.07,
      metalness: 0,
      envMap: ENV,
      envMapIntensity: 1.15
    });
    ENV_USERS.push(mat);
    FL.im = new THREE.InstancedMesh(DROP_GEO, mat, FL.cap);
    FL.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    FL.im.frustumCulled = false;
    FL.im.renderOrder = 6;
    for (let i = 0; i < FL.cap; i++) FL.im.setColorAt(i, FL.col.setRGB(1, 1, 1));
    FL.im.count = 0;
    scene.add(FL.im);
    // Classic drops share a single draw call. They follow the same positions and velocities.
    const flat = new THREE.MeshBasicMaterial({
      map: SPR.drop,
      transparent: true,
      depthWrite: false
    });
    FL.old = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), flat, FL.cap);
    FL.old.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    FL.old.frustumCulled = false;
    // Allocate all instance colours before shrinking the active count to zero.
    FL.old.setColorAt(0, FL.col.setRGB(1, 1, 1));
    FL.old.renderOrder = 6;
    FL.old.count = 0;
    scene.add(FL.old);
    FL.im.layers.set(MODERN_FX);
    FL.old.layers.set(CLASSIC_FX);
    const tm = new THREE.MeshStandardMaterial({
      color: 0xc2e8ff,
      roughness: 0.03,
      metalness: 0,
      transparent: true,
      opacity: 0.72,
      envMap: ENV,
      envMapIntensity: 1.6,
      depthWrite: false
    });
    ENV_USERS.push(tm);
    FL.tim = new THREE.InstancedMesh(DROP_GEO, tm, 90);
    FL.tim.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    FL.tim.frustumCulled = false;
    FL.tim.renderOrder = 7;
    FL.tim.count = 0;
    scene.add(FL.tim);
  }
  function flAdd(pos, vel, size, ci, tear, depth) {
    flInit();
    const L = tear ? FL.tears : FL.drops;
    if (L.length >= (tear ? 90 : FL.cap)) L.shift();
    L.push({
      p: pos.clone(),
      v: vel.clone(),
      s0: size,
      r: size * (tear || depth ? 0.3 : 0.41),
      ci,
      t: 0,
      depth: depth || 0,
      wob: Math.random() * TAU
    });
  }
  function juiceDrop(pos, ci, vel, size = 0.075) {
    if (friendlyMode) return;
    flAdd(pos, vel, size, ci, false, 0);
  }
  function tearDrop(pos, vel, size = 0.04) {
    flAdd(pos, vel, size, -1, true, 0);
  }
  function flLand(d, gy, tear) {
    const at = V3(d.p.x, gy, d.p.z),
      sp = d.v.length();
    // Secondary droplets are already drawn around the splash in SPLAT.
    // Keep their bounce without letting them evict a whole pool or play a second drip.
    if (d.depth) return;
    addPuddle(at, tear ? -1 : d.ci, d.s0 * rand(!tear && classicFx ? 0.9 : 0.95, 1.6), d.v);
    if (!tear && !classicFx && d.depth < 1 && d.s0 > 0.045 && sp > 2.6) {
      // it hits hard: a few small droplets jump back out of the splash
      const n = 2 + (Math.random() * 3 | 0),
        hv = Math.hypot(d.v.x, d.v.z),
        dx = hv > 0.2 ? d.v.x / hv : 0,
        dz = hv > 0.2 ? d.v.z / hv : 0;
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU),
          o = rand(0.5, 1.3);
        flAdd(at.clone().add(V3(0, 0.015, 0)), V3(Math.cos(a) * o + dx * 0.8, rand(0.7, 1.5), Math.sin(a) * o + dz * 0.8), d.s0 * rand(0.28, 0.42), d.ci, false, d.depth + 1);
      }
    }
    if (Math.random() < (tear ? 0.15 : 0.35)) SND.drip && SND.drip(at);
  }
  function updateFluid(dt) {
    if (!FL.im) return;
    for (const tear of [false, true]) {
      const L = tear ? FL.tears : FL.drops;
      for (let i = L.length - 1; i >= 0; i--) {
        const d = L[i];
        d.t += dt;
        d.v.y -= 9.5 * dt;
        d.p.addScaledVector(d.v, dt);
        if (!tear && !classicFx && splashBody(d, dt)) {
          L.splice(i, 1);
          continue;
        }
        const gy = juiceSurf(d.p.x, d.p.z);
        if (d.p.y - d.r <= gy + 0.004 && d.p.y > gy - 0.25 || d.p.y < -0.6 || d.t > 6) {
          L.splice(i, 1);
          if (d.t <= 6 && d.p.y >= -0.6) flLand(d, gy, tear);
        }
      }
      drawFluidBatch(tear);
    }
  }
  function drawFluidBatch(tear) {
    const classic = !tear && classicFx,
      L = tear ? FL.tears : FL.drops;
    const im = tear ? FL.tim : classic ? FL.old : FL.im;
    let n = 0;
    for (const d of L) {
      if (classic) {
        if (d.depth) continue;
        const stretch = Math.min(2.2, 1 + Math.abs(d.v.y) * 0.09);
        FL.sc.set(d.s0 / Math.sqrt(stretch), d.s0 * stretch, 1);
        FL.qt.copy(camera.quaternion);
      } else {
        const sp = d.v.length();
        if (sp > 0.3) FL.dv.copy(d.v).multiplyScalar(-1 / sp);else FL.dv.set(0, 1, 0); // its tail trails behind it
        FL.qt.setFromUnitVectors(FL.up, FL.dv);
        const st = clamp(1 + sp * 0.06, 1, 1.45),
          wob = 1 + 0.07 * Math.sin(d.t * 38 + d.wob);
        FL.sc.set(d.r * wob / Math.sqrt(st), d.r * st / wob, d.r * wob / Math.sqrt(st));
      }
      FL.m4.compose(d.p, FL.qt, FL.sc);
      im.setMatrixAt(n, FL.m4);
      if (!tear) im.setColorAt(n, FL.col.copy(juiceColor(d.ci)));
      n++;
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
  // spatter shapes: a lobed pool with droplets round it; the last ones are thrown out to one side, for a drop that came in at an angle
  const SPLAT = (() => {
    const S = 128,
      out = [];
    for (let v = 0; v < 8; v++) {
      const r = rngFrom(7100 + v * 53),
        tail = v >= 5,
        cv = makeCanvas(S, S),
        c = cv.getContext('2d'),
        cx = S / 2,
        cy = S / 2,
        R = S * 0.27,
        n = 30,
        pts = [];
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU;
        let k = 0.8 + r() * 0.24 + 0.07 * Math.sin(a * 3 + v) + 0.05 * Math.sin(a * 7 + v * 2);
        if (tail) k *= 1 + 0.85 * Math.max(0, Math.cos(a)) ** 3;
        pts.push([cx + Math.cos(a) * R * k - (tail ? R * 0.25 : 0), cy + Math.sin(a) * R * k * (tail ? 0.78 : 1)]);
      }
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
      for (let i = 0; i < n; i++) {
        const p = pts[i],
          q = pts[(i + 1) % n];
        c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      }
      c.closePath();
      c.fill();
      const nd = 8 + (r() * 9 | 0);
      for (let i = 0; i < nd; i++) {
        const a = tail ? (r() - 0.5) * 1.3 : r() * TAU,
          d = R * (1.12 + r() * 0.8) * (tail ? 1.3 : 1),
          rr = 1.3 + r() * (tail ? 4.2 : 3.4);
        c.beginPath();
        c.arc(cx + Math.cos(a) * d - (tail ? R * 0.25 : 0), cy + Math.sin(a) * d, rr, 0, TAU);
        c.fill();
        if (r() < 0.4) {
          c.lineWidth = rr * 0.9;
          c.strokeStyle = '#fff';
          c.beginPath();
          c.moveTo(cx + Math.cos(a) * R * 0.9 - (tail ? R * 0.25 : 0), cy + Math.sin(a) * R * 0.9);
          c.lineTo(cx + Math.cos(a) * d - (tail ? R * 0.25 : 0), cy + Math.sin(a) * d);
          c.stroke();
        }
      } // a finger of it running out to the droplet
      // how thick the liquid stands: soft from the edge in, round at the rim
      const img = c.getImageData(0, 0, S, S),
        A = new Float32Array(S * S),
        H = new Float32Array(S * S),
        T = new Float32Array(S * S);
      for (let i = 0; i < S * S; i++) A[i] = img.data[i * 4 + 3] / 255;
      H.set(A);
      for (let pass = 0; pass < 3; pass++) {
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          let s = 0;
          for (let k = -2; k <= 2; k++) s += H[y * S + clamp(x + k, 0, S - 1)];
          T[y * S + x] = s / 5;
        }
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          let s = 0;
          for (let k = -2; k <= 2; k++) s += T[clamp(y + k, 0, S - 1) * S + x];
          H[y * S + x] = s / 5;
        }
      }
      const map = canvasTex(S, S, cc => {
        const im = cc.createImageData(S, S);
        for (let i = 0; i < S * S; i++) {
          const h = H[i],
            shade = 0.74 + 0.26 * (1 - smooth(h));
          im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = Math.round(255 * shade);
          im.data[i * 4 + 3] = Math.round(255 * clamp(A[i] * 1.15));
        }
        cc.putImageData(im, 0, 0);
      });
      const nrm = canvasTex(S, S, cc => {
        const im = cc.createImageData(S, S),
          k = 3.2;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const i = y * S + x,
            hx = H[y * S + Math.min(S - 1, x + 1)] - H[y * S + Math.max(0, x - 1)],
            hy = H[Math.min(S - 1, y + 1) * S + x] - H[Math.max(0, y - 1) * S + x];
          let nx = -hx * k,
            ny = hy * k,
            nz = 1;
          const l = Math.hypot(nx, ny, nz);
          nx /= l;
          ny /= l;
          nz /= l;
          im.data[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
          im.data[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          im.data[i * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
          im.data[i * 4 + 3] = 255;
        }
        cc.putImageData(im, 0, 0);
      });
      out.push({
        map,
        nrm,
        tail
      });
    }
    return out;
  })();
  const SPLAT_GEO = (() => {
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    return g;
  })();
  const TEAR_COL = new THREE.Color(0xd6efff);
  function puddleMaterial(ci, variant) {
    const tear = ci < 0,
      T = SPLAT[variant];
    if (!tear && classicFx) return new THREE.MeshBasicMaterial({
      map: PUD_TEX,
      color: juiceColor(ci),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const mat = new THREE.MeshStandardMaterial({
      map: T.map,
      normalMap: T.nrm,
      normalScale: new THREE.Vector2(1.3, 1.3),
      color: tear ? TEAR_COL : juiceColor(ci).clone().multiplyScalar(0.84),
      roughness: tear ? 0.02 : 0.16,
      metalness: 0,
      transparent: true,
      opacity: tear ? 0.5 : 0.97,
      depthWrite: false,
      envMap: ENV,
      envMapIntensity: tear ? 1.3 : 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    ENV_USERS.push(mat);
    return mat;
  }
  function releasePuddleMaterial(mat) {
    const i = ENV_USERS.indexOf(mat);
    if (i >= 0) ENV_USERS.splice(i, 1);
    mat.dispose();
  }
  function shadePuddle(q) {
    const mat = q.mesh.material;
    mat.opacity = (classicFx ? 0.95 : 0.97) * clamp(1 - (q.t - 70) / 12);
    if (!classicFx) mat.roughness = lerp(0.16, 0.5, clamp((q.t - 70) / 8));
  }
  function addPuddle(pos, ci, size, vel) {
    const tear = ci < 0,
      classic = !tear && classicFx,
      y = juiceSurf(pos.x, pos.z);
    if (y > BOARD.surf + 0.05) {
      // on the frame: keep it on the flat top of the rail
      pos = pos.clone();
      const ax = Math.abs(pos.x),
        az = Math.abs(pos.z),
        lo = INSET / 2 + 0.08,
        hi = BOARD.S / 2 - 0.08;
      if (ax >= az) pos.x = Math.sign(pos.x) * clamp(ax, lo, hi);else pos.z = Math.sign(pos.z) * clamp(az, lo, hi);
      size = Math.min(size, 0.1);
    }
    for (const q of PUD) if (q.ci === ci && Math.hypot(q.mesh.position.x - pos.x, q.mesh.position.z - pos.z) < q.r * 0.95 + size * 0.6 && Math.abs(q.mesh.position.y - y) < 0.05) {
      q.r = Math.min(Math.sqrt(q.r * q.r + size * size * 0.45), q.max);
      q.t = 0;
      q.grow = Math.min(q.grow, 0.75);
      q.dried = false;
      if (tear) q.mesh.material.opacity = 0.5;else shadePuddle(q);
      if (classic) fitPuddle(q);
      return;
    } // it runs into a pool already there and makes it bigger
    if (PUD.length >= 81) {
      // A new speck must not replace a large, fresh splash. Keep the same draw budget.
      const value = q => q.r * (q.tear ? 0.25 : 1) * q.mesh.material.opacity / (1 + q.t / 15);
      let least = 0;
      for (let i = 1; i < PUD.length; i++) if (value(PUD[i]) < value(PUD[least])) least = i;
      if (value(PUD[least]) > size * (tear ? 0.125 : 0.97)) return;
      dropPuddle(PUD.splice(least, 1)[0]);
    }
    const hv = vel ? Math.hypot(vel.x, vel.z) : 0,
      slant = !classic && hv > 1.5,
      variant = slant ? 5 + (Math.random() * 3 | 0) : Math.random() * 5 | 0;
    const mesh = new THREE.Mesh(classic ? PUD_GEO : SPLAT_GEO, puddleMaterial(ci, variant));
    mesh.position.set(pos.x, y + (classic ? 0.006 : 0.005 + Math.random() * 0.002), pos.z);
    mesh.renderOrder = 1;
    mesh.rotation.y = slant ? Math.atan2(-vel.z, vel.x) : rand(0, TAU); // thrown out the way it was going
    const q = {
      mesh,
      variant,
      t: 0,
      r: size * (slant ? 1.25 : 1),
      ci,
      tear,
      max: y > BOARD.surf + 0.05 ? 0.13 : Math.max(0.32, size * 4.5),
      sq: slant ? rand(0.62, 0.8) : rand(classic ? 0.75 : 0.8, 1),
      grow: 0
    };
    scene.add(mesh);
    PUD.push(q);
    fitPuddle(q);
  }
  function fitPuddle(q) {
    if (classicFx && !q.tear) {
      q.mesh.scale.set(q.r, 1, q.r * Math.max(0.75, q.sq));
      return;
    }
    const k = q.r * (q.tear ? 1 : 1.49) * (0.5 + 0.5 * easeOut(q.grow));
    q.mesh.scale.set(k, 1, k * q.sq);
  }
  function dropPuddle(q) {
    var _q$mesh$parent;
    (_q$mesh$parent = q.mesh.parent) === null || _q$mesh$parent === void 0 || _q$mesh$parent.remove(q.mesh);
    releasePuddleMaterial(q.mesh.material);
    if (q.otherMat) releasePuddleMaterial(q.otherMat);
  }
  syncEffectLayers();
  const modeSetting = $('#modeSetting');
  for (const input of modeSetting.querySelectorAll('input')) {
    input.checked = input.value === (friendlyMode ? 'friendly' : 'original');
    input.addEventListener('change', () => {
      if (!input.checked) return;
      const next = input.value === 'friendly' ? 'friendly' : 'original';
      const now = friendlyMode ? 'friendly' : 'original';
      if (next === now) return;
      try {
        __bpStore.setItem('bp.playMode', next);
      } catch (e) {}
      location.reload();
    });
  }
  // Small swatches from the same textures used on the board.
  for (const input of effectsSetting.querySelectorAll('input')) {
    const classic = input.value === 'classic';
    input.checked = classic === classicFx;
    const ctx = input.parentElement.querySelector('canvas').getContext('2d');
    if (classic) {
      ctx.drawImage(PUD_TEX.image, 6, 24, 62, 58);
      ctx.drawImage(PUD_TEX.image, 60, 9, 28, 27);
    } else ctx.drawImage(SPLAT[2].map.image, 0, 0, 96, 96);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#2196ca';
    ctx.fillRect(0, 0, 96, 96);
    input.addEventListener('change', () => {
      if (!input.checked || classicFx === classic) return;
      classicFx = classic;
      syncEffectLayers();
      if (FL.im) drawFluidBatch(false);
      refreshCutArt();
      try {
        __bpStore.setItem('bp.splashStyle', input.value);
      } catch (_unused2) {}
      // Restyle in place, even during a board lift. Keep age, position and variant.
      for (const q of PUD) {
        if (q.tear) continue;
        // Cache the second look only when needed. A splash keeps at most one of each.
        const other = q.otherMat || puddleMaterial(q.ci, q.variant);
        q.otherMat = q.mesh.material;
        q.mesh.material = other;
        q.mesh.geometry = classic ? PUD_GEO : SPLAT_GEO;
        fitPuddle(q);
        shadePuddle(q);
      }
    });
  }
  function updatePuddles(dt) {
    for (let i = PUD.length - 1; i >= 0; i--) {
      const q = PUD[i];
      q.t += dt;
      if (q.grow < 1) {
        q.grow = Math.min(1, q.grow + dt / 0.22);
        fitPuddle(q);
      } // it spreads out where it landed
      if (q.tear) {
        if (q.t > 12) {
          q.mesh.material.opacity = 0.5 * clamp(1 - (q.t - 12) / 5);
          if (q.t > 17) {
            dropPuddle(q);
            PUD.splice(i, 1);
          }
        }
        continue;
      } // tears dry up and leave nothing
      if (q.t > 70) {
        if (!q.dried) {
          q.dried = true;
          stainFrom(q);
          saveStains();
        }
        shadePuddle(q);
        if (q.t > 82) {
          dropPuddle(q);
          PUD.splice(i, 1);
        }
      }
    }
  }
  function clearPuddles() {
    let n = 0;
    for (const q of PUD) {
      if (!q.dried && !q.tear) {
        stainFrom(q);
        n++;
      }
      dropPuddle(q);
    }
    PUD.length = 0;
    if (n) saveStains();
  }

  /* ---------- 15d. cut in the bin: nothing comes out clean ----------
     Up on the board a cut face is flat and square. Down here it is not: the meat sinks back under the skin unevenly, the face
     leans a little off true and is lumpy, the bone is left standing proud of the meat, lumps of meat cling to it, and nerves,
     vessels and strips of meat are left hanging out of it, swinging. */
  const GORE = {
    bone: new THREE.MeshStandardMaterial({
      color: 0xeee3c8,
      roughness: 0.48,
      metalness: 0,
      envMap: ENV,
      envMapIntensity: 0.35
    }),
    marrow: new THREE.MeshStandardMaterial({
      color: 0x7a2228,
      roughness: 0.3,
      metalness: 0,
      envMap: ENV,
      envMapIntensity: 0.5
    })
  };
  ENV_USERS.push(GORE.bone, GORE.marrow);
  const goreMats = new Map();
  function goreMatsOf(ci) {
    // wet meat, fat, nerve, a vein: lit and glossy
    if (goreMats.has(ci)) return goreMats.get(ci);
    const M = meatColors(ci),
      mk = (c, r) => {
        const m = new THREE.MeshStandardMaterial({
          color: c,
          roughness: r,
          metalness: 0,
          envMap: ENV,
          envMapIntensity: 0.55
        });
        ENV_USERS.push(m);
        return m;
      };
    const o = {
      meat: mk(M.meat.clone().lerp(M.meatLight, 0.3), 0.18),
      fat: mk(M.fat, 0.25),
      nerve: mk(new THREE.Color('#efe2b8'), 0.2),
      vein: mk(M.meatDark.clone().lerp(new THREE.Color('#3a1030'), 0.4), 0.12),
      artery: mk(new THREE.Color('#d9a0a0'), 0.2),
      fascia: mk(M.fascia, 0.2)
    };
    goreMats.set(ci, o);
    return o;
  }
  function noise2(seed) {
    // smooth value noise on a coarse grid
    const r = rngFrom(seed),
      G2 = [];
    for (let i = 0; i < 64 * 8; i++) G2.push(r() * 2 - 1);
    return (x, y) => {
      const xi = Math.floor(x),
        yi = Math.floor(y),
        fx = x - xi,
        fy = y - yi,
        sx = fx * fx * (3 - 2 * fx),
        sy = fy * fy * (3 - 2 * fy);
      const g = (a, b) => G2[(a % 64 + 64) % 64 * 8 + (b % 8 + 8) % 8];
      return lerp(lerp(g(xi, yi), g(xi + 1, yi), sx), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), sx), sy);
    };
  }
  // how far the meat on one half has sunk back under the skin at a point of its cut face (always into its own side)
  function recessAt(S, h, u, yt) {
    const R = h.rec;
    if (!R) return 0;
    const um = (S.uLo + S.uHi) / 2;
    let d = R.base + R.au * (u - um) + R.ay * (yt - 0.5) + R.amp * R.n(u / 0.16, yt * 3.2) + R.amp2 * R.n(u / 0.05 + 40, yt * 9 + 3);
    if (R.steps) d += R.steps * (Math.floor((u - S.uLo) / 0.17) % 2); // chewed out a bite at a time
    return clamp(d, 0.004, 0.11);
  }
  function binGoreStart(F, S) {
    const p = F.p,
      rusty = F.kind === 'rusty',
      T = meatTextures(p.color),
      mats = goreMatsOf(p.color),
      v = S.v;
    S.uLo = F.u0;
    S.uHi = F.u1;
    S.gore = [];
    for (const h of S.halves) {
      const sd = hash32(Math.round(p.seed * 1000) + h.i * 977 + 13);
      h.rec = {
        base: rusty ? 0.034 : 0.03,
        au: (rngFrom(sd)() - 0.5) * 0.08,
        ay: (rngFrom(sd + 1)() - 0.5) * 0.1,
        amp: rusty ? 0.014 : 0.022,
        amp2: rusty ? 0.004 : 0.009,
        steps: rusty ? 0.016 : 0,
        n: noise2(sd + 2)
      };
      // which of its vertices are the cut face itself
      const fl = h.g.groups.find(gr => gr.materialIndex === 2);
      h.Fl = new Uint8Array(h.N.length);
      if (fl) for (let j = fl.start; j < fl.start + fl.count; j++) h.Fl[j] = 1;
      const r = rngFrom(sd + 5),
        out = -h.sig; // a half's cut face looks toward the other half
      const P3 = (u, y, d) => v ? V3(S.at + out * d - h.ox, y, u - h.oz) : V3(u - h.ox, y, S.at + out * d - h.oz);
      const cells = [];
      for (const run of F.runs) for (let u = run.u0; u < run.u1 - 0.01; u += 1) if (halfAt(S, h.pt.side, u + 0.5) === h) cells.push(u);
      for (const c0 of cells) {
        // the rib: broken off unevenly, left standing out of the meat on one side or the other
        const bu = c0 + T.bone.u,
          by = 0.02 + T.bone.v * 0.32;
        const ch = hash32(Math.round(p.seed * 1000) + Math.round((c0 + 9) * 7)),
          mine = (ch & 1) === h.pt.side; // on each cell the bone is left standing out of one side, now and then both
        if (mine || (ch & 6) === 6) {
          const len = 0.075 + r() * 0.07,
            g = new THREE.CylinderGeometry(1, 1.06, 1, 12, 1, false),
            pa = g.attributes.position;
          for (let k = 0; k < pa.count; k++) if (pa.getY(k) > 0.49) pa.setY(k, 0.5 + (r() - 0.5) * 0.55); // a splintered end
          g.translate(0, 0.5, 0);
          g.computeVertexNormals();
          const m = new THREE.Mesh(g, GORE.bone),
            cap = new THREE.Mesh(new THREE.CircleGeometry(0.72, 12), GORE.marrow);
          cap.rotation.x = -Math.PI / 2;
          cap.position.y = 0.97;
          m.add(cap);
          const grp = new THREE.Group();
          grp.add(m);
          const ru = T.bone.ru * 0.95,
            ry = T.bone.rv * 0.32 * 0.95;
          if (v) m.scale.set(ry, len, ru);else m.scale.set(ru, len, ry);
          grp.quaternion.setFromUnitVectors(UP, v ? V3(out, 0, 0) : V3(0, 0, out));
          h.mesh.add(grp);
          S.gore.push({
            h,
            kind: 'bone',
            obj: grp,
            u: bu,
            y: by,
            len,
            base: P3(bu, by, -0.02),
            sc: 1
          });
        }
        // lumps of meat still stuck to the face
        for (let i = 0, n = (rusty ? 2 : 1) + (r() * 2 | 0); i < n; i++) {
          const u = c0 + 0.12 + r() * 0.76,
            y = 0.06 + r() * 0.24,
            mm = new THREE.Mesh(BALL, r() < 0.7 ? mats.meat : mats.fat),
            s = 0.028 + r() * 0.04;
          mm.scale.set(v ? s * 0.55 : s, s * (0.6 + r() * 0.5), v ? s : s * 0.55);
          const lg = new THREE.Group();
          lg.add(mm);
          h.mesh.add(lg);
          S.gore.push({
            h,
            kind: 'lump',
            obj: lg,
            u,
            y,
            base: P3(u, y, 0),
            sc: 1,
            s
          });
        }
        // things left hanging out of it: nerves, vessels, strips of meat
        for (const vq of T.all) {
          if (r() > (rusty ? 0.45 : 0.62)) continue;
          const u = c0 + vq.u,
            y = 0.02 + vq.v * 0.32;
          if (y < 0.05 || y > 0.33) continue;
          const kind = vq.k === 3 ? 'nerve' : vq.k === 0 ? 'artery' : vq.k === 1 ? 'vein' : r() < 0.5 ? 'strip' : 'vein';
          addDangle(F, S, h, u, y, kind, r);
        }
        if (r() < 0.8) addDangle(F, S, h, c0 + 0.15 + r() * 0.7, 0.12 + r() * 0.18, 'strip', r);
      }
    }
  }
  // ---- hanging bits: a short chain that swings under its own weight from a point on the cut face ----
  const DANG = [];
  window.__dang = DANG; // (test hook)
  function addDangle(F, S, h, u, y, kind, r) {
    const mats = goreMatsOf(F.p.color),
      L = {
        nerve: 0.17 + r() * 0.12,
        artery: 0.1 + r() * 0.08,
        vein: 0.12 + r() * 0.1,
        strip: 0.08 + r() * 0.08
      }[kind];
    const rad = {
        nerve: 0.007,
        artery: 0.015,
        vein: 0.013,
        strip: 0.02
      }[kind],
      mat = kind === 'nerve' ? mats.nerve : kind === 'artery' ? mats.artery : kind === 'vein' ? mats.vein : r() < 0.6 ? mats.meat : mats.fascia;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((TUBE_SEG + 1) * TUBE_RAD * 3), 3));
    geo.setIndex(TUBE_IDX);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    mesh.layers.set(MODERN_FX);
    DANG.push({
      p0: F.p,
      F,
      S,
      h,
      u,
      y,
      kind,
      L,
      rad,
      flat: kind === 'strip' ? 0.45 : 1,
      mesh,
      geo,
      pts: null,
      prev: null,
      on: 0,
      drip: kind === 'artery' || kind === 'vein' ? rand(0.3, 1.5) : 0,
      ci: F.p.color,
      local: null,
      sway: r() * TAU
    });
  }
  const _dA = V3(),
    _dN = V3(),
    _dT = V3(),
    _dB = V3(),
    _dP = V3();
  function dangleAnchor(d, out) {
    // where its root is now, in the world, and which way is out of the face there
    const h = d.h,
      S = d.S;
    if (!S.done && d.F.split === S) {
      splitPoint(d.F, h, d.u, d.y, out);
      const rec = recessAt(S, h, d.u, clamp((d.y - 0.02) / 0.32));
      const obj = h.q ? h.q.m.body : h.mesh;
      _dN.set(S.v ? -h.sig : 0, 0, S.v ? 0 : -h.sig).transformDirection(obj.matrixWorld);
      out.addScaledVector(_dN, -rec * (obj.matrixWorld.getMaxScaleOnAxis ? obj.matrixWorld.getMaxScaleOnAxis() : 1));
      return out;
    }
    const q = h.q;
    if (!q || !q.m) return null;
    if (!d.local) {
      const rec = recessAt(S, h, d.u, clamp((d.y - 0.02) / 0.32));
      d.local = S.v ? V3(S.at - h.sig * 0 + h.sig * rec - h.ox, d.y, d.u - h.oz) : V3(d.u - h.ox, d.y, S.at + h.sig * rec - h.oz);
    }
    q.m.body.updateWorldMatrix(true, false);
    _dN.set(S.v ? -h.sig : 0, 0, S.v ? 0 : -h.sig).transformDirection(q.m.body.matrixWorld);
    return q.m.body.localToWorld(out.copy(d.local));
  }
  function updateDangles(dt) {
    for (let i = DANG.length - 1; i >= 0; i--) {
      const d = DANG[i],
        S = d.S,
        h = d.h;
      const owner = h.q || d.p0;
      if (!owner || !owner.m) {
        disposeDangle(d);
        DANG.splice(i, 1);
        continue;
      }
      // Pieces left in the bin can still have visible roots under the hidden set.
      // Their strands live in the scene and must not drip during the outside shot.
      if (!owner.m.root.visible || G.rescue && !BSTAGE.set.visible) {
        d.mesh.visible = false;
        continue;
      }
      const e = S.dir > 0 ? S.st.front - d.u : d.u - S.st.front;
      if (!d.pts && (S.done || h.q || e > 0.06)) {
        // the cut has reached it: it comes out of the face
        const a = dangleAnchor(d, _dA);
        if (!a) continue;
        const sc = owner.sc || 1;
        d.pts = [];
        d.prev = [];
        for (let k = 0; k <= TUBE_SEG; k++) {
          const t = k / TUBE_SEG,
            pp = a.clone().addScaledVector(_dN, d.L * sc * t * 0.8);
          pp.y -= d.L * sc * t * t * 0.4;
          d.pts.push(pp);
          d.prev.push(pp.clone());
        }
      }
      if (!d.pts) continue;
      const onBoard = h.q && (h.q.state === 'board' || h.q.state === 'bin');
      d.on = lerp(d.on, onBoard ? 0 : 1, clamp(dt * (onBoard ? 8 : 3))); // tucked away when it is set down against another block
      d.mesh.visible = d.on > 0.02;
      if (!d.mesh.visible) continue;
      const a = dangleAnchor(d, _dA);
      if (!a) continue;
      const sc = owner.sc || 1,
        seg = d.L * sc / TUBE_SEG,
        sub = 2,
        h2 = dt / sub;
      for (let s = 0; s < sub; s++) {
        d.pts[0].copy(a);
        for (let k = 1; k <= TUBE_SEG; k++) {
          const p = d.pts[k],
            q = d.prev[k];
          _dP.copy(p).sub(q).multiplyScalar(0.96);
          q.copy(p);
          p.add(_dP);
          p.y -= 9.8 * h2 * h2 * 0.6;
        }
        for (let it = 0; it < 4; it++) {
          // the first bit stands stiffly out of the face before it bends down
          _dT.copy(a).addScaledVector(_dN, seg * 1.1);
          d.pts[1].lerp(_dT, 0.5);
          for (let k = 1; k <= TUBE_SEG; k++) {
            const A = d.pts[k - 1],
              B = d.pts[k];
            _dB.copy(B).sub(A);
            const l = _dB.length() || 1e-6,
              f = (l - seg) / l;
            if (k === 1) B.addScaledVector(_dB, -f);else {
              A.addScaledVector(_dB, f * 0.5);
              B.addScaledVector(_dB, -f * 0.5);
            }
          }
          d.pts[0].copy(a);
          for (let k = 1; k <= TUBE_SEG; k++) {
            const gy = juiceSurf(d.pts[k].x, d.pts[k].z) + d.rad * sc;
            if (d.pts[k].y < gy) d.pts[k].y = gy;
          }
        }
      }
      // the tube along it, a little swollen at the cut end, thin at the loose end
      const arr = d.geo.attributes.position.array;
      for (let k = 0; k <= TUBE_SEG; k++) {
        const P = d.pts[k],
          Q = d.pts[Math.min(TUBE_SEG, k + 1)],
          R0 = d.pts[Math.max(0, k - 1)];
        _dT.copy(Q).sub(R0).normalize();
        _dB.set(0, 1, 0).addScaledVector(_dT, -_dT.y);
        if (_dB.lengthSq() < 0.01) _dB.set(1, 0, 0);
        _dB.normalize();
        _dP.copy(_dT).cross(_dB);
        const t = k / TUBE_SEG,
          rr = d.rad * sc * d.on * (1.15 - 0.55 * t) * (d.kind === 'artery' || d.kind === 'vein' ? 1 : 0.85 + 0.25 * Math.sin(t * 11 + d.sway));
        for (let m = 0; m < TUBE_RAD; m++) {
          const ang = m / TUBE_RAD * TAU,
            ca = Math.cos(ang) * rr,
            sa = Math.sin(ang) * rr * d.flat,
            o = (k * TUBE_RAD + m) * 3;
          arr[o] = P.x + _dB.x * sa + _dP.x * ca;
          arr[o + 1] = P.y + _dB.y * sa + _dP.y * ca;
          arr[o + 2] = P.z + _dB.z * sa + _dP.z * ca;
        }
      }
      d.geo.attributes.position.needsUpdate = true;
      d.geo.computeVertexNormals();
      d.geo.computeBoundingSphere();
      if (!classicFx && d.drip > 0 && owner.state !== 'board') {
        d.drip -= dt;
        if (d.drip <= 0) {
          d.drip = rand(0.6, 2.2);
          juiceDrop(d.pts[TUBE_SEG].clone(), d.ci, V3(rand(-0.1, 0.1), -0.2, rand(-0.1, 0.1)), rand(0.035, 0.055));
        }
      } // a vein still drips from its open end
    }
  }
  function disposeDangle(d) {
    scene.remove(d.mesh);
    d.geo.dispose();
  }
  function dropDanglesOf(q) {
    for (let i = DANG.length - 1; i >= 0; i--) {
      const d = DANG[i];
      if (d.h.q === q || !d.h.q && d.p0 === q) {
        disposeDangle(d);
        DANG.splice(i, 1);
      }
    }
  }
  // bones and lumps ride on the face as it opens; folded into it until the cut reaches them
  function updateGore(F) {
    const S = F.split;
    if (!S || !S.gore) return;
    for (const g of S.gore) {
      const h = g.h,
        e = S.dir > 0 ? S.st.front - g.u : g.u - S.st.front,
        show = S.relax >= 0 || S.done ? 1 : smooth((e - 0.04) / 0.25);
      const yt = clamp((g.y - 0.02) / 0.32),
        D = splitShape(S, h, 0, g.u, yt),
        rec = recessAt(S, h, g.u, yt) * show;
      const dn = h.sig * (D.n + rec); // on the sunken face
      g.obj.position.copy(g.base);
      if (S.v) g.obj.position.x += dn;else g.obj.position.z += dn;
      g.obj.position.y += D.y;
      g.obj.visible = show > 0.02;
      g.obj.scale.setScalar(Math.max(0.001, show));
      if (g.kind === 'bone') {
        g.obj.scale.set(1, Math.max(0.001, show) * (1 + rec / Math.max(0.01, g.len) * 0.9), 1);
      }
    }
  }

  /* ---------- 20. per-frame game update ---------- */
  function updateGame(dt) {
    var _G$cut7, _G$cut8;
    G.time += dt;
    G.modeT += dt;
    if (binStage) {
      binWorldTick(dt);
      SND.pumpBinAudio();
    }
    if (G.rescue && !SCI_R && !G.cut && (G.rescue.phase === 'fall' || G.rescue.phase === 'play')) warmBinTool();
    if (BINW !== null && BINW !== void 0 && BINW.entering || G.rescue && G.rescue.phase !== 'play') {
      // Selection is a separate scene mesh. These frames bypass updateGuide.
      clearSelectionHalo();
      updateRescue(dt);
      return;
    }
    if (G.restartQueued && G.mode !== 'intro' && !G.cut) beginRestartSweep();
    if (G.mode === 'restart') {
      updateRestartSweep(dt);
      updateBin(dt);
      updateParticles(dt);
      return;
    }
    if (G.mode === 'intro') {
      separation(dt);
      if (G.modeT > G.introCamAt && !G.introCamStarted) {
        G.introCamStarted = true;
        camMove(G.camGame, 3.55, smoother);
      }
      let done = true;
      for (const p of G.pieces) {
        if (p.state === 'run') {
          updateRun(p, dt);
          done = false;
        } else if (p.state === 'pant' && p.pantT < 0.9) done = false;
      }
      if (done && G.introCamStarted && G.camT >= 1) {
        G.mode = 'play';
        G.modeT = 0;
        document.body.classList.remove('cinema');
        say();
        controls();
        cutUI();
        if (G.cutsTotal && !cutKnown()) say('hint.cutIntro');
      }
    } else if (G.mode === 'beat') updateBeat(dt);else if (G.mode === 'cleared') {
      if (G.modeT > 0.9 && BIN.open < 0.05 && !G.clearShown) showClear();
    } else if (G.mode === 'lift') updateLift(dt);
    updateCutFx(dt);
    updateDoom();
    for (const p of G.pieces) {
      if (!p.m || p.state === 'towerDone') continue;
      if (p.state === 'tween') updateTween(p, dt);
      if (p.state === 'held' && p.lastWp) {
        p.vel.lerp(_v.copy(p.wp).sub(p.lastWp).multiplyScalar(1 / Math.max(dt, 1e-3)), clamp(dt * 10));
        p.lastWp.copy(p.wp);
      }
      if (p.state === 'drop') updateDrop(p, dt);
      animatePiece(p, dt);
      if (p.flinch && G.time - p.flinch < 0.35) {
        const k = (G.time - p.flinch) / 0.35;
        p.m.body.position.y += Math.sin(k * Math.PI) * 0.16;
      }
      if (p.isPart) updateDrips(p, dt);
    }
    // Resolve the far hand after both pieces have moved this frame.
    const pulled = (_G$cut7 = G.cut) === null || _G$cut7 === void 0 ? void 0 : _G$cut7.fx;
    if ((pulled === null || pulled === void 0 ? void 0 : pulled.kind) === 'tear' && pulled.parts && !pulled.snapped) {
      moveGrips(pulled);
      for (const q of pulled.parts) {
        var _q$m;
        if (q.grip && ((_q$m = q.m) === null || _q$m === void 0 ? void 0 : _q$m.arms.length) === 2) {
          for (const a of q.m.arms) if (a.userData.unshifted) a.position.copy(a.userData.unshifted);
          poseArms(q, 'grip', dt);
        }
      }
    }
    sciPlace();
    if (friendlyMode && SCI && G.cut && G.cut.fx && G.cut.fx.friendly && !G.cut.fx.parts) SCI.position.y += 0.22 * (G.cut.sc || 1);
    if (!friendlyMode) updateBladeJuice();
    if (classicFx && (_G$cut8 = G.cut) !== null && _G$cut8 !== void 0 && _G$cut8.fx) drawClassicCut(G.cut.fx, dt);
    if (G.rescue) {
      updateBinStageAmbience(dt);
      socUpdate(dt);
      updateMoldRattle(dt);
    } else updateBin(dt);
    updateGuide();
    updateParticles(dt);
    updatePuddles(dt);
  }
  function cutKnown() {
    try {
      return __bpStore.getItem(saveKey('bp.cutKnown')) === '1' || !!G.rescue && __bpStore.getItem(saveKey('bp.bin.cutKnown')) === '1';
    } catch (e) {
      return false;
    }
  }

  /* ---------- 21. sound ---------- */
  const SND = (() => {
    let ctx = null,
      master = null,
      bus = null,
      verbIn = null,
      noiseBuf = null,
      on = true,
      musicIn = null,
      musicRoom = null,
      tinIn = null,
      vgain = null;
    try {
      on = __bpStore.getItem('bp.sound') !== 'off';
    } catch (e) {}
    const recent = {
      step: [],
      hop: [],
      drip: [],
      snip: []
    };
    function makeIR(sec, decay) {
      const len = Math.floor(ctx.sampleRate * sec),
        b = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1);
      }
      return b;
    }
    function graph() {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 10;
      comp.ratio.value = 3;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;
      master = ctx.createGain();
      master.gain.value = on ? 0.95 : 0;
      master.connect(ctx.destination);
      bus = ctx.createGain();
      bus.gain.value = 1;
      bus.connect(comp);
      comp.connect(master);
      const verb = ctx.createConvolver();
      verb.buffer = makeIR(1.25, 3.2);
      const vg = vgain = ctx.createGain();
      vg.gain.value = 0.22;
      verb.connect(vg);
      vg.connect(comp);
      // inside the steel bin everything rings a little: two short combs off the effects bus, only turned up down there
      tinIn = ctx.createGain();
      tinIn.gain.value = 0;
      bus.connect(tinIn);
      const tbp = ctx.createBiquadFilter();
      tbp.type = 'bandpass';
      tbp.frequency.value = 1500;
      tbp.Q.value = 0.5;
      tbp.connect(comp);
      for (const [dl, fb] of [[0.0137, 0.62], [0.0213, 0.55]]) {
        const d = ctx.createDelay(0.1);
        d.delayTime.value = dl;
        const f = ctx.createGain();
        f.gain.value = fb;
        tinIn.connect(d);
        d.connect(f);
        f.connect(d);
        d.connect(tbp);
      }
      verbIn = verb;
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      // music: its own soft room, straight to the master so the effects compressor never pumps it
      const mlp = ctx.createBiquadFilter();
      mlp.type = 'lowpass';
      mlp.frequency.value = 5200;
      mlp.Q.value = 0.5;
      const mverb = ctx.createConvolver();
      mverb.buffer = makeIR(2.8, 2.6);
      musicIn = ctx.createGain();
      musicIn.gain.value = 0;
      musicIn.connect(mlp);
      mlp.connect(mverb);
      function gain(value) {
        const g = ctx.createGain();
        g.gain.value = value;
        return g;
      }
      const open = gain(1),
        closed = gain(0);
      musicRoom = {
        open,
        closed,
        soft: gain(0)
      };
      mlp.connect(open);
      mverb.connect(gain(.34)).connect(open);
      open.connect(master);

      // The right hand reaches Ab5 (831 Hz). Soften the hammer and upper
      // harmonics above it, keeping the notes in both the piano and room return.
      const lid = ctx.createBiquadFilter(),
        air = ctx.createBiquadFilter();
      lid.type = 'highshelf';
      lid.frequency.value = 1050;
      lid.gain.value = -15;
      air.type = 'lowpass';
      air.frequency.value = 1650;
      air.Q.value = -3;
      musicRoom.soft.connect(gain(.60)).connect(lid);
      mverb.connect(gain(.82)).connect(lid);
      lid.connect(air);
      air.connect(closed);
      closed.connect(master);
      // Only the short reflections off the bin walls get a hollow low-mid ring.
      const wall = ctx.createBiquadFilter();
      wall.type = 'bandpass';
      wall.frequency.value = 365;
      wall.Q.value = .8;
      air.connect(wall);
      for (const [time, feedback] of [[.019, .40], [.031, .34]]) {
        const delay = ctx.createDelay(.06);
        delay.delayTime.value = time;
        wall.connect(delay);
        delay.connect(gain(feedback)).connect(delay);
        delay.connect(gain(.17)).connect(closed);
      }
    }
    function init() {
      if (ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ctx = new AC();
      } catch (e) {
        return false;
      }
      ctx.addEventListener('statechange', audioStateChanged);
      graph();
      return true;
    }
    // An OS interruption can leave the film running with a stopped audio clock.
    // Retry briefly, then wait for focus or a user gesture if playback is blocked.
    let pageAway = false,
      retryTimer = 0,
      attempts = 0;
    const retryDelays = [60, 250, 750, 1800, 4000];
    const inactive = () => pageAway || document.hidden || G.paused || lost;
    const canResume = () => ctx && on && !inactive() && (ctx.state === 'suspended' || ctx.state === 'interrupted');
    function clearRetries() {
      clearTimeout(retryTimer);
      retryTimer = attempts = 0;
    }
    function scheduleResume() {
      if (!canResume() || retryTimer || attempts >= retryDelays.length) return;
      retryTimer = setTimeout(() => {
        retryTimer = 0;
        if (!canResume()) return;
        ctx.resume().catch(() => {});
        scheduleResume();
      }, retryDelays[attempts++]);
    }
    function resumeAudio() {
      if (!canResume()) return;
      clearRetries();
      ctx.resume().catch(() => {});
      scheduleResume();
    }
    function suspendAudio() {
      clearRetries();
      if (ctx && (ctx.state === 'running' || ctx.state === 'interrupted')) ctx.suspend().catch(() => {});
    }
    function audioStateChanged() {
      if (ctx.state === 'running') {
        clearRetries();
        if (inactive()) suspendAudio(); // a late resume must not undo a pause
        else if (G.rescue) {
          warmCalls();
          warmBinSounds();
        }
      } else if (canResume()) scheduleResume();else clearRetries();
    }
    window.addEventListener('pagehide', () => {
      pageAway = true;
      suspendAudio();
    });
    window.addEventListener('pageshow', () => {
      pageAway = false;
      resumeAudio();
    });
    window.addEventListener('focus', resumeAudio);
    document.addEventListener('visibilitychange', resumeAudio);
    document.addEventListener('pointerup', resumeAudio, true);
    document.addEventListener('keydown', resumeAudio, true);
    function unlock() {
      if (!init()) return;
      resumeAudio();
      PIANO.load();
      SCREAM.load();
    }
    // Only the flight and the furnace are skippable. Gate their direct and
    // reverb sends together, including any voices already scheduled to start later.
    let kilnMix = null,
      routingKiln = false;
    function kilnSounds(play) {
      if (!ready()) return;
      if (!kilnMix) {
        const dry = ctx.createGain(),
          wet = ctx.createGain();
        dry.connect(bus);
        wet.connect(verbIn);
        kilnMix = {
          dry,
          wet
        };
      }
      routingKiln = true;
      try {
        play();
      } finally {
        routingKiln = false;
      }
    }
    function endKilnSounds() {
      if (!kilnMix) return;
      const mix = kilnMix;
      kilnMix = null;
      for (const g of [mix.dry, mix.wet]) {
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
        setTimeout(() => g.disconnect(), 90);
      }
    }
    const now = () => ctx.currentTime;
    function out(node, pan = 0, wet = 0.15, focus = false) {
      let n = node;
      if (focus) {
        // Bring the vowel forward on small speakers without raising its pitch.
        const eq = ctx.createBiquadFilter();
        eq.type = 'peaking';
        eq.frequency.value = 1450;
        eq.Q.value = 0.88;
        eq.gain.value = 2.8;
        n.connect(eq);
        n = eq;
      }
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = clamp(pan, -1, 1);
        n.connect(p);
        n = p;
      }
      n.connect(routingKiln ? kilnMix.dry : bus);
      if (wet > 0) {
        const s = ctx.createGain();
        s.gain.value = wet;
        n.connect(s);
        s.connect(routingKiln ? kilnMix.wet : verbIn);
      }
    }
    let VOL = 1;
    function env(g, t0, a, peak, d, curve = 'exp') {
      peak *= VOL;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + a);
      if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);else g.gain.linearRampToValueAtTime(0.0001, t0 + a + d);
    }
    function tone(type, f0, f1, t0, a, d, peak, o = {}) {
      var _o$wet;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + (o.glide || a + d));
      if (o.vib) {
        const l = ctx.createOscillator(),
          lg = ctx.createGain();
        l.frequency.value = o.vib;
        lg.gain.value = o.vibAmt || f0 * 0.04;
        l.connect(lg);
        lg.connect(osc.frequency);
        l.start(t0);
        l.stop(t0 + a + d + 0.05);
      }
      const g = ctx.createGain();
      env(g, t0, a, peak, d, o.curve);
      let n = osc;
      if (o.lp) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = o.lp;
        f.Q.value = o.q || 0.7;
        osc.connect(f);
        n = f;
      }
      n.connect(g);
      out(g, o.pan || 0, (_o$wet = o.wet) !== null && _o$wet !== void 0 ? _o$wet : 0.12);
      osc.start(t0);
      osc.stop(t0 + a + d + 0.05);
    }
    function noise(t0, a, d, peak, type, f0, f1, q = 1, o = {}) {
      var _o$wet2;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.playbackRate.value = o.rate || 1;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t0 + a + d);
      f.Q.value = q;
      const g = ctx.createGain();
      env(g, t0, a, peak, d, o.curve);
      src.connect(f);
      f.connect(g);
      out(g, o.pan || 0, (_o$wet2 = o.wet) !== null && _o$wet2 !== void 0 ? _o$wet2 : 0.1);
      // The randomized start leaves only 0.5–2 seconds in this buffer.
      // Continue through the end of the scheduled fade, including long pours.
      const offset = Math.random() * 1.5;
      src.loop = offset + (a + d + .05) * src.playbackRate.value > noiseBuf.duration;
      src.start(t0, offset);
      src.stop(t0 + a + d + .05);
    }
    // Reuse a source, filter and gain across non-overlapping droplets or
    // crackles. Preserve every hit, its pan and its own pitch/amplitude envelope.
    function scatter(hits, type, wet, q = 1, lowpass = 0) {
      const lanes = [],
        sine = type === 'sine';
      for (const h of hits.sort((a, b) => a.t - b.t)) {
        let lane = lanes.find(l => l.end + .002 <= h.t);
        if (!lane) {
          const src = sine ? ctx.createOscillator() : ctx.createBufferSource();
          const g = ctx.createGain();
          if (!sine) {
            src.buffer = noiseBuf;
            src.loop = true;
          }
          let node = src;
          if (!sine || lowpass) {
            const filter = ctx.createBiquadFilter();
            filter.type = sine ? 'lowpass' : type;
            filter.Q.value = q;
            if (sine) filter.frequency.value = lowpass;
            node.connect(filter);
            node = filter;
          }
          const pan = h.pan != null && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          node.connect(g);
          if (pan) g.connect(pan);
          out(pan || g, 0, wet);
          lane = {
            src,
            g,
            pan,
            pitch: sine ? src.frequency : node.frequency,
            start: h.t
          };
          lanes.push(lane);
        }
        const {
          pitch,
          g,
          pan
        } = lane;
        lane.end = h.t + h.attack + h.decay;
        if (pan) pan.pan.setValueAtTime(h.pan, h.t);
        pitch.setValueAtTime(h.f, h.t);
        if (h.to) pitch.exponentialRampToValueAtTime(h.to, h.glide ? h.t + h.glide : lane.end);
        env(g, h.t, h.attack, h.peak, h.decay);
        g.gain.setValueAtTime(0, lane.end + .001);
      }
      for (const lane of lanes) {
        if (sine) lane.src.start(lane.start);else lane.src.start(lane.start, Math.random() * 1.5);
        lane.src.stop(lane.end + .002);
      }
    }
    function panOf(p) {
      if (!p || !p.m) return 0;
      const v = p.m.root.getWorldPosition(V3()).project(camera);
      return clamp(v.x * 0.8, -0.9, 0.9);
    }
    function binPan() {
      const v = BIN.root.position.clone().project(camera);
      return clamp(v.x * 0.8, -0.9, 0.9);
    }
    function distGain(p) {
      if (!p || !p.m) return 1;
      const d = camera.position.distanceTo(p.m.root.getWorldPosition(V3()));
      return clamp(2.2 / (1 + d * 0.11), 0, 1.3);
    }
    function limit(key, max, win) {
      const t = performance.now();
      const a = recent[key];
      while (a.length && t - a[0] > win) a.shift();
      if (a.length >= max) return false;
      a.push(t);
      return true;
    }
    const ready = () => ctx && on && (ctx.state === 'running' || window.OfflineAudioContext && ctx instanceof OfflineAudioContext);
    const voice = p => 1 + (p && p.seed || 0) % 1 * 0.35 - (p ? (p.cells.length - 5) * 0.03 : 0);
    function splash(t, v, pan = 0) {
      for (let i = 0; i < 7; i++) {
        const tt = t + Math.random() * 0.22,
          f = 650 + Math.random() * 900;
        tone('sine', f * 1.7, f, tt, 0.002, 0.05 + Math.random() * 0.05, 0.05 * v, {
          glide: 0.03,
          pan,
          wet: 0.16
        });
      }
      noise(t, 0.004, 0.16, 0.22 * v, 'lowpass', 2400, 420, 0.9, {
        pan,
        wet: 0.1
      });
    }

    /* --- piano: soft grand piano samples, played live --- */
    const PIANO = (() => {
      let bufs = null,
        loading = false;
      const notes = Object.keys(window.__PIANO__ || {}).map(Number).sort((a, b) => a - b);
      function load() {
        if (bufs || loading || !ctx || !notes.length) return;
        loading = true;
        const out = {};
        let left = notes.length;
        for (const m of notes) {
          try {
            const bin = atob(window.__PIANO__[m]);
            const u8 = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
            const okf = b => {
                out[m] = b;
                if (--left === 0) {
                  bufs = out;
                  MUSIC.ready();
                }
              },
              errf = () => {
                if (--left === 0) {
                  bufs = out;
                  MUSIC.ready();
                }
              };
            const pr = ctx.decodeAudioData(u8.buffer, okf, errf);
            if (pr && pr.catch) pr.catch(() => {});
          } catch (e) {
            if (--left === 0) {
              bufs = out;
              MUSIC.ready();
            }
          }
        }
      }
      function play(m, t, vel, dur, dest) {
        if (!bufs) return false;
        let best = null;
        for (const n of notes) if (bufs[n] && (best === null || Math.abs(n - m) < Math.abs(best - m))) best = n;
        if (best === null) return false;
        const src = ctx.createBufferSource();
        src.buffer = bufs[best];
        src.playbackRate.value = Math.pow(2, (m - best) / 12);
        const g = ctx.createGain();
        g.gain.setValueAtTime(vel, t);
        g.gain.setValueAtTime(vel, t + dur);
        g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 1.1);
        src.connect(g);
        g.connect(dest);
        // Notes are scheduled a bar ahead. Round off the first 80 ms on the
        // inside path only, so crossing the rim never changes the main piano.
        if (dest === musicIn) {
          const attack = ctx.createGain();
          attack.gain.setValueAtTime(.08, t);
          attack.gain.linearRampToValueAtTime(1, t + .08);
          g.connect(attack).connect(musicRoom.soft);
        }
        src.start(t);
        src.stop(t + dur + 1.2);
        return true;
      }
      return {
        load,
        play,
        get ok() {
          return !!bufs;
        }
      };
    })();

    /* --- background music: slow D-flat piano, made up as it goes --- */
    const MUSIC = (() => {
      const BPM = 64,
        BEAT = 60 / BPM,
        BAR = BEAT * 4;
      const CH = {
        Db9: {
          b: [37, 49],
          v: [53, 56, 60, 63],
          m: [65, 68, 72, 73, 75, 77, 80]
        },
        Db9b: {
          b: [37, 49],
          v: [60, 63, 65, 68],
          m: [72, 73, 75, 77, 80]
        },
        Bbm9: {
          b: [34, 46],
          v: [56, 60, 61, 65],
          m: [65, 68, 70, 72, 73, 77]
        },
        Ebm9: {
          b: [39, 51],
          v: [54, 58, 61, 65],
          m: [66, 70, 73, 75, 77]
        },
        Ab13: {
          b: [32, 44],
          v: [54, 58, 61, 65],
          m: [66, 68, 70, 73, 75, 77]
        },
        Gb9: {
          b: [42, 54],
          v: [53, 56, 58, 61],
          m: [66, 68, 70, 72, 73, 77]
        },
        Fm7: {
          b: [41, 53],
          v: [56, 60, 63, 65],
          m: [65, 68, 70, 72, 75, 77]
        }
      };
      const SEC = {
        A: ['Db9', 'Bbm9', 'Ebm9', 'Ab13'],
        B: ['Gb9', 'Fm7', 'Ebm9', 'Db9b'],
        C: ['Gb9', 'Ab13', 'Fm7', 'Bbm9'],
        D: ['Ebm9', 'Ab13', 'Db9', 'Db9b']
      };
      let playing = false,
        nextT = 0,
        queue = [],
        bars = [],
        secName = null,
        secBar = 0,
        firstPass = ['A', 'B', 'C', 'D'],
        lastMel = 72,
        timer = 0,
        level = 1.15;
      const R = (a, b) => a + Math.random() * (b - a);
      function pickSection() {
        if (firstPass.length) return firstPass.shift();
        const opts = ['A', 'B', 'C', 'D'].filter(s => s !== secName);
        return opts[Math.random() * opts.length | 0];
      }
      function n(m, t, v, d) {
        PIANO.play(m, t + R(-0.012, 0.012), v * R(0.86, 1.08), d, musicIn);
      }
      function bar(t0) {
        if (!secName || secBar >= 4) {
          secName = pickSection();
          secBar = 0;
        }
        const ch = CH[SEC[secName][secBar]],
          end = BAR + 0.35;
        secBar++;
        bars.push({
          t: t0,
          ch
        });
        if (bars.length > 6) bars.shift();
        n(ch.b[0], t0, 0.42, end);
        if (Math.random() < 0.4) n(ch.b[1], t0 + BEAT * 2, 0.2, BAR * 0.5 + 0.2);
        const v = ch.v,
          r = Math.random();
        if (r < 0.34) v.forEach((m, i) => n(m, t0 + 0.03 + i * 0.028, 0.23, end));else if (r < 0.6) v.forEach((m, i) => n(m, t0 + BEAT * 0.5 + i * 0.024, 0.22, end - BEAT * 0.5));else if (r < 0.85) {
          v.forEach((m, i) => n(m, t0 + BEAT * (0.5 + i * 0.5), 0.2, end - BEAT * (0.5 + i * 0.5)));
          n(v[3], t0 + BEAT * 3, 0.12, BEAT + 0.3);
        } else {
          n(v[1], t0 + BEAT, 0.2, end - BEAT);
          n(v[3], t0 + BEAT, 0.2, end - BEAT);
          n(v[0], t0 + BEAT * 2.5, 0.17, end - BEAT * 2.5);
          n(v[2], t0 + BEAT * 2.5, 0.17, end - BEAT * 2.5);
        }
        const melP = secName === 'B' || secName === 'C' ? 0.72 : 0.5;
        if (Math.random() < melP) {
          const rhythms = [[1, 2.5], [0.5, 1.5, 3], [2, 2.5, 3.5], [1, 1.5, 2, 3], [0, 2], [2.5, 3]];
          const rh = rhythms[Math.random() * rhythms.length | 0];
          rh.forEach((b, i) => {
            const pool = ch.m.filter(m => Math.abs(m - lastMel) <= 5 && m !== lastMel);
            const pick = pool.length ? pool : ch.m;
            pick.sort((a, c) => Math.abs(a - lastMel) - Math.abs(c - lastMel));
            const m = pick[Math.min(pick.length - 1, Math.random() * Math.min(3, pick.length) | 0)];
            lastMel = m;
            const nb = i + 1 < rh.length ? rh[i + 1] : 4.4;
            n(m, t0 + BEAT * b, 0.3, BEAT * (nb - b) + 0.25);
          });
        }
      }
      function tick() {
        if (!playing || !ctx || !PIANO.ok || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        if (nextT < t + 0.05) nextT = t + 0.1;
        while (nextT < t + 0.7) {
          bar(nextT);
          nextT += BAR;
        }
      }
      function start() {
        if (playing) return;
        playing = true;
        if (!timer) timer = setInterval(tick, 150);
        if (ctx) {
          const t = ctx.currentTime;
          for (const g of [musicIn.gain, musicRoom.soft.gain]) {
            g.cancelScheduledValues(t);
            g.setValueAtTime(g.value, t);
            g.linearRampToValueAtTime(level, t + 4);
          }
        }
        tick();
      }
      function current() {
        const t = ctx ? ctx.currentTime : 0;
        let c = bars.length ? bars[0].ch : CH.Db9;
        for (const b of bars) if (b.t <= t) c = b.ch;
        return c;
      }
      function chord(kind) {
        // a soft chord in the current harmony
        if (!ctx || !PIANO.ok) return false;
        const ch = current(),
          t = ctx.currentTime + 0.01;
        if (kind === 'full') {
          PIANO.play(ch.b[1], t, 0.5, 2.4, musicIn);
          ch.v.forEach((m, i) => PIANO.play(m + 12, t + 0.05 + i * 0.045, 0.42, 2.4, musicIn));
          PIANO.play(ch.m[ch.m.length - 1], t + 0.3, 0.38, 2.2, musicIn);
        } else ch.v.slice(1).forEach((m, i) => PIANO.play(m + 12, t + i * 0.035, 0.36, 1.6, musicIn));
        return true;
      }
      return {
        start,
        ready() {
          if (playing) tick();
        },
        chord,
        _bar: bar,
        get playing() {
          return playing;
        }
      };
    })();

    /* --- the recorded scream: a real one, cleaned of the game noise it was recorded over --- */
    const SCREAM = (() => {
      let buf = null,
        lead = 0,
        loading = false;
      function load() {
        if (buf || loading || !ctx || !window.__SCREAM__) return;
        loading = true;
        const fail = () => {
          loading = false;
        };
        try {
          const bin = atob(window.__SCREAM__);
          const u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          const pr = ctx.decodeAudioData(u8.buffer, b => {
            // where the voice starts (some decoders keep the encoder's few ms of silence in front)
            const d = b.getChannelData(0);
            let i = 0;
            while (i < d.length && Math.abs(d[i]) < 0.02) i++;
            lead = Math.max(0, i / b.sampleRate - 0.003);
            buf = b;
            loading = false;
          }, fail);
          if (pr && pr.catch) pr.catch(fail);
        } catch (e) {
          fail();
        }
      }
      return {
        load,
        get buf() {
          return buf;
        },
        get lead() {
          return lead;
        }
      };
    })();
    // the scream's pitch for this block: about the recording's own for a middling voice, higher for small light ones
    const cryRate = p => clamp(0.93 * Math.pow(voice(p), 0.65), 0.8, 1.15);
    function cry(p, o) {
      var _o$len, _o$fall, _o$fade, _o$attack, _o$pan, _o$wet3;
      // play a stretch of the recording and let it die away; false if it isn't loaded, so the synth can take over
      const b = SCREAM.buf;
      if (!b || !ready()) return false;
      const t0 = now() + (o.at || 0),
        pan = panOf(p),
        r = o.rate,
        from = SCREAM.lead + (o.from || 0);
      const len = Math.max(0.1, Math.min((_o$len = o.len) !== null && _o$len !== void 0 ? _o$len : 9, b.duration - from - 0.006)); // seconds of the recording to use
      const fall = (_o$fall = o.fall) !== null && _o$fall !== void 0 ? _o$fall : 0.88,
        F = Math.min((_o$fade = o.fade) !== null && _o$fade !== void 0 ? _o$fade : 0.12, len / r * 0.5); // the fade-out, and how far the pitch sags during it
      const tf = t0 + Math.max(0.03, (len - F * r * (1 + fall) / 2) / r),
        end = tf + F; // the fade starts so the voice runs out as it ends
      const src = ctx.createBufferSource();
      src.buffer = b;
      if (o.scoop) {
        src.playbackRate.setValueAtTime(r * o.scoop, t0);
        src.playbackRate.linearRampToValueAtTime(r, t0 + 0.06);
      } // slide up into it when it starts mid-scream
      else src.playbackRate.setValueAtTime(r, t0);
      src.playbackRate.setValueAtTime(r, tf);
      src.playbackRate.linearRampToValueAtTime(r * fall, end); // the voice sinks as the breath gives out
      const g = ctx.createGain(),
        pk = o.vol * VOL,
        at = (_o$attack = o.attack) !== null && _o$attack !== void 0 ? _o$attack : 0.004;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(pk, t0 + at);
      g.gain.setValueAtTime(pk, tf - 0.002);
      const N = 64,
        curve = new Float32Array(N); // holds a moment, then drops away fast
      for (let i = 0; i < N; i++) curve[i] = Math.max(0.0001, pk * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * i / (N - 1)), 1.5));
      g.gain.setValueCurveAtTime(curve, tf, F);
      if (o.lp) {
        const lf = ctx.createBiquadFilter();
        lf.type = 'lowpass';
        lf.frequency.value = o.lp;
        lf.Q.value = 0.8;
        src.connect(lf);
        lf.connect(g);
      } else src.connect(g);
      out(g, (_o$pan = o.pan) !== null && _o$pan !== void 0 ? _o$pan : pan, (_o$wet3 = o.wet) !== null && _o$wet3 !== void 0 ? _o$wet3 : 0.16, o.focus);
      src.start(t0, from);
      src.stop(end + 0.02);
      return true;
    }

    /* --- a small voice: buzzy throat, vowel resonances, wobble, rasp and breath --- */
    const VOWEL = {
      a: [900, 1400, 2650, 3700],
      eo: [650, 1150, 2550, 3600],
      eu: [380, 1500, 2450, 3500],
      i: [330, 2300, 3000, 3900],
      e: [560, 1900, 2600, 3600]
    };
    let GRIT = null;
    function gritCurve() {
      if (GRIT) return GRIT;
      const n = 2048,
        c = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = i / (n - 1) * 2 - 1;
        c[i] = Math.tanh(x * 2.4) / Math.tanh(2.4);
      }
      return GRIT = c;
    }
    function vox(p, o) {
      var _o$vib, _o$vib2, _o$jit, _o$breath, _o$shimmer, _o$wet4;
      if (!ready()) return;
      const t0 = now() + (o.at || 0),
        v = voice(p) * (1 + (Math.random() - 0.5) * (o.vary || 0)),
        pan = panOf(p),
        end = t0 + o.dur;
      const f0 = o.f0 * v,
        fs = (o.fs || 1.15) * Math.sqrt(v);
      // throat: a bright buzz, plus a half-pitch buzz that comes and goes for rasp
      const src = ctx.createOscillator();
      src.type = 'sawtooth';
      const sub = ctx.createOscillator();
      sub.type = 'square';
      const P = o.pitch;
      src.frequency.setValueAtTime(f0 * P[0][1], t0);
      sub.frequency.setValueAtTime(f0 * P[0][1] / 2, t0);
      for (let i = 1; i < P.length; i++) {
        src.frequency.exponentialRampToValueAtTime(f0 * P[i][1], t0 + P[i][0]);
        sub.frequency.exponentialRampToValueAtTime(f0 * P[i][1] / 2, t0 + P[i][0]);
      }
      const vib = ctx.createOscillator();
      vib.frequency.value = o.vibHz || 7;
      const vg = ctx.createGain();
      vg.gain.value = ((_o$vib = o.vib) !== null && _o$vib !== void 0 ? _o$vib : 50) * 0.55;
      vib.connect(vg);
      vg.connect(src.detune);
      vg.connect(sub.detune);
      const vib2 = ctx.createOscillator();
      vib2.frequency.value = (o.vibHz || 7) * 1.53;
      const vg2 = ctx.createGain();
      vg2.gain.value = ((_o$vib2 = o.vib) !== null && _o$vib2 !== void 0 ? _o$vib2 : 50) * 0.3;
      vib2.connect(vg2);
      vg2.connect(src.detune);
      vg2.connect(sub.detune);
      const jit = ctx.createBufferSource();
      jit.buffer = noiseBuf;
      jit.loop = true;
      const jl = ctx.createBiquadFilter();
      jl.type = 'lowpass';
      jl.frequency.value = 13;
      const jg = ctx.createGain();
      jg.gain.value = ((_o$jit = o.jit) !== null && _o$jit !== void 0 ? _o$jit : 90) * 2.4;
      jit.connect(jl);
      jl.connect(jg);
      jg.connect(src.detune);
      jg.connect(sub.detune);
      const subG = ctx.createGain();
      subG.gain.value = (o.rasp || 0) * 0.55;
      const rs = ctx.createBufferSource();
      rs.buffer = noiseBuf;
      rs.loop = true;
      const rl = ctx.createBiquadFilter();
      rl.type = 'lowpass';
      rl.frequency.value = 18;
      const rg = ctx.createGain();
      rg.gain.value = (o.rasp || 0) * 4;
      rs.connect(rl);
      rl.connect(rg);
      rg.connect(subG.gain);
      const pre = ctx.createGain();
      pre.gain.value = o.drive || 1.6;
      const sh = ctx.createWaveShaper();
      sh.curve = gritCurve();
      sh.oversample = '2x';
      src.connect(pre);
      sub.connect(subG);
      subG.connect(pre);
      pre.connect(sh);
      // breath through the same mouth
      const br = ctx.createBufferSource();
      br.buffer = noiseBuf;
      br.loop = true;
      const bg = ctx.createGain();
      bg.gain.value = (_o$breath = o.breath) !== null && _o$breath !== void 0 ? _o$breath : 0.12;
      br.connect(bg);
      const mouth = ctx.createGain();
      mouth.gain.value = 0.5;
      sh.connect(mouth);
      bg.connect(mouth);
      // vowel resonances: peaking filters in a chain keep every harmonic, the formants ride on top
      let node = mouth;
      const V = o.vowels,
        gains = [14, 12, 9, 6],
        qs = [2.4, 3.2, 4.2, 5.2];
      for (let i = 0; i < 4; i++) {
        const f = ctx.createBiquadFilter();
        f.type = 'peaking';
        f.gain.value = gains[i];
        f.Q.value = qs[i];
        f.frequency.setValueAtTime(VOWEL[V[0][1]][i] * fs, t0);
        for (let k = 1; k < V.length; k++) f.frequency.linearRampToValueAtTime(VOWEL[V[k][1]][i] * fs, t0 + V[k][0]);
        node.connect(f);
        node = f;
      }
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.lp || 6000;
      lp.Q.value = 0.5;
      node.connect(lp);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 200;
      lp.connect(hp);
      // loudness follows the given shape, with a ragged shimmer on top
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, t0);
      for (const [tt, lv] of o.env) amp.gain.linearRampToValueAtTime(Math.max(0.0001, lv * (o.vol || 0.1) * VOL), t0 + tt);
      const shim = ctx.createGain();
      shim.gain.value = 1;
      const ss = ctx.createBufferSource();
      ss.buffer = noiseBuf;
      ss.loop = true;
      const sl = ctx.createBiquadFilter();
      sl.type = 'lowpass';
      sl.frequency.value = 45;
      const sg = ctx.createGain();
      sg.gain.value = ((_o$shimmer = o.shimmer) !== null && _o$shimmer !== void 0 ? _o$shimmer : 0.3) * 1.6;
      ss.connect(sl);
      sl.connect(sg);
      sg.connect(shim.gain);
      const extra = [];
      if (o.trem) {
        const tl = ctx.createOscillator();
        tl.frequency.value = o.trem[0];
        const tg = ctx.createGain();
        tg.gain.value = o.trem[1];
        tl.connect(tg);
        tg.connect(shim.gain);
        extra.push(tl);
      }
      hp.connect(shim);
      shim.connect(amp);
      out(amp, pan, (_o$wet4 = o.wet) !== null && _o$wet4 !== void 0 ? _o$wet4 : 0.14, o.focus);
      const off = Math.random() * 1.5;
      for (const s of [src, sub, vib, vib2, ...extra]) {
        s.start(t0);
        s.stop(end + 0.05);
      }
      for (const s of [jit, rs, br, ss]) {
        s.start(t0, off);
        s.stop(end + 0.05);
      }
    }

    /* --- a shriek: high, strained, rough (fast flutter in loudness and pitch), voice cracking, cut off hard --- */
    // Short, uneven breaths during the rests. A noisy onset, then a few
    // irregular vocal pulses through an open vowel before the throat catches.
    const gasps = [];
    function makeGasp(i) {
      const sr = 22050,
        r = rngFrom(7861 + i * 53);
      const buf = ctx.createBuffer(1, Math.floor(sr * [0.215, 0.153, 0.237, 0.167, 0.198][i]), sr);
      const a = buf.getChannelData(0),
        f = 178 + 46 * r(),
        width = 0.92 + 0.14 * r();
      function formant(hz, bw) {
        const k = Math.exp(-Math.PI * bw / sr),
          c = 2 * k * Math.cos(TAU * hz * width / sr);
        let y = 0,
          prev = 0;
        return x => {
          const v = (1 - k) * x + c * y - k * k * prev;
          prev = y;
          return y = v;
        };
      }
      const low = formant(670, 170),
        mid = formant(1160, 230),
        high = formant(2520, 410),
        hiss = formant(3720, 640);
      const body = i % 2 ? 0.72 : 1.06;
      let phase = 0,
        rate = 1,
        amp = 1,
        peak = 0;
      for (let j = 0; j < a.length; j++) {
        const u = j / a.length,
          puff = smooth(u / 0.16) * (1 - 0.52 * u) * smooth((1 - u) / 0.18);
        phase += f * rate * (1 + 0.21 * Math.sin(5 * u) - 0.24 * u) / sr;
        if (phase >= 1) {
          phase -= 1;
          rate = 0.87 + 0.24 * r();
          amp = 0.4 + 0.6 * r();
        }
        const glottis = phase < 0.44 ? Math.sin(TAU * phase / 0.44) : 0;
        const air = (r() * 2 - 1) * (1.08 - 0.45 * u + 0.20 * glottis);
        const x = air + body * amp * glottis * smooth((u - 0.18) / 0.24) * smooth((0.91 - u) / 0.15);
        a[j] = puff * (low(x) + 1.1 * mid(x) + 0.88 * high(air) + 0.65 * hiss(air));
        peak = Math.max(peak, Math.abs(a[j]));
      }
      for (let j = 0; j < a.length; j++) a[j] = Math.tanh(1.52 * a[j] / peak);
      return buf;
    }
    function binBreath(p, n, delay = 0) {
      var _G$cut9, _p$binFace;
      if (!G.rescue || ((_G$cut9 = G.cut) === null || _G$cut9 === void 0 ? void 0 : _G$cut9.mode) !== 'anim' || !ready()) return;
      const rhythm = [[0, 0.23, 0.41], [0, 0.189, 0.361], [0, 0.244], [0, 0.154, 0.427], [0, 0.156, 0.332, 0.553]][n % 5];
      const pan = panOf(p),
        t = now() + delay,
        voice = clamp((_p$binFace = p.binFace) !== null && _p$binFace !== void 0 ? _p$binFace : 2, 0, 2) | 0;
      rhythm.forEach((at, j) => {
        const i = (voice + 3 * n + j) % 5;
        const src = ctx.createBufferSource(),
          g = ctx.createGain();
        src.buffer = gasps[i] || (gasps[i] = makeGasp(i));
        src.playbackRate.value = (0.965 + 0.034 * voice) * [1, 1.16, 1.025, 0.89][j];
        g.gain.value = [0.277, 0.208, 0.251, 0.184][j];
        src.connect(g);
        out(g, pan, 0.075, true);
        src.start(t + at);
      });
    }
    function lowWail(p, long, n = 0) {
      if (!ready()) return;
      const d = long ? 1.68 : rand(0.38, 0.47);
      const f = (p.binFace === 0 ? 178 : p.binFace === 1 ? 202 : 189) + Math.min(3, n) * 5;
      // Keep the grain of the recorded voice behind the lower, breaking open vowel.
      cry(p, {
        rate: clamp(cryRate(p) * 0.55, 0.46, 0.62),
        from: rand(0.11, 0.23),
        len: d * 0.51,
        attack: 0.04,
        scoop: 0.8,
        fade: d * 0.31,
        fall: 0.68,
        lp: 2750,
        vol: long ? 0.082 : 0.060,
        wet: 0.12,
        focus: true
      });
      // The long cry catches, comes back once, then runs out of air.
      vox(p, {
        f0: f,
        dur: d,
        vary: 0.06,
        fs: 0.95,
        pitch: [[0, 0.83], [d * 0.15, 1.27], [d * 0.36, 1.13], [d * 0.46, 1.26], [d * 0.72, 0.95], [d, 0.69]],
        vowels: [[0, 'eo'], [d * 0.13, 'a'], [d * 0.57, 'a'], [d * 0.85, 'eo'], [d, 'eu']],
        env: long ? [[0.04, 0.76], [0.19, 1], [0.49, 0.86], [0.62, 0.31], [0.74, 1], [1.05, 0.78], [1.31, 0.45], [d, 0]] : [[0.04, 0.72], [d * 0.21, 1], [d * 0.39, 0.75], [d * 0.48, 0.97], [d * 0.72, 0.69], [d, 0]],
        vib: 61,
        vibHz: 5.1,
        jit: 150,
        rasp: 0.83,
        drive: 2.9,
        breath: 0.31,
        trem: [9, 0.19],
        lp: 3650,
        vol: long ? 0.044 : 0.038,
        wet: 0.135,
        focus: true
      });
    }
    function shriek(p, o) {
      var _o$breaks, _o$flutter, _o$sub, _o$sub2, _o$drive, _o$breath2, _o$rough, _o$roughHz, _o$rough2, _o$rough3, _o$cut, _o$cut2, _o$wet5, _o$cut3;
      if (!ready()) return;
      const t0 = now() + (o.at || 0),
        v = voice(p) * (1 + (Math.random() - 0.5) * 0.1),
        pan = panOf(p),
        dur = o.dur,
        end = t0 + dur;
      const f0 = o.f0 * v,
        fs = 1.12 * Math.sqrt(v);
      // pitch: scoop up, wander high, break upward now and then, strain higher at the end
      const pts = [[0, o.start || 0.8, 0], [o.rise || 0.045, 1.18, 0]];
      let t = o.rise || 0.045;
      while (t < dur - 0.2) {
        t += 0.08 + Math.random() * 0.12;
        pts.push([Math.min(t, dur - 0.2), 1.1 + Math.random() * 0.2, 0]);
      }
      pts.push([dur - 0.1, o.top || 1.36, 0], [dur, (o.top || 1.36) * 1.04, 0]);
      const nBreak = (_o$breaks = o.breaks) !== null && _o$breaks !== void 0 ? _o$breaks : 2;
      for (let b = 0; b < nBreak; b++) {
        const tb = (o.rise || 0.045) + 0.05 + Math.random() * Math.max(0.05, dur - 0.35);
        const m = 1.3 + Math.random() * 0.15;
        pts.push([tb, m, 1], [tb + 0.05 + Math.random() * 0.05, 1.2, 1]);
      }
      pts.sort((a, b) => a[0] - b[0]);
      const oscs = [['sawtooth', 1], ['sawtooth', 1.008], ['square', 0.5]].map(([type, mul]) => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(f0 * pts[0][1] * mul, t0);
        for (let i = 1; i < pts.length; i++) {
          const [tt, m, jump] = pts[i];
          if (jump) osc.frequency.setValueAtTime(f0 * m * mul, t0 + tt);else osc.frequency.linearRampToValueAtTime(f0 * m * mul, t0 + tt);
        }
        return osc;
      });
      // chaotic pitch flutter (30–120 Hz): the grit that makes a scream a scream
      const fj = ctx.createBufferSource();
      fj.buffer = noiseBuf;
      fj.loop = true;
      const fjl = ctx.createBiquadFilter();
      fjl.type = 'lowpass';
      fjl.frequency.value = 120;
      const fjg = ctx.createGain();
      fjg.gain.value = ((_o$flutter = o.flutter) !== null && _o$flutter !== void 0 ? _o$flutter : 70) * 3.2;
      fj.connect(fjl);
      fjl.connect(fjg);
      for (const osc of oscs) fjg.connect(osc.detune);
      const subG = ctx.createGain();
      subG.gain.value = (_o$sub = o.sub) !== null && _o$sub !== void 0 ? _o$sub : 0.4; // the octave below comes and goes: a split, rasping voice
      const sn = ctx.createBufferSource();
      sn.buffer = noiseBuf;
      sn.loop = true;
      const snl = ctx.createBiquadFilter();
      snl.type = 'lowpass';
      snl.frequency.value = 25;
      const sng = ctx.createGain();
      sng.gain.value = ((_o$sub2 = o.sub) !== null && _o$sub2 !== void 0 ? _o$sub2 : 0.4) * 3;
      sn.connect(snl);
      snl.connect(sng);
      sng.connect(subG.gain);
      const pre = ctx.createGain();
      pre.gain.value = (_o$drive = o.drive) !== null && _o$drive !== void 0 ? _o$drive : 4.2;
      const sh = ctx.createWaveShaper();
      sh.curve = gritCurve();
      sh.oversample = '4x';
      oscs[0].connect(pre);
      oscs[1].connect(pre);
      oscs[2].connect(subG);
      subG.connect(pre);
      pre.connect(sh);
      const mouth = ctx.createGain();
      mouth.gain.value = 0.45;
      sh.connect(mouth);
      const br = ctx.createBufferSource();
      br.buffer = noiseBuf;
      br.loop = true;
      const brf = ctx.createBiquadFilter();
      brf.type = 'bandpass';
      brf.frequency.value = 3200;
      brf.Q.value = 0.7;
      const brg = ctx.createGain();
      brg.gain.value = (_o$breath2 = o.breath) !== null && _o$breath2 !== void 0 ? _o$breath2 : 0.35;
      br.connect(brf);
      brf.connect(brg);
      brg.connect(mouth);
      let node = mouth;
      const V = o.vowels,
        gains = [12, 11, 9, 6],
        qs = [2.2, 3, 4, 5];
      for (let i = 0; i < 4; i++) {
        const f = ctx.createBiquadFilter();
        f.type = 'peaking';
        f.gain.value = gains[i];
        f.Q.value = qs[i];
        f.frequency.setValueAtTime(VOWEL[V[0][1]][i] * fs, t0);
        for (let k = 1; k < V.length; k++) f.frequency.linearRampToValueAtTime(VOWEL[V[k][1]][i] * fs, t0 + V[k][0]);
        node.connect(f);
        node = f;
      }
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 2600;
      shelf.gain.value = 7;
      node.connect(shelf); // piercing
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 380;
      shelf.connect(hp);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 9500;
      hp.connect(lp);
      // loudness: rough flutter (an irregular 60–110 Hz tremor) on a strained envelope, then cut dead
      const rough = ctx.createGain();
      rough.gain.value = 1 - ((_o$rough = o.rough) !== null && _o$rough !== void 0 ? _o$rough : 0.55) * 0.5;
      lp.connect(rough);
      const ro = ctx.createOscillator();
      ro.type = 'triangle';
      ro.frequency.setValueAtTime((_o$roughHz = o.roughHz) !== null && _o$roughHz !== void 0 ? _o$roughHz : 70 + Math.random() * 35, t0);
      const rog = ctx.createGain();
      rog.gain.value = ((_o$rough2 = o.rough) !== null && _o$rough2 !== void 0 ? _o$rough2 : 0.55) * 0.22;
      ro.connect(rog);
      rog.connect(rough.gain);
      const rn = ctx.createBufferSource();
      rn.buffer = noiseBuf;
      rn.loop = true;
      const rnh = ctx.createBiquadFilter();
      rnh.type = 'highpass';
      rnh.frequency.value = 30;
      const rnl = ctx.createBiquadFilter();
      rnl.type = 'lowpass';
      rnl.frequency.value = 150;
      const rng = ctx.createGain();
      rng.gain.value = ((_o$rough3 = o.rough) !== null && _o$rough3 !== void 0 ? _o$rough3 : 0.55) * 2.6;
      rn.connect(rnh);
      rnh.connect(rnl);
      rnl.connect(rng);
      rng.connect(rough.gain); // irregular flutter spread over 30–150 Hz
      const rfj = ctx.createGain();
      rfj.gain.value = 70;
      fjl.connect(rfj);
      rfj.connect(ro.frequency); // and the steady part of it wanders
      const amp = ctx.createGain();
      const pk = (o.vol || 0.03) * VOL;
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(pk, t0 + 0.025);
      amp.gain.linearRampToValueAtTime(pk * 0.82, t0 + 0.12);
      for (let tt = 0.2; tt < dur - 0.12; tt += 0.11 + Math.random() * 0.1) amp.gain.linearRampToValueAtTime(pk * (0.8 + Math.random() * 0.22), t0 + tt);
      amp.gain.linearRampToValueAtTime(pk * 1.05, end - 0.05);
      amp.gain.setValueAtTime(pk * 1.05, end - 0.02);
      amp.gain.exponentialRampToValueAtTime(0.0008, end + ((_o$cut = o.cut) !== null && _o$cut !== void 0 ? _o$cut : 0.018));
      amp.gain.linearRampToValueAtTime(0.0001, end + ((_o$cut2 = o.cut) !== null && _o$cut2 !== void 0 ? _o$cut2 : 0.018) + 0.01);
      rough.connect(amp);
      out(amp, pan, (_o$wet5 = o.wet) !== null && _o$wet5 !== void 0 ? _o$wet5 : 0.18);
      // the hard consonant at the start (ㄲ) and the catch at the end (ㄱ)
      noise(t0, 0.001, 0.016, (o.vol || 0.03) * 7, 'bandpass', 2600, 2200, 1.6, {
        pan,
        wet: 0.05
      });
      if (o.catch !== false) noise(end - 0.005, 0.001, 0.02, (o.vol || 0.03) * 5, 'bandpass', 1500, 900, 1.4, {
        pan,
        wet: 0.12
      });
      const stopAt = end + ((_o$cut3 = o.cut) !== null && _o$cut3 !== void 0 ? _o$cut3 : 0.018) + 0.08,
        off = Math.random() * 1.5;
      for (const s2 of [...oscs, ro]) {
        s2.start(t0);
        s2.stop(stopAt);
      }
      for (const s2 of [fj, sn, br, rn]) {
        s2.start(t0, off);
        s2.stop(stopAt);
      }
    }

    // Spread the first four decodes over the walk-in instead of the first shout.
    // cheerClip is still synchronous if a call is needed before the idle work.
    const cheers = [];
    let warming = false;
    function warmCalls() {
      if (warming || !on || !ctx || !(binStage !== null && binStage !== void 0 && binStage.calls) || !G.rescue) return;
      const id = binStage.calls.findIndex((_, i) => !cheers[i]);
      if (id < 0) return;
      warming = true;
      const decode = () => {
        warming = false;
        if (!G.rescue || !on || inactive()) return;
        cheerClip(id);
        warmCalls();
      };
      if (window.requestIdleCallback) requestIdleCallback(decode, {
        timeout: 450
      });else setTimeout(decode, 100);
    }
    function cheerClip(id) {
      if (cheers[id]) return cheers[id];
      const bytes = atob(binStage.calls[id]);
      const b = ctx.createBuffer(1, bytes.length, 16000),
        pcm = b.getChannelData(0);
      // 8-bit logarithmic amplitude, signed, with exact silence at zero.
      const amp = Float32Array.from({
        length: 128
      }, (_, k) => (256 ** (k / 127) - 1) / 255);
      for (let i = 0; i < bytes.length; i++) {
        const v = bytes.charCodeAt(i) << 24 >> 24;
        pcm[i] = v < 0 ? -amp[-v] : amp[v];
      }
      return cheers[id] = b;
    }
    // A rounded air pocket expanding, breaking through and ringing at the rim.
    function glug(t, f, vol, pan, life = 0.105) {
      const osc = ctx.createOscillator(),
        a = ctx.createGain(),
        lip = ctx.createOscillator();
      const rim = ctx.createGain();
      rim.gain.value = 0.31;
      lip.connect(rim);
      rim.connect(a);
      osc.connect(a);
      for (const [n, ratio] of [[osc, 1], [lip, 2.17]]) {
        n.frequency.setValueAtTime(f * 0.76 * ratio, t);
        n.frequency.exponentialRampToValueAtTime(f * ratio, t + life * 0.27);
        n.frequency.exponentialRampToValueAtTime(1.85 * f * ratio, t + life * 0.71);
        n.frequency.linearRampToValueAtTime(1.6 * f * ratio, t + life);
        n.start(t);
        n.stop(t + life + 0.008);
      }
      a.gain.setValueAtTime(0.0001, t);
      a.gain.linearRampToValueAtTime(vol, t + life * 0.13);
      a.gain.exponentialRampToValueAtTime(vol * 0.51, t + life * 0.47);
      a.gain.exponentialRampToValueAtTime(0.0001, t + life);
      out(a, pan, 0.13, true);
      noise(t, 0.003, life * 0.69, vol * 0.83, 'bandpass', f * 3.4, f * 1.6, 1.35, {
        pan,
        wet: 0.08
      });
    }
    // Prepare short stacks of transients in small, independent jobs. Channel 0
    // is the original signal, channel 1 the send to the live room. The voice,
    // music, position, and change of room all stay on the live audio clock.
    const binClips = new Map(),
      pendingClips = [];
    let preparing = false,
      bankStarted = false,
      noOffline = false;
    function clipKey(name, args) {
      var _args$;
      if (name === 'toothCrack') return name + (args[1] >= 2 ? 2 : 1);
      if (name === 'bubbles') return name + (args[0] ? 1 : 0);
      if (name === 'chime' || name === 'glazeSplat') return name;
      return name + ':' + Math.round(100 * ((_args$ = args[0]) !== null && _args$ !== void 0 ? _args$ : 1)) + ':' + (args[1] ? 1 : 0);
    }
    function planBinClips() {
      const sounds = [];
      function add(name, duration, ...args) {
        sounds.push({
          name,
          duration,
          args,
          key: clipKey(name, args)
        });
      }
      add('bubbles', .95, false);
      add('bubbles', .95, true);
      add('chime', 1.46);
      add('glazeSplat', .42);
      // Allow the longest possible run of randomly spaced tearing sounds.
      add('tteudeukWet', 3.70, 1.35, 1);
      for (const k of [.90, 1, .72]) add('tteudeukWet', .95, k);
      for (const k of [.80, .45, .60, .75, 1.25]) add('dullBite', .38, k);
      for (const k of [.80, 1, 1.20]) add('grind', .37, k);
      add('wetSquelch', .42, 1);
      for (const k of [1, 2]) add('toothCrack', .28, null, k);
      for (const k of [.35, .30]) add('crunch', .30, k);
      // Prioritize coverage over variety on a slow device.
      for (let pass = 0; pass < 3; pass++) for (const item of sounds) {
        if (pass && item.name === 'chime') continue;
        pendingClips.push(item);
      }
    }
    function prepareClip(item) {
      const rate = Math.min(ctx.sampleRate, 48000);
      const off = new OfflineAudioContext(2, Math.ceil(rate * item.duration), rate);
      const join = off.createChannelMerger(2);
      join.connect(off.destination);
      const dry = off.createGain(),
        wet = off.createGain();
      dry.connect(join, 0, 0);
      wet.connect(join, 0, 1);
      // Only graph construction uses these bindings. Restore every live binding
      // synchronously, even if a browser refuses a node, before rendering.
      const liveCtx = ctx,
        liveBus = bus,
        liveVerb = verbIn,
        gain = VOL;
      try {
        ctx = off;
        bus = dry;
        verbIn = wet;
        if (item.name === 'bubbles') {
          VOL = 1;
          diveBubbles(0, item.args[0], rand(.97, 1.04), 0);
        } else {
          var _BIN_CUT_MIX$item$nam;
          VOL = MULT[item.name] * ((_BIN_CUT_MIX$item$nam = BIN_CUT_MIX[item.name]) !== null && _BIN_CUT_MIX$item$nam !== void 0 ? _BIN_CUT_MIX$item$nam : 1);
          binRecipes[item.name](...item.args);
        }
      } finally {
        ctx = liveCtx;
        bus = liveBus;
        verbIn = liveVerb;
        VOL = gain;
      }
      return off.startRendering();
    }
    function warmBinSounds() {
      if (!on || !ctx || !G.rescue || inactive() || preparing || noOffline || !window.OfflineAudioContext) return;
      if (!bankStarted) {
        bankStarted = true;
        planBinClips();
      }
      if (!pendingClips.length) return;
      preparing = true;
      const run = async () => {
        var _G$cut0;
        preparing = false;
        if (!G.rescue || !on || inactive() || ctx.state !== 'running') return;
        // No background graph construction while a cut or a film is running.
        if (((_G$cut0 = G.cut) === null || _G$cut0 === void 0 ? void 0 : _G$cut0.mode) === 'anim' || !['fall', 'play', 'return'].includes(G.rescue.phase)) return;
        const job = pendingClips.shift();
        preparing = true;
        try {
          const buffer = await prepareClip(job);
          let bank = binClips.get(job.key);
          if (!bank) binClips.set(job.key, bank = {
            list: [],
            index: 0
          });
          bank.list.push(buffer);
        } catch (_) {
          // The procedural version remains available for every unprepared cue.
          noOffline = true;
        } finally {
          preparing = false;
        }
        warmBinSounds();
      };
      if (window.requestIdleCallback) requestIdleCallback(run, {
        timeout: 180
      });else setTimeout(run, 50);
    }
    function playClip(name, args, t, pan = 0) {
      const bank = binClips.get(clipKey(name, args));
      if (!bank || !ready() || routingKiln || ctx instanceof OfflineAudioContext) return false;
      const s = ctx.createBufferSource(),
        split = ctx.createChannelSplitter(2);
      s.buffer = bank.list[bank.index++ % bank.list.length];
      s.connect(split);
      for (const [i, dest] of [[0, bus], [1, verbIn]]) {
        if (pan && ctx.createStereoPanner) {
          const p = ctx.createStereoPanner();
          p.pan.value = pan;
          split.connect(p, i);
          p.connect(dest);
        } else split.connect(dest, i);
      }
      s.start(t);
      return true;
    }
    const diveBeats = [[.054, .17, .32, .49], [.04, .144, .232, .36, .51, .706]];
    function diveBubbles(t, lead, v, pan) {
      diveBeats[lead ? 1 : 0].forEach((d, i) => {
        const k = 1 - .106 * i,
          f = (lead ? 305 : 235) * v * k * rand(.94, 1.09);
        glug(t + d, f, (lead ? .285 : .086) * k, pan, .113 + .007 * i);
      });
      noise(t + .035, .074, .69, lead ? .105 : .035, 'bandpass', 1160, 560, 1.4, {
        pan,
        wet: .1,
        curve: 'lin'
      });
    }

    // Background chatter can contain four voices scheduled at once. Schedule
    // one syllable at a time, keeping its original deadline on the audio clock.
    const chatter = [];
    function pumpBinAudio() {
      var _G$cut1;
      if (!G.rescue || !on) {
        chatter.length = 0;
        return;
      }
      if (G.rescue.phase === 'play' && ((_G$cut1 = G.cut) === null || _G$cut1 === void 0 ? void 0 : _G$cut1.mode) !== 'anim' && !preparing && (!bankStarted || pendingClips.length)) warmBinSounds();
      if (!chatter.length || !ready()) return;
      const q = chatter[0],
        left = q.at - now();
      if (q.room !== G.rescue) {
        chatter.length = 0;
        return;
      }
      if (left > .14) return;
      chatter.shift();
      if (left < -q.note.dur) return;
      const prev = VOL;
      try {
        VOL = q.level;
        q.note.at = Math.max(0, left);
        vox(q.p, q.note);
      } finally {
        VOL = prev;
      }
    }
    const api = {
      unlock,
      init,
      music: MUSIC,
      pumpBinAudio,
      get on() {
        return on;
      },
      get screamReady() {
        return !!SCREAM.buf;
      },
      toggle() {
        on = !on;
        try {
          __bpStore.setItem('bp.sound', on ? 'on' : 'off');
        } catch (e) {}
        if (ctx) master.gain.setTargetAtTime(on ? 0.95 : 0, now(), 0.02);
        if (on) {
          resumeAudio();
          warmCalls();
          warmBinSounds();
        } else {
          clearRetries();
          chatter.length = 0;
        }
        return on;
      },
      suspend: suspendAudio,
      resume: resumeAudio,
      step(p, vol = 1) {
        if (!ready() || !limit('step', 9, 70)) return;
        const t = now() + Math.random() * 0.012;
        const g = distGain(p) * vol;
        if (g < 0.02) return;
        const pan = panOf(p);
        const f = (2300 + Math.random() * 900) * voice(p);
        noise(t, 0.002, 0.03, 0.22 * g, 'bandpass', f, f * 0.8, 2.4, {
          pan,
          wet: 0.04
        });
        tone('sine', f * 0.28, f * 0.2, t, 0.002, 0.04, 0.12 * g, {
          pan,
          wet: 0.03
        });
      },
      pant(p) {
        if (!ready()) return;
        const t0 = now() + 0.05,
          pan = panOf(p),
          v = voice(p);
        for (let i = 0; i < 5; i++) {
          const t = t0 + i * 0.205 + Math.random() * 0.02;
          const g = 0.1 * (1 - i * 0.12);
          noise(t, 0.025, 0.12, g, 'bandpass', 1500 * v, 1100 * v, 1.6, {
            pan,
            wet: 0.08
          });
          tone('triangle', 560 * v, 470 * v, t, 0.02, 0.1, g * 0.22, {
            pan,
            lp: 1800,
            wet: 0.05
          });
        }
      },
      skid(p) {
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          g = distGain(p);
        noise(t, 0.01, 0.3, 0.16 * g, 'bandpass', 2600, 700, 1.4, {
          pan,
          wet: 0.08
        });
        tone('triangle', 1300 * voice(p), 900, t, 0.01, 0.16, 0.035 * g, {
          pan,
          vib: 30,
          vibAmt: 60
        });
      },
      trip(p) {
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          g = distGain(p);
        tone('triangle', 700 * voice(p), 1500 * voice(p), t, 0.005, 0.13, 0.06 * g, {
          pan,
          glide: 0.1
        });
      },
      bonk(p) {
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          g = distGain(p);
        tone('sine', 210, 85, t, 0.002, 0.16, 0.32 * g, {
          pan,
          wet: 0.05
        });
        noise(t, 0.002, 0.07, 0.18 * g, 'lowpass', 900, 400, 0.7, {
          pan
        });
        tone('triangle', 1100 * voice(p), 700, t + 0.05, 0.01, 0.18, 0.04 * g, {
          pan,
          vib: 24,
          vibAmt: 50
        });
      },
      hop(p) {
        if (!ready() || !limit('hop', 4, 120)) return;
        const t = now(),
          v = voice(p);
        tone('triangle', 820 * v, 1350 * v, t, 0.006, 0.08, 0.045, {
          pan: panOf(p),
          glide: 0.06,
          wet: 0.05
        });
        tone('sine', 300, 180, t, 0.002, 0.06, 0.06, {
          pan: panOf(p),
          wet: 0
        });
      },
      lift(p) {
        if (!ready()) return;
        const t = now(),
          v = voice(p);
        noise(t, 0.001, 0.02, 0.22, 'bandpass', 2300, 1800, 2.2, {
          wet: 0.05
        });
        tone('sine', 620, 480, t, 0.002, 0.06, 0.2, {
          wet: 0.06
        });
        if (G.mode === 'play' && !(p && p.isPart)) tone('triangle', 980 * v, 1650 * v, t + 0.03, 0.008, 0.1, 0.05, {
          glide: 0.08,
          wet: 0.08
        });
      },
      place(p) {
        if (!ready()) return;
        const t = now(),
          k = 1 + (Math.random() - 0.5) * 0.12;
        noise(t, 0.001, 0.035, 0.38, 'bandpass', 3000 * k, 2200 * k, 1.6, {
          wet: 0.12
        });
        tone('sine', 340 * k, 300 * k, t, 0.002, 0.16, 0.3, {
          wet: 0.12
        });
        tone('sine', 520 * k, 500 * k, t, 0.002, 0.09, 0.12, {
          wet: 0.1
        });
        tone('sine', 150, 110, t, 0.002, 0.08, 0.24, {
          wet: 0
        });
        if (!(p && p.isPart)) tone('triangle', 1150 * voice(p), 1500 * voice(p), t + 0.06, 0.008, 0.09, 0.04, {
          glide: 0.07,
          wet: 0.1
        });else noise(t + 0.01, 0.004, 0.1, 0.16, 'lowpass', 1200, 300, 1.2, {
          wet: 0.08
        });
      },
      nope() {
        if (!ready()) return;
        const t = now();
        for (const d of [0, 0.1]) {
          tone('sine', 230, 190, t + d, 0.002, 0.08, 0.22, {
            wet: 0.05
          });
          noise(t + d, 0.001, 0.04, 0.12, 'lowpass', 800, 500, 0.7);
        }
      },
      undo() {
        if (!ready()) return;
        const t = now();
        noise(t, 0.04, 0.16, 0.1, 'bandpass', 2800, 700, 1.4);
        tone('sine', 760, 420, t, 0.01, 0.16, 0.08);
      },
      complete() {
        if (!ready()) return;
        if (MUSIC.chord('soft')) return;
        const t = now();
        for (const [f, i] of [[698.5, 0], [880, 1], [1046.5, 2]]) tone('sine', f, f, t + i * 0.03, 0.01, 1.2, 0.05, {
          wet: 0.3
        });
      },
      gasp(p) {
        if (!ready()) return;
        const t = now() + Math.random() * 0.04,
          v = voice(p);
        tone('triangle', 1250 * v, 1750 * v, t, 0.004, 0.07, 0.05, {
          pan: panOf(p),
          glide: 0.05
        });
      },
      armed() {
        if (!ready()) return;
        const t = now();
        tone('square', 2300, 2300, t, 0.003, 0.05, 0.025, {
          lp: 3500,
          wet: 0.05
        });
      },
      sensor() {
        if (!ready()) return;
        const t = now();
        for (const d of [0, 0.09]) tone('square', 2480, 2480, t + d, 0.003, 0.05, 0.03, {
          lp: 4000,
          wet: 0.05
        });
      },
      motor(open) {
        if (!ready()) return;
        const t = now();
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(open ? 62 : 120, t);
        osc.frequency.linearRampToValueAtTime(open ? 135 : 70, t + 0.42);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 650;
        f.Q.value = 3;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.07 * VOL, t + 0.05);
        g.gain.setValueAtTime(0.07 * VOL, t + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
        osc.connect(f);
        f.connect(g);
        out(g, 0.2, 0.06);
        osc.start(t);
        osc.stop(t + 0.5);
        noise(t, 0.05, 0.4, 0.025, 'bandpass', 1300, 1600, 3, {
          wet: 0.05
        });
      },
      lidShut(i = 1) {
        if (!ready()) return;
        const t = now();
        i = Number.isFinite(i) ? clamp(i, 0.2, 1) : 1;
        noise(t, 0.001, 0.06, 0.32 * i, 'lowpass', 2000, 700, 0.8, {
          wet: 0.15
        });
        tone('sine', 150, 120, t, 0.002, 0.12, 0.28 * i, {
          wet: 0.1
        });
        for (const [f, g] of [[985, .035], [1540, .028], [2390, .02], [3120, .012]]) tone('sine', f, f * 0.995, t, 0.002, 0.4, g * i, {
          wet: 0.25
        });
      },
      whoosh() {
        if (!ready()) return;
        const t = now();
        noise(t, 0.05, 0.22, 0.14, 'bandpass', 600, 2600, 1.3, {
          wet: 0.1
        });
      },
      thud() {
        if (!ready()) return;
        const t = now() + 0.005;
        tone('sine', 92, 70, t, 0.003, 0.45, 0.55, {
          wet: 0.2
        });
        tone('sine', 148, 120, t, 0.003, 0.26, 0.28, {
          wet: 0.2
        });
        for (const [f, g, d] of [[418, .06, .8], [693, .045, .7], [1148, .03, .55], [1830, .018, .45], [2610, .01, .35]]) tone('sine', f, f * 0.998, t, 0.002, d, g, {
          wet: 0.35
        });
        noise(t, 0.001, 0.09, 0.32, 'lowpass', 1000, 300, 0.8, {
          wet: 0.1
        });
        noise(t + 0.01, 0.001, 0.03, 0.2, 'bandpass', 1700, 1300, 2, {
          wet: 0.05
        });
      },
      whimper(p, vol = 1) {
        if (!ready()) return;
        const t = now(),
          v = voice(p);
        tone('triangle', 980 * v, 620 * v, t, 0.02, 0.3, 0.05 * vol, {
          vib: 9,
          vibAmt: 35,
          lp: 2500,
          pan: panOf(p)
        });
      },
      fanfare() {
        if (!ready()) return;
        if (MUSIC.chord('full')) return;
        const t = now();
        for (const [f, i] of [[349.2, 0], [523.3, 1], [698.5, 2], [880, 3]]) tone('sine', f, f, t + i * 0.05, 0.01, 1.8, 0.05, {
          wet: 0.35
        });
      },
      ui() {
        if (!ready()) return;
        const t = now();
        tone('sine', 1500, 1200, t, 0.002, 0.04, 0.05, {
          wet: 0.02
        });
      },
      // cutting
      snipOpen(v = 1) {
        if (!ready()) return;
        v = Number.isFinite(v) ? v : 1;
        const t = now();
        noise(t, 0.008, 0.13, 0.09 * v, 'bandpass', 5200, 7800, 3, {
          wet: 0.12
        });
        for (const [f, g] of [[2650, .03], [4120, .022], [5730, .014]]) tone('sine', f, f * 0.997, t, 0.002, 0.38, g * v, {
          wet: 0.22
        });
      },
      snip(p) {
        if (!ready() || !limit('snip', 3, 120)) return;
        const t = now(),
          pan = panOf(p);
        noise(t, 0.0005, 0.018, 0.5, 'highpass', 3600, 3000, 0.8, {
          pan,
          wet: 0.08
        });
        for (const [f, g, d] of [[3150, .06, .24], [4680, .04, .17], [6900, .025, .1]]) tone('sine', f, f * 0.995, t, 0.001, d, g, {
          pan,
          wet: 0.16
        });
        noise(t + 0.008, 0.004, 0.13, 0.34, 'lowpass', 1500, 330, 1.2, {
          pan,
          wet: 0.1
        });
        tone('sine', 260, 115, t + 0.01, 0.003, 0.13, 0.2, {
          pan,
          wet: 0.05
        });
        splash(t + 0.03, 0.45, pan);
      },
      tear(dur = 2) {
        if (!ready()) return;
        const t0 = now();
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(68, t0);
        osc.frequency.linearRampToValueAtTime(110, t0 + dur);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 7;
        const lg = ctx.createGain();
        lg.gain.value = 7;
        lfo.connect(lg);
        lg.connect(osc.frequency);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(360, t0);
        f.frequency.linearRampToValueAtTime(1000, t0 + dur);
        f.Q.value = 5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.11 * VOL, t0 + dur * 0.85);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.12);
        osc.connect(f);
        f.connect(g);
        out(g, 0, 0.08);
        osc.start(t0);
        osc.stop(t0 + dur + 0.2);
        lfo.start(t0);
        lfo.stop(t0 + dur + 0.2);
        let t = t0 + 0.05;
        while (t < t0 + dur) {
          const k = (t - t0) / dur;
          noise(t, 0.0008, 0.012 + Math.random() * 0.022, (0.06 + 0.22 * k) * (0.5 + Math.random()), 'bandpass', 1100 + Math.random() * 2800, 900, 2.5, {
            wet: 0.05
          });
          t += lerp(0.1, 0.016, k) * (0.5 + Math.random());
        }
      },
      rip() {
        if (!ready()) return;
        const t = now();
        for (let i = 0; i < 15; i++) noise(t + i * 0.008 + Math.random() * 0.006, 0.001, 0.02, 0.26 * (1 - i / 17), 'bandpass', 900 + Math.random() * 3000, 700, 2, {
          wet: 0.06
        });
        noise(t + 0.02, 0.005, 0.24, 0.42, 'lowpass', 1800, 250, 1.4, {
          wet: 0.12
        });
        tone('sine', 190, 70, t + 0.02, 0.004, 0.2, 0.26, {
          wet: 0.05
        });
        splash(t + 0.05, 0.9);
      },
      binBreath,
      scream(p, how) {
        // 꺄아아아아… — the recording, whole or shorter, dying away at the end; the synth shriek only if it failed to load
        if (G.rescue) return lowWail(p, true);
        const r = cryRate(p) * (1 + (Math.random() - 0.5) * 0.04),
          whole = how ? how === 'whole' : Math.random() < 0.6;
        if (cry(p, whole ? {
          rate: r,
          vol: 0.1,
          wet: 0.2,
          fade: 0.3,
          fall: 0.84
        } : {
          rate: r,
          len: 1.05 + Math.random() * 0.4,
          vol: 0.1,
          wet: 0.2,
          fade: 0.22,
          fall: 0.86
        })) return;
        if (Math.random() < 0.5) shriek(p, {
          f0: 880,
          dur: 1.15,
          vowels: [[0, 'i'], [0.08, 'a'], [1.0, 'a'], [1.15, 'e']],
          start: 0.78,
          top: 1.4,
          breaks: 2,
          rough: 0.6,
          flutter: 75,
          sub: 0.42,
          drive: 4.4,
          breath: 0.38,
          vol: 0.026,
          wet: 0.2,
          cut: 0.25,
          catch: false
        });else shriek(p, {
          f0: 980,
          dur: 1.1,
          vowels: [[0, 'i'], [0.12, 'e'], [1.1, 'e']],
          start: 0.82,
          top: 1.38,
          breaks: 3,
          rough: 0.62,
          flutter: 85,
          sub: 0.45,
          drive: 4.6,
          breath: 0.4,
          vol: 0.026,
          wet: 0.2,
          cut: 0.25,
          catch: false
        });
      },
      yelp(p, n = 0, how) {
        // a short 꺄아악 / 아아악, a little higher and louder each bite
        if (G.rescue) return lowWail(p, false, n);
        const r = Math.min(1.3, cryRate(p) * (1 + 0.05 * Math.min(n, 4)) * (1 + (Math.random() - 0.5) * 0.04)),
          v = 0.09 * (1 + 0.07 * Math.min(n, 4));
        const mid = how ? how === 'mid' : Math.random() < 0.35; // mostly the onset, sometimes a piece from the middle with a slide up
        if (cry(p, mid ? {
          rate: r,
          from: 0.25 + Math.random() * 0.35,
          len: 0.3 + Math.random() * 0.1,
          scoop: 0.8,
          attack: 0.02,
          vol: v * 0.95,
          wet: 0.15,
          fade: 0.1,
          fall: 0.9
        } : {
          rate: r,
          len: 0.34 + Math.random() * 0.12,
          vol: v,
          wet: 0.15,
          fade: 0.11,
          fall: 0.9
        })) return;
        shriek(p, {
          f0: 860 * (1 + 0.08 * n),
          dur: 0.3 + Math.random() * 0.06,
          vowels: [[0, 'i'], [0.05, 'a'], [0.3, 'a']],
          start: 0.85,
          rise: 0.03,
          top: 1.3,
          breaks: Math.random() < 0.5 ? 1 : 0,
          rough: 0.55,
          flutter: 70,
          sub: 0.35,
          drive: 4,
          breath: 0.35,
          vol: 0.03,
          wet: 0.14,
          cut: 0.1,
          catch: false
        });
      },
      groan(p) {
        // straining through clenched teeth: "으으으읏"
        if (!ready()) return;
        // In the bin, keep the breath before the cry without the rising vowel.
        if (!G.rescue) vox(p, {
          f0: 300,
          dur: 1.0,
          vary: 0.08,
          fs: 1.1,
          pitch: [[0, 0.95], [0.5, 1.12], [0.85, 1.4], [1.0, 1.55]],
          vowels: [[0, 'eu'], [1.0, 'eu']],
          env: [[0.08, 0.45], [0.5, 0.62], [0.9, 0.85], [1.0, 0.45]],
          vib: 25,
          vibHz: 6,
          jit: 130,
          rasp: 0.8,
          drive: 3,
          breath: 0.45,
          lp: 2600,
          trem: [9.5, 0.35],
          vol: 0.022,
          wet: 0.1
        });
        noise(now(), 0.08, 0.9, G.rescue ? 0.001 : 0.02, 'bandpass', 5200, 6200, 2.5, {
          pan: panOf(p),
          wet: 0.05
        }); // air hissing through the teeth
      },
      crunch(k = 1) {
        // gristle giving way under the blade: hard crackles over a dull crunch
        if (!ready()) return;
        const t = now();
        k = clamp(Number.isFinite(k) ? k : 1, 0.2, 1.4);
        const n = 3 + Math.round(k * 4);
        for (let i = 0; i < n; i++) noise(t + i * (0.011 + Math.random() * 0.02), 0.0008, 0.012 + Math.random() * 0.022, 0.3 * k * (0.6 + Math.random() * 0.5), 'bandpass', 1300 + Math.random() * 2700, 1100, 2.2, {
          wet: 0.05
        });
        noise(t, 0.004, 0.09 + 0.06 * k, 0.3 * k, 'lowpass', 900, 240, 1.1, {
          wet: 0.06
        });
        tone('sine', 165, 62, t, 0.002, 0.13, 0.22 * k, {
          wet: 0.04
        });
      },
      moan(p, k = 1) {
        // a shaking, broken 'eueueu' between the bites
        if (G.rescue) return;
        vox(p, {
          f0: 330 * (0.95 + Math.random() * 0.1),
          dur: 0.95,
          vary: 0.1,
          fs: 1.1,
          pitch: [[0, 0.96], [0.25, 1.08], [0.6, 1.0], [0.95, 0.86]],
          vowels: [[0, 'eu'], [0.6, 'eu'], [0.95, 'eo']],
          env: [[0.09, 0.55], [0.35, 0.85], [0.7, 0.6], [0.95, 0]],
          vib: 45,
          vibHz: 6.5,
          jit: 170,
          rasp: 0.75,
          drive: 2.8,
          breath: 0.55,
          lp: 2500,
          trem: [10.5, 0.55],
          vol: 0.02 * (Number.isFinite(k) ? k : 1),
          wet: 0.1
        });
      },
      sob(p, vol = 1) {
        if (!ready()) return;
        const t0 = now(),
          v = voice(p),
          pan = panOf(p),
          n = 2 + (Math.random() < 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const t = t0 + i * 0.21;
          tone('triangle', (760 - i * 40) * v, (560 - i * 30) * v, t, 0.012, 0.15, 0.05 * vol, {
            vib: 11,
            vibAmt: 25,
            lp: 2400,
            pan,
            wet: 0.1
          });
        }
      },
      drip() {
        if (!ready() || !limit('drip', 5, 300)) return;
        const t = now() + Math.random() * 0.02,
          f = 1300 + Math.random() * 600;
        tone('sine', f, f * 0.45, t, 0.001, 0.05, 0.05, {
          glide: 0.04,
          wet: 0.14
        });
      },
      // the bin
      knock() {
        if (!ready()) return;
        const t = now(),
          pan = binPan();
        tone('sine', 124, 72, t, 0.002, 0.17, 0.38, {
          pan,
          wet: 0.1
        });
        noise(t, 0.001, 0.07, 0.26, 'lowpass', 620, 200, 0.8, {
          pan,
          wet: 0.08
        });
        for (const [f, g, d] of [[311, .05, .5], [523, .036, .42], [887, .02, .32], [1290, .012, .25]]) tone('sine', f, f * 0.997, t, 0.002, d, g, {
          pan,
          wet: 0.25
        });
      },
      muffled() {
        if (!ready()) return;
        const t = now(),
          pan = binPan();
        for (let i = 0; i < 3; i++) tone('sawtooth', 640 - i * 50, 470 - i * 40, t + i * 0.25, 0.02, 0.2, 0.05, {
          vib: 9,
          vibAmt: 20,
          lp: 520,
          pan,
          wet: 0.2
        });
      },
      buzz: (() => {
        let nodes = null;
        return function (onOff, n = 1, k = 1) {
          if (!ctx) return;
          if (onOff && !nodes) {
            const g = ctx.createGain();
            g.gain.value = 0.0001;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = 850;
            bp.Q.value = 1.3;
            const am = ctx.createGain();
            am.gain.value = 0.7;
            const amo = ctx.createOscillator();
            amo.frequency.value = 19;
            const amg = ctx.createGain();
            amg.gain.value = 0.3;
            amo.connect(amg);
            amg.connect(am.gain);
            amo.start();
            const oscs = [188, 231, 262].map(f => {
              const o = ctx.createOscillator();
              o.type = 'sawtooth';
              o.frequency.value = f;
              const l = ctx.createOscillator();
              l.frequency.value = 5 + Math.random() * 8;
              const lg = ctx.createGain();
              lg.gain.value = f * 0.07;
              l.connect(lg);
              lg.connect(o.frequency);
              o.connect(bp);
              o.start();
              l.start();
              return [o, l];
            });
            bp.connect(am);
            am.connect(g);
            out(g, binPan(), 0.12);
            nodes = {
              g,
              oscs,
              amo
            };
          }
          if (!nodes) return;
          nodes.g.gain.setTargetAtTime(onOff && on ? Math.min(0.06, 0.02 + 0.006 * n) * k : 0.0001, ctx.currentTime, 0.18);
          if (!onOff) {
            const nd = nodes;
            nodes = null;
            setTimeout(() => {
              try {
                nd.oscs.forEach(([o, l]) => {
                  o.stop();
                  l.stop();
                });
                nd.amo.stop();
              } catch (e) {}
            }, 900);
          }
        };
      })(),
      // the bin stage
      dive() {
        // over the rim and down: air rushing past, the steel ringing
        if (!ready()) return;
        const t = now();
        noise(t, 0.12, 0.75, 0.22, 'bandpass', 1900, 240, 1.1, {
          wet: 0.3
        });
        tone('sine', 280, 64, t, 0.06, 0.8, 0.12, {
          wet: 0.35
        });
        for (const [f, d] of [[392, 0], [523.25, 0.05], [783.99, 0.1], [1174.7, 0.16]]) tone('triangle', f, f * 0.985, t + 0.22 + d, 0.004, 1.5, 0.022, {
          wet: 0.65
        });
      },
      binLand() {
        // down in it: a hollow thump, the muck giving way
        if (!ready()) return;
        const t = now();
        tone('sine', 98, 44, t, 0.004, 0.55, 0.45, {
          wet: 0.5
        });
        noise(t, 0.003, 0.28, 0.24, 'lowpass', 620, 170, 0.8, {
          wet: 0.45
        });
        noise(t + 0.02, 0.01, 0.45, 0.08, 'bandpass', 900, 420, 2, {
          wet: 0.7
        });
        for (let i = 0; i < 6; i++) {
          const tt = t + 0.05 + Math.random() * 0.3,
            f = 420 + Math.random() * 520;
          tone('sine', f * 1.6, f, tt, 0.002, 0.07, 0.045, {
            glide: 0.05,
            wet: 0.35
          });
        }
      },
      saved() {
        // everyone it could hold is in
        if (!ready()) return;
        const t = now();
        MUSIC.chord('full');
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          tone('sine', f, f, t + i * 0.085, 0.006, 1.2, 0.055, {
            wet: 0.4
          });
          tone('triangle', f * 2, f * 2, t + i * 0.085, 0.003, 0.25, 0.014, {
            wet: 0.45
          });
        });
        for (let i = 0; i < 4; i++) {
          const tt = t + 0.5 + i * 0.12,
            f = 1500 + Math.random() * 900;
          tone('triangle', f, f * 1.25, tt, 0.004, 0.08, 0.03, {
            glide: 0.06,
            wet: 0.2
          });
        }
      },
      pour(sec = 2.6) {
        // glaze, thick, poured from above: a heavy stream, glugs, the splatter where it lands
        if (!ready()) return;
        const t0 = now();
        noise(t0, 0.3, sec, 0.12, 'lowpass', 560, 380, 0.7, {
          wet: 0.28,
          curve: 'lin'
        });
        noise(t0, 0.2, sec, 0.05, 'bandpass', 1700, 1300, 0.9, {
          wet: 0.3,
          curve: 'lin'
        });
        const spray = [],
          drops = [];
        for (let s = 0; s < sec - 0.2; s += 0.055) {
          const f = rand(650, 1750);
          spray.push({
            t: t0 + s + rand(0, .03),
            attack: .012,
            decay: .09,
            peak: .05,
            f,
            to: f * .7,
            pan: rand(-.2, .2)
          });
        }
        for (let i = 0; i < sec * 7; i++) {
          const f = rand(170, 400);
          drops.push({
            t: t0 + rand(.15, sec - .2),
            attack: .004,
            decay: .08,
            peak: .08,
            f: f * 1.4,
            to: f,
            glide: .06
          });
        }
        scatter(spray, 'bandpass', .22, 4);
        scatter(drops, 'sine', .3);
      },
      glint() {
        if (!ready()) return;
        const t = now();
        for (const [f, d, a] of [[2093, 0, 0.04], [3136, 0.06, 0.028], [4186, 0.12, 0.016], [2637, 0.2, 0.02]]) tone('sine', f, f, t + d, 0.002, 1.1, a, {
          wet: 0.55
        });
      },
      rise() {
        if (!ready()) return;
        const t = now();
        noise(t, 0.7, 1.7, 0.13, 'bandpass', 240, 2100, 1.1, {
          wet: 0.45
        });
        tone('sine', 98, 196, t, 0.6, 1.7, 0.07, {
          wet: 0.5,
          glide: 2.1
        });
        tone('triangle', 392, 523.25, t + 0.3, 0.5, 1.6, 0.025, {
          wet: 0.6,
          glide: 1.8
        });
      },
      kilnSounds,
      endKilnSounds,
      glazeShift(span, weight, pan) {
        if (!ready()) return;
        const t = now(),
          k = weight * rand(.90, 1.04),
          pitch = rand(.88, 1.12);
        const skin = {
          pan,
          wet: .055,
          curve: 'linear'
        };
        // Soft pressure under the glaze, a few tiny air pockets, then the skin settles.
        noise(t, span * .15, span * .20, .127 * k, 'bandpass', 295 * pitch, 1050 * pitch, 2.1, skin);
        noise(t + span * .08, span * .12, span * .23, .061 * k, 'bandpass', 670 * pitch, 2120 * pitch, 3.3, skin);
        for (let j = 0; j < 3; j++) {
          const at = t + span * (.17 + j * .071 + rand(-.026, .026));
          const f = rand(310, 590) * pitch,
            d = rand(.026, .055);
          tone('sine', f, f * rand(1.46, 2.05), at, .003, d, .027 * k, {
            pan,
            wet: .06,
            glide: d * .64,
            curve: 'linear'
          });
          noise(at, .002, d, .048 * k, 'bandpass', f * 3.2, f * 1.35, 2.3, {
            pan,
            wet: .04
          });
        }
        noise(t + span * .36, span * .08, span * .34, .103 * k, 'bandpass', 1110 * pitch, 285 * pitch, 1.7, skin);
        tone('sine', 255 * pitch, 146 * pitch, t + span * .37, span * .075, span * .20, .032 * k, skin);
      },
      kilnReady() {
        if (!ready()) return;
        const t = now();
        for (const [f, at] of [[1046.5, 0], [1568, 0.095]]) {
          tone('sine', f, f, t + at, 0.004, 0.24, 0.083, {
            wet: 0.06
          });
          tone('sine', f * 2, f * 2, t + at, 0.002, 0.08, 0.012, {
            wet: 0.04
          });
        }
      },
      kiln(sec = 2) {
        // the door takes it: a whump, then the fire roars and crackles
        if (!ready()) return;
        const t = now();
        tone('sine', 74, 38, t, 0.008, 0.6, 0.55, {
          wet: 0.25
        });
        noise(t, 0.015, 0.45, 0.32, 'lowpass', 1000, 180, 0.9, {
          wet: 0.25
        });
        noise(t + 0.04, 0.35, sec, 0.22, 'lowpass', 460, 300, 0.6, {
          wet: 0.28,
          curve: 'lin'
        });
        noise(t + 0.04, 0.3, sec, 0.07, 'bandpass', 1300, 800, 0.8, {
          wet: 0.25,
          curve: 'lin'
        });
        const crackles = [];
        for (let i = 0; i < sec * 24; i++) {
          crackles.push({
            t: t + .1 + rand(0, sec),
            attack: .001,
            decay: rand(.015, .045),
            peak: rand(.06, .18),
            f: rand(2400, 5600),
            pan: rand(-.5, .5)
          });
        }
        scatter(crackles, 'highpass', .14, .7);
      },
      sizzle() {
        if (!ready()) return;
        const t = now();
        noise(t, 0.01, 1.4, 0.13, 'highpass', 3000, 6800, 0.7, {
          wet: 0.2
        });
        scatter(Array.from({
          length: 18
        }, () => ({
          t: t + rand(0, 1.2),
          attack: .001,
          decay: .02,
          peak: .05,
          f: 4200
        })), 'highpass', .12);
      },
      tileLay() {
        // set down on the dirt: its weight, a ceramic click, grit
        if (!ready()) return;
        const t = now();
        tone('sine', 150, 68, t, 0.002, 0.3, 0.55, {
          wet: 0.16
        });
        noise(t, 0.001, 0.13, 0.32, 'lowpass', 1500, 280, 0.8, {
          wet: 0.16
        });
        tone('triangle', 1250, 1170, t + 0.004, 0.001, 0.14, 0.055, {
          wet: 0.22
        });
        tone('sine', 2480, 2390, t + 0.004, 0.001, 0.09, 0.028, {
          wet: 0.28
        });
        for (let i = 0; i < 7; i++) noise(t + 0.03 + Math.random() * 0.28, 0.002, 0.05, 0.045, 'bandpass', 1800 + Math.random() * 2400, 0, 1.5, {
          wet: 0.1
        });
      },
      heartbeat(v = 1) {
        // from under the tile, barely there
        if (!ready()) return;
        const t = now();
        for (const [d, f, a] of [[0, 1, 1], [0.27, 0.88, 0.7]]) {
          // lub, dub: low enough to feel, with enough above 100 Hz that a phone speaker still gives it
          tone('sine', 128 * f, 64 * f, t + d, 0.01, 0.16, 0.34 * a * v, {
            wet: 0.08,
            glide: 0.12
          });
          tone('triangle', 230 * f, 120 * f, t + d, 0.006, 0.08, 0.07 * a * v, {
            wet: 0.05,
            lp: 700
          });
          noise(t + d, 0.004, 0.08, 0.1 * a * v, 'lowpass', 420, 160, 0.9, {
            wet: 0.05
          });
        }
      },
      // down in the bin
      chime() {
        // 띠리링: a quick run up a little bell, glitter on the end of it
        if (!ready()) return;
        const t = now();
        [1318.5, 1661.2, 1975.5, 2637.0].forEach((f, i) => {
          const tt = t + i * 0.058;
          tone('sine', f, f, tt, 0.002, 0.95 - i * 0.12, 0.065, {
            wet: 0.5
          });
          tone('sine', f * 2.76, f * 2.76, tt, 0.001, 0.22, 0.016, {
            wet: 0.55
          });
          tone('triangle', f * 2, f * 2, tt, 0.001, 0.1, 0.011, {
            wet: 0.4
          });
        });
        for (let i = 0; i < 8; i++) {
          const tt = t + 0.25 + i * 0.042,
            f = (i % 2 ? 3520 : 3136) * (1 + (Math.random() - 0.5) * 0.02);
          tone('sine', f, f, tt, 0.001, 0.2, 0.014 * (1 - i / 10), {
            wet: 0.65
          });
        }
      },
      lidAbove() {
        // far up there, the lid: the sensor's two beeps, the motor, the hinge, the air from outside
        if (!ready()) return;
        const t = now();
        for (const d of [0, 0.09]) tone('square', 2480, 2480, t + d, 0.002, 0.05, 0.008, {
          lp: 1600,
          wet: 0.7
        });
        tone('sawtooth', 120, 150, t + 0.12, 0.08, 0.55, 0.018, {
          lp: 520,
          wet: 0.6
        });
        tone('sawtooth', 310, 390, t + 0.2, 0.06, 0.35, 0.012, {
          lp: 1100,
          wet: 0.7,
          vib: 11,
          vibAmt: 14
        });
        noise(t + 0.15, 0.35, 1.1, 0.045, 'bandpass', 700, 1500, 0.7, {
          wet: 0.6
        });
      },
      spent(p) {
        // the last breath knocked out on landing
        if (!ready()) return;
        const d = rand(0.38, 0.58);
        vox(p, {
          at: 0.035,
          f0: rand(145, 175),
          dur: d,
          fs: 0.92,
          vary: 0.07,
          pitch: [[0, 1.08], [0.065, 1.14], [d * 0.65, 0.83], [d, 0.63]],
          vowels: [[0, 'eo'], [d * 0.58, 'eu'], [d, 'eu']],
          env: [[0.045, 0.95], [d * 0.34, 0.62], [d * 0.68, 0.28], [d, 0]],
          vib: 13,
          jit: 58,
          rasp: 0.29,
          drive: 1.2,
          breath: 0.56,
          lp: 1250,
          vol: 0.019,
          wet: 0.26
        });
      },
      fallWhoosh(p) {
        if (!ready()) return;
        const t = now(),
          pan = panOf(p);
        noise(t, 0.25, 0.45, 0.05, 'bandpass', 1900, 520, 1.2, {
          pan,
          wet: 0.35
        });
      },
      splat(p, k = 1) {
        // into the muck: the weight of it, then the wet
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          g = distGain(p) * k;
        tone('sine', 128, 54, t, 0.003, 0.26, 0.38 * g, {
          pan,
          wet: 0.32
        });
        noise(t, 0.002, 0.2, 0.28 * g, 'lowpass', 1100, 240, 1.0, {
          pan,
          wet: 0.3
        });
        for (let i = 0; i < 6; i++) {
          const tt = t + 0.015 + Math.random() * 0.16,
            f = 260 + Math.random() * 520;
          tone('sine', f * 1.6, f, tt, 0.002, 0.045, 0.045 * g, {
            glide: 0.035,
            pan,
            wet: 0.25
          });
        }
      },
      murmur(p) {
        // somebody mumbling to nobody
        if (!ready()) return;
        const n = 2 + (Math.random() * 3 | 0);
        let at = 0;
        for (let i = 0; i < n; i++) {
          const dur = 0.16 + Math.random() * 0.22,
            vs = [['eu', 'eo'], ['a', 'eu'], ['eo', 'e'], ['i', 'eu']][Math.random() * 4 | 0];
          const note = {
            at,
            f0: 175 + Math.random() * 40,
            dur,
            vary: 0.08,
            pitch: [[0, 1], [dur, 0.9 + Math.random() * 0.12]],
            vowels: [[0, vs[0]], [dur, vs[1]]],
            env: [[0.03, 0.8], [dur * 0.7, 0.6], [dur, 0]],
            vib: 12,
            vibHz: 5,
            jit: 50,
            rasp: 0.25,
            drive: 1.4,
            breath: 0.4,
            lp: 1400,
            vol: 0.016,
            wet: 0.45
          };
          if (at && G.rescue) chatter.push({
            room: G.rescue,
            p,
            note,
            level: VOL,
            at: now() + at
          });else vox(p, note);
          at += dur + 0.03 + Math.random() * 0.1;
        }
      },
      cough(p) {
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          g = distGain(p);
        for (const [d, k] of [[0, 1], [0.21, 0.7]]) {
          noise(t + d, 0.004, 0.11, 0.09 * k * g, 'bandpass', 900, 520, 1.4, {
            pan,
            wet: 0.4
          });
          tone('sine', 240, 150, t + d, 0.003, 0.08, 0.05 * k * g, {
            pan,
            wet: 0.35
          });
        }
      },
      sniff(p) {
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          g = distGain(p);
        noise(t, 0.05, 0.12, 0.05 * g, 'highpass', 2600, 4200, 0.9, {
          pan,
          wet: 0.3
        });
        noise(t + 0.22, 0.04, 0.1, 0.035 * g, 'highpass', 2800, 4000, 0.9, {
          pan,
          wet: 0.3
        });
      },
      sigh(p) {
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          g = distGain(p);
        noise(t, 0.18, 0.65, 0.05 * g, 'bandpass', 1300, 600, 0.9, {
          pan,
          wet: 0.45
        });
        vox(p, {
          f0: 160,
          dur: 0.6,
          pitch: [[0, 1], [0.6, 0.8]],
          vowels: [[0, 'eo'], [0.6, 'eu']],
          env: [[0.1, 0.35], [0.4, 0.3], [0.6, 0]],
          vib: 8,
          jit: 40,
          breath: 0.9,
          lp: 1100,
          vol: 0.01,
          wet: 0.45
        });
      },
      mudBlub(r = 0.1) {
        if (!ready()) return;
        const t = now(),
          f = 140 / Math.max(0.6, r * 8);
        tone('sine', f, f * 2.2, t, 0.003, 0.08, 0.1, {
          glide: 0.05,
          wet: 0.35,
          lp: 900
        });
        noise(t, 0.001, 0.04, 0.05, 'bandpass', 700, 300, 2, {
          wet: 0.3
        });
      },
      binCreak() {
        if (!ready()) return;
        const t = now();
        tone('sawtooth', 62, 70, t, 0.3, 1.2, 0.03, {
          lp: 420,
          wet: 0.7,
          vib: 3,
          vibAmt: 4
        });
        tone('sine', 880, 830, t + 0.2, 0.2, 1.0, 0.008, {
          wet: 0.8
        });
      },
      moldKnock(kind, size = 3) {
        // set down on scrap: a plank knocks, tin clanks, cardboard thumps; loose nails rattle
        if (!ready()) return;
        const t = now(),
          k = clamp(0.6 + size * 0.08, 0.6, 1.1);
        if (kind === 'tin') {
          for (const [f, a, d] of [[520, 0.05, 0.4], [1310, 0.035, 0.3], [2210, 0.022, 0.22], [3480, 0.012, 0.15]]) tone('sine', f, f * 0.99, t, 0.001, d, a * k, {
            wet: 0.35
          });
          noise(t, 0.001, 0.03, 0.12 * k, 'highpass', 2500, 0, 0.8, {
            wet: 0.2
          });
        } else if (kind === 'card') {
          noise(t, 0.003, 0.12, 0.2 * k, 'lowpass', 520, 180, 0.8, {
            wet: 0.2
          });
          tone('sine', 110, 80, t, 0.004, 0.1, 0.12 * k, {
            wet: 0.2
          });
        } else {
          tone('sine', 430, 300, t, 0.001, 0.12, 0.13 * k, {
            wet: 0.25
          });
          noise(t, 0.001, 0.05, 0.13 * k, 'bandpass', 1300, 900, 1.6, {
            wet: 0.2
          });
        }
        for (let i = 0; i < 3; i++) {
          const tt = t + 0.04 + Math.random() * 0.12,
            f = 1800 + Math.random() * 1600;
          tone('triangle', f, f * 0.97, tt, 0.001, 0.03, 0.012 * k, {
            wet: 0.3
          });
        }
      },
      glazeSplat() {
        if (!ready()) return;
        const t = now();
        noise(t, 0.003, 0.3, 0.3, 'lowpass', 1200, 260, 0.9, {
          wet: 0.3
        });
        tone('sine', 150, 62, t, 0.004, 0.3, 0.3, {
          wet: 0.3
        });
        for (let i = 0; i < 6; i++) {
          const tt = t + 0.02 + Math.random() * 0.2,
            f = 300 + Math.random() * 400;
          tone('sine', f * 1.7, f, tt, 0.002, 0.06, 0.05, {
            glide: 0.05,
            wet: 0.25
          });
        }
      },
      pourEnd() {
        if (!ready()) return;
        const t = now();
        for (let i = 0; i < 4; i++) {
          const tt = t + i * 0.14 + Math.random() * 0.05,
            f = 200 + Math.random() * 120;
          tone('sine', f * 1.5, f, tt, 0.003, 0.09, 0.08 * (1 - i * 0.18), {
            glide: 0.06,
            wet: 0.3
          });
        }
      },
      gulp(p) {
        vox(p, {
          f0: 330,
          dur: 0.16,
          vary: 0.1,
          pitch: [[0, 1.1], [0.16, 0.85]],
          vowels: [[0, 'eu'], [0.16, 'eu']],
          env: [[0.02, 0.9], [0.1, 0.5], [0.16, 0]],
          vib: 0,
          jit: 30,
          breath: 0.2,
          lp: 700,
          vol: 0.03,
          wet: 0.2
        });
      },
      cheerDrown(p, o = {}) {
        var _o$part;
        if (!ready() || !p || !(binStage !== null && binStage !== void 0 && binStage.calls)) return;
        const t0 = now() + (o.at || 0),
          dur = Math.max(0.37, o.cheer || 1.25),
          pan = panOf(p);
        const id = ((_o$part = o.part) !== null && _o$part !== void 0 ? _o$part : 0) % 4,
          s = ctx.createBufferSource(),
          oral = ctx.createGain();
        const v = clamp(Math.pow(voice(p), 0.17) * rand(0.942, 1.012), 0.925, 1.083);
        const pk = (o.vol || [0.125, 0.12, 0.118, 0.141][id]) * VOL;
        s.buffer = cheerClip(id);
        // Keep the articulated onset. The crossfaded vowel can wait for a late wave.
        s.loop = true;
        s.loopStart = 1.28;
        s.loopEnd = s.buffer.duration;
        s.playbackRate.setValueAtTime(v, t0);
        const lp = ctx.createBiquadFilter();
        lp.frequency.value = 6650;
        lp.Q.value = 0.49;
        // Keep open mouths audible through the first splash. Do not boost the bubbles.
        const rise = 0.34,
          ramp = 0.21,
          lift = 0.32;
        oral.gain.setValueAtTime(pk, t0);
        oral.gain.setValueAtTime(pk, t0 + rise);
        oral.gain.linearRampToValueAtTime(pk * (1 + lift), t0 + rise + ramp);
        s.connect(lp);
        lp.connect(oral);
        out(oral, pan, 0.14);
        // The game clock slows down below 20 fps. Only the actual mouth crossing
        // (or the end of the pour in startRise) can release a live vowel.
        s.start(t0);
        let done = false;
        function under(at = now()) {
          if (done) return;
          done = true;
          if (!ready()) {
            s.stop();
            s.disconnect();
            return;
          }
          const t = Math.max(t0 + 0.28, at),
            end = t + 0.96,
            lead = o.lead || !o.live;
          // Start the dive from the live pitch and level, without restarting the call.
          s.playbackRate.setValueAtTime(v, t);
          oral.gain.cancelScheduledValues(t);
          oral.gain.linearRampToValueAtTime(pk * (1 + lift * clamp((t - t0 - rise) / ramp, 0, 1)), t);
          lp.frequency.setValueAtTime(6650, t);
          lp.frequency.exponentialRampToValueAtTime(1600, t + 0.12);
          lp.frequency.exponentialRampToValueAtTime(480, end);
          const train = diveBeats[lead ? 1 : 0];
          train.forEach((d, i) => {
            const k = 1 - 0.106 * i;
            s.playbackRate.linearRampToValueAtTime(v * k * 0.66, t + d);
            s.playbackRate.linearRampToValueAtTime(v * k * 0.86, t + d + 0.051);
            oral.gain.linearRampToValueAtTime(pk * k * 0.39, t + d);
            oral.gain.linearRampToValueAtTime(pk * k * 0.88, t + d + 0.048);
          });
          if (!playClip('bubbles', [lead], t, pan)) diveBubbles(t, lead, v, pan);
          oral.gain.exponentialRampToValueAtTime(0.0001, end);
          s.stop(end + 0.025);
        }
        if (!o.live) under(t0 + dur);
        return under;
      },
      blop(r = 0.1, last = 0) {
        if (!ready()) return;
        const t = now(),
          f = last === 1 ? 286 : last === 2 ? 487 : clamp(50 / Math.max(0.045, r), 260, 970);
        glug(t, f, last ? 0.22 : 0.053, 0, last ? 0.148 : 0.068);
        if (last === 1) glug(t + 0.082, 373, 0.107, 0, 0.09);
      },
      plip() {
        if (!ready()) return;
        const t = now(),
          f = 700 + Math.random() * 500;
        tone('sine', f, f * 1.7, t, 0.001, 0.04, 0.04, {
          glide: 0.02,
          wet: 0.3
        });
        noise(t, 0.001, 0.02, 0.025, 'bandpass', 1500, 900, 2, {
          wet: 0.2
        });
      },
      trainNote(step = 1) {
        if (!ready()) return;
        const t = now(),
          f = 392 * Math.pow(2, Math.min(12, step) / 12);
        tone('sine', f, f, t, 0.004, 0.22, 0.07, {
          wet: 0.28
        });
        tone('triangle', f * 2, f * 2, t, 0.002, 0.12, 0.02, {
          wet: 0.2
        });
      },
      whistle() {
        if (!ready()) return;
        const t = now();
        tone('sine', 784, 988, t, 0.02, 0.28, 0.06, {
          glide: 0.18,
          wet: 0.35
        });
        tone('sine', 988, 784, t + 0.22, 0.02, 0.34, 0.05, {
          glide: 0.16,
          wet: 0.35
        });
      },
      screamChorus(sec = 1.75) {
        // inside the kiln: all of them at once, through the brick
        if (!ready()) return;
        let ok = false;
        [0.8, 0.88, 0.95, 1.02, 1.09, 1.18, 1.27].forEach((r, i) => {
          if (cry(null, {
            at: 0.03 + i * 0.06 + Math.random() * 0.1,
            rate: r * (1 + (Math.random() - 0.5) * 0.03),
            len: sec * (0.6 + Math.random() * 0.4),
            vol: 0.06,
            wet: 0.4,
            fade: 0.25,
            fall: 0.68,
            lp: 1300 + Math.random() * 600,
            pan: (Math.random() - 0.5) * 0.5
          })) ok = true;
        });
        if (!ok) for (let i = 0; i < 5; i++) shriek(null, {
          f0: 760 + i * 80,
          dur: sec * (0.6 + Math.random() * 0.3),
          vowels: [[0, 'i'], [0.1, 'a'], [sec, 'a']],
          start: 0.8,
          top: 1.3,
          breaks: 2,
          rough: 0.6,
          flutter: 70,
          sub: 0.4,
          drive: 4,
          breath: 0.35,
          vol: 0.006,
          wet: 0.4,
          cut: 0.25,
          catch: false
        });
      },
      boil(sec = 1.9) {
        if (!ready()) return;
        const t = now(),
          pops = [];
        for (let i = 0; i < sec * 22; i++) {
          const f = rand(180, 500);
          pops.push({
            t: t + .1 + rand(0, sec),
            attack: .002,
            decay: .05,
            peak: .04,
            f,
            to: f * 1.9,
            glide: .03
          });
        }
        scatter(pops, 'sine', .3, .7, 1400);
      },
      inside(on) {
        if (!ctx || !musicRoom) return;
        if (on) {
          warmCalls();
          warmBinSounds();
        }
        const t = now();
        musicRoom.open.gain.setTargetAtTime(on ? 0 : 1, t, .075);
        musicRoom.closed.gain.setTargetAtTime(on ? 1 : 0, t, .075);
        if (tinIn) tinIn.gain.setTargetAtTime(on ? 0.2 : 0, t, 0.25);
        if (vgain) vgain.gain.setTargetAtTime(on ? 0.34 : 0.22, t, 0.3);
      },
      // cutting, up close. 서걱 (sharp scissors), 뜨득 (tearing), and down in the bin: 끼이익, 우득, the grinding, the teeth
      _clicks(t, n, span, fLo, fHi, q, peak, dec, pan, wet = 0.05) {
        for (let i = 0; i < n; i++) {
          const tt = t + Math.random() * span;
          noise(tt, 0.0006, dec * (0.6 + Math.random() * 0.8), peak * (0.5 + Math.random() * 0.6), 'bandpass', fLo + Math.random() * (fHi - fLo), fLo, q, {
            pan,
            wet
          });
        }
      },
      seogeok(p, i = 0) {
        // 서걱: sharp blades shearing clean through, the last of it giving with a crisp chop
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          j = 1 + (Math.random() - 0.5) * 0.12;
        noise(t, 0.016, 0.085, 0.2, 'bandpass', 3400 * j, 7600 * j, 1.3, {
          pan,
          wet: 0.06
        }); // 서: the edges sliding through
        this._clicks(t + 0.004, 16, 0.085, 2600, 6200, 2.2, 0.16, 0.006, pan); // fibres cut one after another
        const c = t + 0.095;
        noise(c, 0.0008, 0.04, 0.34, 'bandpass', 1900 * j, 1200, 1.4, {
          pan,
          wet: 0.06
        }); // 걱
        noise(c, 0.0004, 0.012, 0.32, 'highpass', 4200, 3600, 0.8, {
          pan,
          wet: 0.05
        }); // the blades meeting
        tone('sine', 230 * j, 95, c, 0.002, 0.07, 0.13, {
          pan,
          wet: 0.04
        });
        for (const [f, g, d] of [[3300, 0.028, 0.16], [5100, 0.018, 0.11], [7300, 0.01, 0.07]]) tone('sine', f * j, f * j * 0.996, c, 0.001, d, g, {
          pan,
          wet: 0.18
        });
        splash(c + 0.02, 0.22, pan);
      },
      tteudeuk(k = 1, long = 0) {
        // 뜨득: a dull give, then the tissue crackling apart
        if (!ready()) return;
        const t = now();
        k = clamp(k, 0.3, 1.6);
        noise(t, 0.002, 0.045, 0.3 * k, 'lowpass', 950, 380, 1, {
          wet: 0.06
        });
        tone('sine', 150, 68, t, 0.002, 0.06, 0.16 * k, {
          wet: 0.04
        }); // 뜨
        const c0 = t + 0.035,
          span = long ? 0.24 : 0.09,
          n = Math.round((9 + 8 * k) * (long ? 2.2 : 1));
        let tt = c0;
        for (let i = 0; i < n; i++) {
          tt += rand(0.003, long ? 0.018 : 0.011);
          noise(tt, 0.0005, rand(0.005, 0.013), rand(0.12, 0.3) * k, 'bandpass', rand(900, 3300), 800, 2.5, {
            wet: 0.05
          });
        } // 득
        noise(c0, 0.01, span + 0.05, 0.11 * k, 'bandpass', 700, 2600, 1.1, {
          wet: 0.06
        }); // the rip under it
        noise(c0 + 0.02, 0.006, 0.09, 0.12 * k, 'bandpass', 520, 260, 3, {
          wet: 0.06
        });
        splash(c0 + 0.04, 0.3 * k);
      },
      tteudeukWet(k = 1, long = 0) {
        // the same down in the bin: wetter, stringier, slower to go
        if (!ready()) return;
        const t = now();
        k = clamp(k, 0.3, 1.6);
        noise(t, 0.003, 0.07, 0.3 * k, 'lowpass', 760, 260, 1.2, {
          wet: 0.08
        });
        tone('sine', 120, 52, t, 0.003, 0.09, 0.18 * k, {
          wet: 0.05
        });
        const c0 = t + 0.05,
          n = Math.round((7 + 7 * k) * (long ? 2.4 : 1));
        let tt = c0;
        for (let i = 0; i < n; i++) {
          tt += rand(0.006, long ? 0.03 : 0.018) * (Math.random() < 0.15 ? 3 : 1);
          noise(tt, 0.0008, rand(0.008, 0.02), rand(0.1, 0.26) * k, 'bandpass', rand(600, 2400), 500, 2.2, {
            wet: 0.06
          });
        }
        for (let i = 0; i < 4; i++) {
          const q = c0 + rand(0, long ? 0.3 : 0.14);
          noise(q, 0.006, rand(0.05, 0.1), 0.1 * k, 'bandpass', rand(380, 700), rand(800, 1200), 4, {
            wet: 0.08
          });
        } // squelching
        noise(c0, 0.02, long ? 0.32 : 0.14, 0.1 * k, 'bandpass', 520, 1700, 1, {
          wet: 0.08
        });
        splash(c0 + 0.05, 0.45 * k);
      },
      fiberPop(k = 1) {
        // one strand of it going: a tiny snap
        if (!ready()) return;
        recent.pop = recent.pop || [];
        if (!limit('pop', 6, 120)) return;
        const t = now() + Math.random() * 0.01;
        for (let i = 0, n = 1 + (Math.random() * 2.5 | 0); i < n; i++) noise(t + i * rand(0.003, 0.008), 0.0004, rand(0.004, 0.009), rand(0.1, 0.18) * k, 'bandpass', rand(1500, 3600), 1300, 3, {
          wet: 0.05
        });
        tone('sine', rand(380, 520), 180, t, 0.001, 0.025, 0.04 * k, {
          wet: 0.03
        });
      },
      stretchCreak(k = 1) {
        // flesh pulled past what it can take: a low creaking strain, 끄으윽
        if (!ready()) return;
        const t0 = now(),
          dur = 0.55 + 0.3 * Math.random();
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        let f = 78;
        o.frequency.setValueAtTime(f, t0);
        for (let tt = t0 + 0.03; tt < t0 + dur; tt += 0.02 + Math.random() * 0.035) {
          f = clamp(f * (1 + (Math.random() - 0.45) * 0.18), 55, 140);
          o.frequency.setValueAtTime(f, tt);
        } // sticking and slipping
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(520, t0);
        bp.frequency.linearRampToValueAtTime(820, t0 + dur);
        bp.Q.value = 4;
        const am = ctx.createOscillator();
        am.type = 'square';
        am.frequency.value = 22 + Math.random() * 8;
        const amg = ctx.createGain();
        amg.gain.value = 0.5;
        const g2 = ctx.createGain();
        g2.gain.value = 0.5;
        am.connect(amg);
        amg.connect(g2.gain);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.09 * k * VOL, t0 + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.08);
        o.connect(bp);
        bp.connect(g2);
        g2.connect(g);
        out(g, 0, 0.08);
        o.start(t0);
        o.stop(t0 + dur + 0.1);
        am.start(t0);
        am.stop(t0 + dur + 0.1);
      },
      rustyCreak(k = 1) {
        // a rusted pivot: 끼이익
        if (!ready()) return;
        const t0 = now(),
          dur = 0.28 + 0.14 * Math.random();
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        let f = 1450 + Math.random() * 500;
        o.frequency.setValueAtTime(f, t0);
        for (let tt = t0 + 0.02; tt < t0 + dur; tt += 0.018 + Math.random() * 0.03) {
          f = clamp(f * (1 + (Math.random() - 0.4) * 0.12), 1100, 2600);
          o.frequency.setValueAtTime(f, tt);
        }
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2600;
        bp.Q.value = 2.6;
        const am = ctx.createOscillator();
        am.frequency.value = 38 + Math.random() * 20;
        const amg = ctx.createGain();
        amg.gain.value = 0.45;
        const g2 = ctx.createGain();
        g2.gain.value = 0.55;
        am.connect(amg);
        amg.connect(g2.gain);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.07 * k * VOL, t0 + 0.04);
        g.gain.setValueAtTime(0.07 * k * VOL, t0 + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(bp);
        bp.connect(g2);
        g2.connect(g);
        out(g, 0, 0.12);
        o.start(t0);
        o.stop(t0 + dur + 0.05);
        am.start(t0);
        am.stop(t0 + dur + 0.05);
        noise(t0, 0.02, dur, 0.04 * k, 'bandpass', 900, 1300, 6, {
          wet: 0.1
        }); // grit in the joint
      },
      dullBite(k = 1) {
        // a blunt blade crushing instead of cutting: 우득
        if (!ready()) return;
        const t = now();
        k = clamp(k, 0.3, 1.5);
        noise(t, 0.003, 0.13, 0.36 * k, 'lowpass', 720, 240, 1.2, {
          wet: 0.06
        });
        tone('sine', 128, 52, t, 0.003, 0.12, 0.22 * k, {
          wet: 0.04
        });
        let tt = t + 0.01;
        for (let i = 0, n = 5 + Math.round(4 * k); i < n; i++) {
          tt += rand(0.008, 0.024);
          noise(tt, 0.0008, rand(0.01, 0.02), rand(0.12, 0.26) * k, 'bandpass', rand(500, 1500), 420, 2, {
            wet: 0.05
          });
        }
        noise(t + 0.02, 0.008, 0.09, 0.1 * k, 'bandpass', 560, 900, 4, {
          wet: 0.06
        }); // squeezed wet
      },
      grind(k = 1) {
        // the blades grating on gristle and on each other
        if (!ready()) return;
        const t = now(),
          d = 0.18 + 0.08 * Math.random();
        noise(t, 0.02, d, 0.07 * k, 'bandpass', 2300, 1900, 8, {
          wet: 0.08
        });
        for (const f of [2420, 3710]) tone('sawtooth', f, f * 0.97, t, 0.01, d, 0.008 * k, {
          vib: 55,
          vibAmt: f * 0.02,
          lp: 5000,
          wet: 0.12
        });
        let tt = t;
        for (let i = 0; i < 6; i++) {
          tt += rand(0.015, 0.04);
          noise(tt, 0.0006, 0.008, rand(0.06, 0.14) * k, 'bandpass', rand(1800, 4200), 1500, 3, {
            wet: 0.05
          });
        }
      },
      slipSqueak() {
        // the blades slide off it and spring open
        if (!ready()) return;
        const t = now();
        tone('sawtooth', 1250, 2500, t, 0.005, 0.085, 0.02, {
          lp: 4200,
          wet: 0.1
        });
        noise(t + 0.07, 0.0005, 0.016, 0.12, 'highpass', 3000, 2600, 0.8, {
          wet: 0.08
        });
        for (const [f, g, dd] of [[2650, 0.03, 0.22], [4120, 0.02, 0.16]]) tone('sine', f, f * 0.996, t + 0.07, 0.001, dd, g, {
          wet: 0.2
        });
        noise(t + 0.03, 0.004, 0.1, 0.12, 'bandpass', 700, 400, 2, {
          wet: 0.08
        });
      },
      wetSquelch(k = 1) {
        if (!ready()) return;
        const t = now();
        for (let i = 0; i < 3; i++) noise(t + i * rand(0.02, 0.04), 0.005, rand(0.05, 0.09), 0.13 * k, 'bandpass', rand(420, 650), rand(900, 1300), 4, {
          wet: 0.08
        });
        tone('sine', 190, 85, t, 0.004, 0.13, 0.1 * k, {
          wet: 0.05
        });
        splash(t + 0.03, 0.4 * k);
      },
      toothCrack(p, stage = 1) {
        // 빠각: a tooth giving under its own bite
        if (!ready()) return;
        const t = now(),
          pan = panOf(p),
          k = stage >= 2 ? 1.3 : 1;
        noise(t, 0.0004, 0.02, 0.45 * k, 'highpass', 2200, 1800, 0.9, {
          pan,
          wet: 0.06
        });
        tone('sine', rand(3800, 5000), 3000, t, 0.0005, 0.045, 0.07 * k, {
          pan,
          wet: 0.1
        });
        let tt = t;
        for (let i = 0, n = stage >= 2 ? 12 : 6; i < n; i++) {
          tt += rand(0.002, stage >= 2 ? 0.012 : 0.006);
          noise(tt, 0.0003, rand(0.003, 0.008), rand(0.12, 0.28) * k, 'bandpass', rand(2500, 6500), 2200, 3, {
            pan,
            wet: 0.06
          });
        }
        tone('sine', 300, 120, t, 0.001, 0.05, 0.1 * k, {
          pan,
          wet: 0.03
        });
      },
      shardTick() {
        if (!ready()) return;
        recent.tick = recent.tick || [];
        if (!limit('tick', 4, 100)) return;
        const t = now(),
          f = rand(5000, 8200);
        tone('sine', f, f * 0.98, t, 0.0004, 0.03, 0.022, {
          wet: 0.15
        });
      },
      sniffle(p) {
        // 훌쩍: a wet sniff, sometimes two
        if (!ready()) return;
        const t0 = now(),
          pan = panOf(p),
          n = Math.random() < 0.5 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const t = t0 + i * 0.22;
          noise(t, 0.06, 0.1, 0.075, 'bandpass', 1700, 3300, 1.4, {
            pan,
            wet: 0.06
          });
          for (let j = 0; j < 4; j++) noise(t + 0.02 + j * 0.025, 0.004, 0.02, 0.03, 'bandpass', 900 + j * 150, 1200, 5, {
            pan,
            wet: 0.04
          }); // the wet in it
          noise(t + 0.15, 0.0008, 0.02, 0.09, 'bandpass', 950, 700, 2.5, {
            pan,
            wet: 0.05
          });
        }
      },
      snotPop(p) {
        if (!ready()) return;
        const t = now(),
          pan = panOf(p);
        tone('sine', 520, 1500, t, 0.001, 0.03, 0.04, {
          glide: 0.02,
          pan,
          wet: 0.1
        });
        noise(t, 0.0005, 0.012, 0.06, 'bandpass', 2400, 2000, 2, {
          pan,
          wet: 0.05
        });
      },
      sobWail(p, k = 1) {
        // 흐어엉, then the breath catches
        vox(p, {
          f0: (G.rescue ? 240 : 420) * (0.95 + Math.random() * 0.1),
          dur: 1.05,
          vary: 0.08,
          fs: 1.12,
          pitch: [[0, 1.0], [0.12, 1.22], [0.45, 1.08], [0.8, 0.92], [1.05, 0.8]],
          vowels: [[0, 'eu'], [0.15, 'eo'], [0.7, 'eo'], [1.05, 'eu']],
          env: [[0.06, 0.5], [0.2, 0.95], [0.6, 0.75], [0.9, 0.35], [1.05, 0]],
          vib: 55,
          vibHz: 7.5,
          jit: 160,
          rasp: 0.55,
          drive: 2.2,
          breath: 0.5,
          lp: 2600,
          trem: [7.5, 0.5],
          vol: 0.018 * k,
          wet: 0.12
        });
        if (!ready()) return;
        const t = now() + 1.08,
          pan = panOf(p);
        for (let i = 0; i < 2; i++) noise(t + i * 0.14, 0.02, 0.07, 0.035, 'bandpass', 1200, 2200, 1.2, {
          pan,
          wet: 0.05
        });
      },
      async _offline(name, arg, sec = 2.5, raw = false) {
        const save = {
          ctx,
          master,
          bus,
          verbIn,
          noiseBuf,
          on,
          musicIn,
          musicRoom,
          tinIn,
          vgain
        };
        const off = new OfflineAudioContext(2, 44100 * sec, 44100);
        ctx = off;
        on = true;
        graph();
        master.gain.value = 0.95;
        let err = null;
        try {
          musicIn.gain.value = musicRoom.soft.gain.value = 1.15;
          if (name === '_music') {
            for (let i = 0; i < arg; i++) MUSIC._bar(0.1 + i * 3.75);
          } else if (Array.isArray(arg)) this[name](...arg);else this[name](arg);
        } catch (e) {
          err = e.message;
        }
        const buf = await off.startRendering();
        ctx = save.ctx;
        master = save.master;
        bus = save.bus;
        verbIn = save.verbIn;
        noiseBuf = save.noiseBuf;
        on = save.on;
        musicIn = save.musicIn;
        musicRoom = save.musicRoom;
        tinIn = save.tinIn;
        vgain = save.vgain;
        let peak = 0,
          sum = 0,
          n = 0,
          last = 0;
        const cl = buf.getChannelData(0),
          cr = buf.getChannelData(1),
          d = new Float32Array(cl.length);
        for (let i = 0; i < d.length; i++) d[i] = (cl[i] + cr[i]) / 2;
        for (let i = 0; i < d.length; i++) {
          const x = Math.abs(d[i]);
          if (x > peak) peak = x;
          sum += d[i] * d[i];
          n++;
          if (x > 0.003) last = i;
        }
        return {
          peak,
          rms: Math.sqrt(sum / n),
          len: last / 44100,
          err,
          data: raw ? Array.from(d) : undefined
        };
      }
    };
    const MULT = {
      step: 1.7,
      pant: 1.8,
      skid: 3,
      trip: 4,
      bonk: 1.9,
      hop: 2.2,
      lift: 2.3,
      place: 2.3,
      nope: 0.65,
      undo: 2.4,
      complete: 1.35,
      gasp: 3.2,
      armed: 4,
      sensor: 2.2,
      whoosh: 2.2,
      thud: 1.6,
      whimper: 2.6,
      fanfare: 1.1,
      ui: 3,
      lidShut: 2.6,
      motor: 1.5,
      snipOpen: 1.6,
      snip: 1.5,
      tear: 1.25,
      rip: 1.5,
      scream: 2.6,
      yelp: 2.6,
      groan: 2.6,
      moan: 2.6,
      crunch: 2.3,
      sob: 2.4,
      drip: 2.2,
      knock: 2.5,
      muffled: 3.2,
      dive: 2,
      binLand: 2.2,
      rise: 1.8,
      kiln: 2.2,
      sizzle: 1.6,
      tileLay: 2.3,
      heartbeat: 1.5,
      pour: 1.20,
      chime: 1.4,
      lidAbove: 3.2,
      fallWhoosh: 2.0,
      spent: 2.0,
      splat: 1.35,
      murmur: 2.7,
      cough: 3,
      sniff: 2.7,
      sigh: 3.3,
      mudBlub: 2.4,
      binCreak: 1.6,
      moldKnock: 2,
      glazeSplat: 1.5,
      pourEnd: 1.15,
      gulp: 1.85,
      cheerDrown: 1.7,
      blop: 1.25,
      plip: 1.85,
      screamChorus: 1.8,
      boil: 1.8,
      seogeok: 1.6,
      tteudeuk: 1.6,
      tteudeukWet: 1.6,
      fiberPop: 1.8,
      stretchCreak: 2,
      rustyCreak: 1.8,
      dullBite: 1.8,
      grind: 1.8,
      slipSqueak: 1.8,
      wetSquelch: 1.8,
      toothCrack: 1.8,
      shardTick: 2,
      sniffle: 2.4,
      snotPop: 2.2,
      sobWail: 2.2
    };
    // Cut effects share the same transients as the cries. Leave falls, music and the main board alone.
    const BIN_CUT_MIX = {
      tteudeukWet: 0.54,
      dullBite: 0.55,
      wetSquelch: 0.60,
      grind: 0.68,
      slipSqueak: 0.62,
      rustyCreak: 0.10,
      fiberPop: 0.68,
      crunch: 0.65,
      toothCrack: 0.70,
      shardTick: 0.70,
      stretchCreak: 0.06
    };
    const BIN_QUIET = {
      sobWail: 0.05,
      binCreak: 0.10
    };
    // Only the outside cutaway updates the physical bin while G.rescue is active.
    // Leave the normal discard, the tower and the player's own return trip at full volume.
    const FAR_BIN = {
      lidShut: .18,
      motor: .28,
      knock: .075,
      muffled: .12
    };
    const binRecipes = Object.create(null);
    for (const key of ['chime', 'glazeSplat', 'tteudeukWet', 'dullBite', 'grind', 'wetSquelch', 'toothCrack', 'crunch']) {
      binRecipes[key] = api[key];
    }
    for (const k of Object.keys(MULT)) {
      const f = api[k];
      api[k] = function (...a) {
        const prev = VOL;
        const distant = G.rescue && FAR_BIN[k];
        if (distant && G.rescue.skipped) return;
        VOL = MULT[k];
        if (G.rescue) {
          var _G$cut10, _ref, _BIN_QUIET$k;
          const cutGain = ((_G$cut10 = G.cut) === null || _G$cut10 === void 0 ? void 0 : _G$cut10.mode) === 'anim' ? BIN_CUT_MIX[k] : undefined;
          VOL *= (_ref = (_BIN_QUIET$k = BIN_QUIET[k]) !== null && _BIN_QUIET$k !== void 0 ? _BIN_QUIET$k : cutGain) !== null && _ref !== void 0 ? _ref : k === 'place' || k === 'moldKnock' ? .71 : 1;
        }
        try {
          var _G$cut11;
          if (G.rescue && binRecipes[k] && ready() && (!BIN_CUT_MIX[k] || ((_G$cut11 = G.cut) === null || _G$cut11 === void 0 ? void 0 : _G$cut11.mode) === 'anim') && playClip(k, a, now(), k === 'toothCrack' ? panOf(a[0]) : 0)) return;
          if (distant) {
            VOL *= distant;
            if (G.rescue.phase === 'fly' || G.rescue.phase === 'kiln') {
              return kilnSounds(() => f.apply(this, a));
            }
          }
          return f.apply(this, a);
        } finally {
          VOL = prev;
        }
      };
    }
    return api;
  })();
  if (friendlyMode) {
    const hush = ['scream', 'yelp', 'groan', 'moan', 'sob', 'whimper', 'muffled', 'knock', 'buzz', 'gasp', 'tear', 'rip', 'crunch', 'drip', 'heartbeat', 'pour', 'glazeSplat', 'sizzle', 'kiln', 'screamChorus', 'boil', 'wetSquelch', 'toothCrack', 'rustyCreak', 'dullBite', 'grind', 'slipSqueak', 'fiberPop', 'stretchCreak', 'tteudeuk', 'tteudeukWet', 'seogeok', 'shardTick', 'sniffle', 'snotPop', 'sobWail', 'murmur', 'cough', 'sniff', 'sigh', 'mudBlub', 'binCreak', 'moldKnock', 'lidShut', 'motor', 'sensor', 'armed', 'lidAbove', 'cheerDrown', 'gulp', 'splat', 'spent', 'fallWhoosh', 'dive', 'binLand', 'tileLay', 'pourEnd'];
    for (const name of hush) if (typeof SND[name] === 'function') SND[name] = function () {};
  }

  /* ---------- 22. UI ---------- */
  let sayTimer = 0;
  function defaultHint() {
    if (G.mode === 'intro' || G.mode === 'restart' || G.mode === 'lift' || G.mode === 'title' || G.mode === 'beat' || G.mode === 'cleared' || G.mode === 'rescue') return '';
    if (G.mode === 'dispose') return friendlyMode ? 'hint.boardTrain' : 'hint.discard';
    if (G.cut) return G.cut.mode === 'choose' ? 'hint.chooseCut' : G.cut.mode === 'aim' ? 'hint.aim' : '';
    if (G.guide) return G.guide.kind === 'cut' ? 'hint.guideCut' : G.guide.kind === 'place' ? 'hint.guidePlace' : 'hint.guideRemove';
    if (G.selected) return G.selected.pos ? 'hint.move' : 'hint.place';
    return G.rescue ? 'rescue.ask' : 'hint.fill';
  }
  function say(key, flash = false, duration = 2.0, values) {
    gameText.bind($('#hint'), key || defaultHint(), key && values ? values : {});
    $('#hint').classList.toggle('flash', !!key && flash);
    sayTimer = key ? duration : 0;
  }
  function updateCount() {
    const R = G.rescue,
      sv = $('#saved'),
      ct = $('#count');
    if (R && R.K) {
      ct.hidden = true;
      sv.hidden = false;
      $('#savedNum').textContent = rescueDistinct();
      $('#savedGoal').textContent = '/ ' + R.K;
      return;
    }
    sv.hidden = true;
    ct.hidden = false;
    ct.innerHTML = '▦ ' + filled() + ' <small>/ ' + cellCount() + '</small>';
  }
  function controls() {
    const busy = !!G.hold || !!G.dropping || !!(G.cut && G.cut.mode === 'anim');
    $('#undoBtn').disabled = !G.moves.length || G.discarded > 0 || busy || !!G.cut || !(G.mode === 'play' || G.mode === 'dispose');
    $('#helpBtn').disabled = !(G.mode === 'play') || isFull() && !G.rescue || busy;
    $('#redoBtn').disabled = !(G.mode === 'play' || G.mode === 'dispose') || busy;
    cutUI();
  }
  $('#undoBtn').addEventListener('click', () => {
    SND.unlock();
    undo();
  });
  $('#helpBtn').addEventListener('click', () => {
    SND.unlock();
    if (G.mode !== 'play' || isFull() && !G.rescue) return;
    if (G.cut) {
      if (G.cut.mode === 'anim') return;
      exitCutMode();
    }
    if (G.guide) {
      hideGuide(true);
      say();
      return;
    }
    const h = findHint(G.selected);
    if (h && h.kind === 'stuck') {
      say(G.rescue ? 'rescue.stuck' : 'hint.stuck', true, 3.2);
      $('#redoBtn').classList.add('nudge');
      SND.nope();
      return;
    }
    if (h && h.kind === 'unknown') {
      say('hint.unknown', true);
      return;
    }
    G.guide = h;
    if (G.guide) {
      showGuide();
      SND.ui();
    }
    say();
  });
  $('#cutBtn').addEventListener('click', () => {
    SND.unlock();
    if (G.cut) {
      if (G.cut.mode !== 'anim') {
        exitCutMode();
        SND.ui();
      }
      return;
    }
    if (G.cutsLeft <= 0) {
      say('hint.noCuts', true, 3.2);
      return;
    }
    enterCutMode();
  });
  function soundUI() {
    $('#waves').setAttribute('d', SND.on ? 'M15.5 9q2.2 3 0 6M18.5 6.5q4 5.5 0 11' : 'M15.5 9.5l5 5m0-5-5 5');
    gameText.bind($('#soundBtn'), SND.on ? 'mute' : 'unmute', {}, 'aria-label');
  }
  $('#soundBtn').addEventListener('click', () => {
    SND.unlock();
    SND.toggle();
    soundUI();
    SND.ui();
  });
  soundUI();
  function syncBinMenu() {
    const btn = $('#downBtn');
    gameText.bind(btn, friendlyMode ? 'train.down' : 'bin.down');
    btn.hidden = !(binStage !== null && binStage !== void 0 && binStage.visitedBin() && G.level >= BIN_UNLOCK_LEVEL && !G.rescue && !BINW.entering && !BINW.exiting);
    btn.disabled = btn.hidden || !binStage.canEnterBin(true);
  }
  function pauseGame() {
    if (G.paused || G.mode === 'title' || $('#clearDlg').classList.contains('open')) return; // the clear card already stops play; a pause card would open hidden under it
    replayButtons();
    $('#restartBtn').disabled = $('#replayBtn').disabled = !!G.restartSweep || G.restartQueued;
    $('#upBtn').hidden = !G.rescue;
    if (binStage) hideBinAsk();
    if (G.rescue || BINW !== null && BINW !== void 0 && BINW.entering || BINW !== null && BINW !== void 0 && BINW.exiting) {
      var _G$rescue8, _G$cut12;
      $('#restartBtn').disabled = $('#upBtn').disabled = ((_G$rescue8 = G.rescue) === null || _G$rescue8 === void 0 ? void 0 : _G$rescue8.phase) !== 'play' || ((_G$cut12 = G.cut) === null || _G$cut12 === void 0 ? void 0 : _G$cut12.mode) === 'anim';
      $('#replayBtn').hidden = true;
    }
    if (G.hold) {
      const h = G.hold;
      endDrag(h.lastX, h.lastY, true);
    }
    if (G.cut && G.cut.stroke) {
      G.cut.stroke = null;
      clearCutPreview();
      clearTrail();
    }
    syncBinMenu();
    // Reuse the title control so the radio state stays intact.
    if (!$('#pauseDlg').contains(effectsSetting)) $('#pauseDlg .credit').before(effectsSetting);
    const modeSetting = $('#modeSetting');
    if (modeSetting && !$('#pauseDlg').contains(modeSetting)) $('#pauseDlg .credit').before(modeSetting);
    G.paused = true;
    $('#pauseDlg').classList.add('open');
    SND.suspend();
  }
  function closeModals() {
    $('#pauseDlg').classList.remove('open');
    $('#redoDlg').classList.remove('open');
    $('#pickDlg').classList.remove('open');
  }
  function resumeGame() {
    if (!G.paused) return;
    G.paused = false;
    closeModals();
    SND.unlock();
    last = performance.now();
  }
  $('#pauseBtn').addEventListener('click', () => {
    SND.unlock();
    SND.ui();
    pauseGame();
  });
  $('#downBtn').addEventListener('click', () => {
    if (!G.paused || $('#downBtn').hidden || !(binStage !== null && binStage !== void 0 && binStage.canEnterBin(true))) return;
    resumeGame();
    binStage.enterBin();
  });
  $('#upBtn').addEventListener('click', () => {
    if (G.rescue) {
      SND.ui();
      exitBin();
    }
  });
  $('#skipKiln').addEventListener('pointerdown', e => e.stopPropagation());
  $('#skipKiln').addEventListener('click', e => {
    e.stopPropagation();
    if (G.rescue) skipKiln();
  });
  $('#resumeBtn').addEventListener('click', () => {
    resumeGame();
    SND.ui();
  });
  function restartLevel() {
    if (G.rescue) {
      closeModals();
      G.paused = false;
      last = performance.now();
      SND.unlock();
      restartRescue();
      return;
    }
    if (deferForFinalDrop(restartLevel)) return;
    closeModals();
    G.paused = false;
    last = performance.now();
    SND.unlock();
    $('#redoBtn').classList.remove('nudge');
    if (G.lift) {
      settleLift();
      return;
    } // the picture is already saved on the tower
    if (G.restartSweep || G.restartQueued) return;
    if (G.dropping) landInBin(G.dropping);
    if (G.picture) {
      playLevel(G.level);
      return;
    }
    if (G.cut && G.cut.mode !== 'anim') exitCutMode();
    if (G.cut || G.mode === 'intro') {
      G.restartQueued = true;
      return;
    }
    beginRestartSweep();
  }
  // what was thrown away stays in the bin; a finished picture that is being left goes on the tower first
  function commitPicture() {
    if (!G.picture) return;
    if (!G.lift) nextLevel();
    const L = G.lift;
    landLayer(L);
    L.layer.position.y = L.d.y;
    discardCast(L.cast);
    G.lift = null;
  }
  function deferForFinalDrop(action) {
    var _G$dropping;
    const drop = (_G$dropping = G.dropping) === null || _G$dropping === void 0 ? void 0 : _G$dropping.drop;
    if (!(drop !== null && drop !== void 0 && drop.saving)) return false;
    drop.saving.then(() => {
      var _G$dropping2;
      if (((_G$dropping2 = G.dropping) === null || _G$dropping2 === void 0 ? void 0 : _G$dropping2.drop) === drop) action();
    });
    return true;
  }
  function playLevel(L) {
    if (deferForFinalDrop(() => playLevel(L))) return;
    const fromTitle = G.mode === 'title';
    closeModals();
    $('#titleDlg').classList.remove('open');
    $('#clearDlg').classList.remove('open');
    G.paused = false;
    last = performance.now();
    SND.unlock();
    if (fromTitle) SND.music.start();
    $('#redoBtn').classList.remove('nudge');
    if (G.dropping) landInBin(G.dropping);
    commitPicture();
    G.replay = L < G.frontier;
    setupLevel(L);
    setCam(G.camIntro);
    startIntro('keepcam');
  }
  // earlier levels, picked from a grid
  let pickFrom = null;
  function openPicker(from) {
    if (G.frontier <= 1) return;
    pickFrom = from;
    const grid = $('#levelGrid');
    grid.textContent = '';
    for (let L = 1; L < G.frontier; L++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = L;
      b.dataset.level = L;
      if (L === G.level && G.mode !== 'title') b.className = 'here';
      grid.appendChild(b);
    }
    $(from === 'title' ? '#titleDlg' : '#pauseDlg').classList.remove('open');
    $('#pickDlg').classList.add('open');
    const here = grid.querySelector('.here');
    grid.scrollTop = here ? here.offsetTop - grid.clientHeight / 2 : grid.scrollHeight;
  }
  function closePicker() {
    $('#pickDlg').classList.remove('open');
    $(pickFrom === 'title' ? '#titleDlg' : '#pauseDlg').classList.add('open');
    pickFrom = null;
  }
  $('#levelGrid').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    SND.unlock();
    SND.ui();
    playLevel(+b.dataset.level);
  });
  $('#pickBack').addEventListener('click', () => {
    SND.unlock();
    SND.ui();
    closePicker();
  });
  $('#replayBtn').addEventListener('click', () => {
    SND.unlock();
    SND.ui();
    openPicker('pause');
  });
  $('#titleReplayBtn').addEventListener('click', () => {
    SND.unlock();
    SND.ui();
    openPicker('title');
  });
  function replayButtons() {
    const on = G.frontier > 1;
    $('#replayBtn').hidden = !on;
    $('#titleReplayBtn').hidden = !on;
  }
  $('#restartBtn').addEventListener('click', restartLevel);
  // the restart button in the header asks once, so a stray tap does not wipe the board
  function openRedo() {
    if (G.paused || !(G.mode === 'play' || G.mode === 'dispose') || G.dropping) return;
    if (G.cut) {
      if (G.cut.mode === 'anim') return;
      exitCutMode();
    }
    if (G.hold) {
      const h = G.hold;
      endDrag(h.lastX, h.lastY, true);
    }
    G.paused = true;
    $('#redoDlg').classList.add('open');
  }
  $('#redoBtn').addEventListener('click', () => {
    SND.unlock();
    SND.ui();
    openRedo();
  });
  $('#redoYes').addEventListener('click', () => {
    SND.ui();
    restartLevel();
  });
  $('#redoNo').addEventListener('click', () => {
    resumeGame();
    SND.ui();
  });
  $('#nextBtn').addEventListener('click', () => {
    SND.unlock();
    SND.ui();
    nextLevel();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if ($('#pickDlg').classList.contains('open')) closePicker();else if (G.paused) resumeGame();else pauseGame();
    }
  });
  function readRecord(key) {
    try {
      return JSON.parse(__bpStore.getItem(saveKey(key)));
    } catch (e) {
      return null;
    }
  }
  // __bpStore can acknowledge a write before the browser flushes it to disk.
  // Keep just the latest complete picture, frontier and bin together in a durable transaction.
  let clearDb;
  async function openClearRecord() {
    return readRecord('bp.clear');
  }
  async function persistClear(record) {
    try {
      __bpStore.setItem('bp.clear', JSON.stringify(record));
      return true;
    } catch (e) {
      return false;
    }
  }
  function saveClearRecords(record) {
    try {
      __bpStore.setItem(saveKey('bp.tower'), JSON.stringify(record.tower));
      __bpStore.setItem(saveKey('bp.level'), String(record.frontier));
    } catch (e) {} // boot also reads the complete checkpoint
  }
  function loadLevel() {
    try {
      const v = parseInt(__bpStore.getItem(saveKey('bp.level')), 10);
      return v > 0 ? v : 1;
    } catch (e) {
      return 1;
    }
  }
  function saveClock() {
    try {
      __bpStore.setItem(saveKey('bp.clock'), String(G.clock));
    } catch (e) {}
  }
  function loadClock(L) {
    try {
      const v = parseInt(__bpStore.getItem(saveKey('bp.clock')), 10);
      return v >= 0 ? v : L;
    } catch (e) {
      return L;
    }
  } // older saves aged by level number

  // title
  function startGame() {
    SND.unlock();
    SND.ui();
    SND.music.start();
    $('#titleDlg').classList.remove('open');
    startIntro('keepcam');
  }
  $('#startBtn').addEventListener('click', startGame);

  // back button stays inside the app
  try {
    history.pushState({
      bp: 1
    }, '');
  } catch (e) {}
  window.addEventListener('popstate', () => {
    try {
      history.pushState({
        bp: 1
      }, '');
    } catch (e) {}
    if (G.mode === 'title') {
      if ($('#pickDlg').classList.contains('open')) closePicker();
      return;
    }
    if ($('#pickDlg').classList.contains('open')) closePicker();else if (G.paused) resumeGame();else pauseGame();
  });
  // no pull-to-refresh / page scroll
  document.addEventListener('touchmove', e => {
    if (e.touches.length === 1 && e.target.closest && e.target.closest('.levels, #titleDlg .card, #pauseDlg .card')) return;
    if (e.cancelable) e.preventDefault();
  }, {
    passive: false
  }); // the level grid scrolls by itself (overscroll contained)
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());

  // background: stop sound and pause
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      SND.suspend();
      if (G.mode !== 'title') pauseGame();
    } else {
      if (lost) setTimeout(() => {
        if (lost) showReload();
      }, 1500);
    }
  });

  // WebGL context loss
  let lost = false;
  function showReload() {
    $('#reload').style.display = 'block';
  }
  function hideReload() {
    $('#reload').style.display = 'none';
  }
  $('#reload').addEventListener('click', () => location.reload());
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    lost = true;
    SND.suspend();
    setTimeout(() => {
      if (lost && !document.hidden) showReload();
    }, 3000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    hideReload();
    ENV = buildEnv();
    for (const m of [BIN.steel, BIN.steelLid, BIN.innerMat, BIN.sludgeMat, BIN.winMat, ...ENV_USERS, ...((binStage === null || binStage === void 0 ? void 0 : binStage.ENV_USERS) || [])]) {
      if (m) {
        m.envMap = ENV;
        m.needsUpdate = true;
      }
    }
    for (const scissors of [SCI_C, SCI_R, classicTool]) if (scissors) scissors.traverse(o => {
      if (o.material && o.material.envMap) {
        o.material.envMap = ENV;
        o.material.needsUpdate = true;
      }
    });
    scene.traverse(o => {
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        m.needsUpdate = true;
        if (m.map) m.map.needsUpdate = true;
      });
    });
    for (const m of faceCache.values()) {
      m.needsUpdate = true;
      if (m.map) m.map.needsUpdate = true;
    }
    for (const m of fleshCache.values()) {
      m.needsUpdate = true;
      if (m.map) m.map.needsUpdate = true;
      if (m.bumpMap) m.bumpMap.needsUpdate = true;
      if (m.envMap) m.envMap = ENV;
    }
    resize();
    SND.resume();
  });

  /* ---------- 23. boot + loop ---------- */
  // The bin is available to everyone from this level onward, including returning players.
  const BIN_UNLOCK_LEVEL = 20;
  const BIN_SCRIPT = 'bin.js';
  const BIN_RETRY_MS = [1500, 4000, 10000];
  let binRequest = null,
    binRetryTimer = 0,
    binFailures = 0,
    binLoadLevel = 0,
    binTapAfter = 0;
  let binInitStarted = false;
  async function loadBinScript() {
    if (typeof createBinStage === 'function') return;
    const script = document.createElement('script');
    try {
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = () => reject(new Error('Cannot load bin.js'));
        script.src = BIN_SCRIPT;
        document.head.appendChild(script);
      });
      if (typeof createBinStage !== 'function') throw new Error('Incomplete bin.js');
    } finally {
      script.remove();
    }
  }
  function initBinStage() {
    return createBinStage({
      get camCur() {
        return camCur;
      },
      get ENV() {
        return ENV;
      },
      get noticeActive() {
        return sayTimer > 0;
      },
      $,
      BIN,
      BINS,
      BOARD,
      EDGE_X,
      G,
      GRAIN,
      HORIZON,
      INSET,
      MAX_ANISO,
      PALETTE,
      PUD,
      PUD_GEO,
      SMEAR,
      SND,
      SPR,
      STAIN,
      TAU,
      TOP,
      TOWER,
      V3,
      glazeLight,
      addMold,
      animatePiece,
      applyCam,
      baseRackMood,
      binAge,
      binRecord,
      binTapped,
      BIN_UNLOCK_LEVEL,
      blobMesh,
      buildBoard,
      buildModel,
      camMove,
      camera,
      canvasTex,
      clamp,
      clearCutPreview,
      clearPieces,
      clearPuddles,
      computeLayout,
      controls,
      cutKnown,
      cutOptions,
      cutUI,
      deselect,
      disposeGhost,
      disposeGroup,
      disposeModel,
      drawSmears,
      dropPuddle,
      dustBurst,
      easeIn,
      easeOut,
      endDrag,
      exitCutMode,
      faceHas,
      faceMat,
      faceMid,
      faceRect,
      faceWorld,
      fitCamera,
      fits,
      floor,
      floorTex,
      freezeTowerPiece,
      hash32,
      hemi,
      hideGuide,
      keepPixels,
      lerp,
      lerpAngle,
      live,
      makeCanvas,
      newPiece,
      normCells,
      particles,
      partsFor,
      pieceTopTexture,
      placeShadow,
      poseArms,
      poseLegs,
      rand,
      randomPoly,
      readRecord,
      recFaceOpts,
      renderer,
      resumeGame,
      rngFrom,
      roundRectPath,
      say,
      scene,
      screenOf,
      setCam,
      setMood,
      friendly: friendlyMode,
      sky,
      slabGeometry,
      sliceBlock,
      smooth,
      smoother,
      spawn,
      sun,
      tornFaces,
      tornRim,
      updateBin,
      updateCount,
      updateDrips,
      updateFace,
      speckle,
      clearSceneParticles,
      updateParticles,
      updatePuddles,
      updateTween
    });
  }
  $('#startBtn').disabled = true;
  let binStage = null,
    binLoading = false;
  let BINW, BSTAGE, binStageCircle, binWorldTick, defectBump, exitBin, fillBinStageHeap, fitBinStageSet, skipKiln, hideBinAsk, moldKnock, refreshWaitingArea, rescueDistinct, rescuePlaced, rescueHint, rescueWarn, restartRescue, socPopulate, socUpdate, updateBinStageAmbience, updateKiln, updateMoldRattle, updateRescue;
  function cancelBinRetry() {
    clearTimeout(binRetryTimer);
    binRetryTimer = 0;
  }
  function syncBinLoad() {
    if (binLoadLevel !== G.level) {
      cancelBinRetry();
      binLoadLevel = G.level;
      binFailures = binTapAfter = 0;
    }
    if (G.level < BIN_UNLOCK_LEVEL) {
      binRequest === null || binRequest === void 0 || binRequest.abort();
      if (binStage) hideBinAsk();
      $('#downBtn').hidden = true;
      return;
    }
    prepareBin();
  }
  function retryBinOnTap() {
    // Once automatic retries run out, a tap can request one more download.
    // Never queue an entrance or act on the player's selection.
    if (binFailures <= BIN_RETRY_MS.length || performance.now() < binTapAfter) return;
    prepareBin(true);
  }
  // Never make the title, main board, or a saved game wait for the extra scene.
  async function prepareBin(extraAttempt = false) {
    if (binStage || binInitStarted || binLoading || binRetryTimer || G.level < BIN_UNLOCK_LEVEL || document.hidden) return;
    // A script that finished while hidden needs no network or retry budget.
    if (typeof createBinStage !== 'function') {
      if (location.protocol !== 'file:' && navigator.onLine === false) return;
      if (binFailures > BIN_RETRY_MS.length && !extraAttempt) return;
      if (extraAttempt) binTapAfter = performance.now() + 5000;
    }
    binLoading = true;
    try {
      await loadBinScript();
      if (window.requestIdleCallback) await new Promise(resolve => requestIdleCallback(resolve, {
        timeout: 350
      }));
      if (G.level < BIN_UNLOCK_LEVEL || document.hidden) return;
      // The factory installs input listeners. Only transport failures are retryable.
      binInitStarted = true;
      const stage = initBinStage();
      stage.loadTiles();
      ({
        BINW,
        BSTAGE,
        binStageCircle,
        binWorldTick,
        defectBump,
        exitBin,
        fillBinStageHeap,
        fitBinStageSet,
        skipKiln,
        hideBinAsk,
        moldKnock,
        refreshWaitingArea,
        rescueDistinct,
        rescuePlaced,
        rescueHint,
        rescueWarn,
        restartRescue,
        socPopulate,
        socUpdate,
        updateBinStageAmbience,
        updateKiln,
        updateMoldRattle,
        updateRescue
      } = stage);
      binStage = stage;
      // Only older pieces need a new surface. Keep their existing shared
      // overlay until the detailed texture is ready, one piece per frame.
      const aged = BINS.items.filter(it => binAge(it) > 3);
      function refreshSurface() {
        if (G.level < BIN_UNLOCK_LEVEL) return;
        if (stage.warmDampNoise && !stage.warmDampNoise()) {
          requestAnimationFrame(refreshSurface);
          return;
        }
        const it = aged.pop();
        if (it !== null && it !== void 0 && it.p.m && BINS.items.includes(it)) binLook(it);
        if (aged.length) requestAnimationFrame(refreshSurface);
      }
      if (aged.length) requestAnimationFrame(refreshSurface);
      if (G.paused) syncBinMenu();
    } catch (err) {
      if (G.level < BIN_UNLOCK_LEVEL) return;
      console.warn('Bin stage unavailable', err);
      if (binInitStarted) return;
      const delay = BIN_RETRY_MS[binFailures++];
      if (delay && !document.hidden && navigator.onLine !== false) {
        binRetryTimer = setTimeout(() => {
          binRetryTimer = 0;
          prepareBin();
        }, delay);
      }
    } finally {
      binLoading = false;
    }
  }
  function wakeBin() {
    cancelBinRetry();
    // One extra chance across both events. Repeated wakes never refill the budget.
    prepareBin(binFailures === BIN_RETRY_MS.length + 1);
  }
  window.addEventListener('offline', () => {
    cancelBinRetry();
    binRequest === null || binRequest === void 0 || binRequest.abort();
  });
  window.addEventListener('online', wakeBin);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelBinRetry();else wakeBin();
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => resize()).observe(stageEl);else window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  function boot(checkpoint) {
    let bin = readRecord('bp.bin'),
      tower = readRecord('bp.tower'),
      L = loadLevel();
    clearClock = (bin === null || bin === void 0 ? void 0 : bin.clearClock) || 0;
    if (checkpoint && checkpoint.clock >= clearClock) {
      var _tower$layers;
      // Preserve newer throws and compaction after this clear. A stale bin needs the full snapshot.
      if (checkpoint.clock > clearClock) bin = checkpoint.bin;
      if (L !== checkpoint.frontier || (tower === null || tower === void 0 || (_tower$layers = tower.layers) === null || _tower$layers === void 0 ? void 0 : _tower$layers.length) !== checkpoint.tower.layers.length) saveClearRecords(checkpoint);
      clearClock = checkpoint.clock;
      tower = checkpoint.tower;
      L = checkpoint.frontier;
    }
    G.frontier = L;
    G.clock = Math.max(clearClock, loadClock(L));
    loadBin(bin);
    loadTower(tower);
    loadStains();
    loadSmears();
    setupLevel(L);
    binLevelStart();
    queueMeat(PALETTE.map((_, i) => i)); // and the rest, slowly, while nothing is happening
    resize();
    setCam(G.camIntro);
    for (const p of G.pieces) {
      p.m.root.visible = false;
      p.m.shadow.visible = false;
    }
    gameText.bind($('#startBtn'), L > 1 ? 'continueLevel' : 'start', {
      level: L
    });
    G.mode = 'title';
    say('');
    replayButtons();
  }
  let last = performance.now(),
    MANUAL = false;
  function tick(dt) {
    if (G.mode !== 'title') updateGame(dt);else {
      G.time += dt;
      updateBin(dt);
      updateParticles(dt);
    }
    if (binStage) updateKiln(dt);
    updateCam(dt);
    if (sayTimer > 0) {
      sayTimer -= dt;
      if (sayTimer <= 0) say();
    }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    if (lost || MANUAL) return;
    if (!G.paused) tick(dt);
    renderer.render(scene, camera);
  }
  boot(await openClearRecord());
  warmBoardOverlays();
  $('#startBtn').disabled = false;
  requestAnimationFrame(frame);
  // test hooks (harmless in production)
  window.__bp = {
    get rescue() {
      return binStage;
    },
    meatTex: ci => meatTextures(ci),
    partsFor,
    sliceBlock,
    seamRuns,
    meatCount: () => meatCache.size,
    G,
    BINS,
    TOWER,
    STAIN,
    SMEAR,
    addStain,
    saveStains,
    drawSmears,
    addSmear,
    juiceBurst,
    BOARD,
    nextLevel,
    updateLift,
    BOARD_cs: () => BOARD.cs,
    setupLevel,
    startIntro,
    isFull,
    fits,
    gridWorld,
    putDown,
    startDrop,
    nextLevel,
    screenOf,
    BIN,
    camera,
    levelSpec,
    buildPuzzle,
    SND,
    resize,
    computeLayout,
    findHint,
    enterCutMode,
    chooseCutTarget,
    startCutFx,
    seamFromStroke,
    planeHit,
    cutPlaneY,
    saveBin,
    binLevelStart,
    towerCam,
    setCam,
    setMood,
    drawFace,
    manual(v) {
      MANUAL = v;
      last = performance.now();
    },
    advance(sec, fps = 60) {
      const n = Math.max(1, Math.round(sec * fps));
      for (let i = 0; i < n; i++) if (!G.paused) tick(1 / fps);
      renderer.render(scene, camera);
    },
    render() {
      renderer.render(scene, camera);
    }
  };
})();
