// Draws the tennis match: a floodlit clay court at night, with two motion-captured figures.
// The rules live in tennis.ts. There, z runs away from the viewer; here it is flipped to suit three.js.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import model from './playerModel';
import { Athlete, type Plan } from './athlete';
import { ballAt, BASE, HALF, SHUT, type Flight, type Match } from './tennis';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = T.MathUtils.clamp, ease = (k: number) => k * k * (3 - 2 * k);
const v1 = V(), v2 = V();
const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const canvas = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')!); return c; };

// Tennis kit, built as soft tubes around the resting figure and tied to the same bones.
type Slice = { c: number[]; rx: number; rz: number; w: [string, number][] };
function garment(slices: Slice[], along: 'x' | 'y', skel: T.Skeleton, mat: T.Material, like: T.SkinnedMesh) {
  const R = 22, pos: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [], bone = (n: string) => skel.bones.findIndex(b => b.name.replace(/^mixamorig:?/, '') === n);
  slices.forEach((s, i) => { for (let j = 0; j <= R; j++) { const a = j / R * Math.PI * 2, u = Math.cos(a) * s.rx, v = Math.sin(a) * s.rz; along === 'y' ? pos.push(s.c[0] + u, s.c[1], s.c[2] + v) : pos.push(s.c[0], s.c[1] + u, s.c[2] + v); const w = [...s.w, ['Hips', 0], ['Hips', 0], ['Hips', 0]].slice(0, 4) as [string, number][]; si.push(...w.map(x => bone(x[0]))); sw.push(...w.map(x => x[1])); if (i && j < R) { const p = (i - 1) * (R + 1) + j, q = p + R + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); } } });
  const g = new T.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < slices.length; i++) { const a = i * (R + 1), b = a + R; const m = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, m.x, m.y, m.z); n.setXYZ(b, m.x, m.y, m.z); }
  const k = new T.SkinnedMesh(g, mat); k.bind(skel, like.bindMatrix); k.castShadow = k.receiveShadow = true; k.frustumCulled = false; like.parent!.add(k);
}
type Kit = { skin: string; hair: string; shirt: string; shorts: string; trim: string; racket: string };

