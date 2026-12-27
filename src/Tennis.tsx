import { useEffect, useRef, useState } from 'react';
import { Match } from './tennis';
import type { Stage } from './tennisStage';

type Screen = 'start' | 'play' | 'paused' | 'over';
const lineFor = (m: Match) => { const k = m.hits ? m.reads / m.hits : 0; return m.won === 0 ? k >= .7 ? 'You watched him, not just the ball.' : 'You got there. Watch which way he leans and it gets easier.' : k >= .7 ? 'Right reads, tough break. Go again.' : 'He leans before you hit. Stay central, then send the ring the other way.'; };

export default function Tennis() {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), match = useRef(new Match()), at = useRef<Screen>('start'), run = useRef(() => {}), reset = useRef(() => {}), audio = useRef<AudioContext | null>(null), loud = useRef(true);
  const [screen, setScreen] = useState<Screen>('start'), [score, setScore] = useState(['0', '0']), [msg, setMsg] = useState(''), [tip, setTip] = useState(''), [level, setLevel] = useState(1), [sound, setSound] = useState(true), [state, setState] = useState<'loading' | 'ready' | 'none'>('loading'); loud.current = sound;
  const go = (s: Screen) => { at.current = s; setScreen(s); };
  const focus = () => { cv.current?.focus({ preventScroll: true }); run.current(); };
  const play = (lv: number) => {
    match.current = new Match(lv); reset.current(); setLevel(lv); setScore(['0', '0']); setMsg(''); setTip(''); go('play');
    try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* fine without sound */ }
    focus(); const r = box.current!.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) scrollBy({ top: r.top - Math.max(60, (innerHeight - r.height) / 2), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    const c = cv.current!, calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let stage: Stage | null = null, dead = false, raf = 0, last = 0, target = 0, slow = 0, settled = 0, waited = 0, shown = '', said = '', told = '', lessons = 0, seen = false, drawn = 0, nb: AudioBuffer | null = null;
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
      if (e === 'hit') { sfx('hit', m.f?.by === 0 ? 1 : .5); if (m.f?.by === 0 && !(m.level === 1 && lessons <= 2)) m.say = m.f.end ? '' : m.good ? 'Good read' : m.saw ? 'He saw your ring' : ''; } else if (e === 'bounce') sfx('bounce'); else if (e === 'won') { sfx('crowd'); stage?.cheer(); } else if (e === 'lost') sfx('crowd', .4); else if (e === 'over') go('over');
      const s = m.score().join(); if (s !== shown) { shown = s; setScore(m.score()); }
      const [a, b] = m.pts, text = m.phase === 'serve' ? a >= 3 && a > b ? 'Break point' : m.level === 1 && a + b === 1 ? 'Stay central until time slows. He watches your ring.' : '' : m.say; if (text !== said) { said = text; setMsg(text); }
    };
    const frame = (now: number) => {
      raf = 0; if (!stage || !seen) return; const m = match.current, live = playing(), real = Math.min(.05, (now - (last || now)) / 1000); last = now; stage.pace(real); let dt = 0;
      if (live) {
        if (keys.size) target = Math.max(-5, Math.min(5, target + (keys.has('ArrowRight') ? 1 : -1) * real * 9));
        const was = m.aim; m.aim += (target - m.aim) * Math.min(1, real * 22); if (real > 0) m.shake += (Math.abs(m.aim - was) / real - m.shake) * Math.min(1, real * 16);
        // the first two shots wait until the ring is on the right side and steady
        const think = m.deciding(), teach = m.level === 1 && lessons < 2; if (!think) settled = waited = 0; else { waited += real; if (m.aim * m.open() > 1) settled += real; }
        // practice never gets stuck: the ring stays inside the lines, and after six seconds play goes on regardless
        if (teach) m.aim = Math.max(-3.6, Math.min(3.6, m.aim)); const hold = teach && settled < .35 && waited < 6;
        if (think && !told) { told = teach ? m.open() > 0 ? 'He’s leaning left. Move the ring right.' : 'He’s leaning right. Move the ring left.' : 'Aim'; setTip(told); sfx('slow'); }
        if (!think && told) { told = ''; setTip(''); lessons++; }
        dt = real * (think ? hold ? 0 : .4 / Math.max(.55, 1.4 - m.level * .15) : 1); let n = dt; while (n > 0) { const d = Math.min(n, 1 / 120); m.step(d); n -= d; if (m.event) events(); if (!think && m.deciding()) break; } events();
        slow += ((think ? 1 : 0) - slow) * Math.min(1, real * 9);
      } else { slow = 0; if (at.current === 'paused' && drawn > 2) { raf = 0; return; } dt = real; }
      stage.draw(m, live ? dt : at.current === 'paused' ? 0 : dt, slow, null, live); drawn++;
      if (live || (!calm && at.current !== 'paused') || drawn < 3) raf = requestAnimationFrame(frame);
    };
    run.current = () => { if (!raf) { last = 0; drawn = 0; raf = requestAnimationFrame(frame); } };
    const keys = new Set<string>(), pause = () => { keys.clear(); if (playing()) go('paused'); };
    const load = async () => { try { const small = Math.min(innerWidth, c.clientWidth) < 700, { createStage } = await import('./tennisStage'), s = await createStage(c, small, calm); if (dead) return s.dispose(); stage = s; s.size(c.clientWidth, c.clientHeight); setState('ready'); run.current(); } catch (e) { console.warn('The tennis match could not start:', e); if (!dead) setState('none'); } };
    let asked = false; const near = new IntersectionObserver(([e]) => { if (e.isIntersecting && !asked) { asked = true; near.disconnect(); void load(); } }, { rootMargin: '700px' }), io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (e.intersectionRatio < .25) pause(); if (seen) run.current(); }, { threshold: [0, .25, .5] }), ro = new ResizeObserver(() => { if (stage && c.clientWidth) { stage.size(c.clientWidth, c.clientHeight); run.current(); } });
    near.observe(c); io.observe(c); ro.observe(c);
    // the ring follows the mouse, trackpad or finger. The middle of the picture is the middle of the court.
    const move = (e: PointerEvent) => { if (!playing() || !e.isPrimary) return; const r = c.getBoundingClientRect(); target = Math.max(-5, Math.min(5, (e.clientX - r.left - r.width / 2) / (Math.min(r.width, 1000) * .38) * 5)); };
    const down = (e: PointerEvent) => { if (!playing() || !e.isPrimary) return; if (e.pointerType !== 'mouse') { e.preventDefault(); c.setPointerCapture(e.pointerId); move(e); } c.focus({ preventScroll: true }); };
    const kd = (e: KeyboardEvent) => { if (!playing()) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); keys.add(e.key); } else if (e.key === 'Escape') pause(); }, ku = (e: KeyboardEvent) => { keys.delete(e.key); }, blur = () => keys.clear();
    const hide = () => { if (document.hidden) pause(); };
    reset.current = () => { target = 0; lessons = Math.max(lessons, match.current.level > 1 ? 2 : 0); };
    addEventListener('pointermove', move); c.addEventListener('pointerdown', down); c.addEventListener('keydown', kd); c.addEventListener('keyup', ku); c.addEventListener('blur', blur); document.addEventListener('visibilitychange', hide);
    return () => { dead = true; cancelAnimationFrame(raf); near.disconnect(); io.disconnect(); ro.disconnect(); stage?.dispose(); void audio.current?.close(); audio.current = null; removeEventListener('pointermove', move); c.removeEventListener('pointerdown', down); c.removeEventListener('keydown', kd); c.removeEventListener('keyup', ku); c.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', hide); };
  }, []);

  const m = match.current; if (state === 'none') return null;
  return (
    <div className={`tennis ${state} ${tip ? 'think' : ''}`} ref={box}>
      <canvas ref={cv} tabIndex={screen === 'play' ? 0 : -1} role="img" aria-label="Tennis match on a clay court at night. Hold the left or right arrow key to move your aim. The ball is hit automatically." style={{ touchAction: screen === 'play' ? 'none' : 'auto' }} />
      {screen !== 'start' && <div className="tv"><span>You <b>{score[0]}</b></span><span>Him <b>{score[1]}</b></span></div>}
      {screen === 'play' && <button className="snd" type="button" aria-pressed={sound} onClick={() => { setSound(!sound); focus(); }}>{sound ? 'Sound on' : 'Sound off'}</button>}
      {screen === 'play' && <p className="ctl"><b className="fine">Move your mouse or trackpad</b><b className="touch">Drag your finger</b> to aim. The ball goes where the ring is.</p>}
      <p className="call" aria-live="polite">{screen === 'play' ? tip || msg : ''}</p>
      {screen === 'start' && <div className="tstart"><h3>Break his serve.</h3><ol><li><b className="fine">Move your mouse or trackpad</b><b className="touch">Drag your finger</b>to steer the yellow ring. Running and swinging happen on their own.</li><li><b>Wait for time to slow</b>as the ball arrives. See which way he leans.</li><li><b>Send the ring the other way</b>and hold it steady. Near the line wins. Over it is out.</li></ol><button className="play" type="button" disabled={state !== 'ready'} onClick={() => play(1)}>{state === 'ready' ? 'Play' : 'Loading'}</button></div>}
      {screen === 'paused' && <div className="tstart"><h3>Paused.</h3><button className="play" type="button" onClick={() => { go('play'); focus(); }}>Keep playing</button></div>}
      {screen === 'over' && <div className="tstart" role="status"><h3>{m.won === 0 ? 'You broke him.' : 'He holds.'}</h3><p><b>You read him right on {m.reads} of {m.hits} shots.</b> {lineFor(m)}</p><button className="play" type="button" onClick={() => play(m.won === 0 ? level + 1 : level)}>{m.won === 0 ? 'Next round, less time' : 'Play again'}</button></div>}
    </div>
  );
}
