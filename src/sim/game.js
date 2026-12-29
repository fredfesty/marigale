// The drive itself: car, traffic, clock, forks and points. No drawing and no browser in here, so tests can run it alone.
import { sin, cos, abs, max, min, sign, floor, clamp, lerp, approach, makeRng, hypot, PI } from '../core/math.js';
import { Leg, STEP } from './road.js';
import { STAGES, START, HALF, DIFF, LEGS } from './stages.js';
export const VMAX = 80; export const VGALE = 97; export const KMH = 3.6;
export const CARS = { pip: { hw: .78, hl: 1.45, v: [31, 38], w: 10 }, saloon: { hw: .92, hl: 2.25, v: [36, 46], w: 12 }, camper: { hw: 1, hl: 2.4, v: [27, 34], w: 10 }, milk: { hw: 1.02, hl: 2.6, v: [24, 30], w: 7 }, bus: { hw: 1.22, hl: 5, v: [28, 34], w: 6 }, logs: { hw: 1.25, hl: 5.2, v: [25, 31], w: 5 }, tanker: { hw: 1.22, hl: 5, v: [27, 33], w: 5 }, hay: { hw: 1.2, hl: 3.4, v: [18, 23], w: 4 }, telegraph: { hw: .94, hl: 2.2, v: [58, 64], w: 0 } };
const POOL = Object.entries(CARS).flatMap(([k, c]) => Array(c.w).fill(k));
// what a day round asks for: a time, metres of drifting, close passes
export const goals = (L, diff, busy = 1) => { const i = ['easy', 'medium', 'hard'].indexOf(diff); return { time: Math.round((L - 300) / [62, 69, 73][i]) + 3, drift: Math.round(L * [.06, .12, .17][i] / 10) * 10, near: Math.round([5, 9, 13][i] * max(.6, min(1.15, busy * busy))) }; };
export class Game {
  // mode: 'run' five legs against the clock, 'round' one place with three stamps to win
  constructor({ diff = 'medium', mode = 'run', stage = START, seed = 1 } = {}) {
    this.D = DIFF[diff]; this.diff = diff; this.mode = mode; this.rng = makeRng(seed); this.t = 0; this.legN = 0; this.leg = new Leg(stage, { x: 0, y: 0, z: 0, h: 0 }, 0); this.prev = null; this.next = []; this.route = [stage]; this.splits = [];
    this.s = 60; this.x = 1.8; this.v = 0; this.psi = 0; this.st = 0; this.beta = 0; this.drift = 0; this.driftT = 0; this.driftM = 0; this.thr = 0; this.brk = 0; this.air = 0; this.dz = 0; this.vz = 0; this.pitch = 0; this.crash = 0; this.spin = 0; this.off = 0; this.gale = .35; this.boost = 0; this.count = 5.2; this.rt = 0; this.over = 0; this.done = false; this.out = false; this.inv = 0; this.shake = 0; this.honkT = 0; this.legT = 0;
    this.cars = []; this.ev = []; this.score = 0; this.combo = 0; this.comboT = 0; this.passes = 0; this.driftBest = 0; this.driftSum = 0; this.crashes = 0; this.top = 0; this.telegraphs = 0; this.hot = 0; this.odo = 0; this.spawnAt = 180; this.telT = 25; this.time = this.allow(this.leg) + 3; if (mode === 'run') this.fork();
    this.goals = mode === 'round' ? goals(this.leg.L, diff, this.leg.st.traffic) : null; for (let i = 0; i < 7; i++) this.spawn(140 + i * 90);
  }
  allow(leg) { const n = STAGES[leg.id].col; return Math.round(leg.L / 71 * this.D.time * (this.mode === 'round' ? 1.12 : 1 + (n === 0 ? .06 : 0) - n * .008)); }
  fork() { const S = this.leg.st; this.next = S.next ? S.next.map((id, i) => new Leg(id, this.leg.end, i ? 1 : -1)) : []; }
  emit(e, o) { this.ev.push({ e, ...o }); }
  add(n) { this.score += Math.round(n * this.D.k); }
  // ---------------------------------------------------------------- traffic
  spawn(ahead, type) {
    let leg = this.leg, s = this.s + ahead, b = 0; if (s > leg.L - 5) { if (this.mode !== 'run' || leg.st.end) return; b = this.rng() < .5 ? 0 : 1; s -= leg.L; leg = this.next[b]; if (!leg) return; }
    const k = type || this.rng.pick(POOL), c = CARS[k]; const lane = this.rng.int(3) - 1; const q = { k, leg, s, lane, want: lane, x: this.laneX(leg, s, lane, 1), v: this.rng.range(...c.v), hw: c.hw, hl: c.hl, tint: this.rng.int(10), id: floor(this.rng() * 1e6), hit: 0, spin: 0, near: false, passed: false, honk: 0, blink: 0, yaw: 0, brake: 0, side: this.rng.sign(), n: 0 }; q.v0 = q.v;
    for (const o of this.cars) if (o.leg === leg && abs(o.s - s) < 26) { if (o.lane === lane || abs(o.s - s) < 9) return; } this.cars.push(q); return q;
  }
  laneX(leg, s, lane, side) { const w = leg.val(leg.w, s), f = clamp(w / HALF - 1, 0, 1); return lerp(lane * HALF * .64, lane ? lane * HALF * 1.36 : side * HALF * .5, f); }
  // signed distance along the road from the player, or null when on another branch
  gap(q) { if (q.leg === this.leg) return q.s - this.s; if (this.next.includes(q.leg)) return q.s + this.leg.L - this.s; if (q.leg === this.prev) return q.s - q.leg.L - this.s; return null; }
  traffic(dt) {
    const D = this.D, dens = D.traffic * this.leg.st.traffic * (.85 + this.legN * .07) * (this.mode === 'round' ? 1.1 : 1); this.odo += this.v * dt; if (this.odo > this.spawnAt && !this.done) { this.spawnAt = this.odo + this.rng.range(46, 92) / dens; this.spawn(this.rng.range(560, 640)); if (this.rng() < .22 * dens) this.spawn(this.rng.range(560, 640)); }
    this.telT -= dt; if (this.telT < 0 && this.v > 50 && !this.done) { this.telT = this.rng.range(24, 40); this.spawn(260, 'telegraph'); }
    for (const q of this.cars) {
      const g = this.gap(q); q.g = g; if (g === null || g < -90 || g > 900) { q.dead = true; continue; } q.honk = max(0, q.honk - dt); q.blink = max(0, q.blink - dt);
      if (q.spin) { q.yaw += q.spin * dt; q.spin = approach(q.spin, 0, dt * 5); q.v = max(8, q.v - 14 * dt); if (!q.spin) q.yaw = 0; } else q.v = approach(q.v, q.v0, 6 * dt);
      // keep a distance from whoever is in front
      q.brake = 0; for (const o of this.cars) if (o !== q && o.leg === q.leg && o.s > q.s && o.s - q.s < 16 + q.hl + o.hl && abs(o.x - q.x) < 2.2) { q.v = min(q.v, max(6, o.v - 1)); q.brake = 1; }
      if (!q.hit && this.rng() < dt * .055 * (q.k === 'telegraph' ? 8 : D.traffic) && q.want === q.lane && g > 40) this.move(q, q.k === 'telegraph' && q.lane === 0 ? this.rng.sign() : q.lane === 0 ? this.rng.sign() : -q.lane, 1.0);
      if (q.want !== q.lane && q.blink < .35) q.lane = q.want;
      const tx = this.laneX(q.leg, q.s, q.lane, q.side), dx = tx - q.x, r = (q.k === 'telegraph' ? 5 : 3.2) * dt; q.x += clamp(dx * 2 * dt, -r, r); q.lean = clamp(dx * .12, -.08, .08); q.s += q.v * dt;
      if (q.s > q.leg.L && q.leg.fork && q.leg === this.leg && this.next.length) { const b = q.x < 0 ? 0 : 1; q.s -= q.leg.L; q.x += b ? -HALF : HALF; q.leg = this.next[b]; q.side = this.rng.sign(); } else if (q.leg === this.prev && q.s > q.leg.L) q.dead = true;
    }
    this.cars = this.cars.filter(q => !q.dead);
  }
  move(q, to, wait) { to = clamp(to, -1, 1); if (to === q.lane) return false; const X = this.laneX(q.leg, q.s, to, q.side); for (const o of this.cars) if (o !== q && o.leg === q.leg && abs(o.s - q.s) < 14 + q.hl + o.hl && abs(o.x - X) < 2.3) return false; if (q.g !== undefined && q.g < 14 && abs(this.x - X) < 2.6) return false; q.want = to; q.blink = wait; return true; }
  honk() { if (this.honkT > 0 || this.crash) return; this.honkT = .7; this.emit('honk'); let best = null; for (const q of this.cars) if (q.g > 0 && q.g < 95 && !q.honk && q.k !== 'telegraph' && abs(q.x - this.x) < 2.7 && (!best || q.g < best.g)) best = q; if (best) { best.honk = 5; const a = best.x < this.x ? -1 : 1; this.move(best, best.lane + a, .5) || this.move(best, best.lane - a, .5); } }
  // ---------------------------------------------------------------- the car
  step(dt, I) {
    this.ev.length = 0; this.t += dt; const L = this.leg, D = this.D; this.honkT = max(0, this.honkT - dt); this.shake = max(0, this.shake - dt * 2.4); this.inv = max(0, this.inv - dt); this.comboT -= dt; if (this.comboT < 0) this.combo = 0;
    if (this.count > 0) { const a = Math.ceil(this.count); this.count -= dt; const b = Math.ceil(this.count); if (b !== a && b < 4) this.emit(b > 0 && this.count > 0 ? 'beep' : 'go', { n: b }); this.thr = I.thr; for (const q of this.cars) q.g = this.gap(q); if (this.count <= 0 && I.thr && !this.early) { this.gale = min(1, this.gale + .15); } return this.ev; }
    this.rt += dt; const drive = !this.out && !this.done; let thr = drive ? I.thr : 0, brk = drive ? I.brk : 0, sx = drive ? I.x : 0; if (this.done) { const p = this.park; const left = p - this.s; brk = 0; this.v = max(0, Math.sqrt(max(0, 2 * left * 15))) < this.v ? max(0, Math.sqrt(max(0, 2 * left * 15))) : this.v; sx = clamp((this.x - 2.5) * -.12 - this.psi * 3, -1, 1); if (left < .4) this.v = 0; }
    this.thr = thr; this.brk = brk; if (I.honk && drive) this.honk();
    const k = L.val(L.k, this.s), g = L.val(L.g, this.s), W = L.val(L.w, this.s), v0 = this.v;
    // gale: a burst of tailwind, filled by drifting and close passes
    const want = I.gale && this.gale > (this.boost ? .001 : .12) && !this.crash && drive && this.v > 15; if (want && !this.boost) this.emit('gale'); this.boost = want ? 1 : 0; if (want) this.gale = max(0, this.gale - dt * .27);
    if (this.crash > 0) {
      this.crash -= dt; this.spin += this.spinV * dt; this.spinV *= 1 - 1.1 * dt; this.v = approach(this.v, 14, 34 * dt); this.psi = approach(this.psi, 0, dt * 1.4); this.x += (this.crashX - this.x) * min(1, dt * 2.2); this.s += this.v * dt; if (this.crash <= 0) { this.crash = 0; this.spin = 0; this.inv = 1.6; this.v = max(this.v, 24); this.psi = 0; this.beta = 0; this.st = 0; this.emit('back'); }
    } else {
      const rate = abs(sx) > abs(this.st) && sx * this.st >= 0 ? 5.2 : 8.5; this.st = approach(this.st, sx, dt * rate); const st = this.st, v = this.v;
      // drifting starts with a dab of brake or the drift button while turning
      if (!this.drift && !this.air && v > 30 && abs(st) > .25 && (brk > .3 || I.drift) && drive) { this.drift = sign(st); this.driftT = 0; this.driftM = 0; this.relT = 0; this.emit('drift'); }
      let aLat = 21, drag = 0; if (this.drift) {
        const d = this.drift; this.driftT += dt; this.driftM += v * dt; aLat = 33; const into = st * d; this.relT = into < -.35 || (abs(st) < .12 && abs(k) < .0022) ? this.relT + dt : max(0, this.relT - dt); drag = 2.2 + 2.5 * max(0, into); if (this.relT > .20 || v < 24 || this.air > .35) { const m = this.driftM; this.drift = 0; if (m > 40 && drive) { this.driftBest = max(this.driftBest, m); this.driftSum += m; this.add(m * 6); this.emit('drifted', { m }); this.v = min(this.v + min(5, m * .018), VMAX + 4); } }
        else { this.gale = min(1, this.gale + dt * .115); this.beta = lerp(this.beta, d * (.30 + .30 * max(0, into) + (into < 0 ? .12 * into : 0)), min(1, dt * 6)); const yaw = aLat / max(v, 22) * (d * .50 + st * .62); this.psi += (yaw + k * v * (1 - D.assist * .8)) * dt; }
      }
      if (!this.drift) { const grip = this.off ? .7 : 1, yaw = min(1.1, aLat / max(v, 12)) * min(1, v / 10) * st * grip; this.beta = lerp(this.beta, st * .07 * min(1, v / 40), min(1, dt * 7)); if (!this.air) { this.psi += (yaw + k * v * (1 - D.assist)) * dt; this.psi -= this.psi * min(1, dt * (2.6 * (1 - abs(st)) + .9 + (this.psi * st < 0 ? 1.8 : 0))); } }
      this.psi = clamp(this.psi, -.62, .62);
      const vm = this.boost ? VGALE : VMAX, gear = v < 18 ? 17 : v < 34 ? 13.5 : v < 52 ? 9.5 : 7; let a = this.boost ? 21 : thr * gear * (1 - (v / (vm + 2.5)) ** 4); if (!thr && !this.boost) a = -3.5 - v * .03; if (brk > 0 && !(this.drift && this.driftT < .45)) a = this.drift ? -9 * brk : -30 * brk; if (v > vm) a = min(a, -(v - vm) * 1.6 - 1); a -= drag + g * 26; a -= abs(st) * v * .012; if (this.off) a -= max(0, v - 34) * .62; this.v = max(0, v + a * dt); if (this.air) this.v = v;
      const c = 1 + k * this.x; this.s += this.v * cos(this.psi) / max(.4, c) * dt; this.x += this.v * sin(this.psi) * dt;
    }
    this.top = max(this.top, this.v);
    // hills: the wheels leave the road when it drops away faster than the car can fall
    { const zr = L.val(L.z, this.s), dz = (zr - (this.zr ?? zr)); this.zr = zr; const vr = dz / dt; if (this.air) { this.vz -= 26 * dt; this.dz += this.vz * dt - dz; this.air += dt; if (this.dz <= 0) { const h = -(this.vz - vr); this.dz = 0; if (this.air > .18) { this.shake = max(this.shake, min(.7, h * .06)); this.emit('land', { h }); } this.air = 0; } } else { if (this.vz - vr > 1.15 && this.v > 45) { this.air = dt; this.dz = .01; } else this.vz = lerp(this.vz, vr, min(1, dt * 9)); } }
    // verges and walls
    const ax = abs(this.x), side = sign(this.x), lim = L.wall(this.s, side) - .95, was = this.off; this.off = !this.air && ax > W + .5 ? 1 : 0; if (this.off && !was) this.emit('off'); if (ax > lim) { const vl = this.v * sin(this.psi) * side; this.x = side * lim; if (!this.crash) { if (vl > 15 && this.v > 48 && !this.inv && drive) this.wreck(side, null); else { if (vl > .5) { if (vl > 2.2) { this.emit('scrape', { side, k: vl }); this.v *= 1 - min(.16, vl * .013) * D.bump; this.shake = max(this.shake, min(.5, vl * .05)); this.combo = 0; } this.psi = -side * min(.10, abs(this.psi) * .35); if (this.drift === side) this.drift = 0; } } } }
    this.traffic(dt); if (!this.crash) this.touch(drive);
    this.clock(dt, drive); return this.ev;
  }
  wreck(side, q) { this.crash = 1.75; this.crashes++; this.spinV = side * -9.5; this.crashX = clamp(this.x - side * 2.5, -HALF + 2, HALF - 2); this.drift = 0; this.boost = 0; this.combo = 0; this.shake = 1; this.hot = 0; this.emit('crash', { side, q }); }
  touch(drive) {
    for (const q of this.cars) {
      if (q.g === null || q.g === undefined) continue; const g = this.gap(q); if (g === null) continue; let qx = q.x; if (q.leg !== this.leg) { if (q.leg === this.prev) qx = this.leg.side < 0 ? q.x + HALF : q.x - HALF; else qx += q.leg.side * HALF; } const dx = this.x - qx, wx = .86 + q.hw, wl = 2.0 + q.hl;
      if (abs(g) < wl && abs(dx) < wx && this.dz < 1.1 && !q.hit && !this.inv) {
        const dv = this.v - q.v; if (abs(dx) > wx - .42 && abs(g) < wl - .5) { const s = sign(dx) || 1; this.x += s * .35; this.psi = s * .05; this.v *= .97; this.emit('nudge', { q }); this.shake = max(this.shake, .35); q.hit = .8; q.x -= s * .2; this.combo = 0; }
        else if (g > 0) { q.hit = 1; if (dv > 41 && abs(dx) < wx * .62) { q.v = min(60, q.v + dv * .5); q.spin = (dx > 0 ? 1 : -1) * 7; this.wreck(-(sign(dx) || 1), q); } else { this.emit('bump', { q, k: dv }); this.v = max(8, q.v - 5 * this.D.bump); if (abs(dx) > .5) { this.psi = sign(dx) * .10; this.x += sign(dx) * .3; } q.v = min(q.v + 9, 62); this.shake = max(this.shake, .6); this.combo = 0; } }
      }
      if (q.hit) q.hit = max(0, q.hit - .012);
      if (!q.passed && g < -1 && drive) { q.passed = true; const sideGap = abs(dx) - wx; if (this.v > q.v + 6 && !this.crash) { if (sideGap < 1.05 && !q.hit) { this.passes++; this.combo++; this.comboT = 4.5; this.gale = min(1, this.gale + .11); this.add(500 * min(8, this.combo)); this.emit('near', { q, n: this.combo, side: sign(qx - this.x) }); } else this.add(100); if (q.k === 'telegraph') { this.telegraphs++; this.gale = min(1, this.gale + .25); this.add(5000); this.emit('tele'); } } }
      if (q.passed && g > 8) q.passed = false;
    }
  }
  clock(dt, drive) {
    const L = this.leg; if (drive) { this.time -= dt; this.legT += dt; const f = this.time; if (f < 10 && Math.ceil(f) !== Math.ceil(f + dt) && f > 0) this.emit('tick'); if (this.time <= 0) { this.time = 0; if (!this.out) { this.out = true; this.overT = 0; this.emit('timeup'); } } this.score += this.v * dt * .8 * this.D.k; }
    if (this.out) { this.overT += dt; if (this.v < 3 && this.overT > 2.5 || this.overT > 9) this.over = 1; }
    const fin = L.L - (L.st.end || this.mode === 'round' ? 300 : 0);
    if ((L.st.end || this.mode === 'round') && this.s >= fin && !this.done) { if (this.out) this.out = false; this.done = true; this.splits.push(this.legT); this.park = L.L - 60; this.endT = 0; this.bonus = { time: Math.round(this.time * 1000 * this.D.k), ship: this.mode === 'run' && this.shipBehind() ? Math.round(50000 * this.D.k) : 0, clean: this.crashes ? 0 : Math.round(25000 * this.D.k) }; this.score += this.bonus.time + this.bonus.ship + this.bonus.clean; this.shipGap = (LEGS - this.shipAt()) * 60 / this.D.ship; this.emit('finish'); }
    if (this.done) { this.endT += dt; if (this.endT > (this.mode === 'run' ? 9 : 5) && this.v < .5) this.over = 2; }
    if (this.mode === 'run' && !L.st.end && this.s >= L.L) this.join();
    if (this.prev && this.s > 260) { this.prev = null; }
  }
  join() {
    const b = this.x < 0 ? 0 : 1, L = this.next[b]; this.splits.push(this.legT); this.legT = 0; this.prev = this.leg; this.other = this.next[1 - b]; this.leg = L; this.s -= this.prev.L; this.x += b ? -HALF : HALF; this.zr = L.val(L.z, this.s); this.legN++; this.route.push(L.id); this.cars = this.cars.filter(q => q.leg !== this.other); this.fork(); const add = this.allow(L); this.time += add; if (this.out) { this.out = false; } this.add(10000); this.emit('checkpoint', { add, id: L.id, side: b });
  }
  // the airship flies at a fixed pace; both are measured in seconds of allowed time
  progress() { return this.legN + clamp(this.s / this.leg.L, 0, 1); }
  shipAt() { return this.rt * this.D.ship / 58.8; }
  shipBehind() { return this.shipAt() < LEGS; }
}
