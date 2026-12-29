// Geometry kit: everything in the game is built from these few shapes when the page loads.
// Vertex: position, normal, colour, and four bytes of material (roughness, metal, glow, kind).
import { PI, TAU, sin, cos, sqrt, hypot, max, min, floor, abs, makeRng, trs, mulT } from '../core/math.js';
export const KIND = { PLAIN: 0, PAINT: 1, GLASS: 2, LEAF: 3, WINDOWS: 4, TINT: 5, LAMP: 6, WATER: 7, CLOTH: 8, BRAKE: 9 };
const hex = c => typeof c === 'number' ? [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255] : c;
export { hex };
// m: { r: roughness, m: metal, e: glow 0..1, k: kind }
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.T = null; }
  get tris() { return this.p.length / 9; }
  // pts: array of [x,y,z]; faces: arrays of indices (3 or 4); col: number, rgb, or function(point, index)
  add(pts, faces, col, mat = {}, crease = 40) {
    const T = this.T, P = T ? pts.map(([x, y, z]) => [T[0] * x + T[1] * y + T[2] * z + T[3], T[4] * x + T[5] * y + T[6] * z + T[7], T[8] * x + T[9] * y + T[10] * z + T[11]]) : pts;
    const flip = T && (T[0] * (T[5] * T[10] - T[6] * T[9]) - T[1] * (T[4] * T[10] - T[6] * T[8]) + T[2] * (T[4] * T[9] - T[5] * T[8])) < 0;
    const tri = []; for (const f of faces) { tri.push(flip ? [f[0], f[2], f[1]] : [f[0], f[1], f[2]]); if (f.length > 3) tri.push(flip ? [f[0], f[3], f[2]] : [f[0], f[2], f[3]]); }
    const key = new Map(), id = P.map(p => { const k = p.map(v => Math.round(v * 2000)).join(); if (!key.has(k)) key.set(k, key.size); return key.get(k); }), at = [];
    const fn = tri.map(t => { const [a, b, c] = t.map(i => P[i]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; });
    tri.forEach((t, i) => { const l = hypot(...fn[i]); fn[i].l = l; if (l < 1e-9) return; for (const v of t) (at[id[v]] = at[id[v]] || []).push(i); });
    const cc = cos(crease * PI / 180), M = [mat.r ?? .7, mat.m ?? 0, mat.e ?? 0], K = mat.k ?? 0, fc = typeof col === 'function' ? null : hex(col);
    tri.forEach((t, i) => {
      const f = fn[i]; if (f.l < 1e-9) return; for (const v of t) {
        let x = 0, y = 0, z = 0; for (const j of at[id[v]]) { const g = fn[j]; if ((g[0] * f[0] + g[1] * f[1] + g[2] * f[2]) / (g.l * f.l) >= cc) { x += g[0]; y += g[1]; z += g[2]; } }
        const l = hypot(x, y, z) || 1, c = fc || hex(col(pts[v], v)); this.p.push(...P[v]); this.n.push(x / l, y / l, z / l); this.c.push(c[0], c[1], c[2]); this.m.push(M[0], M[1], M[2], K);
      }
    }); return this;
  }
  at(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1, sy = s, sz = s) { const t = trs(x, y, z, yaw, pitch, roll, s, sy, sz); this.T = this.base ? mulT(this.base, t) : t; return this; }
  home() { this.T = this.base || null; return this; }
  within(T, f) { const b = this.base, t = this.T; this.base = b ? mulT(b, T) : T; this.T = this.base; f(this); this.base = b; this.T = t; return this; }
  merge(g, T, tint) { const n = g.p.length / 3; for (let i = 0; i < n; i++) { const x = g.p[i * 3], y = g.p[i * 3 + 1], z = g.p[i * 3 + 2], a = g.n[i * 3], b = g.n[i * 3 + 1], c = g.n[i * 3 + 2]; if (T) { this.p.push(T[0] * x + T[1] * y + T[2] * z + T[3], T[4] * x + T[5] * y + T[6] * z + T[7], T[8] * x + T[9] * y + T[10] * z + T[11]); let u = T[0] * a + T[1] * b + T[2] * c, v = T[4] * a + T[5] * b + T[6] * c, w = T[8] * a + T[9] * b + T[10] * c; const l = hypot(u, v, w) || 1; this.n.push(u / l, v / l, w / l); } else { this.p.push(x, y, z); this.n.push(a, b, c); } for (let k = 0; k < 3; k++) this.c.push(g.c[i * 3 + k] * (tint ? tint[k] : 1)); for (let k = 0; k < 4; k++) this.m.push(g.m[i * 4 + k]); } return this; }
  // box centred on x and y, standing on z; b: bevel
  box(x, y, z, lx, ly, lz, col, mat, b = 0) {
    const X = lx / 2, Y = ly / 2; if (!b) { const p = [[-X, -Y, 0], [X, -Y, 0], [X, Y, 0], [-X, Y, 0], [-X, -Y, lz], [X, -Y, lz], [X, Y, lz], [-X, Y, lz]].map(q => [q[0] + x, q[1] + y, q[2] + z]); return this.add(p, [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], col, mat, 1); }
    const ring = (i, h) => [[-X + b + i, -Y + i], [X - b - i, -Y + i], [X - i, -Y + b + i], [X - i, Y - b - i], [X - b - i, Y - i], [-X + b + i, Y - i], [-X + i, Y - b - i], [-X + i, -Y + b + i]].map(q => [q[0] + x, q[1] + y, h + z]); return this.stack([ring(b, 0), ring(0, b), ring(0, lz - b), ring(b, lz)], col, mat, true, 50);
  }
  // joins rings of equal length, bottom to top, counter-clockwise seen from above
  stack(R, col, mat, caps = true, crease = 40, closed = true) { const n = R[0].length, p = R.flat(), f = []; for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const k = (j + 1) % n; f.push([i * n + j, i * n + k, i * n + n + k, i * n + n + j]); } if (caps) { for (let j = 1; j < n - 1; j++) { f.push([0, j + 1, j]); const o = (R.length - 1) * n; f.push([o, o + j, o + j + 1]); } } return this.add(p, caps ? outward(p, f) : f, col, mat, crease); }
  // turned on the z axis: prof is [[radius, z], ...] from the bottom up
  lathe(x, y, z, prof, n, col, mat, crease = 40, twist = 0) { return this.stack(prof.map(([r, h], i) => Array.from({ length: n }, (_, j) => { const a = j / n * TAU + twist * i; return [x + cos(a) * r, y + sin(a) * r, z + h]; })), col, mat, true, crease); }
  cyl(x, y, z, r0, r1, h, n, col, mat, crease = 40) { return this.lathe(x, y, z, [[r0, 0], [r1, h]], n, col, mat, crease); }
  // a bar between two points
  rod(a, b, r0, r1, n, col, mat) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), w = d.map(v => v / l), u0 = abs(w[2]) > .9 ? [1, 0, 0] : [0, 0, 1]; let u = [u0[1] * w[2] - u0[2] * w[1], u0[2] * w[0] - u0[0] * w[2], u0[0] * w[1] - u0[1] * w[0]]; const ul = hypot(...u); u = u.map(v => v / ul); const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; const ring = (c, r) => Array.from({ length: n }, (_, j) => { const t = j / n * TAU; return [0, 1, 2].map(k => c[k] + (u[k] * cos(t) + v[k] * sin(t)) * r); }); return this.stack([ring(a, r0), ring(b, r1)], col, mat, true, 50); }
  tube(pts, r, n, col, mat) { for (let i = 0; i < pts.length - 1; i++) this.rod(pts[i], pts[i + 1], typeof r === 'function' ? r(i) : r, typeof r === 'function' ? r(i + 1) : r, n, col, mat); return this; }
  // lumpy ball; f(dir) may return a radius factor
  ball(x, y, z, rx, ry, rz, d, col, mat, f = null, crease = 80) {
    const { v, t } = ico(d); return this.add(v.map(q => { const k = f ? f(q) : 1; return [x + q[0] * rx * k, y + q[1] * ry * k, z + q[2] * rz * k]; }), t, col, mat, crease);
  }
  // flat card with two sides
  card(p, col, mat) { const n = p.length, f = [], g = []; for (let i = 1; i < n - 1; i++) { f.push([0, i, i + 1]); g.push([0, i + 1, i]); } this.add(p, f, col, mat, 10); return this.add(p, g, col, mat, 10); }
  // stepped ground plan pushed upwards
  prism(pts, z, h, col, mat, crease = 20) { return this.stack([pts.map(p => [p[0], p[1], z]), pts.map(p => [p[0], p[1], z + h])], col, mat, true, crease); }
  // outline in the x/z plane, pushed along y
  slab(pts, y, w, col, mat, crease = 20) { const n = pts.length, a = pts.map(p => [p[0], y - w / 2, p[1]]), b = pts.map(p => [p[0], y + w / 2, p[1]]), f = []; for (let i = 0; i < n; i++) { const k = (i + 1) % n; f.push([i, k, n + k, n + i]); } for (let i = 1; i < n - 1; i++) { f.push([0, i + 1, i]); f.push([n, n + i, n + i + 1]); } return this.add([...a, ...b], outward([...a, ...b], f), col, mat, crease); }
  // vertices for the renderer: 8 floats each, the last two hold packed bytes
  pack() { const n = this.p.length / 3, f = new Float32Array(n * 8), b = new Uint8Array(f.buffer), q = v => max(0, min(255, Math.round(v * 255))); let R = 0, H = 0; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { f[i * 8 + k] = this.p[i * 3 + k]; f[i * 8 + 3 + k] = this.n[i * 3 + k]; b[i * 32 + 24 + k] = q(this.c[i * 3 + k]); b[i * 32 + 28 + k] = q(this.m[i * 4 + k]); } b[i * 32 + 27] = 255; b[i * 32 + 31] = this.m[i * 4 + 3]; R = max(R, hypot(this.p[i * 3], this.p[i * 3 + 1])); H = max(H, this.p[i * 3 + 2]); } return { v: f, n, R, H }; }
}
// closed shapes always face outwards, whichever way round their outline was drawn
function outward(p, f) { let v = 0; const o = p[0], D = (i, j, k) => { const [a, b, c] = [p[i], p[j], p[k]].map(q => [q[0] - o[0], q[1] - o[1], q[2] - o[2]]); v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }; for (const q of f) { D(q[0], q[1], q[2]); if (q.length > 3) D(q[0], q[2], q[3]); } return v < 0 ? f.map(q => q.slice().reverse()) : f; }
const IC = {}; function ico(d) {
  if (IC[d]) return IC[d]; const g = (1 + sqrt(5)) / 2; let v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(p => { const l = hypot(...p); return p.map(q => q / l); }), t = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let i = 0; i < d; i++) { const m = new Map(), mid = (a, b) => { const k = a < b ? a + ',' + b : b + ',' + a; if (!m.has(k)) { const p = [0, 1, 2].map(q => v[a][q] + v[b][q]), l = hypot(...p); m.set(k, v.push(p.map(q => q / l)) - 1); } return m.get(k); }; t = t.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); } return IC[d] = { v, t };
}
// smooth curve through points, n steps between neighbours
export function spline(P, n) { const o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)]; for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; o.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))); } } o.push(P[P.length - 1].slice()); return o; }
export const mix = (a, b, t) => { a = hex(a); b = hex(b); return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t); };
export { makeRng, floor };
