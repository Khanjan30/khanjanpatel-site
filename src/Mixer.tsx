import { useEffect, useRef, useState } from 'react';
// Two short original loops, made in the browser. Track two starts out of time; the visitor lines it up.
const STEP = 60 / 122 / 4; // 122 beats a minute, sixteenth notes
export default function Mixer() {
  const [on, setOn] = useState(false), [off, setOff] = useState(-150), late = useRef(off); late.current = off;
  const [beat, setBeat] = useState(-1), kill = useRef<() => void>(() => {});
  const start = () => {
    const c = new AudioContext(), out = c.createGain(), comp = c.createDynamicsCompressor(); out.gain.value = .55; out.connect(comp).connect(c.destination);
    const noise = c.createBuffer(1, c.sampleRate / 4, c.sampleRate), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const env = (t: number, v: number, d: number) => { const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); g.connect(out); return g; };
    const drop = (t: number, a: number, b: number, v: number, d: number) => { const o = c.createOscillator(); o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + d * .5); o.connect(env(t, v, d)); o.start(t); o.stop(t + d); };
    const hiss = (t: number, f: number, v: number, d: number) => { const n = c.createBufferSource(), h = c.createBiquadFilter(); n.buffer = noise; h.type = 'highpass'; h.frequency.value = f; n.connect(h).connect(env(t, v, d)); n.start(t); n.stop(t + d); };
    const note = (t: number, f: number, type: OscillatorType, cut: number, v: number, d: number) => { const o = c.createOscillator(), l = c.createBiquadFilter(); o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.Q.value = 5; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(cut / 5, t + d); o.connect(l).connect(env(t, v, d)); o.start(t); o.stop(t + d); };
    const hz = (n: number) => 440 * 2 ** ((n - 69) / 12), ROOT = [45, 45, 41, 43], ARP = [0, 12, 15, 19, 12, 22, 19, 15];
    let k = 0, next = c.currentTime + .1; const marks: [number, number][] = [];
    const timer = setInterval(() => {
      while (next < c.currentTime + .13) {
        const i = k % 16, bar = ROOT[Math.floor(k / 16) % 4], a = next + .24, b = a + late.current / 1000;
        if (i % 4 === 0) { drop(a, 150, 46, .95, .34); marks.push([a, i / 4]); }
        hiss(a, 8000, i % 4 === 2 ? .16 : .06, .05);
        if ([3, 6, 10, 13, 14].includes(i)) drop(a, i % 2 ? 330 : 250, i % 2 ? 215 : 165, .32, .17);
        if (i % 4 === 0) hiss(b, 1800, i % 8 === 4 ? .4 : .16, .13);
        if (i % 4 === 2) note(b, hz(bar - 12), 'sawtooth', 620, .5, .2);
        note(b, hz(bar + 12 + ARP[(k * 3) % 8]), 'square', 2600, i % 4 === 0 ? .15 : .085, .22);
        next += STEP; k++;
      }
      while (marks.length && marks[0][0] <= c.currentTime) setBeat(marks.shift()![1]);
    }, 20);
    const hide = () => document.hidden && kill.current(); document.addEventListener('visibilitychange', hide);
    kill.current = () => { clearInterval(timer); c.close(); document.removeEventListener('visibilitychange', hide); kill.current = () => {}; setOn(false); setBeat(-1); }; setOn(true);
  };
  useEffect(() => () => kill.current(), []);
  const gap = Math.abs(off), lock = gap <= 12;
  const row = (shift: number, cls: string) => <g className={cls}>{Array.from({ length: 9 }, (_, i) => <rect key={i} className={(i + 3) % 4 === beat && on ? 'hit' : ''} x={i * 125 - 8 + shift} y={cls === 'a' ? 6 : 74} width="16" height="60" rx="4" />)}</g>;
  return (
    <div className={`mixer ${lock ? 'lock' : ''}`}>
      <div className="mhead"><h3>Bring the second track in on the beat.</h3><button className="play" type="button" onClick={() => on ? kill.current() : start()}>{on ? 'Stop' : 'Play both tracks'}</button></div>
      <svg viewBox="0 0 1000 140" preserveAspectRatio="none" aria-hidden="true">{row(0, 'a')}{row(off / 492 * 125, 'b')}</svg>
      <input type="range" min="-220" max="220" step="2" value={off} aria-label="Timing of the second track" aria-valuetext={lock ? 'On the beat' : `${gap} thousandths of a second ${off < 0 ? 'early' : 'late'}`} onChange={e => setOff(+e.target.value)} />
      <p aria-live="polite"><b>{lock ? 'Locked in.' : off < 0 ? 'Too early.' : 'Too late.'}</b> {lock ? 'That’s the whole craft.' : 'Slide until the bars line up. Sound helps.'}</p>
    </div>
  );
}
