import { useEffect, useRef } from 'react';
// The skyline. Windows light up in step with real demand for the chosen hour.
type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as RGB;
const SKY = ([ // hour, top, horizon, far buildings, near buildings
  [0, '#150e3d', '#33206b', '#2b1c60', '#0f0a2e'], [5, '#1d1450', '#4b2a78', '#33226a', '#130c38'],
  [6.6, '#4a3590', '#f08a72', '#5b3c86', '#22174f'], [7.6, '#ffb59a', '#ffdcae', '#d98f8c', '#5c3b72'],
  [10, '#9ad6f3', '#dff2f2', '#8db9d6', '#40598f'], [13, '#7fcaf0', '#e4f4ee', '#82b3d4', '#3a5590'],
  [15.2, '#a9d4ea', '#ffe19a', '#b79ba8', '#54447f'], [16.2, '#ffb074', '#ffd97a', '#d17a62', '#532c68'],
  [16.8, '#7a2d78', '#f4623c', '#7c2f6c', '#260f49'], [18, '#33196a', '#d9423a', '#4c2370', '#180c3f'],
  [20, '#1f1550', '#5a2c86', '#33206b', '#110a33'], [24, '#150e3d', '#33206b', '#2b1c60', '#0f0a2e'],
] as [number, string, string, string, string][]).map(([h, ...c]) => ({ h, c: c.map(hex) }));
export function skyAt(h: number) {
  let i = 0; while (i < SKY.length - 2 && SKY[i + 1].h <= h) i++;
  const a = SKY[i], b = SKY[i + 1], f = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
  return a.c.map((c, k) => c.map((v, j) => Math.round(v + (b.c[k][j] - v) * f)) as RGB);
}
export const isDark = (h: number) => { const [r, g, b] = skyAt(h)[0]; return r * .3 + g * .59 + b * .11 < 130; };
const css = (c: RGB) => `rgb(${c})`;
const rnd = (s: number) => { const x = Math.sin(s * 127.1) * 43758.5; return x - Math.floor(x); };

