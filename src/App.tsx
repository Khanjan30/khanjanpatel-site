import { useEffect, useRef, useState } from 'react';
import { NumberTicker } from '@/components/motion/number-ticker';
import City, { isDark } from './City';
import Field from './Field';
import Tennis from './Tennis';
import { hourInNewYork, isYesterday, longDate, shortDate, useGrid, winterHour, type Grid } from './useGrid';
import { useSettle } from './useSettle';
import { earlier, recent, type Project } from './data/projects';

const at = (v: number[], h: number) => { const i = Math.min(22, Math.floor(h)); return v[i] + (v[i + 1] - v[i]) * Math.min(1, h - i); };
const clock = (h: number) => { const m = Math.round(h * 60), H = Math.floor(m / 60) % 24; return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
// The day in a few chapters, worked out from that day's own numbers. One caption per chapter, so there is time to read it.
type Chapter = { from: number; to: number; name: string; text: string };
const chapters = (v: number[]): Chapter[] => {
  const hi = Math.max(...v), top = v.indexOf(hi), low = v.indexOf(Math.min(...v.slice(0, 12))), mw = (n: number) => (Math.round(n / 100) * 100).toLocaleString('en-US');
  const hr = (i: number) => clock(i).replace(':00', '');
  const wake = Math.max(low + 1, v.findIndex((n, i) => i > low && n > v[low] * 1.02) - .5);
  const night = { name: 'Overnight', text: `New York uses the least power around ${hr(low)}.` }, late = { name: 'Evening', text: `Lights go off. By 11 PM, demand is ${mw(hi - v[23])} megawatts below the peak.` };
  const peak = { name: 'Peak hours', text: `Demand tops out at ${mw(hi)} megawatts around ${hr(top)}. These are the hardest hours to supply.` };
  const list: [number, { name: string; text: string }][] = top >= 13
    ? [[0, night], [wake, { name: 'Morning', text: `The state wakes up and needs ${mw(v[Math.min(10, top - 3)] - v[low])} more megawatts by ${hr(Math.min(10, top - 3))}.` }], [Math.min(10.5, top - 2.5), { name: 'Daytime', text: 'Homes, shops and offices keep demand high.' }], [top - 1.5, peak], [Math.min(21.5, top + 1.75), late]]
    : [[0, night], [Math.max(1, top - 1.5), peak], [top + 1.75, { name: 'Daytime', text: 'Homes, shops and offices keep demand high.' }], [18, late]];
  return list.map(([from, c], i) => ({ ...c, from, to: list[i + 1]?.[0] ?? 23 }));
};
const line = (v: number[], x: (i: number) => number, y: (n: number) => number) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('');

function Hero({ grid }: { grid: Grid }) {
  const { actual, date } = grid, lo = Math.min(...actual), hi = Math.max(...actual);
  const [picked, setH] = useState<number | null>(null), [clockNow, setClock] = useState(hourInNewYork), h = picked ?? clockNow, // opens at the current New York time, on yesterday's numbers
     sky = winterHour(h, date), [playing, setPlaying] = useState(false);
  useEffect(() => { const t = setInterval(() => setClock(hourInNewYork()), 2000); return () => clearInterval(t); }, []);
  const day = chapters(actual), now = [...day].reverse().find(c => h >= c.from) ?? day[0];
  useEffect(() => { // every chapter stays up at least five seconds, however short it is
    if (!playing) return;
    let raf = 0, last = 0, n = picked === null || h >= 22.9 ? 0 : h;
    const step = (t: number) => {
      const c = [...day].reverse().find(c => n >= c.from) ?? day[0];
      if (last) n += Math.min(100, t - last) / Math.max(5000, (c.to - c.from) * 950) * (c.to - c.from);
      last = t; if (n >= 23) { setH(23); setPlaying(false); return; } setH(n); raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [playing]);
  const x = (i: number) => i / 23 * 1000, y = (n: number) => 66 - (n - lo) / (hi - lo) * 58, shown = playing ? Math.floor(h) : h, mw = Math.round(at(actual, shown) / 10) * 10; // while playing, the numbers tick once an hour
  return (
    <header id="top" className={`hero ${isDark(sky) ? 'dark' : ''}`}>
      <City hour={sky} load={(at(actual, h) - lo) / (hi - lo)} />
      <div className="wrap copy w-full">
        <h1>I work on what happens at the peak.</h1>
        <p className="big">I’m Khanjan Patel, a Cornell Tech MBA student. I find the pattern early, then build something useful with it.</p>
      </div>
      <div className="dial"><div className="wrap">
        <div className="row">
          <div className="now">
            <div><span className="t">{clock(shown)}</span><small>{isYesterday(date) ? 'Yesterday, ' : ''}{shortDate(date)}</small></div>
            <div><span className="mw"><NumberTicker value={mw} locale="en-US" duration={.35} animateOnMount={false} startOnView={false} /> megawatts</span><small>New York State’s real demand</small></div>
          </div>
          <p className="say" key={now.name}><b>{now.name}</b>{now.text}</p>
          <button className="play" type="button" onClick={() => setPlaying(p => !p)}>{playing ? 'Pause' : <>Play<i> the day</i></>}</button>
        </div>
        <div className="track">
          <svg viewBox="0 0 1000 74" preserveAspectRatio="none" aria-hidden="true">
            <path d={`${line(actual, x, y)}L1000 74L0 74Z`} fill="#4b2a86" /><path d={line(actual, x, y)} fill="none" stroke="#ffd43d" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            <line x1={x(h)} x2={x(h)} y1="0" y2="74" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <line x1={x(h)} x2={x(h)} y1={y(at(actual, h))} y2={y(at(actual, h))} stroke="#fff" strokeWidth="20" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <input type="range" min="0" max="23" step="any" value={h} aria-label="Hour of the day" aria-valuetext={`${clock(h)}, ${mw} megawatts`} onChange={e => { setPlaying(false); setH(Math.round(+e.target.value * 4) / 4); }} />
        </div>
        <div className="hrs"><span>Midnight</span><span>Drag to change the hour</span><span>11 PM</span></div>
      </div></div>
    </header>
  );
}

function Chart({ grid }: { grid: Grid }) {
  const { actual, mine, operator, date, record } = grid, r = record[record.length - 1], gap = Math.abs(r.mine - r.operator).toFixed(1);
  const box = useRef<SVGSVGElement>(null), [[W, H], size] = useState([1000, 380]);
  useEffect(() => { const ro = new ResizeObserver(() => box.current && size([box.current.clientWidth, box.current.clientHeight])); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  const all = [...actual, ...mine, ...operator], a = Math.min(...all), b = Math.max(...all);
  const x = (i: number) => i / 23 * W, y = (n: number) => 14 + (1 - (n - a) / (b - a)) * (H - 54);
  return (
    <figure className="fig">
      <h3 className="figday">{isYesterday(date) ? 'Yesterday: ' : ''}{longDate(date)}</h3>
      <div className="key"><span><i style={{ borderColor: '#1c1440' }} />What happened</span><span><i style={{ borderColor: '#d63518' }} />My forecast</span><span><i style={{ borderColor: '#6b6591', borderTopStyle: 'dotted' }} />Grid operator’s forecast</span></div>
      <svg ref={box} role="img" aria-label={`New York State electricity demand on ${longDate(date)}. It peaked at ${Math.max(...actual).toLocaleString('en-US')} megawatts. My forecast peak was ${Math.max(...mine).toLocaleString('en-US')} and the grid operator's was ${Math.max(...operator).toLocaleString('en-US')}.`}>
        <path d={line(operator, x, y)} fill="none" stroke="#6b6591" strokeWidth="4" strokeDasharray="1 9" strokeLinecap="round" />
        <path d={line(actual, x, y)} fill="none" stroke="#1c1440" strokeWidth="7" strokeLinejoin="round" />
        <path d={line(mine, x, y)} fill="none" stroke="#d63518" strokeWidth="4" strokeLinejoin="round" />
        {[[0, 'Midnight', 'start'], [6, '6 AM', 'middle'], [12, 'Noon', 'middle'], [17, '5 PM', 'middle'], [23, '11 PM', 'end']].map(([i, t, an]) => <text key={t} x={x(+i)} y={H - 4} textAnchor={an as 'start'}>{t}</text>)}
      </svg>
      <figcaption className="cap">{r.mine === r.operator ? 'A tie.' : `${r.mine < r.operator ? 'My forecast' : 'The operator’s forecast'} was closer, by ${gap} percentage points.`} Both forecasts were made the day before. New results every morning.</figcaption>
    </figure>
  );
}

// Rows with their own section jump to it. The others open in place.
const List = ({ items, small }: { items: Project[]; small?: boolean }) => (
  <ul className={`list ${small ? 'small' : ''}`}>{items.map(p => {
    const inner = <><h3>{p.name}</h3><p>{p.line}</p><span className="st">{p.status}</span><svg className="mk" viewBox="0 0 20 20" aria-hidden="true">{p.jump ? <path d="M10 2V17M4 11L10 17L16 11" /> : <><path d="M2 10H18" /><path className="v" d="M10 2V18" /></>}</svg></>;
    return <li key={p.name}>{p.jump ? <a className="rowl" href={`#${p.jump}`}>{inner}</a> : <details><summary className="rowl">{inner}</summary>
      <div className="more"><p>{p.what}</p><div><h4>What I did</h4><p>{p.did}</p></div><div><h4>Where it stands</h4><p>{p.result}</p></div>{p.link && <a className="go" href={p.link}>{p.linkText}</a>}</div></details>}</li>;
  })}</ul>
);

const STAGES = [
  { name: 'Before', tag: 'Mitigation', head: 'Fix what matters most.', text: 'See which upgrades to do first, and find grants or loans that could help pay for them.' },
  { name: 'During', tag: 'Safety and documents', head: 'People safe. Records safe.', text: 'Owners can focus on their residents, because property, insurance and financial records are already in one place.' },
  { name: 'After', tag: 'Financial recovery', head: 'Get back on your feet.', text: 'Document the damage, then find and apply for the recovery funding that fits.' },
];

function Storm() {
  const [s, setS] = useState(1), lit = (r: number, c: number) => s === 0 ? (r * 3 + c * 5) % 4 !== 0 : s === 1 ? (r + c) % 5 === 0 : (r * 2 + c) % 3 !== 0;
  return (
    <div className="storm">
      <svg viewBox="0 0 520 400" role="img" aria-label={`An apartment building ${['on a calm evening, with flood barriers and a raised generator', 'in heavy rain, with water rising against flood barriers', 'after the storm, with the water gone and the lights back on'][s]}`}>
        {s === 1 && <g className="rain" stroke="#9fe0dc" strokeWidth="3" strokeLinecap="round">{Array.from({ length: 60 }, (_, i) => { const x = Math.round((i * .618034 % 1) * 560), y = Math.round(i / 60 * 350) - 20; return <path key={i} d={`M${x} ${y}l-9 24`} />; })}</g>}
        {s !== 1 && <circle cx="440" cy="74" r="30" fill={s === 2 ? '#ffd43d' : '#f3ead9'} />}
        <path d="M150 366V96H370V366Z" fill="#06262f" /><path d="M140 84H380V98H140Z" fill="#ffc2a6" />
        <path d="M296 52H352V84H296Z" fill="#ffd43d" /><path d="M326 57L313 71H323L319 81L335 66H325Z" fill="#06262f" />
        {Array.from({ length: 24 }, (_, i) => { const r = Math.floor(i / 4), c = i % 4; return <rect key={i} x={172 + c * 48} y={116 + r * 37} width="30" height="22" fill={lit(r, c) ? '#ffd43d' : '#17505c'} />; })}
        <path d="M242 366V338H278V366Z" fill="#ffc2a6" />
        <path d="M0 366H520V400H0Z" fill="#052029" />
        {s === 1 && <path className="flood" d="M0 342Q32 332 65 342T130 342V400H0ZM390 342Q422 332 455 342T520 342V400H390Z" fill="#4fb8b4" />}
        <path d="M118 330H134V372H118ZM386 330H402V372H386Z" fill="#ffd43d" />
      </svg>
      <div>
        <div className="tabs3" role="group" aria-label="Stage of a disaster">{STAGES.map((x, i) => <button key={x.name} type="button" aria-pressed={i === s} onClick={() => setS(i)}><b>{x.tag}</b><span>{x.name}</span></button>)}</div>
        <div aria-live="polite"><h3>{STAGES[s].head}</h3><p className="big">{STAGES[s].text}</p></div>
      </div>
    </div>
  );
}

const HOURS: Record<string, number> = { top: 6, morning: 8, midday: 12, projects: 15, peak: 17, resilus: 19, evening: 21, contact: 23 };

export default function App() {
  useSettle(); const grid = useGrid(), { record } = grid, days = record.slice(-28);
  const [t, setT] = useState(6), [inHero, setInHero] = useState(true), [copied, setCopied] = useState('Copy email');
  useEffect(() => { // the clock in the top bar follows the page
    const els = Object.keys(HOURS).map(id => document.getElementById(id)!);
    const on = () => { const m = innerHeight * .45; let i = 0; els.forEach((e, k) => { if (e.getBoundingClientRect().top <= m) i = k; }); setInHero(i === 0); const r = els[i].getBoundingClientRect(), f = Math.min(1, Math.max(0, (m - r.top) / r.height)), a = HOURS[els[i].id], b = HOURS[els[i + 1]?.id] ?? 23.75; setT(Math.round((a + (b - a) * f) * 4) / 4); };
    on(); addEventListener('scroll', on, { passive: true }); return () => removeEventListener('scroll', on);
  }, []);
  const city = record.filter(r => r.cityMine < r.cityOperator).length, won = record.filter(r => r.mine < r.operator).length, avg = (k: 'mine' | 'operator') => (record.reduce((s, r) => s + r[k], 0) / record.length).toFixed(1);
  const mail = 'khanjanp3003@gmail.com';
  return (<>
    <nav className="bar" aria-label="Main"><div className="wrap">
      <a className="me" href="#top">Khanjan Patel</a><a className="path" href="#morning">Path</a><a href="#projects">Projects</a><a href="#contact">Contact</a><span className="clock" aria-hidden="true" style={{ visibility: inHero ? 'hidden' : undefined }}>{clock(t)}</span>
    </div></nav>
    <main>
      <Hero grid={grid} />
      <section className="hour morning" id="morning"><div className="wrap">
        <p className="when">8 AM. The city wakes up.</p>
        <div className="two">
          <div><h2>Ten customers in every hundred carried the company.</h2><p className="big">At C1 (formerly ConvergeOne), I rebuilt how sales data moved, from four scattered systems into one model. The risk was sitting in plain sight.</p></div>
          <div><div className="hundred" role="img" aria-label="One hundred dots, ten of them highlighted">{Array.from({ length: 100 }, (_, i) => <i key={i} className={i < 10 ? 'on' : ''} />)}</div><p className="cap">The red dots are the top 10% of customers. They brought in 87% of total revenue.</p></div>
        </div>
        <ul className="facts">
          <li><b>Weekly to hourly</b>Leaders stopped waiting for a weekly numbers check and met on live data every two days.</li>
          <li><b>5+ hours back</b>Saved every week, for each person who used to do the work by hand.</li>
          <li><b>Advice adopted</b>Leadership acted on my recommendations about what to stop selling and how deals get logged.</li>
        </ul>
      </div></section>
      <section className="hour midday" id="midday"><div className="wrap">
        <p className="when">Noon. The sun does the work.</p>
        <h2>Then I went to the desert to see power being made.</h2>
        <p className="big">Khavda, in western India, is the world’s largest renewable energy park. I spent four months there in 2026, shadowing the solar, wind, battery and planning teams.</p>
        <p className="big" style={{ marginTop: 16 }}>Solar stops at sunset. Wind is hard to predict. Batteries fill the gap. I learned it by watching people run it.</p>
      </div><Field /></section>
      <section className="hour afternoon" id="projects"><div className="wrap">
        <p className="when">3 PM. Time to build.</p>
        <h2>What I’ve been making.</h2>
        <div className="work"><div><h3 className="sub">Now</h3><List items={recent} /></div><div><h3 className="sub">Earlier</h3><List items={earlier} small /></div></div>
      </div></section>
      <section className="hour five" id="peak"><div className="wrap">
        <p className="when">5 PM. Peak hours.</p>
        <h2>Grid Pulse tells New York’s tomorrow, today.</h2>
        <p className="big">Every day it forecasts the state’s electricity demand, hour by hour. Then it checks itself against what really happened, in public.</p>
        <div className="pulse"><Chart grid={grid} />
        <div className="score">
          <div><div className="n">{won} of {record.length}</div><p className="big">days since December 1, it came closer than the state grid operator’s own forecast.</p></div>
          <div><div className="days" role="img" aria-label={`The last ${days.length} days. My forecast was closer on ${days.filter(r => r.mine < r.operator).length}.`}>{days.map(r => <i key={r.date} className={r.mine < r.operator ? 'won' : ''}>{+r.date.slice(8)}</i>)}</div>
            <p>Solid days are the ones it won. Statewide, it missed by {avg('mine')}% on average, against {avg('operator')}% for the operator. New York City alone is harder: there it won {city} of {record.length}.</p>
            <a className="go" href="https://grid-pulse-five.vercel.app/">Open Grid Pulse</a></div>
        </div></div>
      </div></section>
      <section className="hour seven" id="resilus"><div className="wrap">
        <p className="when">7 PM. A storm rolls in.</p>
        <h2>Resilus gets apartment owners ready before it hits.</h2>
        <p className="big">In 2025, major weather and climate disasters did $115 billion of damage in the US. With two teammates, I’m building a startup that helps the people who own and run apartment buildings prepare for the next one.</p>
        <Storm />
        <ul className="facts">
          <li><b>My role</b>Chief Operating Officer. I lead customer discovery and keep the product close to what owners need.</li>
          <li><b>Where we are</b>Early. We’re building the first version and learning from property owners as we go.</li>
          <li><b>Own or run buildings?</b>I’d like to hear how you prepare. <a href="https://resilus.ai/">Visit resilus.ai</a></li>
        </ul>
        <p className="src">Damage figure: Climate Central, total for US disasters that each cost $1 billion or more. Stages show what we’re designing Resilus to do.</p>
      </div></section>
      <section className="hour nine" id="evening"><div className="wrap">
        <p className="when">9 PM. Off the clock.</p>
        <div className="lead"><h2>Read the player, not the score.</h2><p className="big">Twelve years of national-level tennis taught me that. Your turn.</p></div>
        <Tennis />
        <p className="cap wide">You play left-handed, against a one-handed backhand. A nod to Rafael Nadal and Roger Federer on clay. The strokes are recorded from real league players: <a href="https://github.com/jdpulgarin/Tennis-MoCap">Tennis-MoCap</a> by J. D. Pulgarin-Giraldo and team, adapted under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</p>
      </div></section>
      <section className="hour nine also"><div className="wrap">
        <div className="off">
          <div><svg viewBox="0 0 300 130" preserveAspectRatio="xMinYMid" aria-hidden="true">{Array.from({ length: 30 }, (_, i) => { const k = 14 + 84 * Math.abs(Math.sin(i * .52)) * (.55 + .45 * Math.abs(Math.sin(i * 1.9))); return <rect key={i} x={i * 10} y={65 - k / 2} width="6" height={k} rx="3" fill={i < 15 ? '#ffd43d' : '#ffc2a6'} />; })}</svg><h3>Music</h3><p>The language doesn’t matter. If the beat has the right pace, I’m already dancing. I also DJ, as ETF Sessions.</p><a className="go" href="https://www.youtube.com/@ETFMusicSessions">Watch my sets on YouTube</a></div>
          <div><svg viewBox="0 0 300 130" preserveAspectRatio="xMinYMid" aria-hidden="true"><path d="M4 100L52 84L92 104L140 62L176 78L226 34L296 14" fill="none" stroke="#ffc2a6" strokeWidth="6" strokeLinejoin="round" /><circle cx="92" cy="104" r="12" fill="#ffd43d" /></svg><h3>Investing</h3><p>Stocks, crypto and physical assets, across countries. Picking is half of it. Knowing when is the other half. My own tool scores 56 energy stocks. It’s still in testing.</p><a className="go" href="https://energy-buy-zones.vercel.app/">Open Energy Buy Zones</a></div>
        </div>
      </div></section>
      <section className="hour midnight" id="contact"><div className="wrap">
        <p className="when">11 PM. Still curious.</p>
        <h2>Working on something hard? Let’s talk.</h2>
        <p className="big">I’m open to part-time work now and full-time roles from May 2027, in energy, data, product or strategy.</p>
        <div className="reach"><a className="go" href={`mailto:${mail}`}>{mail}</a><button type="button" className="go alt" onClick={() => navigator.clipboard.writeText(mail).then(() => setCopied('Email copied'), () => setCopied('Select the address to copy'))}>{copied}</button><a className="go alt" href="https://www.linkedin.com/in/khanjan-patel30/">LinkedIn</a></div>
        <dl className="kit">
          <div><dt>Data</dt><dd>SQL, Python, BigQuery, Excel</dd></div><div><dt>Reporting</dt><dd>Power BI, Tableau, QlikView, Alteryx</dd></div>
          <div><dt>AI and automation</dt><dd>Claude, OpenAI Codex, Power Automate, Zapier</dd></div><div><dt>Business and product</dt><dd>Salesforce, Microsoft Dynamics, HubSpot, Figma, Vercel</dd></div>
        </dl>
        <footer><span>Khanjan Patel, New York City</span><span>Demand data: New York Independent System Operator. Window lights are illustrative.</span></footer>
      </div></section>
    </main>
  </>);
}
