// Moves one tennis player. Strokes are recordings of real players (swings.ts). Between strokes the feet are planned:
// each foot stays planted on the clay until the body has moved far enough to need a step.
// Sources for the timings: split step lands about 0.13 s after the opponent hits and sideways movement starts at about 0.18 s (Navia et al., 2022).
import * as T from 'three';
import { BONES, CLIPS, DATA } from './swings';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = T.MathUtils.clamp, S = T.MathUtils.smoothstep, NB = BONES.length, W = NB * 4 + 15, SWEET = .5, /** palm of a closed hand, measured from the wrist: along the hand, then out of the palm */ PALM = [.094, .027];
const raw = (() => { const s = atob(DATA), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const v = new Int16Array(b.buffer), f = new Float32Array(v.length); for (let i = 0; i < v.length; i++) f[i] = v[i] / 32767; return f; })();
type Clip = { at: number; n: number; c: number; two: boolean; serve: boolean };
export type Stroke = 'serve' | 'fore' | 'two' | 'one' | 'ready';
const clips = {} as Record<Stroke, Clip[]>; { let at = 0; for (const [name, n, c] of CLIPS) { (clips[name as Stroke] ??= []).push({ at, n, c, two: name === 'two', serve: name === 'serve' }); at += n * W; } }
const swapped = BONES.map(b => BONES.indexOf(b.startsWith('Left') ? b.replace('Left', 'Right') : b.startsWith('Right') ? b.replace('Right', 'Left') : b));

class Pose {
  q = Array.from({ length: NB }, () => new T.Quaternion()); hip = V(); dir = V(); nrm = V(); foot = [V(), V()]; /** how each hand sits on the racket: racket hand, then the other */ grip = [new T.Quaternion(), new T.Quaternion()]; /** shift of the hand x y z, bend of the knees, lean x z, second hand on the grip, hand on the throat, feet from the recording */ ctl = new Float64Array(9); // foot 0 is the left one
  /** Reads a clip at t seconds from contact, on a curve through four frames so slow motion stays smooth. mirror turns a right-hander into a left-hander; face is 1 toward the viewer, -1 away. */
  read(c: Clip, t: number, mirror: boolean, face: number) {
    const u = clamp(c.c + t * 50, 0, c.n - 1), i = Math.min(c.n - 1, Math.floor(u)), k = u - i, k2 = k * k, k3 = k2 * k, m = mirror ? -1 : 1, F = [-1, 0, 1, 2].map(d => c.at + clamp(i + d, 0, c.n - 1) * W), C = [(-k3 + 2 * k2 - k) / 2, (3 * k3 - 5 * k2 + 2) / 2, (-3 * k3 + 4 * k2 + k) / 2, (k3 - k2) / 2];
    for (let n = 0; n < NB; n++) { const s = (mirror ? swapped[n] : n) * 4, q = [0, 0, 0, 0], h = F[1] + s; F.forEach((f, j) => { f += s; const g = raw[f] * raw[h] + raw[f + 1] * raw[h + 1] + raw[f + 2] * raw[h + 2] + raw[f + 3] * raw[h + 3] < 0 ? -C[j] : C[j]; for (let e = 0; e < 4; e++) q[e] += raw[f + e] * g; }); this.q[n].set(q[0], q[1] * m, q[2] * m, q[3]).normalize(); if (face < 0) this.q[n].premultiply(ABOUT); }
    const val = (p: number) => F.reduce((v, f, j) => v + raw[f + p] * C[j], 0), vec = (o: V3, p: number, g: number) => o.set(val(p) * g * m * face, val(p + 1) * g, val(p + 2) * g * face), o = NB * 4;
    vec(this.hip, o, 2); vec(this.dir, o + 3, 1).normalize(); vec(this.nrm, o + 6, 1).normalize(); vec(this.foot[mirror ? 1 : 0], o + 9, 2); vec(this.foot[mirror ? 0 : 1], o + 12, 2); return this;
  }
  copy(p: Pose) { p.q.forEach((q, i) => this.q[i].copy(q)); this.hip.copy(p.hip); this.dir.copy(p.dir); this.nrm.copy(p.nrm); this.grip.forEach((g, i) => g.copy(p.grip[i])); this.ctl.set(p.ctl); return this; }
  mix(p: Pose, k: number) { for (let n = 0; n < NB; n++) this.q[n].slerp(p.q[n], k); this.hip.lerp(p.hip, k); arc(this.dir, p.dir, k); this.nrm.lerp(p.nrm, k); this.grip.forEach((g, i) => g.slerp(p.grip[i], k)); return this; }
  /** used when one movement hands over to the next, so nothing about the body can jump */
  over(p: Pose, k: number) { this.mix(p, k); this.ctl.forEach((v, i) => { this.ctl[i] = v + (p.ctl[i] - v) * k; }); return this; }
  racket() { const d = this.dir, n = flatten(this.nrm.clone(), d).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(d.clone().cross(n), d, n)); }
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

