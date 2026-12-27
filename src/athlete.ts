// Moves one tennis player. Strokes are recordings of real players (swings.ts). Between strokes the feet are planned:
// each foot stays planted on the clay until the body has moved far enough to need a step.
// Sources for the timings: split step lands about 0.13 s after the opponent hits and sideways movement starts at about 0.18 s (Navia et al., 2022).
import * as T from 'three';
import { BONES, CLIPS, DATA } from './swings';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = T.MathUtils.clamp, S = T.MathUtils.smoothstep, NB = BONES.length, W = NB * 4 + 15, SWEET = .5;
const raw = (() => { const s = atob(DATA), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const v = new Int16Array(b.buffer), f = new Float32Array(v.length); for (let i = 0; i < v.length; i++) f[i] = v[i] / 32767; return f; })();
type Clip = { at: number; n: number; c: number; two: boolean; serve: boolean };
export type Stroke = 'serve' | 'fore' | 'two' | 'one' | 'ready';
const clips = {} as Record<Stroke, Clip[]>; { let at = 0; for (const [name, n, c] of CLIPS) { (clips[name as Stroke] ??= []).push({ at, n, c, two: name === 'two', serve: name === 'serve' }); at += n * W; } }
const swapped = BONES.map(b => BONES.indexOf(b.startsWith('Left') ? b.replace('Left', 'Right') : b.startsWith('Right') ? b.replace('Right', 'Left') : b));

class Pose {
  q = Array.from({ length: NB }, () => new T.Quaternion()); hip = V(); dir = V(); nrm = V(); foot = [V(), V()]; // foot 0 is the left one
  /** Reads a clip at t seconds from contact. mirror turns a right-hander into a left-hander; face is 1 toward the viewer, -1 away. */
  read(c: Clip, t: number, mirror: boolean, face: number) {
    const u = clamp(c.c + t * 50, 0, c.n - 1), i = Math.min(c.n - 1, Math.floor(u)), j = Math.min(c.n - 1, i + 1), k = u - i, a = c.at + i * W, b = c.at + j * W, m = mirror ? -1 : 1;
    for (let n = 0; n < NB; n++) { const s = (mirror ? swapped[n] : n) * 4, q = this.q[n]; q.set(raw[a + s], raw[a + s + 1], raw[a + s + 2], raw[a + s + 3]).slerp(tq.set(raw[b + s], raw[b + s + 1], raw[b + s + 2], raw[b + s + 3]), k); if (mirror) q.set(q.x, -q.y, -q.z, q.w); q.normalize(); if (face < 0) q.premultiply(ABOUT); }
    const vec = (o: V3, p: number, g: number) => o.set((raw[a + p] + (raw[b + p] - raw[a + p]) * k) * g * m * face, (raw[a + p + 1] + (raw[b + p + 1] - raw[a + p + 1]) * k) * g, (raw[a + p + 2] + (raw[b + p + 2] - raw[a + p + 2]) * k) * g * face), o = NB * 4;
    vec(this.hip, o, 2); vec(this.dir, o + 3, 1).normalize(); vec(this.nrm, o + 6, 1).normalize(); vec(this.foot[mirror ? 1 : 0], o + 9, 2); vec(this.foot[mirror ? 0 : 1], o + 12, 2); return this;
  }
  copy(p: Pose) { p.q.forEach((q, i) => this.q[i].copy(q)); this.hip.copy(p.hip); this.dir.copy(p.dir); this.nrm.copy(p.nrm); return this; }
  mix(p: Pose, k: number) { for (let n = 0; n < NB; n++) this.q[n].slerp(p.q[n], k); this.hip.lerp(p.hip, k); arc(this.dir, p.dir, k); this.nrm.lerp(p.nrm, k); return this; }
}
type V3 = T.Vector3; const tq = new T.Quaternion(), ABOUT = new T.Quaternion(0, 1, 0, 0), UP = V(0, 1, 0);
const arc = (a: V3, b: V3, k: number) => a.applyQuaternion(tq.setFromUnitVectors(a, b).slerp(new T.Quaternion(), 1 - k)).normalize();
const at = (n: string) => BONES.indexOf(n);

