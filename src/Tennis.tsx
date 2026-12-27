import { useEffect, useRef, useState } from 'react';
import { ballAt, BASE, HALF, Match, type P3 } from './tennis';

type Screen = 'start' | 'play' | 'paused' | 'over';
type Report = { won: boolean; level: number; bh: number; cracks: number; best: number; tip: string };
const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function report(m: Match): Report {
  const n = m.marks.length, bh = n ? Math.round(m.toBh / n * 100) : 0, won = m.won === 0;
  const tip = won ? bh >= 50 ? 'You found the weak side, stayed on it, and finished when it broke.' : 'You moved him around until a gap opened.'
    : m.hits < 3 || m.perfect / m.hits < .2 ? 'Timing cost you this one. Let go just as the ring closes on the ball.'
    : bh < 45 ? 'He was comfortable. Send more balls to his backhand, with full topspin.' : 'He worked out your plan. When he leans to his backhand, go the other way.';
  return { won, level: m.level, bh, cracks: m.cracks, best: m.best, tip };
}

// A high camera behind you, fitted so both halves of the court show on any screen shape.
function camera(w: number, h: number) {
  const tall = h > w * 1.1, cy = tall ? 20 : 13, cz = tall ? -28 : -31, a = tall ? .58 : .4, c = Math.cos(a), s = Math.sin(a);
  const raw = (x: number, y: number, z: number) => { const dy = y - cy, dz = z - cz, d = c * dz - s * dy; return [x / d, -(c * dy + s * dz) / d, 1 / d] as const; };
  const top = raw(0, 3.4, 15)[1], bottom = raw(0, 0, -14.6)[1], wide = raw(tall ? 5.2 : 5.7, 0, -12)[0];
  const f = Math.min(w / 2 / wide, h / (bottom - top)), oy = (h - f * (bottom - top)) * .6 - f * top;
  return (x: number, y: number, z: number) => { const [X, Y, S] = raw(x, y, z); return { x: w / 2 + X * f, y: oy + Y * f, s: S * f }; };
}