/** A rotation whose x axis is x and whose z axis is as close to z as it can be. */
const facing = (x: V3, z: V3) => { const y = z.clone().cross(x).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y))); };
const flatten = (v: V3, n: V3) => v.addScaledVector(n, -v.dot(n));

type Foot = { p: V3; from: V3; to: V3; t: number; dur: number; /** 0 planted where it was, 1 stepping into the stroke, 2 following the recording */ own: 0 | 1 | 2 };
export type Plan = { kind: Stroke; ball: V3; key: object } | null;
export type Frame = { dt: number; /** seconds from meeting the ball, below zero is before */ t: number; plan: Plan; /** where to stand when not hitting */ home: V3; /** seconds since the opponent hit */ split: number; look: V3 };

export class Athlete {
  p = V(); v = V(); yaw = 0; w = 0; private lean = V(); private feet: Foot[] = [0, 1].map(() => ({ p: V(), from: V(), to: V(), t: 1, dur: .2, own: 0 as Foot['own'] })); private key: object | null = null; private anchor = V(); private p0 = V(); private v0 = V(); private ts = 0; private te = -.42; private react = .17; private clip!: Clip; private inClip = false; private stride = 0; private started = false; private pick = 0; private was = new Pose(); private now = new Pose(); private fade = 0; private gait = 0; private posed = false; private breath = 0; private hold = 1; private fading = .3; private last = V();
  private arms: [number, number]; turned: Record<string, number> = {}; private off = V(); private out = V(); private shoulder = V(); private palm = V(); private grips = new Map<Clip, T.Quaternion[]>(); private span = new Map<Clip, V3>(); private wasOn = false; private leg: number; private hipUp: number; private ankle: number; private rest = new Map<string, T.Quaternion>(); private reach = new Map<Clip, V3>(); private A = new Pose(); private R = new Pose(); private parent: T.Object3D; private thumb: Record<string, V3[]> = {};
  constructor(private b: Record<string, T.Object3D>, private root: T.Object3D, private racket: T.Object3D, private face: number, private lefty: boolean) {
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateWorldMatrix(true, true); this.parent = b.Hips.parent!; const y = (n: string) => b[n].getWorldPosition(V()), dirTo: Record<string, V3> = { LeftArm: V(1), LeftForeArm: V(1), RightArm: V(-1), RightForeArm: V(-1), LeftUpLeg: V(0, -1), LeftLeg: V(0, -1), RightUpLeg: V(0, -1), RightLeg: V(0, -1) }, next: Record<string, string> = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
    this.leg = y('LeftUpLeg').distanceTo(y('LeftLeg')) + y('LeftLeg').distanceTo(y('LeftFoot')); this.hipUp = y('Hips').y - y('LeftUpLeg').y; this.ankle = y('LeftFoot').y; this.arms = [y('LeftArm').distanceTo(y('LeftForeArm')), y('LeftForeArm').distanceTo(y('LeftHand'))];
    for (const n in b) if ((b[n] as T.Bone).isBone) { const q = b[n].getWorldQuaternion(new T.Quaternion()); if (dirTo[n]) q.premultiply(tq.setFromUnitVectors(y(next[n]).sub(y(n)).normalize(), dirTo[n])); this.rest.set(n, q); }
    for (const n of ['Left', 'Right']) { const p = [1, 2, 3].map(i => y(`${n}HandThumb${i}`)), a = p[1].clone().sub(p[0]).normalize(), c = p[2].clone().sub(p[1]).normalize(); this.thumb[n] = [a, c, c.clone()]; }
    const rc = clips.ready[0]; this.grips.set(rc, [this.findGrip(rc, lefty ? 'Left' : 'Right'), this.findGrip(rc, lefty ? 'Right' : 'Left')]);
    for (const k of ['serve', 'fore', 'two', 'one'] as Stroke[]) for (const c of clips[k]) { this.grips.set(c, [this.findGrip(c, lefty ? 'Left' : 'Right'), this.findGrip(c, lefty ? 'Right' : 'Left')]); this.pose(this.A, c, 0); this.apply(this.A, V(this.A.hip.x * this.leg, 0, this.A.hip.z * this.leg), this.A.foot.map(f => f.clone().multiplyScalar(this.leg)), 1, 0, null, c.two ? 1 : 0, 0); this.reach.set(c, this.strings()); this.span.set(c, this.palm.clone().sub(this.shoulder)); }
  }
  private pose(P: Pose, c: Clip, t: number) { P.read(c, t, this.lefty, this.face); const g = this.grips.get(c)!; P.grip[0].copy(g[0]); P.grip[1].copy(g[1]); return P; }
  /** the middle of the strings */
  strings() { return V(0, SWEET).applyQuaternion(this.racket.quaternion).add(this.racket.position); }
  private put(n: string, q: T.Quaternion) { const o = this.b[n]; o.parent!.getWorldQuaternion(b2).invert(); o.quaternion.copy(b2.multiply(b1.copy(q).multiply(this.rest.get(n)!))); o.updateWorldMatrix(false, false); }

