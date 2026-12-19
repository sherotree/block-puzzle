'use strict';

// Classic worker copy of the bin-cut kernels. MiniTool cannot spawn blob workers.
importScripts('three.js');
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => (t = clamp(t), t * t * (3 - 2 * t));
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TOP = 0.34;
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
function rawEdgeByFace(src, axis, at) {
  const fr = src.face ? src.face.none ? null : src.face : src.hasFace === false ? null : faceRect(src);
  if (!fr) return () => 1;
  const across = axis === 'v' ? Math.abs(at - fr.cx) - fr.w * 0.5 : Math.abs(at - fr.cz) - fr.w * 0.375;
  if (across > 0.3) return () => 1;
  const c = axis === 'v' ? fr.cz : fr.cx,
    h = axis === 'v' ? fr.w * 0.375 : fr.w * 0.5;
  return u => 1 - 0.75 * smooth(clamp((h + 0.16 - Math.abs(u - c)) / 0.16));
}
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
self.onmessage = runBinSlice;