// hour here is a December hour: see winterHour in useGrid.ts
export default function City({ hour, load, lights = 1 }: { hour: number; load: number; lights?: number }) { // lights: 0 is a dark city, 1 is fully on
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef({ hour, load, lights }); now.current = { hour, load, lights };
  const draw = () => {
    const cv = ref.current; if (!cv) return;
    const d = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
    const g = cv.getContext('2d')!; g.setTransform(d, 0, 0, d, 0, 0);
    const { hour, load, lights } = now.current, [top, hor, far, near] = skyAt(hour);
    const base = (cv.parentElement!.querySelector('.dial') as HTMLElement).offsetTop, u = Math.min(1, Math.max(.52, W / 1300)), copy = cv.parentElement!.querySelector('.copy')!;
    // buildings never climb into the text: short on the left on wide screens, shorter everywhere on phones
    const room = base - (copy.getBoundingClientRect().bottom - cv.getBoundingClientRect().top) - 14, phone = W < 820;
    const T = phone ? Math.max(50, Math.min(300, room / 1.05)) : Math.min(H * .44, 400), clear = Math.max(24, room);
    const cap = (x: number, h: number) => !phone && x < W * .56 ? Math.min(h, clear * (.45 + .55 * h / (T * .6))) : h;
    const mixc = (p: RGB, q: RGB, k: number) => p.map((v, i) => Math.round(v + (q[i] - v) * k)) as RGB, rgba = (c: RGB, k: number) => `rgba(${c},${k})`;
    const night = 1 - Math.min(1, Math.max(0, (top[0] * .3 + top[1] * .59 + top[2] * .11 - 45) / 120));
    const sky = g.createLinearGradient(0, 0, 0, base); sky.addColorStop(0, css(top)); sky.addColorStop(.62, css(mixc(top, hor, .55))); sky.addColorStop(1, css(hor));
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // a few stars, only when it is properly dark
    if (night > .7) for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${(night - .7) * (.2 + rnd(i + .4) * .9)})`; const z = rnd(i + .8) > .85 ? 1.5 : 1; g.fillRect(rnd(i + 5) * W, rnd(i + 11) * base * .62, z, z); }
    // sun by day (New York winter, about 7:20 to 16:30), moon by night. Both are small and lit from within, like the real ones.
    const day = (hour - 7.3) / 9.3, up = day > -.05 && day < 1.05, m = up ? day : ((hour + 24 - 16.6) % 24) / 14.7;
    const low = Math.sin(Math.PI * Math.min(1, Math.max(0, m))), sx = up || phone ? W * (.45 + .5 * m) : W * (.53 + .43 * m);
    // on phones the sun and moon stay below the text
    const sy = phone ? base - room + 20 + (1 - low) * room * .45 : base - 26 - low * (base * .7), R = up ? 19 * u + 5 : 11 * u + 3, warm: RGB = up ? (low < .45 ? [255, 196, 120] : [255, 244, 214]) : [214, 216, 255];
    const halo = (r: number, k: number) => { const q = g.createRadialGradient(sx, sy, R * .8, sx, sy, r); q.addColorStop(0, rgba(warm, k)); q.addColorStop(.35, rgba(warm, k * .3)); q.addColorStop(1, rgba(warm, 0)); g.fillStyle = q; g.fillRect(sx - r, sy - r, r * 2, r * 2); };
    if (up) halo(base * (.95 - low * .35), .3 + (1 - low) * .3); halo(R * (up ? 5 : 6), up ? .5 : .2);
    const face = g.createRadialGradient(sx - R * .35, sy - R * .35, 0, sx, sy, R); if (up) { face.addColorStop(0, '#fffdf4'); face.addColorStop(1, low < .45 ? '#ffe2ae' : '#fff6da'); } else { face.addColorStop(0, '#fbf8ee'); face.addColorStop(.75, '#e6e2dc'); face.addColorStop(1, '#c4c1cf'); }
    g.fillStyle = face; g.beginPath(); g.arc(sx, sy, R, 0, 7); g.fill();
    if (!up) { g.fillStyle = 'rgba(120,118,150,.1)'; for (const [a, b, c] of [[-.25, -.1, .3], [.25, .22, .24], [.1, -.42, .16]]) { g.beginPath(); g.arc(sx + a * R, sy + b * R, c * R, 0, 7); g.fill(); } }

    const share = (.08 + .74 * load) * lights, dark = isDark(hour) || hour > 16.3 || hour < 7.6, side = sx > W * .7 ? -1 : 1; // side: which face of each tower is in shade
    const LIT = ['#ffdc98', '#ffe9c0', '#f9c26b', '#fff4df'];
    // one layer of towers: its color, how fine its windows are, how bright
    type Layer = { c: RGB; cw: number; ch: number; glow: number };
    const tier = (y: Layer, x: number, w: number, h: number, seed: number, foot = 0) => { // a straight section of a tower, standing on "foot"
      const tone = mixc(y.c, [255, 255, 255], (rnd(seed * 3.7) - .35) * .05), t = base - h; g.fillStyle = css(tone); g.fillRect(x, t, w, h - foot + 1);
      g.fillStyle = 'rgba(8,4,30,.2)'; const f = w * .26; g.fillRect(side > 0 ? x + w - f : x, t, f, h - foot + 1);
      if (!y.glow) return; const cols = Math.floor((w - y.cw * .8) / y.cw), pad = (w - cols * y.cw) / 2, busy = share * (.55 + rnd(seed * 9.1) * .9), ww = y.cw * .46, wh = y.ch * .42;
      for (let yy = t + y.ch * .8, a = 0; yy < base - foot - y.ch * .5; yy += y.ch, a++) { const floor = rnd(seed * 5.3 + a * 2.9) > .86 ? .5 : 0; // now and then a whole floor is on
        for (let b = 0; b < cols; b++) { const v = rnd(seed * 31 + a * 7.3 + b * 3.1) - floor * load; if (v < busy) { g.globalAlpha = dark ? y.glow * (.45 + .55 * rnd(seed + a * 1.7 + b * 4.3)) : .16 * y.glow; g.fillStyle = dark ? LIT[(a * 7 + b * 13 + Math.floor(seed)) & 3] : '#fff'; g.fillRect(x + pad + b * y.cw + (y.cw - ww) / 2, yy, ww, wh); } } }
      g.globalAlpha = 1;
    };
    const spike = (y: Layer, x: number, from: number, to: number, w: number) => { g.fillStyle = css(y.c); g.beginPath(); g.moveTo(x - w / 2, base - from); g.lineTo(x, base - to); g.lineTo(x + w / 2, base - from); g.fill(); };
    const tower = (y: Layer, x: number, w: number, h: number, seed: number) => { // a plain block, a stepped one, or one with a roof tank or mast
      const k = rnd(seed * 1.9); if (k < .4) tier(y, x, w, h, seed); else if (k < .72) { tier(y, x, w, h * .7, seed); tier(y, x + w * .16, w * .68, h * .88, seed + .3, h * .7); tier(y, x + w * .3, w * .4, h, seed + .6, h * .88); } else { tier(y, x, w, h * .94, seed); tier({ ...y, glow: 0 }, x + w * .3, w * .3, h, seed, h * .94); if (k > .88) spike(y, x + w * .45, h, h * 1.16, 1.6); } };
    const row = (y: Layer, wide: [number, number], tall: [number, number], n: number, gap: number) => { for (let x = -12, i = 0; x < W; i++) { const w = (wide[0] + rnd(i + n) * wide[1]) * (phone ? .62 : u), h = cap(x, T * (tall[0] + rnd(i * 1.7 + n * 3) ** 1.6 * tall[1])); tower(y, x, w, h, i + n * 10); x += w + (rnd(i + n * 2) > .6 ? gap : 0); } };
    const haze = (from: number, k: number) => { const q = g.createLinearGradient(0, base - from, 0, base); q.addColorStop(0, rgba(hor, 0)); q.addColorStop(1, rgba(hor, k)); g.fillStyle = q; g.fillRect(0, base - from, W, from); };
    const z = phone ? .8 : u, A: Layer = { c: mixc(hor, far, .55), cw: 5, ch: 6, glow: 0 }, B: Layer = { c: mixc(far, near, .38), cw: 4.4 * z, ch: 5.6 * z, glow: .5 }, C: Layer = { c: mixc(far, near, .8), cw: 4.8 * z, ch: 6.2 * z, glow: .85 }, D: Layer = { c: near, cw: 5.6 * z, ch: 7.4 * z, glow: 1 };
    row(A, [14, 26], [.2, .34], 3, 5); haze(T * .5, .5); row(B, [18, 28], [.14, .32], 7, 3); haze(T * .4, .28);

    // landmarks: One World Trade, Empire State, One Vanderbilt, Chrysler, Citigroup, 432 Park
    const L = (f: number) => phone ? W * ((f - .56) * 2.3 + .04) : W * f;
    { const w = 46 * u, x = L(.575), h = T * .84, t = base - h, c = x + w / 2; g.fillStyle = css(C.c); g.beginPath(); g.moveTo(x, base); g.lineTo(x + w * .14, t); g.lineTo(x + w * .86, t); g.lineTo(x + w, base); g.fill(); // eight tall triangles: two of them catch the light
      tier({ ...C, c: C.c }, x + w * .14, w * .72, h, 201); g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(c, t); g.lineTo(x, base); g.lineTo(x + w, base); g.fill(); g.fillStyle = css(C.c); g.fillRect(c - w * .2, t - 5 * u, w * .4, 6 * u); spike(C, c, h, h + T * .24, 3.4 * u); }
    { const w = 74 * u, x = L(.675), c = x + w / 2, s = (k: number, a: number, b: number, n: number) => tier(C, c - w * k / 2, w * k, T * b, 210 + n, T * a); s(1, 0, .16, 1); s(.8, .16, .27, 2); s(.62, .27, .6, 3); s(.5, .6, .67, 4); s(.36, .67, .71, 5); s(.18, .71, .78, 6); s(.1, .78, .82, 7); spike(C, c, T * .82, T * 1.02, 3.6 * u); }
    { const w = 44 * u, x = L(.742), c = x + w / 2; for (const [k, a, b] of [[1, 0, .34], [.84, .34, .54], [.66, .54, .68], [.44, .68, .75]]) tier(C, c - w * k / 2, w * k, T * b, 260 + a * 9, T * a); spike(C, c, T * .75, T * .93, 3 * u); }
    { const w = 42 * u, x = L(.806), c = x + w / 2, h = T * .5; tier(C, x - w * .22, w * 1.44, T * .2, 221); tier(C, x, w, h, 222, T * .2); // the crown: narrowing arches, each with a lit rim
      for (let k = 0; k < 6; k++) { const r = w * (.42 - k * .062), yy = base - h - k * T * .022, ry = T * .05; g.fillStyle = css(C.c); g.beginPath(); g.ellipse(c, yy + 1, r, ry, 0, Math.PI, 0); g.fill(); if (dark) { g.strokeStyle = `rgba(255,226,160,${(.25 + .45 * load) * lights})`; g.lineWidth = .9; g.setLineDash([1.6, 2.2]); g.beginPath(); g.ellipse(c, yy + 1, r * .84, ry * .8, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.setLineDash([]); } } spike(C, c, h + T * .13, h + T * .33, 4.4 * u); }
    { const w = 42 * u, x = L(.874), h = T * .46; tier(C, x, w, h, 230); g.fillStyle = css(mixc(C.c, [255, 255, 255], .03)); g.beginPath(); g.moveTo(x, base - h + 1); g.lineTo(x, base - h - w * .72); g.lineTo(x + w, base - h + 1); g.fill(); }
    { const w = 17 * u, x = L(.945); tier({ ...C, cw: w / 3.2, ch: w / 3 }, x, w, T * .8, 240); }
    row(D, [30, 36], [.07, .2], 13, 4); haze(T * .16, .1);
  };
  useEffect(draw);
  useEffect(() => { const ro = new ResizeObserver(draw); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