const a1 = V(), a2 = V(), a3 = V(), b1 = new T.Quaternion(), b2 = new T.Quaternion();
function aim(bone: T.Object3D, child: T.Object3D, target: V3) { bone.getWorldPosition(a1); child.getWorldPosition(a2).sub(a1).normalize(); a3.copy(target).sub(a1).normalize(); b1.setFromUnitVectors(a2, a3).multiply(bone.getWorldQuaternion(b2)); bone.parent!.getWorldQuaternion(b2).invert(); bone.quaternion.copy(b2.multiply(b1)); bone.updateWorldMatrix(false, true); }
function limb(up: T.Object3D, low: T.Object3D, end: T.Object3D, target: V3, pole: V3, k = 1) { // two-bone reach
  const s = up.getWorldPosition(V()), e = low.getWorldPosition(V()), w = end.getWorldPosition(V()), a = s.distanceTo(e), c = e.distanceTo(w), d = w.clone().lerp(target, k).sub(s), L = clamp(d.length(), Math.abs(a - c) + .02, (a + c) * .998); d.normalize();
  const cos = clamp((a * a + L * L - c * c) / (2 * a * L), -1, 1), out = pole.clone().addScaledVector(d, -pole.dot(d)); if (out.lengthSq() < 1e-6) out.set(0, 0, 1); out.normalize();
  aim(up, low, s.clone().addScaledVector(d, a * cos).addScaledVector(out, a * Math.sqrt(1 - cos * cos))); aim(low, end, s.clone().addScaledVector(d, L));
}

type Foot = { p: V3; from: V3; to: V3; t: number; dur: number; /** 0 planted where it was, 1 stepping into the stroke, 2 following the recording */ own: 0 | 1 | 2 };
export type Plan = { kind: Stroke; ball: V3; key: object } | null;
export type Frame = { dt: number; /** seconds from meeting the ball, below zero is before */ t: number; plan: Plan; /** where to stand when not hitting */ home: V3; /** seconds since the opponent hit */ split: number; look: V3 };

