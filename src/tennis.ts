// The rules and physics of the tennis game, with no drawing. Metres and seconds.
// x runs across the court, y is height, z runs away from you: net at 0, your baseline at -11.9, his at 11.9.
// You play left-handed. He is right-handed and faces you, so his one-handed backhand is on the right of the screen.
export type P3 = { x: number; y: number; z: number };
export type Flight = { from: P3; by: 0 | 1; bx: number; bz: number; vy: number; g: number; t1: number; h: number; vx: number; vz: number; t2: number; spin: number; end: '' | 'out' | 'net'; weak: boolean };
export type Mark = { x: number; z: number; by: 0 | 1; bh: boolean };
export type Phase = 'serve' | 'rally' | 'dead' | 'over';
export const HALF = 4.115, BASE = 11.89, REACH = 1.4, RUN = 3.7;
/** You can swing from OPEN to SHUT seconds before the ball arrives. After that it goes past you. */
export const OPEN = .5, SHUT = .13;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function ballAt(f: Flight, t: number): P3 {
  if (t < f.t1) { const k = t / f.t1; return { x: mix(f.from.x, f.bx, k), y: Math.max(0, f.from.y + f.vy * t - f.g * t * t / 2), z: mix(f.from.z, f.bz, k) }; }
  const g = 11, v = Math.sqrt(2 * g * f.h), T = 2 * v / g, n = t - f.t1, u = n % T;
  return { x: f.bx + f.vx * n, y: n > T * 2 ? 0 : (v * u - g * u * u / 2) * (n > T ? .4 : 1), z: f.bz + f.vz * n };
}