function paintCourt(g: CanvasRenderingContext2D, w: number, h: number, at: ReturnType<typeof camera>) {
  const quad = (x1: number, z1: number, x2: number, z2: number, fill: string) => { g.beginPath(); [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].forEach(([x, z]) => { const p = at(x, 0, z); g.lineTo(p.x, p.y); }); g.closePath(); g.fillStyle = fill; g.fill(); };
  g.fillStyle = '#150e3b'; g.fillRect(0, 0, w, h);
  const wall = at(0, 0, 17), lip = at(0, 1.3, 17).y, r = Math.max(2, wall.s * .21), tones = ['#4b3f86', '#3a2f72', '#6a5ca6', '#2c2260', '#ffc2a6', '#58498f'];
  for (let y = lip - r, row = 0; y > -r; y -= r * 2.3, row++) for (let x = (row % 2) * r * 1.4, i = 0; x < w + r; x += r * 2.8, i++) { g.fillStyle = tones[(i * 7 + row * 5 + (i * row) % 3) % 23 === 4 ? 4 : (i * 7 + row * 11) % 4]; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  g.fillStyle = '#0b4552'; g.fillRect(0, lip, w, wall.y - lip); g.fillStyle = '#a83f20'; g.fillRect(0, wall.y, w, h - wall.y);
  quad(-5.49, -BASE, 5.49, BASE, '#c4512c');
  const rnd = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
  for (let i = 1; i < 420; i++) { const p = at(rnd(i) * 40 - 20, 0, rnd(i + 999) * 30 - 14.5); g.fillStyle = i % 2 ? 'rgba(255,220,195,.10)' : 'rgba(70,15,5,.10)'; g.beginPath(); g.ellipse(p.x, p.y, p.s * (.2 + i % 5 * .16), p.s * .05, 0, 0, TAU); g.fill(); }
  const L = '#fbeadd', v = (x: number, a: number, b: number) => quad(x - .035, a, x + .035, b, L), hz = (z: number, x: number) => quad(-x, z - .06, x, z + .06, L);
  [-5.49, -HALF, HALF, 5.49].forEach(x => v(x, -BASE, BASE)); [-BASE, BASE].forEach(z => hz(z, 5.49)); [-6.4, 6.4].forEach(z => hz(z, HALF)); v(0, -6.4, 6.4);
}

type Look = { shirt: string; shorts: string; skin: string; hair: string };
const YOU: Look = { shirt: '#ffd43d', shorts: '#1f1550', skin: '#b9794f', hair: '#2a1712' }, HIM: Look = { shirt: '#f7f1ff', shorts: '#4b2a86', skin: '#d9a47c', hair: '#5b3a22' };
/** hand: which side of the screen holds the racket. side: which side the ball is on. load: 0 to 1 while winding up. */
function person(g: CanvasRenderingContext2D, at: ReturnType<typeof camera>, p: { x: number; z: number; swing: number; run: number }, look: Look, hand: number, side: number, load: number, moving: boolean, face: boolean) {
  const o = at(p.x, 0, p.z), s = o.s * 1.12, X = (x: number) => o.x + x * s, Y = (y: number) => o.y - y * s;
  const limb = (pts: number[][], wid: number, col: string) => { g.strokeStyle = col; g.lineWidth = wid * s; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(X(x), Y(y))); g.stroke(); };
  g.lineCap = g.lineJoin = 'round'; g.fillStyle = 'rgba(50,10,5,.32)'; g.beginPath(); g.ellipse(o.x, o.y, s * .52, s * .13, 0, 0, TAU); g.fill();
  const st = moving ? Math.sin(p.run * 4.2) * .3 : 0, dip = .08 + load * .07 + (moving ? Math.abs(st) * .1 : 0), hip = .9 - dip, neck = 1.42 - dip, lean = side * load * .07;
  for (const k of [-1, 1]) { const foot = k * .24 + st * k, up = moving ? Math.max(0, Math.sin(p.run * 4.2 * k)) * .14 : 0; limb([[k * .09, hip], [k * .2 + st * k * .4, hip * .52], [foot, .07 + up]], .13, look.skin); limb([[k * .09, hip], [k * .15 + st * k * .2, hip * .68]], .21, look.shorts); limb([[foot - .04, .04 + up], [foot + .06, .04 + up]], .1, '#fff'); }
  limb([[0, hip + .02], [lean, neck - .1]], .36, look.shirt);
  // the swing: low beside the body, up through the ball, over the other shoulder
  const k = clamp(p.swing / .26, 0, 1), done = p.swing > .55, e = 1 - (1 - k) ** 3, from = -.75, a = done ? load > 0 ? -.2 - load * .55 : .5 : from + e * 2.75;
  const w = done && !load ? hand : side, sx = hand * .2 + lean, sy = neck - .06, hx = sx + Math.cos(a) * .5 * w, hy = sy - .12 + Math.sin(a) * .42, ex = (sx + hx) / 2 + w * .05, ey = (sy + hy) / 2 - .1;
  limb([[-hand * .2 + lean, sy], [-hand * .34, sy - .26], hand !== side && look === YOU && (load || !done) ? [hx, hy] : [-hand * .26, sy - .4]], .1, look.skin);
  const rx = hx + Math.cos(a + .25) * .36 * w, ry = hy + Math.sin(a + .25) * .36; limb([[hx, hy], [rx, ry]], .04, '#150e3b');
  g.save(); g.translate(X(hx + Math.cos(a + .25) * .52 * w), Y(hy + Math.sin(a + .25) * .52)); g.rotate(-(a + .25) * w); g.beginPath(); g.ellipse(0, 0, s * .2, s * .145, 0, 0, TAU); g.fillStyle = 'rgba(255,255,255,.28)'; g.fill(); g.lineWidth = s * .035; g.strokeStyle = '#150e3b'; g.stroke(); g.restore();
  limb([[sx, sy], [ex, ey], [hx, hy]], .1, look.skin); limb([[sx, sy], [(sx + ex) / 2, (sy + ey) / 2]], .16, look.shirt);
  g.fillStyle = look.skin; g.beginPath(); g.arc(X(lean), Y(neck + .19), s * .135, 0, TAU); g.fill();
  g.fillStyle = look.hair; g.beginPath(); face ? g.arc(X(lean), Y(neck + .22), s * .145, Math.PI, TAU) : g.arc(X(lean), Y(neck + .21), s * .145, 0, TAU); g.fill();
}