export class Athlete {
  p = V(); v = V(); yaw = 0; w = 0; private lean = V(); private feet: Foot[] = [0, 1].map(() => ({ p: V(), from: V(), to: V(), t: 1, dur: .2, own: 0 as Foot['own'] })); private key: object | null = null; private anchor = V(); private p0 = V(); private v0 = V(); private ts = 0; private te = -.42; private react = .17; private clip!: Clip; private inClip = false; private stride = 0; private started = false; private pick = 0; private was = new Pose(); private now = new Pose(); private fade = 0; private gait = 0; private posed = false; private breath = 0; private last = V();
  private leg: number; private hipUp: number; private ankle: number; private rest = new Map<string, T.Quaternion>(); private reach = new Map<Clip, V3>(); private A = new Pose(); private R = new Pose(); private parent: T.Object3D;
  constructor(private b: Record<string, T.Object3D>, private root: T.Object3D, private racket: T.Object3D, private face: number, private lefty: boolean) {
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateWorldMatrix(true, true); this.parent = b.Hips.parent!; const y = (n: string) => b[n].getWorldPosition(V()), dirTo: Record<string, V3> = { LeftArm: V(1), LeftForeArm: V(1), RightArm: V(-1), RightForeArm: V(-1), LeftUpLeg: V(0, -1), LeftLeg: V(0, -1), RightUpLeg: V(0, -1), RightLeg: V(0, -1) }, next: Record<string, string> = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
    this.leg = y('LeftUpLeg').distanceTo(y('LeftLeg')) + y('LeftLeg').distanceTo(y('LeftFoot')); this.hipUp = y('Hips').y - y('LeftUpLeg').y; this.ankle = y('LeftFoot').y;
    for (const n in b) if ((b[n] as T.Bone).isBone) { const q = b[n].getWorldQuaternion(new T.Quaternion()); if (dirTo[n]) q.premultiply(tq.setFromUnitVectors(y(next[n]).sub(y(n)).normalize(), dirTo[n])); this.rest.set(n, q); }
    // close both hands around a handle
    for (const s of ['Left', 'Right']) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const j of [1, 2, 3]) b[`${s}Hand${f}${j}`]?.rotateX(j === 1 ? 1.0 : 1.25);
    for (const k of ['serve', 'fore', 'two', 'one'] as Stroke[]) for (const c of clips[k]) { this.A.read(c, 0, lefty, face); this.apply(this.A, V(this.A.hip.x * this.leg, 0, this.A.hip.z * this.leg), this.A.foot.map(f => f.clone().multiplyScalar(this.leg)), 1, 0, null, c.two ? 1 : 0, 0); this.reach.set(c, this.hand().getWorldPosition(V()).addScaledVector(this.A.dir, SWEET)); }
  }
  private hand() { return this.b[this.lefty ? 'LeftHand' : 'RightHand']; }
  private put(n: string, q: T.Quaternion) { const o = this.b[n]; o.parent!.getWorldQuaternion(b2).invert(); o.quaternion.copy(b2.multiply(b1.copy(q).multiply(this.rest.get(n)!))); o.updateWorldMatrix(false, false); }

  /** Puts the whole body into a pose. feet are ankle positions measured from the clay. */
  private apply(P: Pose, hip: V3, feet: V3[], legsFromClip: number, turn: number, meet: { at: V3; k: number } | null, twoHands: number, support: number, look?: V3) {
    const B = this.b, q = P.q, H = B.Hips; this.root.updateWorldMatrix(true, false); H.position.copy(this.parent.worldToLocal(V(hip.x, this.ankle + this.hipUp + P.hip.y * this.leg + hip.y, hip.z)));
    const hips = q[0], chest = q[1], s = new T.Quaternion(); this.put('Hips', hips); this.put('Spine', s.copy(hips).slerp(chest, .35)); this.put('Spine1', s.copy(hips).slerp(chest, .7)); this.put('Spine2', chest); this.put('Neck', s.copy(chest).slerp(q[3], .45));
    const head = q[3].clone(); if (look) { const d = look.clone().sub(V(hip.x, 1.6, hip.z)).normalize(), f = V(0, 0, 1).applyQuaternion(chest); if (f.dot(d) > -.1) { const g = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(d, V(), UP)); head.slerp(g, .6 * clamp(f.dot(d) + .35, 0, 1)); } } this.put('Head', head);
    for (const n of ['Left', 'Right']) { this.put(n + 'Shoulder', q[at(n + 'Collar')]); this.put(n + 'Arm', q[at(n + 'Shoulder')]); this.put(n + 'ForeArm', q[at(n + 'Elbow')]); this.put(n + 'UpLeg', q[at(n + 'Hip')]); this.put(n + 'Leg', q[at(n + 'Knee')]); this.put(n + 'Foot', q[at(n + 'Ankle')]); }
    H.updateWorldMatrix(false, true);
    // legs reach for their planted feet; the knees keep pointing where the recording (or the hips) point them
    ['Left', 'Right'].forEach((n, i) => { const up = B[n + 'UpLeg'], low = B[n + 'Leg'], end = B[n + 'Foot'], h = up.getWorldPosition(V()), k = low.getWorldPosition(V()), e = end.getWorldPosition(V()), mid = h.clone().add(e).multiplyScalar(.5), bend = k.sub(mid), fwd = V(0, 0, 1).applyQuaternion(hips); fwd.y = 0; fwd.normalize(); const pole = fwd.multiplyScalar(.12 + (1 - legsFromClip) * .4).add(bend), foot = end.getWorldQuaternion(new T.Quaternion()), t = V(feet[i].x, Math.max(this.ankle * .92, this.ankle + feet[i].y), feet[i].z); limb(up, low, end, t, pole);
      if (legsFromClip < 1) { const flat = new T.Quaternion().setFromAxisAngle(UP, turn + (this.face < 0 ? Math.PI : 0) + (i ? -.2 : .2)).multiply(tq.setFromAxisAngle(V(1), clamp(feet[i].y * 3, 0, .6))).multiply(this.rest.get(n + 'Foot')!); foot.slerp(flat, 1 - legsFromClip); } end.parent!.getWorldQuaternion(b2).invert(); end.quaternion.copy(b2.multiply(foot)); end.updateWorldMatrix(false, true); });
    const M = this.lefty ? 'Left' : 'Right', O = this.lefty ? 'Right' : 'Left', hand = B[M + 'Hand'], elbowPole = (n: string) => B[n + 'ForeArm'].getWorldPosition(V()).sub(B[n + 'Arm'].getWorldPosition(V()).add(B[n + 'Hand'].getWorldPosition(V())).multiplyScalar(.5)).add(V(0, -.02, 0));
    if (meet && meet.k > .001) limb(B[M + 'Arm'], B[M + 'ForeArm'], hand, meet.at.clone().addScaledVector(P.dir, -SWEET), elbowPole(M), meet.k);
    const palm = hand.getWorldPosition(V()), off = Math.max(twoHands, support); if (off > .001) limb(B[O + 'Arm'], B[O + 'ForeArm'], B[O + 'Hand'], palm.clone().addScaledVector(P.dir, twoHands >= support ? .1 : .24), elbowPole(O), off);
    // the wrist follows the racket, which is never quite in line with the forearm
    const grip = (n: string, k: number) => { const h = B[n + 'Hand'], m = B[n + 'HandMiddle1']; if (!m || k <= 0) return; const w = h.getWorldPosition(V()), f = w.clone().sub(B[n + 'ForeArm'].getWorldPosition(V())).normalize(); aim(h, m, w.addScaledVector(f, .8).addScaledVector(P.dir, .55 * k)); }; grip(M, 1); grip(O, twoHands);
    const n = P.nrm.clone().addScaledVector(P.dir, -P.nrm.dot(P.dir)).normalize(), mid = B[M + 'HandMiddle1'] ?? hand; this.racket.position.copy(mid.getWorldPosition(V()).lerp(palm, .25)).addScaledVector(P.dir, -.02); this.racket.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(P.dir.clone().cross(n), P.dir, n));
  }

  /** Where the hips are in the recording at time t, once the stroke is anchored so the strings meet the ball. */
  private along(t: number, o = V()) { this.R.read(this.clip, t, this.lefty, this.face); return o.set(this.anchor.x + this.R.hip.x * this.leg, 0, this.anchor.z + this.R.hip.z * this.leg); }

  update(f: Frame) {
    const { dt, t, plan, home } = f; if (!this.started) { this.started = true; this.p.copy(home); this.feet.forEach((k, i) => k.p.set(home.x + (i ? -1 : 1) * this.face * .27, 0, home.z)); }
    if (plan && plan.key !== this.key) { // a new ball: choose a recording and work out the run that ends in it
      this.key = plan.key; const c = clips[plan.kind]; this.clip = c[this.pick++ % c.length]; const r = this.reach.get(this.clip)!; this.anchor.set(plan.ball.x - r.x, 0, plan.ball.z - r.z); this.p0.copy(this.p); this.v0.copy(this.v); this.ts = t; this.react = this.clip.serve ? 0 : .17; if (this.posed) { this.fade = 1; this.was.copy(this.now); } // never blend from a pose that was not shown yet
      if (this.clip.serve) this.te = Math.max(t + .3, -.95); else {
        const need = this.along(-.3).sub(this.p); if (need.length() / Math.max(.2, -.2 - t - .17) > 4.8) this.react = .09;
        this.te = clamp(t + this.react + need.length() / 4.4, -.42, -.14); const over = need.length() - 5.4 * (this.te - t - this.react); if (over > 0) this.anchor.addScaledVector(need.setY(0).normalize(), -Math.min(.42, over)); // too far: he stretches for it
      }
    }
    const serve = !!plan && this.clip.serve, on = !!plan && t < .62, end = .46, w = !plan ? 0 : (serve ? S(t, -1.45, -.98) : S(t, -.86, -.5)) * (1 - S(t, end, end + .42)); this.w = w; this.last.copy(this.p);
    // body path: react, run, arrive with the recording's own speed, then drift home
    if (on && t < end) {
      const go = this.ts + this.react; if (t < go) this.p.addScaledVector(this.v, dt).lerp(this.p0, 0), this.v.multiplyScalar(Math.exp(-dt * 5)), this.p0.copy(this.p), this.v0.copy(this.v);
      else if (t < this.te) { const D = this.te - go, u = (t - go) / D, e = this.along(this.te), g = this.along(this.te + .02).sub(this.along(this.te - .02)).multiplyScalar(25 * D), u2 = u * u, u3 = u2 * u; this.p.copy(this.p0).multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(this.v0, (u3 - 2 * u2 + u) * D).addScaledVector(e, -2 * u3 + 3 * u2).addScaledVector(g, u3 - u2); }
      else this.along(t, this.p);
    } else if (dt > 0) { const a = home.clone().sub(this.p).multiplyScalar(16).addScaledVector(this.v, -7.2); if (a.length() > 15) a.setLength(15); this.v.addScaledVector(a, dt); if (this.v.length() > 4.6) this.v.setLength(4.6); this.p.addScaledVector(this.v, dt); }
    this.p.y = 0; if (dt > 0) { const nv = this.p.clone().sub(this.last).divideScalar(dt); if (nv.length() > 8) nv.setLength(8); const acc = nv.clone().sub(this.v).divideScalar(Math.max(dt, .008)); if (on) this.v.copy(nv); this.lean.lerp(acc.clampLength(0, 14), Math.min(1, dt * 8)); }
    const sp = this.v.length(), run = S(sp, 1.6, 4.2) * (1 - w), side = clamp(this.v.x / 3.4, -1, 1);
    // the hips open toward a run; for short distances the player shuffles square to the net
    const wantYaw = side * this.face * run * 1.15; this.yaw += (wantYaw - this.yaw) * Math.min(1, dt * 10);
    // split step: a small hop as the opponent hits, landing wide with soft knees
    const s = f.split, free = 1 - w, hop = s > -.08 && s < .13 ? Math.sin((s + .08) / .21 * Math.PI) * .075 * free : 0, sink = s > .1 && s < .5 ? Math.sin((s - .1) / .4 * Math.PI) * .07 * free : 0, wide = .27 + (s > -.02 && s < .45 ? .09 : 0);
    const P = this.A.read(clips.ready[0], 0, this.lefty, this.face), chestTurn = new T.Quaternion().setFromAxisAngle(UP, this.yaw), half = new T.Quaternion().setFromAxisAngle(UP, this.yaw * .45), tilt = new T.Quaternion().setFromAxisAngle(V(this.lean.z, 0, -this.lean.x).normalize(), Math.min(.2, this.lean.length() * .016) * free);
    P.q.forEach((q, i) => q.premultiply(i === 0 || i > 3 && /Hip|Knee|Ankle/.test(BONES[i]) ? chestTurn : half).premultiply(tilt)); P.dir.applyQuaternion(half); P.nrm.applyQuaternion(half); P.hip.y -= .02 + run * .02; this.breath += dt; P.hip.y += Math.sin(this.breath * 2.1) * .006 * free; P.hip.x += Math.sin(this.breath * 1.15) * .01 * free;
this.gait += (this.stride - this.gait) * Math.min(1, dt * 14); if (run > .01) { const ax = V(1, 0, 0).applyQuaternion(chestTurn); for (const [n, e] of [['Left', 1], ['Right', -1]] as const) { const racketArm = (n === 'Left') === this.lefty; tq.setFromAxisAngle(ax, this.gait * run * e * (racketArm ? .35 : 1.5)); for (const j of ['Shoulder', 'Elbow', 'Wrist']) P.q[at(n + j)].premultiply(tq); if (racketArm) P.dir.applyQuaternion(tq); } }
    if (w > 0) { this.R.read(this.clip, t, this.lefty, this.face); P.mix(this.R, w); }
    if (this.fade > 0) { this.fade = Math.max(0, this.fade - dt / .3); P.mix(this.was, S(this.fade, 0, 1)); } this.now.copy(P); this.posed = true;
    this.steps(f, on && t < end && (serve ? t > this.te - .1 : t > this.te - .16), run, wide, hop);
    const c = this.clip, near = plan ? 1 - S(Math.abs(t), .03, .17) : 0, gap = plan ? plan.ball.y - this.reach.get(c)!.y : 0, bow = plan && !serve ? clamp(gap * .45, -.2, .06) * (1 - S(Math.abs(t), .12, .5)) : 0;
    this.apply(P, V(this.p.x, hop - sink + bow - run * .03, this.p.z), this.feet.map(k => k.p), w, this.yaw, near > 0 ? { at: plan!.ball, k: near } : null, plan && c.two ? S(t, -.6, -.35) * (1 - S(t, .4, .6)) : 0, (1 - S(w, 0, .5)) * (1 - S(run, .1, .5)), f.look);
  }

  private steps(f: Frame, clip: boolean, run: number, wide: number, hop: number) {
    const dt = f.dt, L = this.leg, F = this.feet;
    if (clip) { // the recording takes over one foot at a time, and each foot steps into its place instead of sliding there
      const aimAt = F.map((_, i) => V(this.anchor.x + this.R.foot[i].x * L, Math.max(0, this.R.foot[i].y * L), this.anchor.z + this.R.foot[i].z * L));
      if (!this.inClip) { this.inClip = true; F.forEach((k, i) => { k.own = k.t < 1 ? 1 : 0; if (k.own) { k.from.copy(k.p); k.t = 0; k.dur = .15; } else if (k.p.distanceTo(aimAt[i]) < .04) k.own = 2; }); }
      const busy = F.some(k => k.own === 1 && k.t < .55), i = F[0].own ? 1 : F[1].own ? 0 : F[0].p.distanceTo(aimAt[0]) > F[1].p.distanceTo(aimAt[1]) ? 0 : 1; if (!busy && !F[i].own && dt > 0) { F[i].own = 1; F[i].t = 0; F[i].from.copy(F[i].p); F[i].dur = clamp(.12 + F[i].p.distanceTo(aimAt[i]) * .08, .12, .2); }
      F.forEach((k, i) => { if (k.own === 1) { k.t = Math.min(1, k.t + dt / k.dur); const e = k.t * k.t * (3 - 2 * k.t); k.p.lerpVectors(k.from, aimAt[i], e); k.p.y += Math.sin(k.t * Math.PI) * Math.min(.12, k.from.distanceTo(aimAt[i]) * .2); if (k.t >= 1) k.own = 2; } else if (k.own === 2) k.p.copy(aimAt[i]); }); return;
    }
    if (this.inClip) { this.inClip = false; F.forEach(k => { const up = k.p.y > .02 || k.own === 1; k.t = up ? 0 : 1; k.dur = .2; k.from.copy(k.p); k.own = 0; }); }
    const sp = this.v.length(), dur = T.MathUtils.lerp(.21, .15, clamp(sp / 4.5, 0, 1)), sd = this.face, home = (i: number, ahead: number) => V(this.p.x + this.v.x * ahead + (i ? -1 : 1) * sd * wide * (1 - run * .72), 0, this.p.z + this.v.z * ahead + sd * (.02 + (i ? -.03 : .03)));
    const err = this.feet.map((k, i) => k.t >= 1 ? k.p.clone().setY(0).distanceTo(home(i, .04)) : -1), air = this.feet.filter(k => k.t < 1), free = !air.length || (run > .5 && air.length === 1 && air[0].t > .5);
    if (free && dt > 0) { const i = err[0] > err[1] ? 0 : 1; if (err[i] > (sp > .5 ? .12 : .09)) { const k = this.feet[i]; k.from.copy(k.p); k.dur = dur; k.t = 0; } }
    if (dt > 0) this.feet.forEach((k, i) => { if (k.t >= 1 && Math.hypot(k.p.x - this.p.x, k.p.z - this.p.z) > .5 && err[i] > .2) { k.from.copy(k.p); k.dur = dur; k.t = 0; } }); // a leg at full stretch pushes off, even if the other foot is still in the air
    this.feet.forEach((k, i) => { if (k.t < 1) { k.t = Math.min(1, k.t + dt / k.dur); if (k.t < .7) k.to.copy(home(i, (1 - k.t) * k.dur + dur * (.1 + run * .25))); const e = k.t * k.t * (3 - 2 * k.t); k.p.lerpVectors(k.from, k.to, e); k.p.y = k.from.y * (1 - e) + Math.sin(k.t * Math.PI) * (.045 + run * .13); if (k.t >= 1) k.p.y = 0; } else k.p.y = Math.max(0, k.p.y - dt); if (hop > 0) k.p.y = Math.max(k.p.y, hop); });
    const [l, r] = this.feet; this.stride = clamp((l.p.x - r.p.x) * Math.sign(this.v.x || 1) / .55, -.5, .5);
  }
}
