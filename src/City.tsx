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
export default function City({ hour, load }: { hour: number; load: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef({ hour, load }); now.current = { hour, load };
  const draw = () => {
    const cv = ref.current; if (!cv) return;
    const d = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
    const g = cv.getContext('2d')!; g.setTransform(d, 0, 0, d, 0, 0);
    const { hour, load } = now.current, [top, hor, far, near] = skyAt(hour);
    const base = (cv.parentElement!.querySelector('.dial') as HTMLElement).offsetTop, u = Math.min(1, Math.max(.52, W / 1300)), copy = cv.parentElement!.querySelector('.copy')!;
    // buildings never climb into the text: short on the left on wide screens, shorter everywhere on phones
    const room = base - (copy.getBoundingClientRect().bottom - cv.getBoundingClientRect().top) - 14, phone = W < 820;
    const T = phone ? Math.max(50, Math.min(300, room / 1.05)) : Math.min(H * .44, 400), clear = Math.max(24, room);
    const cap = (x: number, h: number) => !phone && x < W * .56 ? Math.min(h, clear * (.45 + .55 * h / (T * .6))) : h;
    const sky = g.createLinearGradient(0, 0, 0, base); sky.addColorStop(0, css(top)); sky.addColorStop(1, css(hor));
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // sun by day (New York winter, about 7:20 to 16:30), moon by night
    const day = (hour - 7.3) / 9.3, up = day > -.05 && day < 1.05, m = up ? day : ((hour + 24 - 16.6) % 24) / 14.7;
    const low = Math.sin(Math.PI * Math.min(1, Math.max(0, m))), sx = W * (.45 + .5 * m);
    // on phones the sun and moon stay below the text
    const sy = phone ? base - room + 20 + (1 - low) * room * .45 : base - 30 - low * (base * .62);
    g.fillStyle = up ? (day > .85 || day < .1 ? '#ffe9a8' : '#fff6cf') : '#f3ead9';
    g.save(); if (!up) { g.beginPath(); g.rect(sx - 200, sy - 200, 400, 400); g.arc(sx + 11 * u + 3, sy - 6, 18 * u + 5, 0, 7); g.clip('evenodd'); } // cut the crescent out, so the sky shows through
    g.beginPath(); g.arc(sx, sy, up ? 44 * u + 10 : 20 * u + 6, 0, 7); g.fill(); g.restore();
    // far row
    g.fillStyle = css(far);
    for (let x = -10, i = 0; x < W; i++) { const w = (26 + rnd(i + 3) * 46) * u, h = cap(x, T * (.24 + rnd(i + 40) * .36)); g.fillRect(x, base - h, w + 1, h); x += w; }
    // near row, with windows
    const share = .1 + .82 * load, dark = isDark(hour) || hour > 16.3 || hour < 7.6;
    const win = (x: number, y: number, w: number, h: number, seed: number) => {
      const c = 9 * u + 1, r = 11 * u + 2;
      for (let yy = y + r * .7, a = 0; yy < y + h - r; yy += r, a++) for (let xx = x + c * .7, b = 0; xx < x + w - c * .7; xx += c, b++) {
        const v = rnd(seed * 31 + a * 7.3 + b * 3.1);
        if (v < share) { g.fillStyle = dark ? (v < share * .16 ? '#fff3c4' : '#ffd43d') : 'rgba(255,255,255,.32)'; g.fillRect(xx, yy, c * .5, r * .5); }
      }
    };
    const block = (x: number, w: number, h: number, seed: number) => { g.fillStyle = css(near); g.fillRect(x, base - h, w, h + 2); win(x, base - h, w, h, seed); };
    const poly = (p: number[][]) => { g.fillStyle = css(near); g.beginPath(); p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.fill(); };
    for (let x = -14, i = 0; x < W; i++) { const w = (44 + rnd(i + 9) * 52) * (W < 820 ? .42 : u), h = cap(x, T * (.13 + rnd(i + 77) * .27)); block(x, w, h, i + 1); x += w + (rnd(i) > .7 ? 5 : 0); }
    // landmarks: One World Trade, slanted Citigroup, Empire State, Chrysler, 432 Park
    const L = (f: number) => phone ? W * ((f - .56) * 2.3 + .04) : W * f;
    let x = L(.57), w = 62 * u, h = T * .86; poly([[x, base], [x + w * .1, base - h], [x + w * .9, base - h], [x + w, base]]); poly([[x + w * .47, base - h], [x + w * .5, base - h - T * .16], [x + w * .53, base - h]]); win(x + w * .1, base - h, w * .8, h, 201);
    x = L(.67); w = 78 * u; h = T * .66; block(x, w, h, 210); block(x + w * .17, w * .66, h + T * .1, 211); block(x + w * .3, w * .4, h + T * .17, 212); poly([[x + w * .44, base - h - T * .17], [x + w * .47, base - h - T * .24], [x + w * .5, base - h - T * .37], [x + w * .53, base - h - T * .24], [x + w * .56, base - h - T * .17]]);
    x = L(.78); w = 54 * u; h = T * .58; block(x, w, h, 220); { const c = x + w / 2, y = base - h; for (let k = 0; k < 4; k++) { const r = w * (.42 - k * .095), yy = y - k * T * .035; g.fillStyle = css(near); g.beginPath(); g.ellipse(c, yy + 2, r, T * .07, 0, Math.PI, 0); g.fill(); } poly([[c - 4 * u, y - T * .14], [c, y - T * .32], [c + 4 * u, y - T * .14]]); }
    x = L(.86); w = 50 * u; h = T * .5; block(x, w, h, 230); poly([[x, base - h + 1], [x, base - h - w * .75], [x + w, base - h + 1]]);
    x = L(.945); w = 24 * u; block(x, w, T * .9, 240);
  };
  useEffect(draw);
  useEffect(() => { const ro = new ResizeObserver(draw); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
