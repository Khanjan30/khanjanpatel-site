// The rules and physics of the tennis game, with no drawing. Metres and seconds.
// x runs across the court, y is height, z runs away from you: net at 0, your baseline at -11.9, his at 11.9.
// You play left-handed. He is right-handed and faces you, so his one-handed backhand is on the right of the screen.
export type P3 = { x: number; y: number; z: number };
export type Flight = { from: P3; by: 0 | 1; bx: number; bz: number; vy: number; g: number; t1: number; h: number; vx: number; vz: number; t2: number; spin: number; end: '' | 'out' | 'net'; weak: boolean };
export type Mark = { x: number; z: number; by: 0 | 1; bh: boolean };
export type Phase = 'serve' | 'rally' | 'dead' | 'over';
export const HALF = 4.115, BASE = 11.89, GOOD = .14, SWING = .3, REACH = 1.4;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function ballAt(f: Flight, t: number): P3 {
  if (t < f.t1) { const k = t / f.t1; return { x: mix(f.from.x, f.bx, k), y: Math.max(0, f.from.y + f.vy * t - f.g * t * t / 2), z: mix(f.from.z, f.bz, k) }; }
  const g = 11, v = Math.sqrt(2 * g * f.h), T = 2 * v / g, n = t - f.t1, u = n % T;
  return { x: f.bx + f.vx * n, y: n > T * 2 ? 0 : (v * u - g * u * u / 2) * (n > T ? .4 : 1), z: f.bz + f.vz * n };
}