  /** Puts the whole body into a pose. feet are ankle positions measured from the clay. */
  private apply(P: Pose, hip: V3, feet: V3[], legsFromClip: number, turn: number, reach: ((palm: V3) => V3) | null, twoHands: number, support: number, look?: V3) {
    const B = this.b, q = P.q, H = B.Hips; this.root.updateWorldMatrix(true, false); H.position.copy(this.parent.worldToLocal(V(hip.x, this.ankle + this.hipUp + P.hip.y * this.leg + hip.y, hip.z)));
    const hips = q[0], chest = q[1], s = new T.Quaternion(); this.put('Hips', hips); this.put('Spine', s.copy(hips).slerp(chest, .35)); this.put('Spine1', s.copy(hips).slerp(chest, .7)); this.put('Spine2', chest); this.put('Neck', s.copy(chest).slerp(q[3], .45));
    const head = q[3].clone(); if (look) { const d = look.clone().sub(V(hip.x, 1.6, hip.z)).normalize(), f = V(0, 0, 1).applyQuaternion(chest); if (f.dot(d) > -.1) { const g = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(d, V(), UP)); head.slerp(g, .6 * clamp(f.dot(d) + .35, 0, 1)); } } this.put('Head', head);
    for (const n of ['Left', 'Right']) { this.put(n + 'Shoulder', q[at(n + 'Collar')]); this.put(n + 'UpLeg', q[at(n + 'Hip')]); this.put(n + 'Leg', q[at(n + 'Knee')]); this.put(n + 'Foot', q[at(n + 'Ankle')]); }
    H.updateWorldMatrix(false, true);
    // legs reach for their planted feet; the knees keep pointing where the recording (or the hips) point them
    ['Left', 'Right'].forEach((n, i) => { const up = B[n + 'UpLeg'], low = B[n + 'Leg'], end = B[n + 'Foot'], h = up.getWorldPosition(V()), k = low.getWorldPosition(V()), e = end.getWorldPosition(V()), mid = h.clone().add(e).multiplyScalar(.5), bend = k.sub(mid), fwd = V(0, 0, 1).applyQuaternion(hips); fwd.y = 0; fwd.normalize(); const pole = fwd.multiplyScalar(.12 + (1 - legsFromClip) * .4).add(bend), foot = end.getWorldQuaternion(new T.Quaternion()), t = V(feet[i].x, Math.max(this.ankle * .92, this.ankle + feet[i].y), feet[i].z); limb(up, low, end, t, pole);
      if (legsFromClip < 1) { const flat = new T.Quaternion().setFromAxisAngle(UP, turn + (this.face < 0 ? Math.PI : 0) + (i ? -.2 : .2)).multiply(tq.setFromAxisAngle(V(1), clamp(feet[i].y * 3, 0, .6))).multiply(this.rest.get(n + 'Foot')!); foot.slerp(flat, 1 - legsFromClip); } end.parent!.getWorldQuaternion(b2).invert(); end.quaternion.copy(b2.multiply(foot)); end.updateWorldMatrix(false, true);
      const tip = V(0, 0, 1).applyQuaternion(foot.multiply(tq.copy(this.rest.get(n + 'Foot')!).invert())).y; B[n + 'ToeBase']?.rotation.set(-clamp(Math.asin(clamp(-tip, 0, 1)), 0, .75), 0, 0); }); // the toes stay flat while the heel comes up
    const M = this.lefty ? 'Left' : 'Right', O = this.lefty ? 'Right' : 'Left', d = P.dir.clone().normalize();
    const rq = P.racket(), hand = rq.clone().multiply(P.grip[0]), fore = V(this.lefty ? 1 : -1).applyQuaternion(q[at(M + 'Elbow')]), over = V(this.lefty ? 1 : -1).applyQuaternion(hand), far = over.angleTo(fore) - .95; // a wrist folds about 60 degrees; past that the racket comes along
    if (far > 0) { const fix = new T.Quaternion().setFromAxisAngle(over.cross(fore).normalize(), far); hand.premultiply(fix); rq.premultiply(fix); d.applyQuaternion(fix); }
    const palm = this.arm(M, P, hand, 1, reach); this.racket.position.copy(palm).addScaledVector(d, -.03); this.racket.quaternion.copy(rq); this.racket.updateMatrixWorld();
    const off = Math.max(twoHands, support), hold = palm.clone().addScaledVector(d, twoHands >= support ? .1 : .24); this.arm(O, P, rq.multiply(P.grip[1]), off, off > .001 ? natural => natural.lerp(hold, off) : null);
  }
  /** 1 closes the fingers around a handle, 0 lets them hang loosely curled. */
  private curl(n: 'Left' | 'Right', k: number) { const s = n === 'Left' ? -1 : 1, mix = T.MathUtils.lerp; ['Index', 'Middle', 'Ring', 'Pinky'].forEach((f, i) => [mix(.3 + i * .06, 1.32 + i * .05, k), mix(.4, 1.62, k), mix(.25, 1.05, k)].forEach((a, j) => this.b[`${n}Hand${f}${j + 1}`]?.rotation.set(0, 0, s * a))); // the thumb closes over the other side of the handle
    let was = new T.Quaternion(); [[.35, -.85, .2], [.85, -.5, -.1], [.88, .1, -.4]].forEach((to, i) => { const o = this.b[`${n}HandThumb${i + 1}`], d = this.thumb[n][i], q = new T.Quaternion().setFromUnitVectors(d, V(-s * to[0], to[1], to[2]).normalize()), now = new T.Quaternion().slerp(q, k); o.quaternion.copy(was.invert().multiply(now)); was = now; }); }
  /** What the recording says about one arm: upper arm, forearm, and the way the elbow folds (steady even when the arm is almost straight). */
  private bones(n: 'Left' | 'Right', P: Pose) { const s = n === 'Left' ? 1 : -1, qu = P.q[at(n + 'Shoulder')], u = V(s).applyQuaternion(qu), l = V(s).applyQuaternion(P.q[at(n + 'Elbow')]), f = l.clone().applyQuaternion(tq.copy(qu).invert()); f.set(0, f.y, f.z + .2).normalize().applyQuaternion(qu); return { s, u, l, f }; }
  private hinge(s: number, u: V3, l: V3, f: V3) { const up = facing(u.clone().multiplyScalar(s), f), x = l.clone().multiplyScalar(s); return { up, low: facing(x, x.clone().cross(V(0, 1).applyQuaternion(up))) }; }
  private twist(low: T.Quaternion, h: T.Quaternion) { const r = low.clone().invert().multiply(h); let a = 2 * Math.atan2(r.x, r.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; }
  /** A grip does not slide during a stroke. This finds the one that keeps wrist and forearm within what a body can do, over the whole swing. */
  private findGrip(c: Clip, n: 'Left' | 'Right') {
    const from = c.serve ? -.4 : -.4, F = []; for (let t = from; t <= (c.n > 1 ? .32 : from); t += .04) { this.R.read(c, t, this.lefty, this.face); const { s, u, l, f } = this.bones(n, this.R); F.push({ l, low: this.hinge(s, u, l, f).low, rq: this.R.racket() }); }
    const s = n === 'Left' ? 1 : -1, best = new T.Quaternion(), h = new T.Quaternion(); let least = 1e9;
    for (let g = .85; g < 1.4; g += .13) for (let r = 0; r < 24; r++) { const a = r * Math.PI / 12, grip = facing(V(Math.sin(g) * Math.sin(a), Math.cos(g), Math.sin(g) * Math.cos(a)).multiplyScalar(s), UP); let cost = 0; for (const k of F) { h.copy(k.rq).multiply(grip); cost += Math.max(0, V(s).applyQuaternion(h).angleTo(k.l) - .55) ** 2 + Math.max(0, Math.abs(this.twist(k.low, h)) - 1.1) ** 2 * .6; } if (cost < least) { least = cost; best.copy(grip); } }
    return best;
  }
  /**
   * One arm, the way a real one works: the elbow is a hinge that only folds one way, the upper arm rolls to point that hinge,
   * and turning the palm is shared between forearm and wrist. The recording gives the directions, so its elbow angle is kept.
   * move gets the natural place of the palm and returns where it should be. Returns the palm.
   */
  private arm(n: 'Left' | 'Right', P: Pose, hold: T.Quaternion, grip: number, move?: ((palm: V3) => V3) | null) {
    const { s, u, l, f } = this.bones(n, P), A = this.b[n + 'Arm'].getWorldPosition(V()), [a, c] = this.arms, h = this.hinge(s, u, l, f).low.slerp(hold, grip), palm = V(s * PALM[0], -PALM[1], 0).applyQuaternion(h), w = A.clone().addScaledVector(u, a).addScaledVector(l, c);
    if (move) {
      const r = move(w.clone().add(palm)).sub(palm).sub(A), max = a + c - .004, soft = .02; let L = r.length(); r.normalize(); if (L > max - soft) L = max - soft * Math.exp(-(L - max + soft) / soft); L = Math.max(L, (a + c) * .46);
      const cos = clamp((a * a + L * L - c * c) / (2 * a * L), -1, 1), e = A.clone().addScaledVector(r, a * cos).addScaledVector(flatten(f.clone().negate(), r).normalize(), a * Math.sqrt(1 - cos * cos)); w.copy(A).addScaledVector(r, L); l.copy(w).sub(e).normalize(); u.copy(e).sub(A).normalize();
    }
    const { up, low } = this.hinge(s, u, l, f), turn = this.twist(low, h); this.turned[n] = turn; this.turned[n + 'Wrist'] = V(s).applyQuaternion(h).angleTo(l);
    this.put(n + 'Arm', up); this.put(n + 'ForeArm', low.multiply(tq.setFromAxisAngle(V(1), clamp(turn * .55, -1.05, 1.05)))); this.put(n + 'Hand', h); this.curl(n, grip); this.b[n + 'Hand'].updateWorldMatrix(false, true); if (grip === 1) { this.shoulder.copy(A); this.palm.copy(w).add(palm); } return w.add(palm);
  }

  /** Where the hips are in the recording at time t, once the stroke is anchored so the strings meet the ball. */
  private along(t: number, o = V()) { this.R.read(this.clip, t, this.lefty, this.face); return o.set(this.anchor.x + this.R.hip.x * this.leg, 0, this.anchor.z + this.R.hip.z * this.leg); }

  update(f: Frame) {
    const { dt, t, plan, home } = f; if (!this.started) { this.started = true; this.p.copy(home); this.feet.forEach((k, i) => k.p.set(home.x + (i ? -1 : 1) * this.face * .27, 0, home.z)); }
    if (plan && plan.key !== this.key) { // a new ball: choose a recording and work out the run that ends in it
      this.key = plan.key; const c = clips[plan.kind]; this.clip = c[this.pick++ % c.length]; const r = this.reach.get(this.clip)!; { const a = this.span.get(this.clip)!, dy = plan.ball.y - r.y, flat = Math.hypot(a.x, a.z), y = a.y + (this.clip.serve ? 0 : dy - clamp(dy * .5, -.22, .1)), k = this.clip.serve ? 1 : Math.sqrt(Math.max(.05, a.lengthSq() - y * y)) / flat; this.out.set(a.x * (k - 1), 0, a.z * (k - 1)).clampLength(0, .3); } // a higher or lower ball is met a little further out or in, so the elbow keeps its angle
      this.anchor.set(plan.ball.x - r.x - this.out.x, 0, plan.ball.z - r.z - this.out.z); this.p0.copy(this.p); this.v0.copy(this.v); this.ts = t; this.react = this.clip.serve ? 0 : .17; if (this.posed) { this.fade = 1; this.fading = .3; this.was.copy(this.now); } // never blend from a pose that was not shown yet
      if (this.clip.serve) this.te = Math.max(t + .3, -.95); else {
        const need = this.along(-.3).sub(this.p); if (need.length() / Math.max(.2, -.2 - t - .17) > 4.8) this.react = .09;
        this.te = clamp(t + this.react + need.length() / 4.4, -.42, -.14); const over = need.length() - 5.4 * (this.te - t - this.react); if (over > 0) this.anchor.addScaledVector(need.setY(0).normalize(), -Math.min(.42, over)); // too far: he stretches for it
      }
    }
    if (!plan && this.wasOn && this.posed) { this.fade = 1; this.fading = .55; this.was.copy(this.now); this.key = null; } this.wasOn = !!plan;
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
    const P = this.pose(this.A, clips.ready[0], 0), chestTurn = new T.Quaternion().setFromAxisAngle(UP, this.yaw), half = new T.Quaternion().setFromAxisAngle(UP, this.yaw * .45), tilt = new T.Quaternion().setFromAxisAngle(V(this.lean.z, 0, -this.lean.x).normalize(), Math.min(.2, this.lean.length() * .016) * free);
    P.q.forEach((q, i) => q.premultiply(i === 0 || i > 3 && /Hip|Knee|Ankle/.test(BONES[i]) ? chestTurn : half).premultiply(tilt)); P.dir.applyQuaternion(half); P.nrm.applyQuaternion(half); P.hip.y -= .02 + run * .02; this.breath += dt; P.hip.y += Math.sin(this.breath * 2.1) * .006 * free; P.hip.x += Math.sin(this.breath * 1.15) * .01 * free;
this.gait += (this.stride - this.gait) * Math.min(1, dt * 14); if (run > .01) { const ax = V(1, 0, 0).applyQuaternion(chestTurn); for (const [n, e] of [['Left', 1], ['Right', -1]] as const) { const racketArm = (n === 'Left') === this.lefty; tq.setFromAxisAngle(ax, this.gait * run * e * (racketArm ? .35 : 1.5)); for (const j of ['Shoulder', 'Elbow', 'Wrist']) P.q[at(n + j)].premultiply(tq); if (racketArm) P.dir.applyQuaternion(tq); } }
    if (w > 0) { this.pose(this.R, this.clip, t); P.mix(this.R, w); }
    // the recorded swing passes close to the ball; the small gap left is spread over the whole stroke, first by bending and leaning, then by the arm.
    // The hand is moved by that gap only. Pulling it to the ball itself would drag the elbow through angles no arm has.
    const c = this.clip, K = plan ? (1 - S(Math.abs(t), .02, .5)) * w : 0; if (plan) this.off.copy(plan.ball).sub(this.anchor).sub(this.reach.get(c)!);
    this.hold += ((1 - S(run, .1, .5)) - this.hold) * Math.min(1, dt * 9);
    P.ctl.set([this.off.x * K, this.off.y * K, this.off.z * K, clamp(this.off.y * (serve ? 1 : .5), -.22, .1) * K, (this.off.x - this.out.x) * K, (this.off.z - this.out.z) * K, plan && c.two ? S(t, -.62, -.3) * (1 - S(t, .4, .62)) : 0, (1 - S(w, 0, .6)) * this.hold, w]);
    if (this.fade > 0) { this.fade = Math.max(0, this.fade - dt / this.fading); P.over(this.was, S(this.fade, 0, 1)); } this.now.copy(P); this.posed = true;
    this.steps(f, on && t < end && (serve ? t > this.te - .1 : t > this.te - .16), run, wide, hop);
    const [sx, sy, sz, bow, lx, lz, two, throat, legs] = P.ctl, leans = Math.hypot(lx, lz), tip = new T.Quaternion(); if (leans > 1e-4) tip.setFromAxisAngle(V(lz, 0, -lx).normalize(), Math.min(.34, leans * .8));
    P.q.forEach((q, i) => { if (i > 0 && !/Hip|Knee|Ankle/.test(BONES[i])) q.premultiply(tip); });
    const base = V(this.p.x, this.ankle + this.hipUp + P.hip.y * this.leg, this.p.z), back = tip.clone().invert(), shift = V(sx, sy, sz);
    this.apply(P, V(this.p.x, hop - sink + bow - run * .03, this.p.z), this.feet.map(k => k.p), legs, this.yaw, palm => { palm.y -= bow; return palm.sub(base).applyQuaternion(back).add(base).add(shift); }, two, throat, f.look);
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
