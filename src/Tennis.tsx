import { useEffect, useRef, useState } from 'react';
import { Match } from './tennis';
import type { Stage } from './tennisStage';

const HOLD = 12; // seconds a practice ball waits for you before the match pauses
type Screen = 'start' | 'play' | 'paused' | 'over';
const lineFor = (m: Match) => { const k = m.hits ? m.reads / m.hits : 0; return m.won === 0 ? k >= .7 ? 'You watched him, not just the ball.' : 'You got there. Watch which way he leans and it gets easier.' : k >= .7 ? 'Right reads, tough break. Go again.' : 'He leans before you hit. Stay central, then send the ring the other way.'; };

export default function Tennis() {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), match = useRef(new Match()), at = useRef<Screen>('start'), run = useRef(() => {}), away = useRef(false), reset = useRef(() => {}), audio = useRef<AudioContext | null>(null), loud = useRef(true);
  const [screen, setScreen] = useState<Screen>('start'), [score, setScore] = useState(['0', '0']), [msg, setMsg] = useState(''), [tip, setTip] = useState(''), [level, setLevel] = useState(1), [sound, setSound] = useState(true), [state, setState] = useState<'loading' | 'ready' | 'none'>('loading'); loud.current = sound;
  const go = (s: Screen) => { at.current = s; setScreen(s); };
  const focus = () => { cv.current?.focus({ preventScroll: true }); run.current(); };
  const play = (lv: number) => {
    match.current = new Match(lv); reset.current(); setLevel(lv); setScore(['0', '0']); setMsg(''); setTip(''); away.current = false; go('play');
    try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* fine without sound */ }
    focus(); const r = box.current!.getBoundingClientRect(), bar = document.querySelector<HTMLElement>('.bar')?.offsetHeight ?? 0; if (r.top < bar - 2 || r.bottom > innerHeight + 2) scrollBy({ top: r.top - Math.max(bar, (innerHeight - r.height) / 2), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    const c = cv.current!, calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let stage: Stage | null = null, dead = false, raf = 0, last = 0, target = 0, slow = 0, rate = 1, waited = 0, shown = '', said = '', told = '', lessons = 0, seen = false, drawn = 0, nb: AudioBuffer | null = null;
    const playing = () => at.current === 'play';
    const sfx = (kind: 'hit' | 'bounce' | 'crowd' | 'slow' | 'swish', v = 1) => {
      const ac = audio.current; if (!ac || !loud.current) return; const t = ac.currentTime, out = ac.createGain(); out.connect(ac.destination);
      if (!nb) { nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const tone = (a: number, b: number, len: number, g: number) => { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); q.gain.setValueAtTime(g * v, t); q.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(q).connect(out); o.start(t); o.stop(t + len); };
      const hiss = (f: number, len: number, g: number, rise: number) => { const n = ac.createBufferSource(), b = ac.createBiquadFilter(), q = ac.createGain(); n.buffer = nb; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = .8; q.gain.setValueAtTime(.0001, t); q.gain.exponentialRampToValueAtTime(g * v, t + rise); q.gain.exponentialRampToValueAtTime(.0001, t + len); n.connect(b).connect(q).connect(out); n.start(t); n.stop(t + len); };
      if (kind === 'hit') { tone(430, 150, .09, .5); hiss(1900, .06, .55, .002); } else if (kind === 'swish') hiss(900, .22, .22, .09); else if (kind === 'bounce') hiss(380, .07, .35, .003); else if (kind === 'crowd') { hiss(800, 2, .13, .3); hiss(1700, 1.5, .05, .4); } else tone(95, 48, .5, .3);
    };
    const events = () => {
      const m = match.current, e = m.event; m.event = '';
      if (e === 'hit') { sfx('hit', m.f?.by === 0 ? 1 : .5); if (m.f?.by === 0) m.say = m.f.end ? '' : m.good && m.clean > .75 ? 'Clean, and the right side' : m.good ? 'Right side' : m.clean > .75 ? 'Clean hit' : m.saw ? 'He saw your ring' : ''; } else if (e === 'bounce') sfx('bounce'); else if (e === 'won') { sfx('crowd'); stage?.cheer(); } else if (e === 'lost') sfx('crowd', .4); else if (e === 'over') go('over');
      const s = m.score().join(); if (s !== shown) { shown = s; setScore(m.score()); }
      const [a, b] = m.pts, text = m.phase === 'serve' ? a >= 3 && a > b ? 'Break point' : m.level === 1 && a + b === 1 ? 'Keep the ring central until time slows. He watches it.' : '' : m.say; if (text !== said) { said = text; setMsg(text); }
    };
    const frame = (now: number) => {
      raf = 0; if (!stage || !seen) return; const m = match.current, live = playing(), real = Math.min(.05, (now - (last || now)) / 1000); last = now; stage.pace(real); let dt = 0;
      if (live) {
        if (keys.size) target = Math.max(-4.7, Math.min(4.7, target + (keys.has('ArrowRight') ? 1 : -1) * real * 9));
        const was = m.aim; m.aim += (target - m.aim) * (1 - Math.exp(-real * 40)); if (real > 0) m.shake += (Math.abs(m.aim - was) / real - m.shake) * Math.min(1, real * 16);
        // practice balls wait for your swing. A match nobody is playing pauses itself.
        const think = m.deciding(), teach = m.level === 1 && lessons < 2, hold = teach && think && m.left() < .12; waited = hold ? waited + real : 0;
        if (waited > HOLD || m.missed > 1) { m.missed = 0; waited = 0; pause(true); raf = requestAnimationFrame(frame); return; }
        if (think && !told) { told = teach ? m.open() > 0 ? `He’s leaning left. Aim right, then ${tap()}.` : `He’s leaning right. Aim left, then ${tap()}.` : 'Swing'; setTip(told); sfx('slow'); }
        if (!think && told) { told = ''; setTip(''); lessons++; }
        // time: slow while you choose, quick once you swing, slow again as the strings meet the ball
        const to = m.f && m.f.by === 1 && !m.f.end ? m.contact() - m.t : 9, meet = m.swung && to < .13 || m.f?.by === 0 && m.hits > 0 && m.t < .1, want = hold ? 0 : think ? .37 / Math.max(.55, 1.45 - m.level * .15) : meet ? .42 : 1; rate = think || hold ? want : rate + (want - rate) * Math.min(1, real * 16);
        dt = real * rate; let n = dt; while (n > 0) { const d = Math.min(n, 1 / 120); m.step(d); n -= d; if (m.event) events(); if (!think && m.deciding()) break; } events();
        slow += ((think || meet ? 1 : 0) - slow) * Math.min(1, real * 9);
      } else { slow = 0; if (at.current === 'paused' && drawn > 2) { raf = 0; return; } dt = real; }
      stage.draw(m, live ? dt : at.current === 'paused' ? 0 : dt, slow, null, live); drawn++;
      if (live || (!calm && at.current !== 'paused') || drawn < 3) raf = requestAnimationFrame(frame);
    };
    run.current = () => { if (!raf) { last = 0; drawn = 0; raf = requestAnimationFrame(frame); } };
    const keys = new Set<string>(), pause = (idle = false) => { keys.clear(); if (playing()) { away.current = idle; go('paused'); } }, tap = () => touch ? 'let go' : 'click';
    let touch = matchMedia('(pointer:coarse)').matches;
    const swing = () => { const m = match.current; if (!playing()) return; if (m.swingNow()) { sfx('swish'); return; } if (m.phase === 'rally' && m.f?.by === 1 && !m.f.end && !m.swung && m.t < m.contact()) m.say = 'Wait until time slows'; };
    const load = async () => { try { const small = Math.min(innerWidth, c.clientWidth) < 700, { createStage } = await import('./tennisStage'), s = await createStage(c, small, calm); if (dead) return s.dispose(); stage = s; s.size(c.clientWidth, c.clientHeight); setState('ready'); run.current(); } catch (e) { console.warn('The tennis match could not start:', e); if (!dead) setState('none'); } };
    let asked = false; const near = new IntersectionObserver(([e]) => { if (e.isIntersecting && !asked) { asked = true; near.disconnect(); void load(); } }, { rootMargin: '700px' }), io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (e.intersectionRatio < .25) pause(); if (seen) run.current(); }, { threshold: [0, .25, .5] }), ro = new ResizeObserver(() => { if (stage && c.clientWidth) { stage.size(c.clientWidth, c.clientHeight); run.current(); } });
    near.observe(c); io.observe(c); ro.observe(c);
    // The ring follows how far the mouse, trackpad or finger moves, not where the pointer is. So there is no dead area at the sides:
    // it turns back the moment you do. Near the edge of the window each step counts for more, so it always reaches the side line.
    const EDGE = 4.7; let from: number | null = null;
    const move = (e: PointerEvent) => {
      if (!playing() || !e.isPrimary) { from = null; return; } const x = e.clientX, r = c.getBoundingClientRect(); if (from === null) { from = x; return; }
      const dx = x - from, d = Math.sign(dx); if (!d) return; const room = Math.max(1, d > 0 ? innerWidth - 2 - from : from - 1), need = EDGE - target * d, gain = Math.max(EDGE / Math.min(420, r.width * .36), Math.min(.06, need / room)); from = x; target = Math.max(-EDGE, Math.min(EDGE, target + dx * gain));
    };
    const down = (e: PointerEvent) => { if (!playing() || !e.isPrimary) return; touch = e.pointerType !== 'mouse'; if (touch) { from = e.clientX; const r = c.getBoundingClientRect(); target = Math.max(-EDGE, Math.min(EDGE, (e.clientX - r.left - r.width / 2) / (r.width * .4) * EDGE)); } else move(e); if (touch) { e.preventDefault(); c.setPointerCapture(e.pointerId); } else if (e.button === 0) { match.current.aim = target; swing(); } c.focus({ preventScroll: true }); };
    const up = (e: PointerEvent) => { if (touch && e.isPrimary && playing()) { move(e); match.current.aim = target; swing(); } }; // on a phone, letting go is the swing
    const kd = (e: KeyboardEvent) => { if (!playing()) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); keys.add(e.key); } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') { e.preventDefault(); if (!e.repeat) swing(); } else if (e.key === 'Escape') pause(); }, ku = (e: KeyboardEvent) => { keys.delete(e.key); }, blur = () => keys.clear();
    const hide = () => { if (document.hidden) pause(); };
    reset.current = () => { target = 0; from = null; rate = 1; lessons = Math.max(lessons, match.current.level > 1 ? 2 : 0); };
    addEventListener('pointermove', move); c.addEventListener('pointerdown', down); c.addEventListener('pointerup', up); c.addEventListener('keydown', kd); c.addEventListener('keyup', ku); c.addEventListener('blur', blur); document.addEventListener('visibilitychange', hide);
    return () => { dead = true; cancelAnimationFrame(raf); near.disconnect(); io.disconnect(); ro.disconnect(); stage?.dispose(); void audio.current?.close(); audio.current = null; removeEventListener('pointermove', move); c.removeEventListener('pointerdown', down); c.removeEventListener('pointerup', up); c.removeEventListener('keydown', kd); c.removeEventListener('keyup', ku); c.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', hide); };
  }, []);

  const m = match.current; if (state === 'none') return null;
  return (
    <div className={`tennis ${state} ${tip ? 'think' : ''}`} ref={box}>
      <canvas ref={cv} tabIndex={screen === 'play' ? 0 : -1} role="img" aria-label="Tennis match on a clay court at night. Hold the left or right arrow key to move your aim, and press the space bar to swing when time slows." style={{ touchAction: screen === 'play' ? 'none' : 'auto' }} />
      {screen !== 'start' && <div className="tv"><span>You <b>{score[0]}</b></span><span>Him <b>{score[1]}</b></span></div>}
      {screen === 'play' && <button className="snd" type="button" aria-pressed={sound} onClick={() => { setSound(!sound); focus(); }}>{sound ? 'Sound on' : 'Sound off'}</button>}
      {screen === 'play' && <p className="ctl"><b className="fine">Move your mouse or trackpad</b><b className="touch">Drag your finger</b> to aim. <b className="fine">Click</b><b className="touch">Let go</b> to swing when time slows.</p>}
      <p className="call" aria-live="polite">{screen === 'play' ? tip || msg : ''}</p>
      {screen === 'start' && <div className="tstart"><h3>Break his serve.</h3><ol><li><b className="fine">Move to aim</b><b className="touch">Drag to aim</b>The ball goes where the yellow ring is. Keep it central for now, because he watches it.</li><li><b>Time slows as the ball arrives</b>See which way he leans, then send the ring the other way.</li><li><b className="fine">Click to swing</b><b className="touch">Let go to swing</b>Wait for the outer circle to turn green for the cleanest hit. No swing, no shot.</li></ol><button className="play" type="button" disabled={state !== 'ready'} onClick={() => play(1)}>{state === 'ready' ? 'Play' : 'Loading'}</button></div>}
      {screen === 'paused' && <div className="tstart"><h3>{away.current ? 'Your turn.' : 'Paused.'}</h3>{away.current && <p>He is waiting for you. <span className="fine">Click</span><span className="touch">Let go</span> when time slows to swing.</p>}<button className="play" type="button" onClick={() => { go('play'); focus(); }}>Keep playing</button></div>}
      {screen === 'over' && <div className="tstart" role="status"><h3>{m.won === 0 ? 'You broke him.' : 'He holds.'}</h3><p><b>You read him right on {m.reads} of {m.hits} shots.</b> {lineFor(m)}</p><button className="play" type="button" onClick={() => play(m.won === 0 ? level + 1 : level)}>{m.won === 0 ? 'Next round, less time' : 'Play again'}</button></div>}
    </div>
  );
}
