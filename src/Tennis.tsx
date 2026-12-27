import { useEffect, useRef, useState } from 'react';
import { Match } from './tennis';
import type { Stage } from './tennisStage';

type Screen = 'start' | 'play' | 'paused' | 'over';
const lineFor = (m: Match) => { const k = m.hits ? m.reads / m.hits : 0; return m.won === 0 ? k >= .7 ? 'You watched him, not just the ball.' : 'You got there. Watch which way he leans and it gets easier.' : k >= .7 ? 'Right reads, tough break. Go again.' : 'He leans before you hit. Send it the other way.'; };

export default function Tennis() {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), match = useRef(new Match()), at = useRef<Screen>('start'), run = useRef(() => {}), audio = useRef<AudioContext | null>(null), loud = useRef(true);
  const [screen, setScreen] = useState<Screen>('start'), [score, setScore] = useState(['0', '0']), [msg, setMsg] = useState(''), [tip, setTip] = useState(''), [level, setLevel] = useState(1), [sound, setSound] = useState(true), [state, setState] = useState<'loading' | 'ready' | 'none'>('loading'); loud.current = sound;
  const go = (s: Screen) => { at.current = s; setScreen(s); };
  const focus = () => { cv.current?.focus({ preventScroll: true }); run.current(); };
  const play = (lv: number) => {
    match.current = new Match(lv); setLevel(lv); setScore(['0', '0']); setMsg(''); setTip(''); go('play');
    try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* fine without sound */ }
    focus(); const r = box.current!.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) scrollBy({ top: r.top - Math.max(60, (innerHeight - r.height) / 2), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    const c = cv.current!, calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let stage: Stage | null = null, dead = false, raf = 0, last = 0, aim: number | null = null, slow = 0, shown = '', said = '', told = '', lessons = 0, seen = false, drawn = 0, nb: AudioBuffer | null = null;
    const playing = () => at.current === 'play';
    const sfx = (kind: 'hit' | 'bounce' | 'crowd' | 'slow', v = 1) => {
      const ac = audio.current; if (!ac || !loud.current) return; const t = ac.currentTime, out = ac.createGain(); out.connect(ac.destination);
      if (!nb) { nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const tone = (a: number, b: number, len: number, g: number) => { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); q.gain.setValueAtTime(g * v, t); q.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(q).connect(out); o.start(t); o.stop(t + len); };
      const hiss = (f: number, len: number, g: number, rise: number) => { const n = ac.createBufferSource(), b = ac.createBiquadFilter(), q = ac.createGain(); n.buffer = nb; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = .8; q.gain.setValueAtTime(.0001, t); q.gain.exponentialRampToValueAtTime(g * v, t + rise); q.gain.exponentialRampToValueAtTime(.0001, t + len); n.connect(b).connect(q).connect(out); n.start(t); n.stop(t + len); };
      if (kind === 'hit') { tone(430, 150, .09, .5); hiss(1900, .06, .55, .002); } else if (kind === 'bounce') hiss(380, .07, .35, .003); else if (kind === 'crowd') { hiss(800, 2, .13, .3); hiss(1700, 1.5, .05, .4); } else tone(95, 48, .5, .3);
    };
    const events = () => {
      const m = match.current, e = m.event; m.event = '';
      if (e === 'hit') { sfx('hit', m.f?.by === 0 ? 1 : .5); if (m.f?.by === 0 && !(m.level === 1 && lessons <= 2)) m.say = m.good ? 'Good read' : 'He was waiting'; } else if (e === 'bounce') sfx('bounce'); else if (e === 'won') { sfx('crowd'); stage?.cheer(); } else if (e === 'lost') sfx('crowd', .4); else if (e === 'over') go('over');
      const s = m.score().join(); if (s !== shown) { shown = s; setScore(m.score()); }
      const [a, b] = m.pts, text = m.phase === 'serve' ? a >= 3 && a > b ? 'Break point' : '' : m.say; if (text !== said) { said = text; setMsg(text); }
    };
    const frame = (now: number) => {
      raf = 0; if (!stage || !seen) return; const m = match.current, live = playing(), real = Math.min(.05, (now - (last || now)) / 1000); last = now; stage.pace(real); let dt = 0;
      if (live) {
        const think = m.deciding(), teach = m.level === 1 && lessons < 2; if (think && !told) { told = teach ? m.open() > 0 ? 'He’s leaning left. Tap right.' : 'He’s leaning right. Tap left.' : 'Your shot'; setTip(told); sfx('slow'); }
        if (!think && told) { told = ''; setTip(''); lessons++; }
        dt = real * (think ? teach ? .02 : Math.min(.6, .17 + m.level * .055) : 1); let n = dt; while (n > 0) { const d = Math.min(n, 1 / 120); m.step(d); n -= d; if (m.event) events(); if (!think && m.deciding()) break; } events();
        slow += ((think ? 1 : 0) - slow) * Math.min(1, real * 9);
      } else { slow = 0; if (at.current === 'paused' && drawn > 2) { raf = 0; return; } dt = real; }
      stage.draw(m, live ? dt : at.current === 'paused' ? 0 : dt, slow, aim, live); drawn++;
      if (live || (!calm && at.current !== 'paused') || drawn < 3) raf = requestAnimationFrame(frame);
    };
    run.current = () => { if (!raf) { last = 0; drawn = 0; raf = requestAnimationFrame(frame); } };
    const pause = () => { if (playing()) go('paused'); };
    const load = async () => { try { const small = Math.min(innerWidth, c.clientWidth) < 700, { createStage } = await import('./tennisStage'), s = await createStage(c, small, calm); if (dead) return s.dispose(); stage = s; s.size(c.clientWidth, c.clientHeight); setState('ready'); run.current(); } catch (e) { console.warn('The tennis match could not start:', e); if (!dead) setState('none'); } };
    let asked = false; const near = new IntersectionObserver(([e]) => { if (e.isIntersecting && !asked) { asked = true; near.disconnect(); void load(); } }, { rootMargin: '700px' }), io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (e.intersectionRatio < .25) pause(); if (seen) run.current(); }, { threshold: [0, .25, .5] }), ro = new ResizeObserver(() => { if (stage && c.clientWidth) { stage.size(c.clientWidth, c.clientHeight); run.current(); } });
    near.observe(c); io.observe(c); ro.observe(c);
    const where = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return stage ? stage.aimAt((e.clientX - r.left) / r.width * 2 - 1) : 0; };
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') aim = where(e); }, leave = () => { aim = null; };
    // anywhere on a side counts, so a thumb never has to land on the far court
    const pick = (x: number) => { const m = match.current; m.choose(Math.sign(x || 1) * Math.min(3.2, Math.max(1.6, Math.abs(x)))); events(); };
    const down = (e: PointerEvent) => { if (!playing() || !e.isPrimary || e.button) return; e.preventDefault(); c.focus({ preventScroll: true }); pick(where(e)); };
    const kd = (e: KeyboardEvent) => { if (!playing()) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); if (!e.repeat) pick(e.key === 'ArrowLeft' ? -3.2 : 3.2); } else if (e.key === 'Escape') pause(); };
    const hide = () => { if (document.hidden) pause(); };
    c.addEventListener('pointermove', move); c.addEventListener('pointerleave', leave); c.addEventListener('pointerdown', down); c.addEventListener('keydown', kd); document.addEventListener('visibilitychange', hide);
    return () => { dead = true; cancelAnimationFrame(raf); near.disconnect(); io.disconnect(); ro.disconnect(); stage?.dispose(); void audio.current?.close(); audio.current = null; c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); c.removeEventListener('pointerdown', down); c.removeEventListener('keydown', kd); document.removeEventListener('visibilitychange', hide); };
  }, []);

  const m = match.current; if (state === 'none') return null;
  return (
    <div className={`tennis ${state} ${tip ? 'think' : ''}`} ref={box}>
      <canvas ref={cv} tabIndex={screen === 'play' ? 0 : -1} role="img" aria-label="Tennis match on a clay court at night. Press the left or right arrow key to choose where to hit the ball." style={{ touchAction: screen === 'play' ? 'manipulation' : 'auto' }} />
      {screen !== 'start' && <div className="tv"><span>You <b>{score[0]}</b></span><span>Him <b>{score[1]}</b></span></div>}
      {screen === 'play' && <button className="snd" type="button" aria-pressed={sound} onClick={() => { setSound(!sound); focus(); }}>{sound ? 'Sound on' : 'Sound off'}</button>}
      <svg className="way l" viewBox="0 0 24 48" aria-hidden="true"><path d="M20 4L4 24L20 44" /></svg><svg className="way r" viewBox="0 0 24 48" aria-hidden="true"><path d="M4 4L20 24L4 44" /></svg>
      <p className="call" aria-live="polite">{screen === 'play' ? tip || msg : ''}</p>
      {screen === 'start' && <div className="tstart"><h3>Break his serve.</h3><p>Time slows when the ball reaches you. See which way he leans, then tap the other side.</p><button className="play" type="button" disabled={state !== 'ready'} onClick={() => play(1)}>{state === 'ready' ? 'Play' : 'Loading'}</button></div>}
      {screen === 'paused' && <div className="tstart"><h3>Paused.</h3><button className="play" type="button" onClick={() => { go('play'); focus(); }}>Keep playing</button></div>}
      {screen === 'over' && <div className="tstart" role="status"><h3>{m.won === 0 ? 'You broke him.' : 'He holds.'}</h3><p><b>You read him right on {m.reads} of {m.hits} shots.</b> {lineFor(m)}</p><button className="play" type="button" onClick={() => play(m.won === 0 ? level + 1 : level)}>{m.won === 0 ? 'Next round, less time' : 'Play again'}</button></div>}
    </div>
  );
}