export class Match {
  phase: Phase = 'serve'; pts: [number, number] = [0, 0]; f: Flight | null = null; t = 0; wait = 1.4;
  you = { x: -1, z: -12.6, swing: 9, run: 0 }; him = { x: 1, z: 12.6, swing: 9, run: 0 };
  aim = 2.6; holding = false; charge = 0; rally = 0; marks: Mark[] = []; best = 0; perfect = 0; hits = 0; toBh = 0; cracks = 0;
  say = ''; event = ''; // event is read once by the page for sound and dust
  habit = 0; // where he expects your next ball, from where you keep hitting it
  goal = { you: 0, him: 0 }; won: 0 | 1 | null = null; private replied = false; private guess = 0;
  constructor(public level = 1, private rnd: () => number = Math.random) { this.ready(); }
  private ready() { const s = (this.pts[0] + this.pts[1]) % 2 ? 1 : -1; this.phase = 'serve'; this.wait = 1.3; this.f = null; this.rally = 0; this.holding = false; this.charge = 0; this.him.x = -s * 1.1; this.him.z = 12.4; this.you.x = s * 2.4; this.you.z = -12.6; this.goal.you = this.you.x; this.goal.him = this.him.x; }
  /** 15, 30, 40, Ad, as it is called out loud */
  score(): [string, string] { const [a, b] = this.pts, n = ['0', '15', '30', '40']; if (this.won !== null) return this.won ? ['', 'Game'] : ['Game', '']; if (a >= 3 && b >= 3) return a === b ? ['40', '40'] : a > b ? ['Ad', '40'] : ['40', 'Ad']; return [n[Math.min(3, a)], n[Math.min(3, b)]]; }
  contact() { return this.f ? this.f.t1 + this.f.t2 : 0; }
  spot(): P3 | null { return this.f ? ballAt(this.f, this.contact()) : null; }
  private launch(by: 0 | 1, from: P3, bx: number, bz: number, t1: number, h: number, spin: number, end: Flight['end'], weak = false) {
    const g = mix(9.8, 13, spin), depth = by ? -1 : 1, t2 = Math.sqrt(2 * 11 * h) / 11 * 1.05;
    if (end === 'net') { bz = 0; }
    const vy = (g * t1 * t1 / 2 - from.y + (end === 'net' ? .45 : 0)) / t1;
    const carry = weak ? .5 : .62, vx = end === 'net' ? 0 : (bx - from.x) / t1 * carry, vz = end === 'net' ? -depth * .8 : Math.abs(bz - from.z) / t1 * depth * (weak ? .32 : carry * .8);
    this.f = { from, by, bx, bz, vy, g, t1, h, vx, vz, t2, spin, end, weak }; this.t = 0; this.replied = false;
  }
  press() { if (this.phase === 'rally' || this.phase === 'serve') { this.holding = true; this.charge = 0; } }
  release() {
    if (!this.holding) return; this.holding = false; const f = this.f;
    if (this.phase !== 'rally' || !f || f.by === 0 || f.end) return;
    const e = this.t - this.contact(); // below zero is early
    if (e < -SWING) { this.say = 'Too soon. Wait for the ring to close.'; this.event = 'say'; return; }
    const p = this.spot()!, far = Math.abs(p.x - this.you.x); if (far > REACH) return; // he put it out of reach
    const off = Math.abs(e), spin = this.charge, b = ballAt(f, Math.max(this.t, f.t1 + .08)), from = { x: b.x, y: Math.max(.45, b.y), z: b.z };
    const pull = Math.max(0, off - .06) * 6 * (e < 0 ? 1 : -1), bx = this.aim + pull;
    const flatRisk = (1 - spin) * clamp((off - .12) * 4, 0, 1), end = flatRisk > .5 ? 'net' : Math.abs(bx) > HALF + .06 ? 'out' : '';
    this.hits++; this.rally++; this.best = Math.max(this.best, this.rally); if (off <= .07) this.perfect++;
    const soft = off > GOOD ? 1.2 : off <= .07 ? .94 : 1, near = from.z > -10 ? .8 : 1;
    this.launch(0, from, bx, off > GOOD ? 7.4 : mix(9.3, 10.2, spin), mix(.74, 1.02, spin) * soft * near, mix(.85, 1.75, spin), spin, end);
    this.you.swing = 0; this.event = 'hit'; this.say = off <= .07 ? 'Perfect' : off <= GOOD ? '' : e < 0 ? 'A little early' : 'A little late'; this.goal.you = clamp(from.x * .15, -1, 1);
    const c = this.spot()!; this.guess = clamp(1 - Math.abs(bx / 3.4 - this.habit) * .9, 0, 1) * Math.abs(this.habit); this.habit = this.habit * .62 + clamp(bx / 3.4, -1, 1) * .38; this.goal.him = c.x; const bh = c.x > this.him.x + .15; if (!end) { this.marks.push({ x: bx, z: this.f!.bz, by: 0, bh }); if (bh) this.toBh++; }
  }
  private point(w: 0 | 1, say: string) {
    this.phase = 'dead'; this.wait = 1.9; this.pts[w]++; this.say = say; this.event = w ? 'lost' : 'won'; this.holding = false;
    const [a, b] = this.pts; if (Math.max(a, b) >= 4 && Math.abs(a - b) >= 2) { this.won = a > b ? 0 : 1; this.wait = 1.6; }
  }
  private serve() {
    const s = (this.pts[0] + this.pts[1]) % 2 ? 1 : -1; this.him.swing = 0; this.phase = 'rally'; this.event = 'hit'; this.say = '';
    this.launch(1, { x: this.him.x, y: 2.6, z: 11.8 }, s * (1.2 + this.rnd() * 2), -5.6, mix(1.02, .86, Math.min(1, this.level / 6)), 1.15, .2, ''); this.goal.you = this.spot()!.x; this.goal.him = 0;
  }
  private reply() { // his shot, worked out from how good yours was
    const p = this.spot()!, f = this.f!, d = Math.abs(p.x - this.him.x), g = this.guess, bh = p.x > this.him.x - .2 || p.x > 1.2;
    if (d > 1.25) return; // cannot get there
    const r = this.rnd() - .5, q = .84 + this.level * .03 + r * .36 + g * .16 + (Math.abs(p.x) < 2 && f.spin < .7 ? .12 : 0) + Math.min(.12, this.rally * .006) - (bh ? .08 + f.spin * .33 : -.04) - clamp(Math.abs(p.x) - 2.2, 0, 3) * .1 - (f.t1 < .8 ? .1 : 0) - d * .1;
    if (bh && q < .5) this.cracks++;
    const from = { x: p.x, y: Math.max(.6, p.y), z: p.z }; this.him.swing = 0; this.replied = true; this.rally++; this.best = Math.max(this.best, this.rally); this.event = 'hit';
    if (this.rnd() < clamp((.44 - q) * 1.5, .045, .6)) { const net = this.rnd() < .5; this.launch(1, from, (this.rnd() < .5 ? -1 : 1) * 4.9, -10, .95, 1, .3, net ? 'net' : 'out'); return; }
    if (q < .5) { this.launch(1, from, clamp(this.rnd() * 3 - 1.5, -2, 2), -5.4, 1.22, 1.25, .3, '', true); this.say = bh ? 'Weak backhand. Finish it.' : 'Short ball. Finish it.'; }
    else { const corner = this.rnd() < clamp((q - .55) * (1.35 + this.level * .12), 0, .8), away = this.you.x > 0 ? -1 : 1, x = corner ? away * 3.75 : (this.rnd() * 2 - 1) * 2.9; this.launch(1, from, x, corner ? -9.2 : -8.6, mix(1.0, .74, clamp((q - .5) * 1.5 + this.level * .04, 0, 1)), 1.15, .4, ''); this.say = ''; }
    this.goal.you = this.spot()!.x; this.goal.him = this.habit * 1.7;
  }
  step(dt: number) {
    this.you.swing += dt; this.him.swing += dt; if (this.holding) this.charge = Math.min(1, this.charge + dt / .75);
    const go = (p: { x: number; run: number }, to: number, v: number) => { const d = clamp(to - p.x, -v * dt, v * dt); p.x += d; p.run += Math.abs(d); };
    if (this.phase === 'serve') { this.wait -= dt; if (this.wait <= 0) this.serve(); return; }
    if (this.phase === 'dead') { this.wait -= dt; this.t += dt; if (this.wait <= 0) { if (this.won !== null) { this.phase = 'over'; this.event = 'over'; } else this.ready(); } return; }
    if (this.phase === 'over' || !this.f) return;
    const f = this.f, was = this.t; this.t += dt; const mine = f.by === 1;
    // chasing is fast, walking back to the middle is slow: that is what opens the court
    if (f.end) { /* everyone watches it miss */ }
    else if (mine) { go(this.you, this.goal.you, 2.95); go(this.him, this.goal.him, 1.75); this.you.z += clamp((this.spot()!.z - .5) - this.you.z, -4.5 * dt, 4.5 * dt); this.him.z += clamp(12.4 - this.him.z, -2 * dt, 2 * dt); }
    else { go(this.you, this.goal.you, 2.3); this.you.z += clamp(-12.6 - this.you.z, -4 * dt, 4 * dt); if (this.t > .2) go(this.him, this.goal.him, 3.75 + this.level * .17); this.him.z += clamp((this.spot()!.z + .4) - this.him.z, -3.5 * dt, 3.5 * dt); }
    if (was < f.t1 && this.t >= f.t1) {
      if (f.end === 'net') return this.point(mine ? 0 : 1, mine ? 'He nets it.' : 'Into the net. Flat shots need better timing.');
      if (f.end === 'out') { this.event = 'bounce'; return this.point(mine ? 0 : 1, mine ? 'Out. Your point.' : f.bx > 0 ? 'Wide. You swung early.' : 'Wide. You swung late.'); }
      this.event = 'bounce'; return;
    }
    if (!mine && !this.replied && this.t >= f.t1 + f.t2) { this.reply(); if (!this.replied) this.replied = true; else return; }
    if (!mine && this.t > f.t1 + f.t2 + .25) return this.point(0, this.rally <= 2 ? 'Clean winner.' : 'Winner. He couldn’t get there.');
    if (mine && this.t > this.contact() + SWING) { const far = Math.abs(this.spot()!.x - this.you.x) > REACH; return this.point(1, far ? 'Too wide to reach.' : this.holding ? 'Let go to swing.' : 'You didn’t swing.'); }
  }
}
