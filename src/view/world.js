// Turns a leg of road into land, walls, scenery and signs, and shows the part that is near.
import { sin, cos, abs, max, min, floor, clamp, lerp, smooth, hypot, makeRng, trs, mulT, PI, TAU } from '../core/math.js';
import { hex } from '../geo/kit.js';
import { STEP, RAMP } from '../sim/road.js';
import { HALF, STAGES } from '../sim/stages.js';
import { THEME, ENV, mixEnv } from './themes.js';
const hash = (x, y) => { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - floor(s); }, vn = (x, y) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const fbm = (x, y) => vn(x, y) * .55 + vn(x * 2.1 + 7, y * 2.1) * .28 + vn(x * 4.3, y * 4.3 + 3) * .17;
// height above the road at distance d from its edge. n: smooth noise 0..1, m: fine noise 0..1, zr: road height, sea: water level
const PROF = {
  flat: (d, n, m) => -.12 + smooth(8, 90, d) * (n - .4) * 9 + smooth(3, 14, d) * (m - .5) * .5,
  roll: (d, n, m) => smooth(4, 70, d) * (n * 20 - 5) + smooth(60, 260, d) * n * 34 + smooth(3, 12, d) * (m - .4) * 1.4,
  sea: (d, n, m, zr, sea) => lerp(-.2 + (m - .5) * .5, sea - zr - 2.5 - d * .03, smooth(3.5, 19 + n * 14, d)),
  cliff: (d, n, m) => lerp(-.1, -46 - n * 26, smooth(4, 24 + m * 12, d)) + smooth(110, 300, d) * (n * 60 + 14),
  canyon: (d, n, m) => smooth(5 + m * 4, 9 + m * 5, d) * (7 + n * 5) + smooth(17 + n * 14, 21 + n * 15, d) * (11 + m * 5) + smooth(38 + n * 22, 44 + n * 24, d) * (16 + n * 14) + smooth(4, 40, d) * m * 2,
  mount: (d, n, m) => smooth(4, 26, d) * (3 + m * 7) + smooth(18, 260, d) * (30 + n * 110) + smooth(8, 50, d) * (m - .5) * 9,
  terrUp: (d, n, m, zr) => { let i = 0; for (const r of RISE) if (d > r + .1) i++; return i ? floor((zr + i * (2 + i * .34)) / 1.6) * 1.6 - zr + .4 : -.1; },
  terrDown: (d, n, m, zr) => { let i = 0; for (const r of RISE) if (d > r + .1) i++; return i ? floor((zr - i * 2.3) / 1.6) * 1.6 - zr - .4 : -.1; },
  dune: (d, n, m) => smooth(4, 50, d) * (n * 22 - 5) + smooth(50, 240, d) * (n * n * 40) + smooth(4, 14, d) * m * .8,
  salt: (d, n, m) => -.14, void: () => -30, bed: (d, n, m) => -.5 + smooth(6, 60, d) * (n - .35) * 13 + (m - .5) * 1.6 * smooth(4, 14, d),
};
const RISE = [6, 14, 22, 31, 41, 52, 66, 86, 112], DT = [0, 1.1, 6, 7.2, 14, 15.2, 22, 23.2, 31, 32.2, 41, 42.2, 52, 53.2, 66, 67.4, 86, 87.4, 112, 113.4, 220, 470];
const DS0 = [0, 1.1, 2.6, 4.4, 6.5, 9, 12, 15.5, 20, 25, 31, 38, 47, 58, 72, 90, 115, 150, 200, 270, 360, 470];
const ROAD = [-1, -.8, -.6, -.4, -.2, 0, .2, .4, .6, .8, 1];
export class LegView {
  constructor(R, leg, from, dens) {
    this.R = R; this.leg = leg; this.T = THEME[leg.id]; this.F = from ? THEME[from] : this.T; this.items = []; this.dyn = []; this.signs = []; this.lamps = []; this.dens = dens; this.sea = leg.zmin - (leg.id === 'coral' ? 2.6 : leg.id === 'observ' ? 11 : 4.5); if (leg.id === 'coral') this.sea = leg.o.z - 2.6; this.rng = makeRng(leg.id.length * 131 + leg.id.charCodeAt(1) * 17 + (leg.side + 2) * 7);
    this.ready = false; this.job = this.work();
  }
  *work() { yield* this.build(); yield* this.place(); this.sort(); this.ready = true; }
  // builds a little at a time, so that nothing stutters while driving; no budget means finish now
  advance(ms = 1e9) { const t = performance.now(); while (!this.ready && performance.now() - t < ms) this.job.next(); return this.ready; }
  free() { if (this.land) this.R.freeLand(this.land); if (this.tun) this.R.freeLand(this.tun); }
  // blend of the land shapes around s
  zone(s, side) {
    const L = this.leg.L, z = this.T.zones, k = side > 0 ? 2 : 1, f = s / L, out = []; let i = 0; while (i < z.length - 1 && f >= z[i + 1][0]) i++; const w = i < z.length - 1 ? smooth(z[i + 1][0] * L - 70, z[i + 1][0] * L, s) : 0; out.push([z[i][k], 1 - w]); if (w > 0) out.push([z[i + 1][k], w]);
    let edge = this.leg.side ? smooth(130, 420, s) : 1; if (this.leg.fork) edge = min(edge, 1 - smooth(L - 360, L - 190, s)); if (edge < 1) { for (const q of out) q[1] *= edge; out.push(['flat', 1 - edge]); } return out;
  }
  kind(s, side) { return this.zone(s, side).reduce((a, b) => b[1] > a[1] ? b : a)[0]; }
  height(s, side, d, x, y, zr) { const n = fbm(x * .011, y * .011), m = fbm(x * .06 + 9, y * .06); let h = 0; for (const [k, w] of this.zone(s, side)) if (w > 0) h += w * PROF[k](d, n, m, zr, this.sea); return h; }
  surf(s, x) { const L = this.leg, p = L.at(s, x), W = p.w, d = abs(x) - W; if (d <= 0) return p; let h = this.height(s, x > 0 ? 1 : -1, d, p.x, p.y, p.z); p.z = lerp(p.z, L.val(L.z, s), smooth(2, 12, d)) + h; return p; }
  *build() {
    const DS = this.T.style === 6 ? DT : DS0; const L = this.leg, N = L.N, nd = DS.length, cols = nd * 2 + ROAD.length, V = [], I = [], chunks = []; const row = [], sky = 14;
    const grid = new Float32Array(N * cols * 3), meta = new Float32Array(N * cols * 4), xs = new Float32Array(cols);
    for (let i = 0; i < N; i++) {
      if (i % 6 === 0) yield; const s = i * STEP, W = L.w[i], c = cos(L.h[i]), sn = sin(L.h[i]), z0 = L.z[i], zl = this.zone(s, -1), zr = this.zone(s, 1), voidL = zl.reduce((a, q) => a + (q[0] === 'void' ? q[1] : 0), 0), voidR = zr.reduce((a, q) => a + (q[0] === 'void' ? q[1] : 0), 0), hasSea = [zl, zr].map(q => q.reduce((a, b) => a + (b[0] === 'sea' ? b[1] : 0), 0));
      for (let j = 0; j < cols; j++) {
        let x, d = 0, side = 0; if (j < nd) { side = -1; d = DS[nd - 1 - j]; } else if (j >= nd + ROAD.length) { side = 1; d = DS[j - nd - ROAD.length]; } else x = ROAD[j - nd] * (W + (abs(ROAD[j - nd]) === 1 ? 1.0 : 0));
        let h = 0, fold = 0; if (side) { let lim = L.fold[side < 0 ? 0 : 1][i] - W; if (L.side && side === -L.side && L.div[i] < 1e8) lim = min(lim, L.div[i] - W); const dd = min(d, max(0, lim)); fold = d > lim ? 1 : 0; d = dd; x = side * (W + 1.0 * (d > 0 || lim > 0 ? 1 : lim) + d); }
        const X = L.x[i] + sn * x, Y = L.y[i] - c * x, bank = x * L.b[i]; let Z = z0 + (side ? bank * (1 - smooth(1, 12, d)) : bank); if (side) { h = this.heightZ(side < 0 ? zl : zr, d, X, Y, z0); Z += h - .02; } else if (L.w[i] > HALF * 1.02 || L.side) Z += 0;
        const o = i * cols + j, sea = side && (hasSea[side < 0 ? 0 : 1] > .02); const ab = sea ? Z - this.sea : 9; if (sea && Z < this.sea) Z = this.sea; grid[o * 3] = X; grid[o * 3 + 1] = Y; grid[o * 3 + 2] = Z; meta[o * 4] = x; meta[o * 4 + 1] = ab; meta[o * 4 + 2] = side ? (side < 0 ? voidL : voidR) * (d > .5 ? 1 : 0) : 0; meta[o * 4 + 3] = fold;
      }
    }
    const v = new Float32Array(N * cols * 14); for (let i = 0; i < N; i++) for (let j = 0; j < cols; j++) {
      if (!j && i % 40 === 0) yield;
      const o = i * cols + j, q = o * 14, a = max(0, i - 1) * cols + j, b = min(N - 1, i + 1) * cols + j, e = i * cols + max(0, j - 1), f = i * cols + min(cols - 1, j + 1), G = (p, k) => grid[p * 3 + k]; const ux = G(b, 0) - G(a, 0), uy = G(b, 1) - G(a, 1), uz = G(b, 2) - G(a, 2), wx = G(f, 0) - G(e, 0), wy = G(f, 1) - G(e, 1), wz = G(f, 2) - G(e, 2); let nx = wy * uz - wz * uy, ny = wz * ux - wx * uz, nz = wx * uy - wy * ux; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nz < 0 || l < 1e-6) { nx = 0; ny = 0; nz = 1; }
      const road = j >= nd && j < nd + ROAD.length; v[q] = G(o, 0); v[q + 1] = G(o, 1); v[q + 2] = G(o, 2); v[q + 3] = nx; v[q + 4] = ny; v[q + 5] = nz; v[q + 6] = i * STEP; v[q + 7] = meta[o * 4]; v[q + 8] = L.w[i]; v[q + 9] = road ? 1 : 0; v[q + 10] = meta[o * 4 + 1]; v[q + 11] = road ? 0 : smooth(.86, .62, nz); v[q + 12] = this.dark(i * STEP); v[q + 13] = meta[o * 4 + 2];
    }
    // kind must not blend between road and land: the seam columns share a place, so give the road its own copies
    const CH = 32; for (let c = 0; c < N - 1; c += CH) { const o0 = I.length, e = min(N - 1, c + CH); for (let i = c; i < e; i++) for (let j = 0; j < cols - 1; j++) { if (j === nd - 1 || j === nd + ROAD.length - 1) continue; const a = i * cols + j; if (meta[a * 4 + 3] && meta[(a + 1) * 4 + 3] && meta[(a + cols) * 4 + 3]) continue; I.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); } chunks.push({ o: o0, n: I.length - o0, s0: c * STEP, s1: e * STEP }); }
    const A = this.F.pal, B = this.T.pal; this.land = this.R.addLand({ v, i: new Uint32Array(I), chunks }); this.u = { uA: A, uB: B, uLen: [L.L, L.fork ? 1 : 0], uStyle: this.T.style, uFork: L.side ? 1 : 0 };
  }
  heightZ(z, d, x, y, zr) { const n = fbm(x * .011, y * .011), m = fbm(x * .06 + 9, y * .06); let h = 0; for (const [k, w] of z) if (w > 0) h += w * PROF[k](d, n, m, zr, this.sea); return h; }
  dark(s) { let a = 1; for (const [f, t, k] of this.T.tunnels || []) if (k !== 'glass') a = min(a, 1 - .85 * smooth(f * this.leg.L - 2, f * this.leg.L + 14, s) * (1 - smooth(t * this.leg.L - 14, t * this.leg.L + 2, s))); return a; }
  indoor(s) { return 1 - (this.dark(s) - .15) / .85; }
  // ---------------------------------------------------------------- what stands where
  put(m, T, tint, s, o = {}) { const c = tint === undefined ? [1, 1, 1] : hex(tint).map(v => v ** 2.2); this.items.push({ m, T, r: c[0], g: c[1], b: c[2], w: o.w ?? this.rng() * .9, s, lod: o.lod || 1000 }); }
  *place() {
    const L = this.leg, r = this.rng, T = this.T, LL = L.L + (L.st.end || !L.st.next ? 500 : 0);
    // edge of the road
    const skip = (s, side) => (L.side && side === -L.side && L.val(L.div, s) < HALF + 6.5) || (T.tunnels || []).some(([a, b, k]) => k === 'glass' ? s > a * L.L - 8 && s < b * L.L + 4 : s > a * L.L - 3 && s < b * L.L + 3);
    for (let s = 2.5; s < LL + 600; s += 5) for (const side of [-1, 1]) { if (s % 100 < 5) yield; if (s > L.N * STEP - 10 || skip(s, side)) continue; const early = L.side && s < 260; let m = (early ? this.F : T).rail[side < 0 ? 0 : 1], zk = this.kind(s, side); if (['sea', 'cliff'].includes(zk) && m === 'plank') m = 'wallstone'; if (m === 'buoys') { if (floor(s / 5) % 4) continue; m = 'buoy'; } const a = L.at(s - 2.5, side * (L.val(L.w, s - 2.5) + 3.75)), b = L.at(s + 2.5, side * (L.val(L.w, s + 2.5) + 3.75)), dx = b.x - a.x, dy = b.y - a.y, l = hypot(dx, dy); const tint = m === 'barrier' ? T.railT?.[side < 0 ? 0 : 1] ?? 0xffb21e : m === 'buoy' ? 0xf08a78 : undefined; this.put(m, trs((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.atan2(dy, dx) + (side > 0 ? 0 : PI), (side > 0 ? -1 : 1) * Math.atan2(b.z - a.z, l), 0, m === 'buoy' ? 1 : l / 5.02, 1, 1), tint, s, { lod: 420 }); }
    // chevrons on the outside of hard bends
    for (let s = L.side ? 330 : 100; s < L.L - 200; s += 16) { const k = L.val(L.k, s); if (abs(k) > .0040) { const side = k > 0 ? 1 : -1, p = L.at(s, side * (L.val(L.w, s) + 4.5)); if (skip(s, side)) continue; this.put('chevron', trs(p.x, p.y, p.z, p.h + (k > 0 ? .25 : -.25), 0, 0, 1, k > 0 ? -1 : 1, 1), undefined, s, { lod: 420 }); } }
    // rows
    for (const [m, sp, d0, d1, o] of T.rows) for (const side of o.side ? [o.side] : [-1, 1]) {
      const n = o.dens || 1, step = sp / (n > 1 ? n * .6 + .4 * n * this.dens : 1); for (let s = (L.side ? (m === 'giant' || m === 'fir' ? 160 : 230) : 6) + r() * step; s < (L.fork ? L.L - 40 : LL + 380); s += step * (d1 - d0 > 1.5 ? r.range(.6, 1.4) : 1)) {
        if (this.items.length % 24 === 0) yield; const f = s / L.L; if (f < (o.from ?? 0) || f > (o.to ?? 9)) continue; if (n > 1 && r() > this.dens) continue; if (o.alt && (floor(s / sp) + (side > 0 ? 1 : 0)) % 2) continue; const k = this.kind(s, side); if (o.avoid === k || (o.only && o.only !== k)) continue; if (k === 'void' && !o.lamp) continue;
        const tn = (T.tunnels || []).some(([a, b, q]) => q !== 'glass' && f > a - .004 && f < b + .004); if (tn && (o.lamp || d0 < 30)) continue;
        const W = L.val(L.w, s), d = d0 + (d1 - d0) * r() ** 1.6, x = side * (W + d); if (d > L.fold[side < 0 ? 0 : 1][floor(clamp(s / STEP, 0, L.N - 1))] - W - 6) continue; if (L.side && side === -L.side && L.val(L.div, s) < W + d + 12) continue; if (L.fork && s > L.L - 190 && d < 7) continue;
        const big = d0 > 30 || ['house1', 'house2', 'house3', 'farm', 'chalet', 'pavilion', 'mill', 'lighthouse', 'skull', 'stilthouse', 'tower1', 'tower2', 'tower3', 'shop'].includes(m); const p = this.surf(s, x), sc = o.scale ? r.range(...o.scale) : 1; if (o.water || o.deck) { p.z = this.sea + (o.deck ? 1.5 : 0); if (abs(x) - W < 12) continue; } if (big) p.z = min(p.z, this.surf(s, x + side * 6).z, this.surf(s, x - side * 4).z); p.z += o.lift || 0;
        let yaw = r() * TAU; if (o.yaw === 'road') yaw = p.h + r.range(-.2, .2) * (m === 'neonfish' ? 0 : 1); if (o.yaw === 'face') yaw = p.h + (side > 0 ? PI : 0) + r.range(-.06, .06) * (m === 'shop' ? 0 : 1); if (o.yaw === 'lamp') yaw = p.h + (side > 0 ? PI : 0); if (o.yaw === 'mill') yaw = p.h + r.range(-.6, .6);
        if (m === 'skull') yaw = p.h + side * 2.2 + PI / 2 * 0; const tint = o.tints ? r.pick(o.tints) : undefined; this.put(m, trs(p.x, p.y, p.z - (big ? .3 : .05), yaw, 0, 0, sc), tint, s, { lod: ['tuft', 'flower', 'lavender', 'heather', 'fern', 'sunflower', 'drygrass'].includes(m) ? 170 : ['bush', 'rock1', 'candle', 'mushroom', 'stilt', 'tubes', 'coral1', 'coral2', 'coralfan'].includes(m) ? 340 : 1000 });
        if (m === 'mill') this.dyn.push({ k: 'sails', s, p: [p.x + cos(yaw) * -3.7, p.y + sin(yaw) * -3.7, p.z + 12.4], yaw, v: r.range(.5, .9), a: r() * 6 }); if (o.rotor) this.dyn.push({ k: 'rotor', s, p: [p.x, p.y, p.z + 17.5 * sc], yaw: p.h + PI, v: r.range(1, 2), a: r() * 6, sc }); if (o.lamp) { const q = L.at(s, side * (W + d - 1.8)); this.lamps.push({ s, x: q.x, y: q.y, z: q.z + 6.7, c: L.id === 'vesper' ? [9, 7.2, 4.6] : L.id === 'cloud' ? [5, 3, 1.6] : [8, 6, 3.4], r: 26 }); } if (o.beam) this.dyn.push({ k: 'beam', s, p: [p.x, p.y, p.z + 22], a: r() * 6 }); if (o.cable && side < 0) { this.pyl = this.pyl || []; this.pyl.push({ s, p: [p.x, p.y, p.z + 17.6], h: p.h }); }
      }
    }
    for (const [m, f] of T.over || []) { const s = f * L.L, p = L.at(s, 0); this.put(m, trs(p.x, p.y, p.z, p.h, 0, 0, m === 'hollow' ? 1.12 : 1, m === 'windharp' ? 1.18 : m === 'moongate' ? 1.02 : 1.05), undefined, s); }
    for (const [a, b] of T.ribs || []) { for (let s = a * L.L, i = 0; s < b * L.L; s += 17, i++) { const p = L.at(s, 0), q = .78 + .34 * sin((s / L.L - a) / (b - a) * PI); this.put('rib', trs(p.x, p.y, p.z - 1, p.h, 0, 0, q, max(q, .98), q), undefined, s); } }
    for (const [a, b] of T.strings || []) for (let s = a * L.L; s < b * L.L; s += 26) { const W = L.val(L.w, s) + 4.8; for (let i = 0; i <= 8; i++) { const t = i / 4 - 1, p = L.at(s, t * W); this.put('lantern', trs(p.x, p.y, p.z + 6.6 + t * t * 1.6, r() * 6), i % 3 === 0 ? 0xffb040 : i % 3 === 1 ? 0xff6a50 : 0xffe08a, s, { lod: 600 }); } for (const e of [-1, 1]) { const p = L.at(s, e * W); this.put('hanger', trs(p.x, p.y, p.z - 1, 0, 0, 0, 1.6, 1.6, 9.6), 0x6a4a30, s); } }
    if (T.bridge) { const a = T.bridge[0] * L.L, e = L.N * STEP - 10, span = 200; for (let s = a; s < e; s += 5) { const p = L.at(s, 0); this.put('deck', trs(p.x, p.y, p.z, p.h, -Math.atan(p.g), -p.b), undefined, s); } for (let s = a + 20; s < e; s += span) { const p = L.at(s, 0); this.put('bridgetower', trs(p.x, p.y, p.z, p.h), undefined, s); for (const side of [-1, 1]) { let q = null; for (let i = 0; i <= 10; i++) { const u = s + i * span / 10; if (u > e) break; const g = L.at(u, side * 14.2), t = i / 5 - 1, zc = g.z + 5 + t * t * 38; if (q) this.put('cable', this.along(q, [g.x, g.y, zc]), undefined, u); if (i % 10) { this.put('hanger', trs(g.x, g.y, g.z - 1, 0, 0, 0, 1, 1, zc - g.z + 1), undefined, u); const g2 = L.at(u - 10, side * 14.2), t2 = (i - .5) / 5 - 1; this.put('hanger', trs(g2.x, g2.y, g2.z - 1, 0, 0, 0, 1, 1, t2 * t2 * 38 + 6), undefined, u); } q = [g.x, g.y, zc]; } } } }
    if (T.peaks) for (let i = 0; i < T.peaks * 2; i++) { const s = L.L * (.1 + i / T.peaks / 2 * 1.0), side = i % 2 ? 1 : -1, x = side * r.range(130, 330); const p = L.at(s, x), sc = r.range(.45, 1.1); this.put('peak', trs(p.x, p.y, p.z - 34, r() * 6, 0, 0, sc, sc, sc * r.range(.8, 1.3)), undefined, s, { lod: 1400 }); }
    if (T.mono) { for (let s = L.L * .1; s < L.L * .9; s += 40) { const p = L.at(s, -(HALF + 9)); if (L.val(L.w, s) > HALF * 1.1) break; this.put('monorail', trs(p.x, p.y, p.z, p.h, 0, 0, 1 + .02), 0x36e0ff, s); } this.dyn.push({ k: 'train', s: L.L * .3, all: 1 }, { k: 'train', s: L.L * .6, all: 1 }); }
    if (T.kites) for (let i = 0; i < T.kites; i++) { const s = r.range(80, L.L), side = r.sign(), p = this.surf(s, side * r.range(26, 90)); this.dyn.push({ k: 'kite', s, p: [p.x, p.y, max(p.z, this.sea) + r.range(16, 44)], c: r.pick([0xff4f6d, 0xffb21e, 0x2fa8b0, 0x9a5cd6, 0xff8a2a]), a: r() * 9, sc: r.range(1.2, 2.8), g: max(p.z, this.sea) }); }
    if (T.balloons) for (let i = 0; i < T.balloons; i++) { const s = r.range(200, L.L), p = this.surf(s, r.sign() * r.range(40, 210)); this.dyn.push({ k: 'balloon', s, p: [p.x, p.y, max(p.z, -5) + r.range(14, 80)], c: r.pick([0xe84d6f, 0x2f8fc4, 0xffa62b, 0x7a4ab8, 0x35a872]), a: r() * 9 }); }
    if (T.fish) { for (let i = 0; i < 26; i++) { const s = L.L * r.range(.16, .70); this.dyn.push({ k: 'school', s, x: r.sign() * r.range(16, 34), z: r.range(3, 15), n: 12 + r.int(10), a: r() * 9, c: r.pick([0xffb21e, 0xff6a5a, 0x5ae0ff, 0xffe89a]) }); } for (const f of [.26, .43, .6]) this.dyn.push({ k: 'whale', s: f * L.L, f }); }
    if (T.birds) for (let i = 0; i < 14; i++) this.dyn.push({ k: 'flock', s: r.range(300, L.L), x: r.sign() * r.range(20, 60), z: r.range(4, 24), a: r() * 9 });
    if (this.pyl) for (let i = 0; i < this.pyl.length - 1; i++) { const a = this.pyl[i], b = this.pyl[i + 1]; if (b.s - a.s > 260) continue; for (const e of [-3, 3]) this.put('cable', this.along([a.p[0] + sin(a.h) * e, a.p[1] - cos(a.h) * e, a.p[2]], [b.p[0] + sin(b.h) * e, b.p[1] - cos(b.h) * e, b.p[2]], .25), 0x333a44, a.s); this.dyn.push({ k: 'cabin', s: a.s, a: a.p, b: b.p, h: a.h, o: r(), c: r.pick([0xffb21e, 0x127a80, 0xe0533a]) }); }
    // tunnels
    if (T.tunnels) this.tunnel();
    // signs and gates
    const post = (s, x) => { const p = L.at(s, x); this.put('post', trs(p.x, p.y, p.z, p.h), undefined, s); }, beam = (s, W) => { const p = L.at(s, 0); this.put('beam', trs(p.x, p.y, p.z + 5.6, p.h, 0, 0, 1, W * 2, 1), undefined, s); }; const panel = (s, x, z, w, h, id, o = {}) => { const p = L.at(s, x); this.signs.push({ s, id, lit: o.lit, T: mulT(trs(p.x, p.y, p.z + z, p.h + (o.yaw || 0)), [1, 0, 0, -.22, 0, w, 0, 0, 0, 0, h, 0]) }); };
    if (L.fork) { for (const s of [L.L - 420, L.L - 40]) { const W = L.val(L.w, s) + 4.6; post(s, -W); post(s, W); beam(s, W); const q = W * .48; panel(s, -q, 6.6, W * .86, W * .86 / 4, 'L:' + L.st.next[0], { lit: 1 }); panel(s, q, 6.6, W * .86, W * .86 / 4, 'R:' + L.st.next[1], { lit: 1 }); } }
    if (!L.side) { const s = 72, W = HALF + 4.6; post(s, -W); post(s, W); beam(s, W); panel(s, 0, 6.7, 16, 4, 'start', { lit: 1 }); }
    const fin = L.L - 300; if (!L.fork) { const W = HALF + 4.6; post(fin, -W); post(fin, W); beam(fin, W); panel(fin, 0, 6.7, 16, 4, 'finish', { lit: 1 }); this.endPlace(); }
    let ad = this.rng.int(12); for (let s = L.side ? 520 : 330; s < L.L - 520; s += 370) { const side = this.rng.sign(), k = this.kind(s, side); if (['sea', 'cliff', 'void', 'bed'].includes(k) || skip(s, side) || this.indoor(s) > .05) continue; const x = side * (HALF + 9.5), p = this.surf(s, x), q = L.at(s, x); const z = max(p.z - q.z, 0); for (const e of [-3.6, 3.6]) { const u = L.at(s, x + e); this.put('hanger', trs(u.x, u.y, u.z - 2, 0, 0, 0, 2.2, 2.2, 8 + z), 0x8a6a4a, s); } panel(s, x, z + 5.4, 9.6, 4.8, 'ad' + ad++ % 12, { yaw: side * .16 }); }
    if (L.side) { let s = 30; while (s < 260 && L.val(L.div, s) < HALF + 2.6) s += 5; if (L.side < 0) { const p = L.at(s, L.val(L.div, s)); this.put('nose', trs(p.x, p.y, L.o.z, L.o.h), undefined, s); this.put('nose', trs(p.x + cos(L.o.h) * 26, p.y + sin(L.o.h) * 26, L.o.z, L.o.h, 0, 0, 1.3), undefined, s); } for (let u = s + 40; u < 330; u += 24) { const d = L.val(L.div, u); if (d > HALF + 9 && L.side < 0) { const p = L.at(u, d); this.put('tree1', trs(p.x, p.y, p.z, u, 0, 0, .9), undefined, u); } } }
  }
  endPlace() { const L = this.leg, s = L.L - 60, e = this.T.endProp || { kite: 'mill', thistle: 'farm', lanthorn: 'hoodoo', moss: 'giant', glass: 'stilthouse', jade: 'pavilion', white: 'chalet', vesper: 'shop', bone: 'tent' }[L.id], x = HALF + (e === 'dome' ? 22 : e === 'abbey' ? 34 : 14); const p = L.at(s + 16, x); this.put(e, trs(p.x, p.y, p.z - (e === 'abbey' ? 1 : e === 'stilthouse' ? 2.2 : .2), p.h + PI, 0, 0, e === 'abbey' ? 1.5 : 1.25), e === 'stilthouse' ? 0xf6d9d0 : undefined, s); if (e === 'dome') { const q = L.at(s + 60, -HALF - 26); this.put('lighthouse', trs(q.x, q.y, q.z, q.h), undefined, s); this.dyn.push({ k: 'beam', s, p: [q.x, q.y, q.z + 22], a: 0 }); } this.dyn.push({ k: 'host', s, end: 1 }); }
  along(a, b, w = 1) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz); return trs(a[0], a[1], a[2], Math.atan2(dy, dx), -Math.asin(dz / l), 0, l, w, w); }
  tunnel() {
    const L = this.leg, V = [], I = [], chunks = []; let n = 0; const K = 22; for (const [a, b, kind] of this.T.tunnels) {
      const s0 = a * L.L, s1 = b * L.L; if (kind === 'glass') { for (let s = s0; s < s1; s += 12) { const p = L.at(s, 0); this.put('glassrib', trs(p.x, p.y, p.z, p.h, -Math.atan(p.g), 0), undefined, s); this.lamps.push({ s, x: p.x, y: p.y, z: p.z + 8.6, c: [2.4, 5.4, 6.4], r: 22 }); } continue; }
      const rows = Math.ceil((s1 - s0) / 5); for (let i = 0; i <= rows; i++) { const s = s0 + i * (s1 - s0) / rows, W = L.val(L.w, s) + 4.2; for (let j = 0; j <= K; j++) { const t = -.06 + j / K * (PI + .12), box = kind === 'city', cx = box ? clamp(cos(t) * 1.5, -1, 1) : cos(t), cz = box ? clamp(sin(t) * 1.35, -.2, 1) : sin(t), w = kind === 'ice' ? 1 + .07 * sin(s * .3 + j) + .06 * sin(j * 2.3 + s * .11) : 1, p = L.at(s, cx * W * max(1, w)); V.push(p.x, p.y, L.val(L.z, s) - .3 + cz * 8.4 * w, 0, 0, 1, s, j / K, W, 2, 9, 0, .5, 0); } } const o = I.length; for (let i = 0; i < rows; i++) for (let j = 0; j < K; j++) { const q = n + i * (K + 1) + j; I.push(q, q + 1, q + K + 1, q + 1, q + K + 2, q + K + 1); } chunks.push({ o, n: I.length - o, s0, s1 });
      // face of the portal, wide enough to meet the hills
      for (const [s, dirn] of [[s0, 1], [s1, -1]]) { const q0 = V.length / 14, W = L.val(L.w, s) + 4.2, p0 = L.at(s, 0); for (let j = 0; j <= K; j++) for (const e of [0, 1]) { const t = -.06 + j / K * (PI + .12), box = kind === 'city', cx = box ? clamp(cos(t) * 1.5, -1, 1) : cos(t), cz = box ? clamp(sin(t) * 1.35, -.2, 1) : sin(t); const p = L.at(s, e ? cos(t) * (W + 26) : cx * W); V.push(p.x, p.y, L.val(L.z, s) - .3 + (e ? sin(t) * 21 : cz * 8.4), -cos(p0.h) * dirn, -sin(p0.h) * dirn, 0, s, 40, W, 0, 9, kind === 'city' ? 1 : .0, 1, 0); } const c0 = I.length; for (let j = 0; j < K; j++) { const q = q0 + j * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } chunks.push({ o: c0, n: I.length - c0, s0: s, s1: s + 1 }); }
      n = V.length / 14; for (let s = s0 + 10; s < s1; s += 20) { const p = L.at(s, 0); this.lamps.push({ s, x: p.x, y: p.y, z: p.z + 7.2, c: kind === 'ice' ? [2.2, 5.0, 7.5] : [8, 5.4, 2.4], r: 24 }); for (const e of [-3.2, 3.2]) { const u = L.at(s, e); this.put('bulb', trs(u.x, u.y, u.z + 7.4, u.h), kind === 'ice' ? 0xa0e8ff : 0xffd890, s); } }
    }
    if (I.length) { // smooth normals for the lining
      const N3 = new Float32Array(V.length / 14 * 3); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map(q => q * 14); if (V[a + 9] !== 2) continue; const u = [0, 1, 2].map(k => V[b + k] - V[a + k]), w = [0, 1, 2].map(k => V[c + k] - V[a + k]), f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N3[q / 14 * 3 + k] += f[k]; } for (let i = 0; i < V.length / 14; i++) if (V[i * 14 + 9] === 2) { const l = hypot(N3[i * 3], N3[i * 3 + 1], N3[i * 3 + 2]) || 1; const p = L.at(V[i * 14 + 6], 0); const s = Math.sign(N3[i * 3] * (p.x - V[i * 14]) + N3[i * 3 + 1] * (p.y - V[i * 14 + 1]) + N3[i * 3 + 2] * (p.z + 3 - V[i * 14 + 2])) || 1; for (let k = 0; k < 3; k++) V[i * 14 + 3 + k] = N3[i * 3 + k] / l * s; } this.tun = this.R.addLand({ v: new Float32Array(V), i: new Uint32Array(I), chunks });
    }
  }
  sort() { this.items.sort((a, b) => a.s - b.s); this.CH = 80; this.start = []; let i = 0; for (let c = 0; c * this.CH <= this.leg.N * STEP + 200; c++) { while (i < this.items.length && this.items[i].s < c * this.CH) i++; this.start.push(i); } this.lamps.sort((a, b) => a.s - b.s); }
  // ---------------------------------------------------------------- drawing: a..b in metres of this leg, gap: metres from the car to s = 0
  draw(a, b, s0, time, cam) {
    const R = this.R; R.land(this.land, a, b, this.u); if (this.tun) R.land(this.tun, a, b, this.u); const c0 = clamp(floor(a / this.CH), 0, this.start.length - 1), i0 = this.start[c0]; for (let i = i0; i < this.items.length; i++) { const q = this.items[i]; if (q.s > b) break; if (q.s < a) continue; const d = q.s - s0; if (d > q.lod) continue; let k = 1; if (q.lod < 1000 && d > q.lod - 40) k = (q.lod - d) / 40; if (k < 1) { const T = q.T.slice(); T[8] *= k; T[9] *= k; T[10] *= k; R.mesh(q.m, T, q.r, q.g, q.b, q.w); } else R.mesh(q.m, q.T, q.r, q.g, q.b, q.w); }
    for (const l of this.lamps) if (l.s > s0 - 25 && l.s < s0 + 260) { if (l.s < s0 + 110) R.light(l.x, l.y, l.z, l.r, l.c); if (this.T.style === 9 || this.T.style === 10 || this.T.style === 11) R.fx(0, l.x, l.y, l.z, 1.7, 1.7, 0, l.c[0] * .14, l.c[1] * .14, l.c[2] * .14, 1); }
    for (const q of this.dyn) if (q.all || (q.s > a - 40 && q.s < b)) this.move(q, time, s0, cam);
  }
  move(q, t, s0, cam) {
    const R = this.R, L = this.leg, c = q.c === undefined ? [1, 1, 1] : q.rgb || (q.rgb = hex(q.c).map(v => v ** 2.2));
    switch (q.k) {
      case 'sails': R.mesh('sails', trs(q.p[0], q.p[1], q.p[2], q.yaw, 0, q.a + t * q.v)); break; case 'rotor': R.mesh('rotor', trs(q.p[0], q.p[1], q.p[2], q.yaw, 0, q.a + t * q.v, q.sc)); break;
      case 'kite': { const x = q.p[0] + sin(t * .7 + q.a) * 5, y = q.p[1] + cos(t * .5 + q.a) * 5, z = q.p[2] + sin(t * .9 + q.a * 2) * 3; R.mesh('kite', trs(x, y, z, L.o.h + PI + sin(t * .4 + q.a) * .5, .5 + .2 * sin(t + q.a), .3 * sin(t * 1.3 + q.a), q.sc), c[0], c[1], c[2]); R.mesh('hanger', this.along2([q.p[0] - 14, q.p[1], q.g], [x, y, z])); break; }
      case 'balloon': R.mesh('balloon', trs(q.p[0] + sin(t * .05 + q.a) * 12, q.p[1], q.p[2] + sin(t * .2 + q.a) * 3, q.a, 0, 0, 1.35), c[0], c[1], c[2]); break;
      case 'cabin': { const u = (q.o + t * .035) % 1, e = q.o < .5 ? 3 : -3, v = q.o < .5 ? u : 1 - u; R.mesh('cabin', trs(lerp(q.a[0], q.b[0], v) + sin(q.h) * e, lerp(q.a[1], q.b[1], v) - cos(q.h) * e, lerp(q.a[2], q.b[2], v), q.h, 0, sin(t + q.o * 9) * .05), c[0], c[1], c[2]); break; }
      case 'train': { const s = ((q.s + t * 34) % (L.L * .8)) + L.L * .1; if (abs(s - s0) < 700) { const p = L.at(s, -(HALF + 9)); R.mesh('train', trs(p.x, p.y, p.z + 12.7, p.h, -Math.atan(p.g))); } break; }
      case 'school': for (let i = 0; i < q.n; i++) { const a = q.a + i * 1.7, s = q.s + sin(t * .3 + q.a) * 20 + (i % 5) * 1.3 + sin(a) * 1.4, p = L.at(s, q.x + cos(a * 2.1) * 2 + sin(t * .8 + i) * .4); R.mesh('fish', trs(p.x, p.y, p.z + q.z + sin(a * 1.3) * 1.6, p.h + cos(t * .3 + q.a) * 1.4 * 0 + (cos(t * .3 + q.a) > 0 ? 0 : PI) + sin(t * 9 + i) * .15, 0, 0, 1.4), c[0], c[1], c[2]); } break;
      case 'whale': { const d = clamp((s0 - q.s + 230) / 330, 0, 1.4), x = lerp(-60, 60, d), p = L.at(q.s + d * 60, x); R.mesh('whale', trs(p.x, p.y, p.z + 19 + sin(d * PI) * 4, p.h - PI / 2 + .7, -.12 * cos(d * 3), sin(t * .8) * .08, 1.25)); break; }
      case 'flock': for (let i = 0; i < 7; i++) { const e = i % 2 ? 1 : -1, j = (i + 1) >> 1, p = L.at(q.s + sin(t * .2 + q.a) * 60 - j * 2.2, q.x + e * j * 2); R.mesh('bird', trs(p.x, p.y, p.z + q.z + sin(t + i) * .5, p.h, 0, sin(t * 7 + i) * .25, 1.2)); } break;
      case 'beam': { const a = q.a + t * .8; for (const o of [0, PI]) { const x = cos(a + o), y = sin(a + o); R.fx(6, q.p[0] + x * 60, q.p[1] + y * 60, q.p[2], 60, 5, 0, 1, .85, .5, .22, x, y, 0); } R.fx(0, q.p[0], q.p[1], q.p[2], 9, 9, 0, 1, .8, .45, 1); break; }
    }
  }
  along2(a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz), y = Math.atan2(dy, dx), p = Math.acos(dz / l); return trs(a[0], a[1], a[2], y, p, 0, .4, .4, l); }
  // light at s: the previous place fades out over the first stretch
  env(s, out) { const k = this.T.env, f = s / this.leg.L; let i = 0; while (i < k.length - 1 && f >= k[i + 1][0]) i++; const A = this.turn(ENV[k[i][1]]); if (i < k.length - 1 && k[i + 1][1] !== k[i][1]) mixEnv(A, this.turn(ENV[k[i + 1][1]]), smooth(k[i][0], k[i + 1][0], f), out); else mixEnv(A, A, 0, out); return out; }
  // the sun is placed relative to the start of the leg, so that every place gets its own best light
  turn(E) { if (!this.tc) this.tc = new Map(); let r = this.tc.get(E); if (!r) { const c = cos(this.leg.o.h), s = sin(this.leg.o.h); r = { ...E, L: [E.L[0] * c - E.L[1] * s, E.L[0] * s + E.L[1] * c, E.L[2]] }; this.tc.set(E, r); } return r; }
}
