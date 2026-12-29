// A pretend driver for balance tests, the title screen and the end of a run. skill 0..1.
import { abs, clamp, max, sign, sin, lerp } from '../core/math.js';
import { HALF } from './stages.js';
export class Bot {
  constructor(skill = .8, seed = 1, choose = null) { this.k = skill; this.tx = 0; this.n = seed; this.choose = choose; this.wob = 0; this.hold = 0; this.side = 0; this.legN = -1; }
  rnd() { this.n = (this.n * 16807) % 2147483647; return this.n / 2147483647; }
  input(g, dt) {
    const L = g.leg, k = this.k, look = lerp(.55, 1.1, k) * g.v, v = g.v; if (g.legN !== this.legN) { this.legN = g.legN; this.side = this.choose ? this.choose(g) : this.rnd() < .5 ? -1 : 1; }
    // pick the clearest lane
    this.hold -= dt; if (this.hold <= 0) {
      this.hold = lerp(.45, .10, k); const wide = L.fork && g.s > L.L - 200; const C = wide ? [this.side * HALF * .4, this.side * HALF * 1.0, this.side * HALF * 1.5] : [-6.6, -4.9, -2.7, 0, 2.7, 4.9, 6.6]; let best = 0, bs = -1e9; for (const c of C) { let s = -abs(c - g.x) * .5 - abs(c) * .1 - abs(c - this.tx) * .3; for (const q of g.cars) { if (q.g === null || q.g < -4) continue; const dv = max(1, v - q.v), T = (q.g - 4) / dv; let qx = q.want !== q.lane && k > .5 ? g.laneX(q.leg, q.s, q.want, q.side) : q.x; if (q.leg !== L) qx += (q.leg.side || 0) * HALF; const need = 1.0 + q.hw + lerp(.2, .45, k); if (T < lerp(1.7, 3.2, k) && abs(qx - c) < need) s -= 40 / max(.25, T); if (q.g < 20 && q.g > -6 && (qx - g.x) * (qx - c) < 0 && abs(q.g) < 9) s -= 60; } if (s > bs) { bs = s; best = c; } } this.tx = best; this.bs = bs; this.wob = (this.rnd() - .5) * lerp(2.2, .3, k);
    }
    const K = L.val(L.k, g.s + look * .5), kn = L.val(L.k, g.s), D = g.D; let e = (this.tx + this.wob - g.x); const want = clamp(e * lerp(.030, .042, k), -.24, .24); let need = (want - g.psi) * 5.5 - kn * v * (1 - D.assist); const cap = (g.drift ? 33 * .62 : 21) / max(v, 22); let st = need / cap; if (g.drift) st = (need / (33 / max(v, 22)) - g.drift * .5) / .62;
    const T1 = g.cars.reduce((a, q) => q.g > 0 && q.leg === L && abs(q.x - g.x) < 1.1 + q.hw ? Math.min(a, (q.g - 5) / max(1, v - q.v)) : a, 9); const hard = abs(K) * v * v * (1 - D.assist) / 21; const brake = hard > lerp(.95, 1.25, k) && v > 42 && !g.drift || ((T1 < .55 && v > 45 && k > .2)); const drift = k > .45 && abs(K) > .0040 && hard > .5 && sign(st) === -sign(K) && !g.drift;
    return { x: clamp(st, -1, 1), thr: brake && !drift ? 0 : 1, brk: brake && !drift ? .8 : 0, drift, gale: k > .4 && g.gale > .5 && abs(K) < .003 || (g.boost && abs(K) < .004), honk: k > .6 && T1 < 1.6 };
  }
}