export class Match {
  phase: Phase = 'serve'; pts: [number, number] = [0, 0]; f: Flight | null = null; t = 0; wait = 1.4;
  you = { x: -1, z: -12.6, swing: 9, run: 0 }; him = { x: 1, z: 12.6, swing: 9, run: 0 };
  aim = 0; shake = 0; /* set by the page: where your ring is, and how fast it is moving */ shown = 0; saw = false; private lastAim = 0; private feint = false; private sold = true; rally = 0; marks: Mark[] = []; best = 0; hits = 0; reads = 0; toBh = 0; cracks = 0; good = true; swung = false; /** 0 rushed, 1 timed right at the end */ clean = 0; missed = 0; private sent = 0; private shook = 0;
  say = ''; event = ''; // event is read once by the page for sound and dust
  habit = 0; // where he expects your next ball, from where you keep hitting it
  goal = { you: 0, him: 0 }; won: 0 | 1 | null = null; private replied = false; private guess = 0;
  constructor(public level = 1, private rnd: () => number = Math.random) { this.ready(); }
  private ready() { const s = (this.pts[0] + this.pts[1]) % 2 ? 1 : -1; this.phase = 'serve'; this.wait = 1.6; this.f = null; this.rally = 0; this.him.x = -s * 1.1; this.him.z = 12.4; this.you.x = s * 2.4; this.you.z = -12.6; this.goal.you = this.you.x; this.goal.him = this.him.x; }
  /** 15, 30, 40, Ad, as it is called out loud */
  score(): [string, string] { const [a, b] = this.pts, n = ['0', '15', '30', '40']; if (this.won !== null) return this.won ? ['', 'Game'] : ['Game', '']; if (a >= 3 && b >= 3) return a === b ? ['40', '40'] : a > b ? ['Ad', '40'] : ['40', 'Ad']; return [n[Math.min(3, a)], n[Math.min(3, b)]]; }
  contact() { return this.f ? this.f.t1 + this.f.t2 : 0; }
  spot(): P3 | null { return this.f ? ballAt(this.f, this.contact()) : null; }
  private launch(by: 0 | 1, from: P3, bx: number, bz: number, t1: number, h: number, spin: number, end: Flight['end'], weak = false) {
    const g = mix(9.8, 13, spin), depth = by ? -1 : 1, t2 = Math.sqrt(2 * 11 * h) / 11 * (by ? 1.17 : 1.05);
    if (end === 'net') { bz = 0; }
    const vy = (g * t1 * t1 / 2 - from.y + (end === 'net' ? .45 : 0)) / t1;
    const carry = weak ? .5 : .62, vx = end === 'net' ? 0 : (bx - from.x) / t1 * (by ? carry : .42), vz = end === 'net' ? -depth * .8 : Math.abs(bz - from.z) / t1 * depth * (weak ? .32 : by ? carry * .62 : .36);
    this.f = { from, by, bx, bz, vy, g, t1, h, vx, vz, t2, spin, end, weak }; this.t = 0; this.replied = false; this.swung = false;
  }
  /** The side a good player would hit to: away from where he is leaning. If he is balanced, his backhand. */
  open(): -1 | 1 { return this.him.x > .35 ? -1 : 1; }
  private pace() { return 4.1 + this.level * .05 + (this.rally < 3 ? 1.9 : this.rally < 5 ? .95 : 0); }
  /** For drawing only: will he get to the ball that is in the air now? */
  hisBall() { return !!this.f && !this.f.end && this.f.by === 0 && Math.abs(this.spot()!.x - this.him.x) - Math.max(0, this.contact() - Math.max(this.t, .2)) * this.pace() < 1.25; }
  myBall() { return !!this.f && !this.f.end && this.f.by === 1 && Math.abs(this.spot()!.x - this.you.x) - Math.max(0, this.contact() - this.t) * RUN < REACH; }
  /** Which side the next serve comes from: 1 or -1. */
  court() { return (this.pts[0] + this.pts[1]) % 2 ? 1 : -1; }
  canReach() { return !!this.f && Math.abs(this.spot()!.x - this.you.x) < REACH; }
  /** True while you can swing. The page slows time down here, on every shot you can reach. */
  deciding() { return this.phase === 'rally' && !this.swung && this.myBall() && this.t >= this.contact() - OPEN && this.t < this.contact() - SHUT; }
  /** 1 when time slows, 0 when the chance is gone */
  left() { return clamp((this.contact() - SHUT - this.t) / (OPEN - SHUT), 0, 1); }
  /** Your swing. Nothing happens without it. The aim is fixed here; waiting longer gives a cleaner, faster ball. */
  swingNow() { if (!this.deciding()) return false; this.swung = true; this.missed = 0; this.clean = clamp(1.2 - this.left() * 1.25, 0, 1); this.sent = clamp(this.aim, -5, 5); this.shook = this.shake; return true; }
  private swing() { // the ball goes where the ring is, less exactly if the ring is still moving or you are stretched
    const f = this.f!, b = this.spot()!, aim = this.sent, late = this.clean, stretch = Math.abs(b.x - this.you.x) / REACH, x = aim + (this.rnd() - .5) * 2 * (.1 + (1 - late) * .42 + Math.min(1.1, this.shook * .11) + stretch * .3), bad = Math.abs(x) > HALF + .07;
    const spin = f.weak || Math.abs(x - this.him.x) > 3.9 ? .12 : Math.abs(aim) < 1.3 ? .4 : .92; this.good = Math.sign(aim) === this.open() && Math.abs(aim) > 1.2; this.lastAim = aim; this.hits++; if (this.good) this.reads++;
    this.rally++; this.best = Math.max(this.best, this.rally);
    this.launch(0, { x: b.x, y: Math.max(.6, b.y), z: b.z }, x, mix(9.2, 10.1, spin), mix(.74, 1.02, spin) * (b.z > -10 ? .8 : 1) * (1.09 - late * .15), mix(1.02, 1.42, spin), spin, bad ? 'out' : '');
    this.you.swing = 0; this.event = 'hit'; this.say = ''; this.goal.you = clamp(b.x * .15, -1, 1);
    const c = this.spot()!; this.guess = clamp(1 - Math.abs(c.x - this.him.x) / 4.2, 0, 1); this.habit = this.habit * .62 + clamp(aim / 3.4, -1, 1) * .38; this.goal.him = c.x;
    const bh = c.x > this.him.x + .15; if (!bad) { this.marks.push({ x, z: this.f!.bz, by: 0, bh }); if (bh) this.toBh++; }
  }
  private cheat() { this.shown = 0; this.saw = false; this.feint = this.rnd() < Math.min(.4, .1 * (this.level - 1)); this.goal.him = (this.rnd() < .5 + this.habit * .38 ? 1 : -1) * (1.5 + this.rnd() * .5); } // he leans toward the side he expects
  private point(w: 0 | 1, say: string) {
    this.phase = 'dead'; this.wait = 1.9; this.pts[w]++; this.say = say; this.event = w ? 'lost' : 'won';
    const [a, b] = this.pts; if (Math.max(a, b) >= 4 && Math.abs(a - b) >= 2) { this.won = a > b ? 0 : 1; this.wait = 1.6; }
  }
  private serve() {
    const s = (this.pts[0] + this.pts[1]) % 2 ? 1 : -1; this.him.swing = 0; this.phase = 'rally'; this.event = 'hit'; this.say = '';
    this.launch(1, { x: this.him.x, y: 2.6, z: 11.8 }, s * (1.2 + this.rnd() * 2), -5.6, mix(1.02, .86, Math.min(1, this.level / 6)), .95, .2, ''); this.goal.you = this.spot()!.x; this.cheat();
  }
  private reply() { // his shot, worked out from how good yours was
    const p = this.spot()!, f = this.f!, d = Math.abs(p.x - this.him.x), g = this.guess, bh = p.x > this.him.x - .2 || p.x > 1.2;
    if (d > 1.25) return; // cannot get there
    const r = this.rnd() - .5, q = .645 + this.level * .015 + r * .36 + g * .6 + (this.rally < 3 ? .1 : 0) + (f.spin === .4 ? .3 : 0) - (bh ? .05 + f.spin * .16 : -.03) - d * .12;
    if (bh && q < .5) this.cracks++;
    const from = { x: p.x, y: Math.max(.6, p.y), z: p.z }; this.him.swing = 0; this.replied = true; this.rally++; this.best = Math.max(this.best, this.rally); this.event = 'hit';
    if (this.rnd() < clamp((.44 - q) * 1.5, .045, .6)) { const net = this.rnd() < .5; this.launch(1, from, (this.rnd() < .5 ? -1 : 1) * 4.9, -10, .95, 1, .3, net ? 'net' : 'out'); return; }
    if (q < .5) { this.launch(1, from, clamp(this.rnd() * 3 - 1.5, -2, 2), -5.4, 1.22, 1.05, .3, '', true); this.say = ''; }
    else { const corner = this.rnd() < clamp((q - .55) * (1.6 + this.level * .12), 0, .85), away = this.you.x > 0 ? -1 : 1, x = f.spin === .4 && q >= .5 ? away * 3.95 : corner ? away * 3.75 : (this.rnd() * 2 - 1) * 2.9; this.launch(1, from, x, corner ? -9.2 : -8.6, mix(1.0, .74, clamp((q - .5) * 1.5 + this.level * .04, 0, 1)) * (f.spin === .4 ? .84 : 1), .95, .4, ''); this.say = ''; }
    this.goal.you = this.spot()!.x; this.cheat();
  }
  step(dt: number) {
    this.you.swing += dt; this.him.swing += dt;
    const go = (p: { x: number; run: number }, to: number, v: number) => { const d = clamp(to - p.x, -v * dt, v * dt); p.x += d; p.run += Math.abs(d); };
    if (this.phase === 'serve') { this.wait -= dt; if (this.wait <= 0) this.serve(); return; }
    if (this.phase === 'dead') { this.wait -= dt; this.t += dt; if (this.wait <= 0) { if (this.won !== null) { this.phase = 'over'; this.event = 'over'; } else this.ready(); } return; }
    if (this.phase === 'over' || !this.f) return;
    const f = this.f, was = this.t; this.t += dt; const mine = f.by === 1;
    // chasing is fast, walking back to the middle is slow: that is what opens the court
    if (f.end) { /* everyone watches it miss */ }
    else if (mine) {
      // park the ring on one side early and he covers it. In later rounds he may also shuffle across late.
      if (this.t < this.contact() - OPEN) { const e = Math.sign(this.aim); this.shown = Math.abs(this.aim) > 1.5 ? e * Math.max(0, this.shown * e) + e * dt : 0; if (Math.abs(this.shown) > .22) { if (!this.saw) { this.saw = true; this.sold = this.rnd() < .85 - this.level * .08; } if (this.sold) this.goal.him = e * 2; } }
      else if (this.feint) { this.feint = false; this.goal.him *= -1; }
      go(this.you, this.goal.you, RUN); go(this.him, this.goal.him, 3.1); this.you.z += clamp((this.spot()!.z - .5) - this.you.z, -4.5 * dt, 4.5 * dt); this.him.z += clamp(12.4 - this.him.z, -2 * dt, 2 * dt); }
    else { go(this.you, this.goal.you, 2.3); this.you.z += clamp(-12.6 - this.you.z, -4 * dt, 4 * dt); if (this.t > .2) go(this.him, this.goal.him, this.pace()); this.him.z += clamp((this.spot()!.z + .4) - this.him.z, -3.5 * dt, 3.5 * dt); }
    if (was < f.t1 && this.t >= f.t1) {
      if (f.end === 'net') return this.point(mine ? 0 : 1, mine ? 'He nets it.' : 'Into the net.');
      if (f.end === 'out') { this.event = 'bounce'; return this.point(mine ? 0 : 1, mine ? 'Out. Your point.' : 'Just wide.'); }
      this.event = 'bounce'; return;
    }
    if (!mine && !this.replied && this.t >= f.t1 + f.t2) { this.reply(); if (!this.replied) this.replied = true; else return; }
    if (!mine && this.t > f.t1 + f.t2 + .25) return this.point(0, 'Winner.');
    if (mine && was < this.contact() && this.t >= this.contact() && this.swung) return this.swing();
    if (mine && this.t > this.contact() + .35) { if (this.myBall()) this.missed++; return this.point(1, this.myBall() ? 'You let it go.' : this.hits && this.rally > 1 ? Math.abs(this.lastAim) < 1.3 ? 'Too central. He punished it.' : this.good ? 'Too good.' : 'Wrong side. He punished it.' : 'Too good.'); }
  }
}
