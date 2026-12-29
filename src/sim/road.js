// One leg of the journey as sampled centre line. Along: s in metres. Across: x in metres, positive to the right of travel.
import { sin, cos, max, min, floor, abs, clamp, lerp, smooth } from '../core/math.js';
import { STAGES, HALF } from './stages.js';
export const STEP = 5, RAMP = 300, WIDEN = 170, AFTER = 1300;
export class Leg {
  // from: { x, y, z, h } of the road centre at the join, side: -1 left branch, 1 right branch, 0 first leg or a single stage
  constructor(id, from, side) {
    this.id = id; this.st = STAGES[id]; this.side = side; const S = this.st, seg = []; if (side) seg.push([40, 0, 0], [220, -side * 3.1, 0], [40, 0, 0]); else seg.push([80, 0, 0]); seg.push(...S.segs); seg.push([S.end ? 420 : 300, 0, 0]);
    this.L = seg.reduce((a, q) => a + q[0], 0); const ext = this.st.end || !S.next ? AFTER : 0; this.N = Math.ceil((this.L + ext) / STEP) + 1; const N = this.N, F = () => new Float64Array(N); let k = F(), g = F(); let s0 = 0, g0 = 0, j = 0;
    for (let i = 0; i < N; i++) { const s = i * STEP; while (j < seg.length - 1 && s >= s0 + seg[j][0]) { s0 += seg[j][0]; g0 = seg[j][2]; j++; } const q = seg[j], t = clamp((s - s0) / q[0], 0, 1); k[i] = t < 1 ? q[1] / 1000 : 0; g[i] = lerp(g0, q[2], t * t * (3 - 2 * t)) / 100; }
    const blur = (a, r, lock) => { const o = F(); for (let i = 0; i < N; i++) { let t = 0; for (let d = -r; d <= r; d++) t += a[clamp(i + d, 0, N - 1)]; o[i] = t / (2 * r + 1); } return o; }; k = blur(blur(k, 6), 5); g = blur(g, 8);
    if (side) for (let i = 0; i * STEP < RAMP; i++) g[i] = 0; for (let i = floor((this.L - 40) / STEP); i < N; i++) { g[i] = 0; k[i] = 0; }
    this.k = k; this.g = g; const W = this.w = F(), X = this.x = F(), Y = this.y = F(), Z = this.z = F(), H = this.h = F(), B = this.b = F();
    const off = side * HALF; let x = from.x + sin(from.h) * off, y = from.y - cos(from.h) * off, z = from.z, h = from.h; this.o = { x, y, z, h };
    for (let i = 0; i < N; i++) { X[i] = x; Y[i] = y; Z[i] = z; H[i] = h; W[i] = HALF; B[i] = clamp(k[i] * 9, -.055, .055); const hm = h + k[i] * STEP / 2; x += cos(hm) * STEP; y += sin(hm) * STEP; z += g[i] * STEP; h += k[i] * STEP; }
    if (!S.end) for (let i = 0; i < N; i++) W[i] = HALF * (1 + smooth(this.L - WIDEN, this.L - 12, i * STEP)); this.fork = !S.end;
    // distance from the centre line to the line that halves the fork, on the inner side
    this.div = F().fill(1e9); if (side) for (let i = 0; i * STEP < RAMP + 260; i++) { const dx = X[i] - from.x, dy = Y[i] - from.y, d = abs(dx * sin(from.h) - dy * cos(from.h)), c = max(.3, cos(H[i] - from.h)); this.div[i] = d / c; }
    // tightest bend nearby, so the land does not fold over itself
    this.fold = [F(), F()]; for (let i = 0; i < N; i++) { let l = 1e9, r = 1e9; for (let d = -22; d <= 22; d++) { const q = k[clamp(i + d, 0, N - 1)]; if (q > 1e-5) l = min(l, 1 / q); if (q < -1e-5) r = min(r, -1 / q); } this.fold[0][i] = l * .8; this.fold[1][i] = r * .8; }
    this.zmin = Math.min(...Z); this.zmax = Math.max(...Z);
  }
  idx(s) { const f = clamp(s / STEP, 0, this.N - 1.001), i = floor(f); return [i, f - i]; }
  val(a, s) { const [i, t] = this.idx(s); return a[i] + (a[i + 1] - a[i]) * t; }
  // position and direction of a point of the road; s may run a little outside
  at(s, x = 0, o = {}) { const [i, t] = this.idx(s), e = s - (i + t) * STEP, L = (a) => a[i] + (a[i + 1] - a[i]) * t; const h = L(this.h), b = L(this.b), k = L(this.k); o.h = h; o.k = k; o.g = L(this.g); o.b = b; o.w = L(this.w); o.x = L(this.x) + cos(h) * e + sin(h) * x; o.y = L(this.y) + sin(h) * e - cos(h) * x; o.z = L(this.z) + x * b; return o; }
  // how far one can go to each side before something solid
  wall(s, side) { const w = this.val(this.w, s) + 3.6; if (this.side && side === -this.side && s < RAMP + 250) return min(w, max(this.val(this.div, s) - 1.1, HALF - 1.4)); return w; }
  get end() { return { x: this.x[floor(this.L / STEP)], y: this.y[floor(this.L / STEP)], z: this.z[floor(this.L / STEP)], h: this.h[floor(this.L / STEP)] }; }
}