export class Figure {
  root: T.Group; b: Record<string, T.Object3D> = {}; racket: T.Group; body: Athlete;
  constructor(gltf: { scene: T.Object3D; animations: T.AnimationClip[] }, face: number, hand: 1 | -1, kit: Kit) {
    // face: 1 looks toward the viewer. hand: which hand holds the racket, 1 is right.
    this.root = clone(gltf.scene) as T.Group; const meshes: T.SkinnedMesh[] = []; this.root.traverse(o => { this.b[o.name.replace(/^mixamorig:?/, '')] = o; if ((o as T.SkinnedMesh).isSkinnedMesh) meshes.push(o as T.SkinnedMesh); });
    const frame = kit.racket, cloth = (c: string) => new T.MeshStandardMaterial({ color: c, roughness: .85, side: T.DoubleSide, envMapIntensity: .6 }), skin = new T.Color(kit.skin), white = new T.Color('#f1eee8'), trim = new T.Color(kit.trim), top = new T.Color(kit.shirt), low = new T.Color(kit.shorts);
    for (const m of meshes) { m.castShadow = true; m.frustumCulled = false; const g = m.geometry = m.geometry.clone(), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = Math.abs(p.getX(i)); (y < .03 ? trim : y < .2 ? white : x > .66 && x < .735 ? white : y > 1.05 && (y < 1.505 && x < .31 || x > .07 && x < .3 && y < 1.6) ? top : y > .62 && y <= 1.05 && x < .24 ? low : skin).toArray(c, i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); m.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, envMapIntensity: .6 }); }
    const m0 = meshes[0], K = m0.skeleton, shirt = cloth(kit.shirt), shorts = cloth(kit.shorts), t = (y: number, rx: number, rz: number, w: [string, number][], z = .008): Slice => ({ c: [0, y, z], rx, rz, w });
    garment([t(.9, .226, .184, [['Hips', 1]], -.004), t(.98, .21, .17, [['Hips', 1]], -.002), t(1.06, .194, .154, [['Hips', .5], ['Spine', .5]], .002), t(1.14, .184, .145, [['Spine', 1]]), t(1.22, .192, .152, [['Spine', .4], ['Spine1', .6]], .01), t(1.3, .204, .16, [['Spine1', .7], ['Spine2', .3]], .012), t(1.37, .214, .155, [['Spine2', 1]], .004), t(1.43, .216, .146, [['Spine2', 1]], -.014), t(1.475, .186, .124, [['Spine2', 1]], -.022), t(1.508, .112, .092, [['Spine2', 1]], -.02), t(1.52, .066, .066, [['Spine2', .6], ['Neck', .4]], -.016)], 'y', K, shirt, m0);
    for (const e of [1, -1]) { const n = e > 0 ? 'Left' : 'Right'; garment([.1, .15, .2, .26, .33].map((x, i) => ({ c: [e * x, 1.428, -.055], rx: [.09, .1, .098, .092, .09][i], rz: [.09, .098, .095, .092, .09][i], w: (i < 1 ? [[n + 'Shoulder', 1]] : i < 2 ? [[n + 'Shoulder', .5], [n + 'Arm', .5]] : [[n + 'Arm', 1]]) as [string, number][] })), 'x', K, shirt, m0);
      garment([[.99, .098, .13, 1], [.95, .104, .143, .8], [.88, .118, .148, .3], [.78, .116, .135, 0], [.68, .114, .125, 0], [.6, .113, .12, 0]].map(([y, rx, rz, h]) => ({ c: [e * .098, y, 0], rx, rz, w: [['Hips', h], [n + 'UpLeg', 1 - h]] as [string, number][] })), 'y', K, shorts, m0); this.b[n + 'Arm'].position.multiplyScalar(1.16); }
    const H = this.b.Head, hair = new T.Mesh(new T.SphereGeometry(.098, 20, 14, 0, Math.PI * 2, 0, Math.PI * .56), new T.MeshStandardMaterial({ color: kit.hair, roughness: .9 })); hair.scale.set(.98, 1.12, 1.18); hair.castShadow = true; this.root.updateWorldMatrix(true, true); const hw = H.getWorldPosition(V()); hair.position.set(hw.x, 1.705, hw.z - .012); hair.rotation.x = -.32; this.root.add(hair); hair.updateWorldMatrix(true, false); H.attach(hair);
    this.racket = new T.Group(); const metal = new T.MeshStandardMaterial({ color: frame, roughness: .3, metalness: .5 }), grip = new T.MeshStandardMaterial({ color: '#f4f0e8', roughness: .9 });
    const hoop = new T.Mesh(new T.TorusGeometry(.135, .011, 8, 36), metal); hoop.scale.y = 1.3; hoop.position.y = .5; const shaft = (x: number) => { const m = new T.Mesh(new T.CylinderGeometry(.008, .009, .2, 6), metal); m.position.set(x, .245, 0); m.rotation.z = -x * 5.5; return m; };
    const h = new T.Mesh(new T.CylinderGeometry(.017, .019, .24, 8), grip); h.position.y = .05;
    const pts: number[] = []; for (let i = -5; i <= 5; i++) { const x = i * .022, y = Math.sqrt(Math.max(0, 1 - (x / .13) ** 2)) * .17; pts.push(x, .5 - y, 0, x, .5 + y, 0); } for (let i = -7; i <= 7; i++) { const y = i * .022, x = Math.sqrt(Math.max(0, 1 - (y / .17) ** 2)) * .13; pts.push(-x, .5 + y, 0, x, .5 + y, 0); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); this.racket.add(hoop, shaft(.035), shaft(-.035), h, new T.LineSegments(g, new T.LineBasicMaterial({ color: '#fff', transparent: true, opacity: .55 }))); this.racket.traverse(o => { o.castShadow = true; });
    this.body = new Athlete(this.b, this.root, this.racket, face, hand < 0);
  }
}

export type Stage = { draw: (m: Match, dt: number, slow: number, aim: number | null, live: boolean) => void; size: (w: number, h: number) => void; dispose: () => void; cheer: () => void; aimAt: (nx: number) => number; pace: (sec: number) => void };