export default function Tennis() {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), match = useRef(new Match()), screenRef = useRef<Screen>('start');
  const [screen, setScreen] = useState<Screen>('start'), [score, setScore] = useState(['0', '0']), [msg, setMsg] = useState(''), [end, setEnd] = useState<Report | null>(null), [level, setLevel] = useState(1), [sound, setSound] = useState(true);
  const soundRef = useRef(true), audio = useRef<AudioContext | null>(null), redraw = useRef(() => {}); soundRef.current = sound;
  const go = (s: Screen) => { screenRef.current = s; setScreen(s); };
  const play = (lv: number) => {
    match.current = new Match(lv); setLevel(lv); setScore(['0', '0']); setMsg(''); setEnd(null); go('play');
    try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* the game works without sound */ }
    cv.current?.focus({ preventScroll: true }); redraw.current();
    const r = box.current!.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) scrollBy({ top: r.top - Math.max(64, (innerHeight - r.height) / 2), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  };
  const resume = () => { go('play'); void audio.current?.resume(); cv.current?.focus({ preventScroll: true }); redraw.current(); };

  useEffect(() => {
    const c = cv.current!, g = c.getContext('2d')!, back = document.createElement('canvas'); let W = 0, H = 0, at = camera(300, 300), raf = 0, last = 0, shown = '', said = '';
    const trail: P3[] = [], dust: { x: number; z: number; t: number }[] = []; let flash = 9, cheer = 9; const keys = new Set<string>();
    const noise = (ac: AudioContext) => { const b = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }; let nb: AudioBuffer | null = null;
    const sfx = (kind: string, loud = 1) => {
      const ac = audio.current; if (!ac || !soundRef.current) return; nb ??= noise(ac); const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); n.buffer = nb; f.type = 'bandpass'; n.connect(f).connect(v).connect(ac.destination);
      if (kind === 'crowd') { f.frequency.value = 900; f.Q.value = .5; v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(.09 * loud, t + .18); v.gain.exponentialRampToValueAtTime(.0001, t + 1.3); n.start(t); n.stop(t + 1.4); return; }
      const hit = kind === 'hit'; f.frequency.value = hit ? 1500 : 420; f.Q.value = 1.2; v.gain.setValueAtTime((hit ? .5 : .22) * loud, t); v.gain.exponentialRampToValueAtTime(.0001, t + (hit ? .07 : .06)); n.start(t); n.stop(t + .1);
      if (hit) { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(190, t + .07); q.gain.setValueAtTime(.35 * loud, t); q.gain.exponentialRampToValueAtTime(.0001, t + .1); o.connect(q).connect(ac.destination); o.start(t); o.stop(t + .11); }
    };
    const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = c.clientWidth; H = c.clientHeight; if (!W || !H) return; c.width = back.width = W * d; c.height = back.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); at = camera(W, H); const b = back.getContext('2d')!; b.setTransform(d, 0, 0, d, 0, 0); paintCourt(b, W, H, at); draw(); };
    const events = () => {
      const m = match.current, e = m.event; m.event = '';
      if (e === 'hit') { const mine = m.f?.by === 0; sfx('hit', mine ? 1 : .55); trail.length = 0; if (mine) { flash = 0; if (m.say === 'Perfect') navigator.vibrate?.(12); } }
      if (e === 'bounce' && m.f) { sfx('bounce'); dust.push({ x: m.f.bx, z: m.f.bz, t: 0 }); }
      if (e === 'won') { sfx('crowd'); cheer = 0; } if (e === 'lost') sfx('crowd', .45);
      if (e === 'over') { setEnd(report(m)); go('over'); }
      const s = m.score().join(); if (s !== shown) { shown = s; setScore(m.score()); }
      const text = m.phase === 'serve' ? m.pts[0] >= 3 && m.pts[0] > m.pts[1] ? 'Break point' : '' : m.say; if (text !== said) { said = text; setMsg(text); }
    };
    function draw() {
      const m = match.current, scr = screenRef.current; if (!W) return; g.drawImage(back, 0, 0, W, H);
      if (cheer < 1.3) for (let i = 0; i < 14; i++) { const k = (cheer * 9 + i * 1.7) % 3; if (k < .5) { g.fillStyle = '#fff'; g.beginPath(); g.arc((i * .618 % 1) * W, (i * .377 % 1) * Math.max(0, at(0, 1.6, 17).y), 3, 0, TAU); g.fill(); } }
      for (const q of m.marks) { const p = at(q.x, 0, q.z), r = p.s * (scr === 'over' ? .26 : .17); g.fillStyle = q.bh ? '#ffd43d' : '#fbeadd'; g.globalAlpha = scr === 'over' ? .95 : .5; g.beginPath(); g.ellipse(p.x, p.y, r, r * .5, 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
      if (scr === 'start' || scr === 'over' || (m.level === 1 && m.pts[0] + m.pts[1] < 2)) { g.fillStyle = '#fff'; g.font = `600 ${W < 600 ? 13 : 17}px "Archivo Variable",Arial,sans-serif`; g.textAlign = 'center'; const p = at(2.06, 0, 2.9), q = at(-2.06, 0, 2.9); g.fillText('Backhand', p.x, p.y); g.fillText('Forehand', q.x, q.y); }
      const f = m.f, live = m.phase === 'rally' && scr !== 'over', b = f && scr !== 'over' ? ballAt(f, m.t) : null;
      if (live || m.phase === 'serve' && scr === 'play') { const p = at(m.aim, 0, 9.6); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(p.x, p.y, p.s * .62, p.s * .3, 0, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,212,61,.55)'; if (m.holding) { g.beginPath(); g.ellipse(p.x, p.y, p.s * .62 * m.charge, p.s * .3 * m.charge, 0, 0, TAU); g.fill(); } }
      for (const d of dust) { const p = at(d.x, 0, d.z); g.fillStyle = `rgba(255,214,186,${.5 * (1 - d.t / .45)})`; for (const k of [-1, 0, 1]) { g.beginPath(); g.arc(p.x + k * d.t * p.s * 1.1, p.y - d.t * p.s * (.7 - Math.abs(k) * .3), p.s * (.09 + d.t * .3), 0, TAU); g.fill(); } }
      const spot = live && f && f.by === 1 && !f.end ? m.spot() : null, hisBall = f && f.by === 0 && !f.end ? m.spot() : null;
      person(g, at, m.him, HIM, -1, hisBall ? hisBall.x > m.him.x - .1 ? 1 : -1 : m.him.swing < .5 && f ? f.from.x > m.him.x ? 1 : -1 : -1, hisBall && m.t > f!.t1 * .6 ? .7 : 0, live && Math.abs(m.goal.him - m.him.x) > .1, true);
      const ball = () => { if (!b) return; const sh = at(b.x, 0, b.z), p = at(b.x, b.y, b.z); g.fillStyle = 'rgba(50,10,5,.4)'; g.beginPath(); g.ellipse(sh.x, sh.y, sh.s * .13, sh.s * .055, 0, 0, TAU); g.fill();
        trail.forEach((q, i) => { const t = at(q.x, q.y, q.z), k = i / trail.length; g.globalAlpha = k * (f!.by === 0 ? .25 + f!.spin * .5 : .3); g.fillStyle = f!.by === 0 ? '#ffd43d' : '#fff'; g.beginPath(); g.arc(t.x, t.y, Math.max(1, t.s * .1 * k), 0, TAU); g.fill(); }); g.globalAlpha = 1;
        g.fillStyle = '#eaff5a'; g.strokeStyle = '#150e3b'; g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, Math.max(3.2, p.s * .115), 0, TAU); g.fill(); g.stroke(); };
      if (b && b.z > 0) ball();
      const l = at(-5.9, 0, 0), r = at(5.9, 0, 0), lt = at(-5.9, 1.07, 0), rt = at(5.9, 1.07, 0), mid = at(0, .914, 0); g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(lt.x, lt.y); g.lineTo(mid.x, mid.y); g.lineTo(rt.x, rt.y); g.lineTo(r.x, r.y); g.closePath(); g.fillStyle = 'rgba(21,14,59,.5)'; g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, l.s * .07); g.beginPath(); g.moveTo(lt.x, lt.y); g.lineTo(mid.x, mid.y); g.lineTo(rt.x, rt.y); g.stroke();
      if (b && b.z <= 0 && b.z > m.you.z) ball();
      person(g, at, m.you, YOU, -1, spot ? spot.x > m.you.x + .1 ? 1 : -1 : m.you.swing < .5 && f ? f.from.x > m.you.x + .1 ? 1 : -1 : -1, m.holding ? .35 + m.charge * .65 : 0, live && Math.abs(m.goal.you - m.you.x) > .1, false);
      if (b && b.z <= m.you.z) ball();
      if (spot) { const left = m.contact() - m.t, p = at(spot.x, spot.y, spot.z), near = Math.abs(left) < .08; if (left > -.12 && left < 1.1) { const r0 = Math.max(9, p.s * .24); g.strokeStyle = near ? '#ffd43d' : '#fff'; g.lineWidth = near ? 6 : 3; g.beginPath(); g.arc(p.x, p.y, r0 + Math.max(0, left) * p.s * 2.1, 0, TAU); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, r0, 0, TAU); g.stroke(); } }
      if (flash < .18 && f) { const p = at(f.from.x, f.from.y, f.from.z); g.strokeStyle = `rgba(255,255,255,${1 - flash / .18})`; g.lineWidth = 3; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = 12 + flash * 160; g.beginPath(); g.moveTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q); g.lineTo(p.x + Math.cos(a) * (q + 9), p.y + Math.sin(a) * (q + 9)); g.stroke(); } }
      if (scr === 'play') { const bw = Math.min(180, W * .42), x = 16, y = H - 20; g.fillStyle = 'rgba(21,14,59,.75)'; g.fillRect(x, y, bw, 8); g.fillStyle = '#ffd43d'; g.fillRect(x, y, bw * (m.holding ? m.charge : 0), 8); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '600 14px "Archivo Variable",Arial,sans-serif'; g.fillText('Topspin', x, y - 7); }
    }
    const frame = (now: number) => {
      raf = 0; if (screenRef.current !== 'play') { draw(); return; }
      const m = match.current, slow = m.level === 1 && m.pts[0] + m.pts[1] === 0 ? .8 : 1; let dt = Math.min(.05, (now - (last || now)) / 1000) * slow; last = now;
      if (keys.has('ArrowLeft')) m.aim = Math.max(-3.9, m.aim - dt * 8); if (keys.has('ArrowRight')) m.aim = Math.min(3.9, m.aim + dt * 8);
      while (dt > 0) { const d = Math.min(dt, 1 / 120); m.step(d); dt -= d; flash += d; cheer += d; for (const q of dust) q.t += d; if (m.event) events(); }
      while (dust.length && dust[0].t > .45) dust.shift(); if (m.f) { trail.push(ballAt(m.f, m.t)); if (trail.length > 16) trail.shift(); }
      events(); draw(); if (screenRef.current === 'play') raf = requestAnimationFrame(frame);
    };
    const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }; redraw.current = run;
    const aim = (e: PointerEvent) => { const r = c.getBoundingClientRect(); match.current.aim = clamp((e.clientX - r.left - r.width / 2) / (Math.min(r.width, 720) * .38), -1, 1) * 3.9; };
    const playing = () => screenRef.current === 'play';
    const down = (e: PointerEvent) => { if (!playing() || !e.isPrimary || e.button) return; e.preventDefault(); c.focus({ preventScroll: true }); c.setPointerCapture(e.pointerId); aim(e); match.current.press(); };
    const move = (e: PointerEvent) => { if (playing() && e.isPrimary) aim(e); }, up = (e: PointerEvent) => { if (playing() && e.isPrimary) { match.current.release(); events(); } }, drop = () => { match.current.holding = false; };
    const kd = (e: KeyboardEvent) => { if (!playing()) return; if (e.key === ' ') { e.preventDefault(); if (!e.repeat) match.current.press(); } else if (e.key.startsWith('Arrow') && e.key.length > 8) { e.preventDefault(); keys.add(e.key); } else if (e.key === 'Escape') pause(); };
    const ku = (e: KeyboardEvent) => { keys.delete(e.key); if (e.key === ' ' && playing()) { e.preventDefault(); match.current.release(); events(); } };
    const pause = () => { if (playing()) { drop(); keys.clear(); go('paused'); } }, hide = () => document.hidden && pause(), blur = () => { drop(); keys.clear(); };
    const io = new IntersectionObserver(([e]) => { if (e.intersectionRatio < .25) pause(); }, { threshold: [0, .25, .5] }), ro = new ResizeObserver(size);
    io.observe(c); ro.observe(c); void document.fonts?.ready.then(() => draw());
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', drop); c.addEventListener('keydown', kd); c.addEventListener('keyup', ku); c.addEventListener('blur', blur); document.addEventListener('visibilitychange', hide);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', hide); void audio.current?.close(); audio.current = null; c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', drop); c.removeEventListener('keydown', kd); c.removeEventListener('keyup', ku); c.removeEventListener('blur', blur); };
  }, []);

  return (
    <div className="tennis" ref={box}>
      <div className="board"><span>You <b>{score[0]}</b></span><span>Him <b>{score[1]}</b></span><span className="rd">Round {level}</span><button type="button" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? 'Sound on' : 'Sound off'}</button></div>
      <div className="court">
        <canvas ref={cv} tabIndex={screen === 'play' ? 0 : -1} role="img" aria-label="Tennis game on a clay court. Left and right arrows aim. Hold the space bar for topspin and let go to swing." style={{ touchAction: screen === 'play' ? 'none' : 'auto' }} />
        <p className="call" aria-live="polite">{screen === 'play' ? msg : ''}</p>
        {screen === 'start' && <div className="panel"><h3>He’s serving. Break him.</h3><p>You’re the left-hander. He has a beautiful one-handed backhand, and it hates a high ball.</p>
          <ul><li><b>Aim</b>Move left or right.</li><li><b>Hold</b>Load topspin.</li><li><b>Let go</b>When the ring closes on the ball.</li></ul><button className="play" type="button" onClick={() => play(1)}>Play one game</button></div>}
        {screen === 'paused' && <div className="panel"><h3>Paused.</h3><button className="play" type="button" onClick={resume}>Keep playing</button></div>}
        {screen === 'over' && end && <div className="panel" role="status"><h3>{end.won ? 'You broke him.' : 'He holds serve.'}</h3><p>{end.tip}</p>
          <ul><li><b>{end.bh}%</b>of your shots went to his backhand</li><li><b>{end.cracks}</b>weak {end.cracks === 1 ? 'backhand' : 'backhands'} forced</li><li><b>{end.best}</b>shots in the longest rally</li></ul>
          <button className="play" type="button" onClick={() => play(end.won ? end.level + 1 : end.level)}>{end.won ? `Round ${end.level + 1}, he’s faster` : 'Play again'}</button></div>}
      </div>
    </div>
  );
}