export async function createStage(cv: HTMLCanvasElement, small: boolean, calm: boolean): Promise<Stage> {
  const r = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.02; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
  const s = new T.Scene(); s.background = new T.Color('#0b0820'); s.fog = new T.Fog('#0b0820', 38, 105); const pm = new T.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .22;
  const cam = new T.PerspectiveCamera(40, 1, .1, 200), look = V(0, 1, -3);

  // the ground, painted once: raked clay, worn patches behind the baselines, lines
  const GX = 30, GZ = 44, PX = small ? 48 : 68, tex = new T.CanvasTexture(canvas(GX * PX, GZ * PX, g => {
    const X = (x: number) => (x + GX / 2) * PX, Z = (z: number) => (z + GZ / 2) * PX; g.fillStyle = '#7c2c14'; g.fillRect(0, 0, GX * PX, GZ * PX); g.fillStyle = '#953815'; g.fillRect(X(-5.485), Z(-BASE), 10.97 * PX, BASE * 2 * PX);
    for (let i = 0; i < 26000; i++) { const x = rnd(i) * GX * PX, y = rnd(i + .37) * GZ * PX, k = rnd(i + .71); g.fillStyle = k > .5 ? `rgba(226,140,96,${.05 + rnd(i + .9) * .1})` : `rgba(66,18,6,${.05 + rnd(i + .9) * .12})`; g.fillRect(x, y, 1 + k * 3, 1 + rnd(i + .5) * 2); }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '232,150,108' : '88,26,10'},.035)`; g.beginPath(); g.ellipse(rnd(i + 5) * GX * PX, rnd(i + 5.3) * GZ * PX, PX * (.5 + rnd(i + 5.6) * 2), PX * (.2 + rnd(i + 5.9) * .7), rnd(i) * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 90; i++) { const e = i % 2 ? 1 : -1, x = (rnd(i + 9) + rnd(i + 9.4) - 1) * 4.6, z = e * (BASE + .2 + rnd(i + 9.7) * 1.7); g.strokeStyle = `rgba(${i % 3 ? '216,128,86' : '74,20,8'},.16)`; g.lineWidth = PX * .1; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(x), Z(z)); g.lineTo(X(x + (rnd(i + 2) - .5) * 1.8), Z(z + (rnd(i + 3) - .5) * .3)); g.stroke(); }
    g.fillStyle = 'rgba(250,240,226,.93)'; const v = (x: number, a: number, b: number, w = .05) => g.fillRect(X(x) - w * PX / 2, Z(a), w * PX, (b - a) * PX), h = (z: number, x: number, w = .05) => g.fillRect(X(-x), Z(z) - w * PX / 2, x * 2 * PX, w * PX);
    [-5.485, -HALF, HALF, 5.485].forEach(x => v(x, -BASE, BASE)); [-BASE, BASE].forEach(z => h(z, 5.485, .1)); [-6.4, 6.4].forEach(z => h(z, HALF)); v(0, -6.4, 6.4); [-1, 1].forEach(e => v(0, e > 0 ? BASE - .15 : -BASE, e > 0 ? BASE : -BASE + .15));
    for (let i = 0; i < 5000; i++) { g.fillStyle = 'rgba(150,62,32,.35)'; const on = i % 4, x = on < 2 ? (on ? HALF : -HALF) : (rnd(i) - .5) * 11, z = on < 2 ? (rnd(i) - .5) * 24 : on === 2 ? BASE : -BASE; g.fillRect(X(x) + (rnd(i + .2) - .5) * 6, Z(z) + (rnd(i + .4) - .5) * 8, 2, 2); }
    const pool = g.createRadialGradient(GX * PX / 2, GZ * PX / 2, 8 * PX, GX * PX / 2, GZ * PX / 2, 25 * PX); pool.addColorStop(0, 'rgba(12,4,14,0)'); pool.addColorStop(1, 'rgba(12,4,14,.82)'); g.fillStyle = pool; g.fillRect(0, 0, GX * PX, GZ * PX);
  })); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = r.capabilities.getMaxAnisotropy();
  const bump = new T.CanvasTexture(canvas(256, 256, g => { const d = g.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const k = 110 + rnd(i) * 60; d.data.set([k, k, k, 255], i * 4); } g.putImageData(d, 0, 0); })); bump.wrapS = bump.wrapT = T.RepeatWrapping; bump.repeat.set(26, 38);
  const flat = (w: number, d: number, m: T.Material) => { const p = new T.Mesh(new T.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; return p; };
  const ground = flat(GX, GZ, new T.MeshStandardMaterial({ map: tex, bumpMap: bump, bumpScale: .6, roughness: .94, envMapIntensity: .3 })); ground.receiveShadow = true; s.add(ground);

  // light: one key tower throws the shadows, two others fill
  const key = new T.DirectionalLight('#fff3dc', 3.1); key.position.set(-14, 24, 12); key.castShadow = true; key.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -11, right: 11, top: 18, bottom: -18, near: 5, far: 60 }); key.shadow.bias = -.0006; key.shadow.normalBias = .02; key.shadow.radius = 3; s.add(key);
  const fill = new T.DirectionalLight('#bfd0ff', 1.15); fill.position.set(16, 20, -14); s.add(fill, new T.HemisphereLight('#8f9bff', '#5a2411', .55));

  // net
  const mesh = new T.CanvasTexture(canvas(64, 64, g => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(0, 0, 64, 64); })); mesh.wrapS = mesh.wrapT = T.RepeatWrapping; mesh.repeat.set(150, 13);
  const netG = new T.PlaneGeometry(11.9, 1, 24, 1), np = netG.attributes.position; for (let i = 0; i < np.count; i++) if (np.getY(i) > 0) np.setY(i, .5 + (Math.abs(np.getX(i)) / 5.95) * .1 - .06); const net = new T.Mesh(netG, new T.MeshStandardMaterial({ color: '#0c0c12', alphaMap: mesh, transparent: true, side: T.DoubleSide, depthWrite: false, roughness: 1 })); net.position.y = .5; s.add(net);
  const tapeG = new T.BoxGeometry(11.9, .07, .03, 24, 1, 1), tp = tapeG.attributes.position; for (let i = 0; i < tp.count; i++) tp.setY(i, tp.getY(i) + .93 + (Math.abs(tp.getX(i)) / 5.95) * .1); const white = new T.MeshStandardMaterial({ color: '#f6f1e7', roughness: .7 }), tape = new T.Mesh(tapeG, white); tape.castShadow = true; s.add(tape);
  const post = (x: number, y: number, w: number, m: T.Material) => { const p = new T.Mesh(new T.CylinderGeometry(w, w, y, 10), m); p.position.set(x, y / 2, 0); p.castShadow = true; s.add(p); }; const dark = new T.MeshStandardMaterial({ color: '#10201f', roughness: .5 }); post(-5.95, 1.09, .045, dark); post(5.95, 1.09, .045, dark); post(0, .92, .022, white);

  // the bowl: a low wall, then rows of people on the far end and both sides
  const wallM = new T.MeshStandardMaterial({ color: '#0f4a4a', roughness: .8 }), wall = (w: number, x: number, z: number, ry: number) => { const m = new T.Mesh(new T.BoxGeometry(w, 1.25, .2), wallM), l = new T.Mesh(new T.BoxGeometry(w, .06, .26), white); m.position.set(x, .62, z); l.position.set(x, 1.27, z); m.rotation.y = l.rotation.y = ry; m.receiveShadow = true; s.add(m, l); };
  wall(GX, 0, -20.6, 0); wall(GZ, -13.4, 0, Math.PI / 2); wall(GZ, 13.4, 0, Math.PI / 2);
  const body = new T.CapsuleGeometry(.17, .3, 3, 8).scale(1.3, 1, .8), head = new T.SphereGeometry(.125, 8, 6), ROWS = small ? 11 : 16, spots: number[][] = [], stepM = new T.MeshBasicMaterial({ color: '#0d0a20' });
  for (let k = 0; k < ROWS; k++) { const y = 1.35 + k * .52, d = k * .92; const st = (w: number, x: number, z: number, ry: number) => { const m = new T.Mesh(new T.BoxGeometry(w, .52, .92), stepM); m.position.set(x, y - .26, z); m.rotation.y = ry; s.add(m); }; st(GX + d * 2, 0, -21.4 - d, 0); st(GZ, -14.2 - d, 0, Math.PI / 2); st(GZ, 14.2 + d, 0, Math.PI / 2);
    for (let x = -14 - d; x < 14 + d; x += .62) if (rnd(x * 3 + k * 7) > .1) spots.push([x + rnd(x + k) * .16, y, -21.4 - d, 0]); if (!small || k < 7) for (let z = -20; z < 14; z += .66) for (const e of [-1, 1]) if (rnd(z * 5 + k * 3 + e) > .1) spots.push([e * (14.2 + d), y, z + rnd(z + k) * .16, -e]); }
  const people = new T.InstancedMesh(body, new T.MeshBasicMaterial(), spots.length), heads = new T.InstancedMesh(head, new T.MeshBasicMaterial(), spots.length), o = new T.Object3D(), col = new T.Color();
  const cloth = ['#5d5a78', '#8b8699', '#3c4a6b', '#7a3b2c', '#c9bda9', '#2f5c5c', '#a07a2a', '#47406b', '#91594a'], skin = ['#8a5a3e', '#c08a66', '#5d3b28', '#d3a583'];
  const seat = (bounce: number) => { spots.forEach(([x, y, z], i) => { const up = bounce ? Math.max(0, Math.sin(bounce * 11 + rnd(i) * 6)) * .16 * rnd(i + .5) : 0; o.position.set(x, y + .36 + up, z); o.updateMatrix(); people.setMatrixAt(i, o.matrix); o.position.y += .43; o.updateMatrix(); heads.setMatrixAt(i, o.matrix); }); people.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true; };
  spots.forEach(([, y], i) => { const lit = .3 / (1 + (y - 1.3) * .55); people.setColorAt(i, col.set(cloth[Math.floor(rnd(i + .1) * cloth.length)]).multiplyScalar(lit * (.6 + rnd(i + .3) * .6))); heads.setColorAt(i, col.set(skin[Math.floor(rnd(i + .2) * 4)]).multiplyScalar(lit * 1.25)); }); seat(0); s.add(people, heads);
  // floodlights
  const glow = new T.CanvasTexture(canvas(128, 128, g => { const f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgba(255,246,224,1)'); f.addColorStop(.18, 'rgba(255,236,200,.42)'); f.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); }));
  for (const [x, z] of [[-17, -36], [17, -36]]) { const y = 15.5, mast = new T.Mesh(new T.CylinderGeometry(.16, .28, y, 8), dark); mast.position.set(x, y / 2, z); s.add(mast); if (!small) for (let i = 0; i < 12; i++) { const l = new T.Mesh(new T.CircleGeometry(.36, 16), new T.MeshBasicMaterial({ color: new T.Color(4.2, 3.9, 3.3), fog: false })); l.position.set(x + (i % 4 - 1.5) * .92, y + Math.floor(i / 4) * .92, z + .3); s.add(l); } const g = new T.Sprite(new T.SpriteMaterial({ map: glow, blending: T.AdditiveBlending, depthWrite: false, fog: false, opacity: .5 })); g.position.set(x, y + .9, z + 1); g.scale.setScalar(17); s.add(g); }

  const raw = Uint8Array.from(atob(model), c => c.charCodeAt(0)), gltf = await new GLTFLoader().parseAsync(raw.buffer, '');
  const you = new Figure(gltf, -1, -1, { skin: '#a56a45', hair: '#1c110c', shirt: '#ffd43d', shorts: '#1b1c33', trim: '#e9552f', racket: '#f4f4f4' }), him = new Figure(gltf, 1, 1, { skin: '#c98f6b', hair: '#3a2415', shirt: '#f3f0ea', shorts: '#23314f', trim: '#23314f', racket: '#15151b' }); s.add(you.root, you.racket, him.root, him.racket);

  // ball, its shadow, its trail, dust and the marks it leaves
  const ball = new T.Mesh(new T.SphereGeometry(.068, 20, 14), new T.MeshStandardMaterial({ color: '#d8f23c', emissive: '#c4e01c', emissiveIntensity: .55, roughness: .8 })); ball.castShadow = true; s.add(ball);
  const soft = new T.CanvasTexture(canvas(64, 64, g => { const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); }));
  const blob = flat(.5, .5, new T.MeshBasicMaterial({ map: soft, color: '#1a0500', transparent: true, opacity: .65, depthWrite: false })); blob.position.y = .012; s.add(blob);
  const N = 26, tg = new T.BufferGeometry(), tpos = new Float32Array(N * 6), tcol = new Float32Array(N * 8), idx: number[] = []; for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(idx); tg.setAttribute('position', new T.BufferAttribute(tpos, 3)); tg.setAttribute('color', new T.BufferAttribute(tcol, 4));
  const trail = new T.Mesh(tg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); trail.frustumCulled = false; s.add(trail);
  const D = 60, dg = new T.BufferGeometry(), dp = new Float32Array(D * 3).fill(-9), dust = new T.Points(dg, new T.PointsMaterial({ map: soft, color: '#d98a62', size: .28, transparent: true, opacity: .5, depthWrite: false })); dg.setAttribute('position', new T.BufferAttribute(dp, 3)); dust.frustumCulled = false; const dv = Array.from({ length: D }, () => V()); let dn = 0; s.add(dust);
  const marks = new T.InstancedMesh(new T.CircleGeometry(.1, 14), new T.MeshBasicMaterial({ color: '#e9b08e', transparent: true, opacity: .55, depthWrite: false }), 60); marks.count = 0; marks.frustumCulled = false; s.add(marks);
  // where you can send it
  const zoneT = new T.CanvasTexture(canvas(128, 256, g => { const f = g.createLinearGradient(0, 0, 0, 256); f.addColorStop(0, 'rgba(255,255,255,.85)'); f.addColorStop(1, 'rgba(255,255,255,.05)'); g.fillStyle = f; g.fillRect(0, 0, 128, 256); })); const zone = [-1, 1].map(e => { const z = flat(HALF - .1, 5.3, new T.MeshBasicMaterial({ map: zoneT, color: '#ffd43d', transparent: true, opacity: 0, depthWrite: false })); z.position.set(e * HALF / 2, .015, -9.15); s.add(z); return z; });
  const hoop = (a: number, b: number, c: string) => { const m = new T.Mesh(new T.RingGeometry(a, b, 56), new T.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, fog: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, .025, -9.7); s.add(m); return m; }, ring = hoop(.5, .72, '#ffd43d'), timer = hoop(.74, .8, '#fff'); // the ring is your aim; the outer one closes as the ball arrives

  const halo = flat(3.4, 3.4, new T.MeshBasicMaterial({ map: soft, color: '#fff', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); halo.position.y = .013; s.add(halo);
  let comp: EffectComposer | null = null, bloom: UnrealBloomPass | null = null; if (!small) { comp = new EffectComposer(r, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 })); comp.addPass(new RenderPass(s, cam)); bloom = new UnrealBloomPass(new T.Vector2(400, 300), .32, .55, .92); comp.addPass(bloom); comp.addPass(new OutputPass()); }
  let quality = 1, W = 1, H = 1, push = 0, flown: object | null = null, yours: Plan = null, his: Plan = null, cheer = 9, bounced: object | null = null, first = true, t0 = 0; const hist: T.Vector3[] = [], toss = V();
  const size = (w: number, h: number) => { W = w; H = h; const d = Math.min(devicePixelRatio || 1, small ? 1.75 : 1.6) * quality; r.setPixelRatio(d); r.setSize(w, h, false); comp?.setPixelRatio(d); comp?.setSize(w, h); cam.aspect = w / h; };
  const draw: Stage['draw'] = (m, dt, slow, aim, live) => {
    t0 += dt; const f = m.f, b = f && m.phase !== 'serve' ? ballAt(f, m.t) : null, spot = f && !f.end ? m.spot() : null, mine = f?.by === 1;
    const at = (p: { x: number; y: number; z: number }) => V(p.x, p.y, -p.z), yb = you.body, hb = him.body;
    if (f !== flown) { flown = f; hist.length = 0; yours = f && mine && !(f as Flight).end && m.myBall() ? { kind: spot!.x > yb.p.x + .4 ? 'two' : 'fore', ball: at(spot!), key: f } : mine ? null : yours; if (f && !mine) his = m.hisBall() ? { kind: spot!.x > hb.p.x - .1 ? 'one' : 'fore', ball: at(spot!), key: f } : null; }
    if (m.phase === 'serve') { yours = null; if (his?.kind !== 'serve') his = { kind: 'serve', ball: V(m.him.x, 2.6, -11.8), key: {} }; his.ball.x = m.him.x; } else if (m.phase === 'dead' && m.wait < .9) his = yours = null;
    // seconds before or after each player meets the ball
    const tc = f ? m.t - m.contact() : -9;
    // no swing, no stroke: he holds the racket back, lets the ball go by and stands up again
    if (mine && yours && !m.swung && tc > .12) yours = null;
    const tYou = f && mine && yours ? m.swung ? tc : Math.min(tc, -SHUT) : m.you.swing, tHim = m.phase === 'serve' ? -m.wait : f && !mine && his ? tc : m.him.swing;
    const walk = m.phase === 'dead' && m.wait < 1.3 && m.won === null, side = m.court(), home = (p: { x: number; z: number }, x: number, z: number) => walk ? V(x, 0, z) : V(p.x, 0, -p.z), step = first ? 0 : dt;
    you.body.update({ dt: step, t: tYou, plan: yours, home: home(m.you, side * 2.4, 12.6), split: m.phase === 'serve' ? -m.wait : f && mine ? m.t : f && his ? tc : 9, look: ball.position });
    him.body.update({ dt: step, t: tHim, plan: his, home: home(m.him, -side * 1.1, -12.3), split: f && !mine ? m.t : f && yours && mine ? tc : 9, look: ball.position });
    if (b) ball.position.copy(at(b)); else { // the toss leaves the left hand and arrives at the strings
      const palm = him.b.LeftHandMiddle1.getWorldPosition(V()).add(V(0, .05, .03)), t = -m.wait; if (t < -.84) toss.copy(palm); const k = clamp((t + .84) / .84, 0, 1), up = (his!.ball.y - toss.y + 4.9 * .84 * .84) / .84; ball.position.copy(toss).lerp(his!.ball, k); if (t >= -.84) ball.position.y = toss.y + up * k * .84 - 4.9 * (k * .84) ** 2; }
    ball.position.y = Math.max(.068, ball.position.y); ball.visible = live || !!b;
    blob.position.x = ball.position.x; blob.position.z = ball.position.z; blob.scale.setScalar(clamp(1 - ball.position.y * .14, .4, 1)); blob.visible = ball.visible;
    if (b && dt > 0) { hist.unshift(ball.position.clone()); if (hist.length > N) hist.pop(); } const c = f?.by === 0 ? [1, .8, .2] : [.9, .95, 1];
    for (let i = 0; i < N; i++) { const p = hist[Math.min(i, hist.length - 1)] ?? ball.position, q = hist[Math.min(i + 1, hist.length - 1)] ?? p, d = v1.copy(p).sub(q), n = d.cross(v2.copy(cam.position).sub(p)).normalize().multiplyScalar(.062 * (1 - i / N)); tpos.set([p.x + n.x, p.y + n.y, p.z + n.z, p.x - n.x, p.y - n.y, p.z - n.z], i * 6); const a = hist.length > 2 ? .42 * (1 - i / N) ** 1.5 : 0; tcol.set([...c, a, ...c, a], i * 8); } tg.attributes.position.needsUpdate = tg.attributes.color.needsUpdate = true;
    if (f && m.t >= f.t1 && bounced !== f && f.end !== 'net') { bounced = f; for (let i = 0; i < 14; i++) { const j = dn++ % D; dp.set([f.bx, .04, -f.bz], j * 3); dv[j].set((rnd(t0 + i) - .5) * 1.6, .5 + rnd(t0 + i + .3) * 1.2, (rnd(t0 + i + .6) - .5) * 1.6); } }
    for (let j = 0; j < D; j++) if (dp[j * 3 + 1] > -1) { dv[j].y -= 3.2 * dt; dp[j * 3] += dv[j].x * dt; dp[j * 3 + 1] += dv[j].y * dt; dp[j * 3 + 2] += dv[j].z * dt; if (dp[j * 3 + 1] < 0) dp[j * 3 + 1] = -9; } dg.attributes.position.needsUpdate = true;
    marks.count = Math.min(60, m.marks.length); for (let i = 0; i < marks.count; i++) { const q = m.marks[m.marks.length - marks.count + i]; o.position.set(q.x, .011, -q.z); o.rotation.set(-Math.PI / 2, 0, 0); o.scale.set(1, 1.6, 1); o.updateMatrix(); marks.setMatrixAt(i, o.matrix); } o.rotation.set(0, 0, 0); o.scale.setScalar(1); marks.instanceMatrix.needsUpdate = true;
    const out = Math.abs(m.aim) > HALF, left = live && m.deciding() ? Math.max(.001, m.left()) : 0; ring.visible = live; ring.position.x = m.aim; (timer.material as T.MeshBasicMaterial).color.set(left < .36 ? '#8dff5a' : '#fff'); (ring.material as T.MeshBasicMaterial).color.set(out ? '#ff2b1c' : '#ffd43d'); timer.visible = left > 0; timer.position.x = m.aim; timer.scale.setScalar(.98 + left * 2.8); if (live) aim = m.aim; zone.forEach((z, i) => { const on = aim === null || Math.sign(aim) === (i ? 1 : -1); (z.material as T.MeshBasicMaterial).opacity = live ? slow * (on ? .3 : 0) : 0; });
    halo.position.x = him.body.p.x; halo.position.z = him.body.p.z; (halo.material as T.MeshBasicMaterial).opacity = live ? slow * .75 : 0; r.toneMappingExposure = 1.02 - slow * .16;
    if (cheer < 1.6) { cheer += dt; seat(cheer < 1.6 ? cheer + .01 : 0); }
    // a calm broadcast view that drops in behind your shoulder when time slows
    push += ((calm ? 0 : slow) - push) * (first ? 1 : Math.min(1, dt * 7 + .02)); const tall = W / H < .85, e = ease(clamp(push, 0, 1)); cam.fov = tall ? 50 - e * 13 : 32 - e * 10;
    // stand behind the player and tilt so his feet stay just above the control bar, with the far player always in view
    const yx = clamp(you.body.p.x, -5.5, 5.5), yz = clamp(you.body.p.z, 10.5, 15), high = T.MathUtils.lerp(tall ? 8 : 6, tall ? 5.8 : 4.2, e), behind = tall ? 9.8 : 11.6, cx = yx * T.MathUtils.lerp(tall ? .6 : .35, tall ? .8 : .55, e) + (live ? 0 : Math.sin(t0 * .15) * .8);
    v1.set(cx, high, yz + behind); const down = Math.atan(high / behind) - Math.atan((tall ? .66 : .7) * Math.tan(cam.fov * Math.PI / 360)); v2.set(yx * T.MathUtils.lerp(tall ? .42 : .22, tall ? .5 : .3, e) + him.body.p.x * .06 * (1 + e * 3), high - Math.tan(down) * 16, v1.z - 16);
    const j = first ? 1 : Math.min(1, dt * 5 + .015); cam.position.lerp(v1, j); look.lerp(v2, j); cam.lookAt(look); cam.updateProjectionMatrix(); first = false;
    comp ? comp.render() : r.render(s, cam);
  };
  // if the device cannot keep up, trade polish for speed: first the glow, then sharpness, then shadows
  let slowFrames = 0, frames = 0, tier = 0;
  const pace = (sec: number) => { if (sec <= 0 || tier > 2) return; frames++; if (sec > .03) slowFrames++; if (frames < 45) return; if (slowFrames > 27) { tier++; if (tier === 1) { comp?.dispose(); comp = null; } if (tier === 2) quality = 1; if (tier === 3) { key.castShadow = false; quality = .75; } size(W, H); } frames = slowFrames = 0; };
  return { pace, draw, size, aimAt: nx => { const a = V(0, 0, -9.7).project(cam).x, c = V(1, 0, -9.7).project(cam).x; return (nx - a) / (c - a); }, cheer: () => { cheer = 0; }, dispose: () => { comp?.dispose(); pm.dispose(); r.dispose(); s.traverse(x => { const q = x as T.Mesh; q.geometry?.dispose(); [q.material].flat().forEach(y => y?.dispose()); }); } };
}
