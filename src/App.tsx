import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { NumberTicker } from '@/components/motion/number-ticker';
import City, { isDark } from './City';
import Field from './Field';
import Tennis from './Tennis';
import { hourInNewYork, isYesterday, longDate, shortDate, useGrid, winterHour, type Grid } from './useGrid';
import { useSettle } from './useSettle';
import { client, school, type Project } from './data/projects';

const at = (v: number[], h: number) => { const i = Math.min(22, Math.floor(h)); return v[i] + (v[i + 1] - v[i]) * Math.min(1, h - i); };
const clock = (h: number) => { const m = Math.round(h * 60), H = Math.floor(m / 60) % 24; return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
// The day in a few chapters, worked out from that day's own numbers. One caption per chapter, so there is time to read it.
type Chapter = { from: number; to: number; name: string; text: string };
const chapters = (v: number[]): Chapter[] => {
  const hi = Math.max(...v), top = v.indexOf(hi), low = v.indexOf(Math.min(...v.slice(0, 12))), mw = (n: number) => (Math.round(n / 100) * 100).toLocaleString('en-US');
  const hr = (i: number) => clock(i).replace(':00', '');
  const wake = Math.max(low + 1, v.findIndex((n, i) => i > low && n > v[low] * 1.02) - .5);
  const night = { name: 'Overnight', text: `New York uses the least power around ${hr(low)}.` }, late = { name: 'Evening', text: `The state winds down. By 11 PM, demand is ${mw(hi - v[23])} megawatts below the peak.` };
  const peak = { name: 'Peak hours', text: `Demand tops out at ${mw(hi)} megawatts around ${hr(top)}. The grid has to be ready for exactly this.` };
  const list: [number, { name: string; text: string }][] = top >= 13
    ? [[0, night], [wake, { name: 'Morning', text: `The state wakes up and needs ${mw(v[Math.min(10, top - 3)] - v[low])} more megawatts by ${hr(Math.min(10, top - 3))}.` }], [Math.min(10.5, top - 2.5), { name: 'Daytime', text: 'Homes, shops and offices keep demand high.' }], [top - 1.5, peak], [Math.min(21.5, top + 1.75), late]]
    : [[0, night], [Math.max(1, top - 1.5), peak], [top + 1.75, { name: 'Daytime', text: 'Homes, shops and offices keep demand high.' }], [18, late]];
  return list.map(([from, c], i) => ({ ...c, from, to: list[i + 1]?.[0] ?? 23 }));
};
const line = (v: number[], x: (i: number) => number, y: (n: number) => number) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('');

// The story in order. The opening screen lists these, and each section starts with the same name, so a stranger always knows where they are.
const STORY = [
  { id: 'morning', name: 'C1', short: 'Risk in a company’s sales', full: 'C1, formerly ConvergeOne', role: 'Sales operations and business intelligence', when: 'Until February 2026' },
  { id: 'midday', name: 'Khavda', short: 'A giant energy park in India', full: 'Khavda Renewable Energy Park', role: 'Shadowing the teams on site, in India', when: 'February to May 2026' },
  { id: 'peak', name: 'Grid Pulse', short: 'New York’s power demand', full: 'Grid Pulse', role: 'My own project, during my Cornell Tech MBA', when: 'Since November 2026' },
  { id: 'resilus', name: 'Resilus', short: 'Buildings ready for storms', full: 'Resilus', role: 'Startup, Chief Operating Officer', when: 'Today' },
];
const Chapter = ({ id }: { id: string }) => { const c = STORY.find(x => x.id === id)!; return <p className="chap"><b>{c.full}</b><span>{c.role}</span><span>{c.when}</span></p>; };

function Hero({ grid }: { grid: Grid }) {
  const { actual, date } = grid, lo = Math.min(...actual), hi = Math.max(...actual);
  const [picked, setH] = useState<number | null>(null), [clockNow, setClock] = useState(hourInNewYork), h = picked ?? clockNow, // opens at the current New York time, on yesterday's numbers
     [wake, setWake] = useState(() => matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 0), real = winterHour(h, date), k = picked === null ? wake : 1,
     sky = real > 5 && real < 16.3 ? 5 + (real - 5) * k : real, [playing, setPlaying] = useState(false);
  useEffect(() => { const t = setInterval(() => setClock(hourInNewYork()), 2000); return () => clearInterval(t); }, []);
  useEffect(() => { // the page opens on a dark city, and the lights come on
    if (wake === 1) return; let raf = 0, from = 0;
    const step = (t: number) => { from ||= t; const f = Math.min(1, Math.max(0, (t - from - 500) / 3000)); setWake(f * f * (3 - 2 * f)); if (f < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, []);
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
      <City hour={sky} load={(at(actual, h) - lo) / (hi - lo)} lights={k} />
      <div className="wrap copy w-full">
        <h1>Give me a problem I’ve never seen.</h1>
        <p className="big">I’m Khanjan Patel, an MBA candidate at Cornell Tech with a background in business data. I learn new fields fast. The one I’ve chosen is energy.</p>
      </div>
      <div className="dial"><div className="wrap">
        <ol className="parts" aria-label="My story in four parts">{STORY.map(c => <li key={c.id}><a href={`#${c.id}`}><b>{c.name}</b><span>{c.short}</span></a></li>)}</ol>
        <div className="row">
          <div className="now">
            <div><span className="t">{clock(shown)}</span><small>{isYesterday(date) ? 'Yesterday, ' : ''}{shortDate(date)}</small></div>
            <div><span className="mw"><NumberTicker value={mw} locale="en-US" duration={.35} animateOnMount={false} startOnView={false} /> megawatts</span><small>New York State’s actual demand</small></div>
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
  const { actual, mine, operator, date, record } = grid, r = record[record.length - 1], gap = Math.abs(Number(r.mine.toFixed(1)) - Number(r.operator.toFixed(1))).toFixed(1);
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
      <figcaption className="cap">{tie(r.mine, r.operator) ? 'A tie.' : `${beat(r.mine, r.operator) ? 'My forecast' : 'The operator’s forecast'} was closer, by ${gap} percentage points.`} Both forecasts were made the day before. New results every morning.</figcaption>
    </figure>
  );
}

const List = ({ items }: { items: Project[] }) => (
  <ul className="list">{items.map(p => <li key={p.name}><details>
    <summary className="rowl"><h3>{p.name}</h3><p>{p.line}</p><span className="st">{p.status}</span><svg className="mk" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10H18" /><path className="v" d="M10 2V18" /></svg></summary>
    <div className="more"><p>{p.what}</p><div><h4>What I did</h4><p>{p.did}</p></div><div><h4>Where it stands</h4><p>{p.result}</p></div>{p.link && <a className="go" href={p.link}>{p.linkText}</a>}</div>
  </details></li>)}</ul>
);

const STAGES = [
  { name: 'Before', tag: 'Mitigation', head: 'Fix the right things first.', text: 'See which upgrades protect a building most, then find the grants and loans that could help pay for them.' },
  { name: 'During', tag: 'Safety and documents', head: 'Look after people, not paperwork.', text: 'Property, insurance and financial records are already in one place, so owners can put residents first.' },
  { name: 'After', tag: 'Financial recovery', head: 'Turn damage into a funded repair.', text: 'Document the losses, match them to recovery funding, and track each application through to payment.' },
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

// What he can do, the proof, and what he used to do it. Only list a tool under a skill if he really used it there.
const SKILLS = [
  { can: 'Find what the numbers are hiding', proof: 'Four departments at C1 worked from different numbers. I built the one model that showed where revenue really came from.', uses: ['SQL', 'Power BI', 'DAX', 'QlikView', 'Power Automate', 'Data modeling'] },
  { can: 'See what’s coming', proof: 'At C1, I forecast which deals would close. Now Grid Pulse forecasts New York’s power demand every day.', uses: ['Forecasting', 'Python', 'SQL', 'Power BI', 'DAX', 'Claude'] },
  { can: 'Decide what’s worth doing', proof: 'I advised C1 on which offerings to drop. With Kilowatch, we ranked 24 risks and tested the five biggest first.', uses: ['Business strategy', 'Risk analysis', 'Prioritization', 'Experiment design'] },
  { can: 'Turn a question into a working tool', proof: 'Grid Pulse is live for anyone to use. ChainScope helps my classmates learn the energy business.', uses: ['AI agents', 'Claude', 'Python', 'Vercel'] },
  { can: 'Get people to act on it', proof: 'C1’s executives adopted my recommendations. With Kilowatch, we took the idea to 113 renters first.', uses: ['Executive briefings', 'Stakeholder management', 'Customer discovery', 'Go-to-market', 'Process design', 'Market research'] },
];
const KIT = ['SQL', 'Business strategy', 'Python', 'Executive briefings', 'Power BI', 'Risk analysis', 'Forecasting', 'Customer discovery', 'Claude', 'Go-to-market', 'DAX', 'Stakeholder management', 'AI agents', 'Prioritization', 'QlikView', 'Experiment design', 'Data modeling', 'Vercel', 'Process design', 'Market research', 'Power Automate'];

function Skills() {
  const [on, setOn] = useState(0), lit = SKILLS[on].uses;
  return (
    <div className="skills">
      <ul>{SKILLS.map((k, i) => <li key={k.can} className={i === on ? 'on' : ''} onPointerEnter={e => e.pointerType === 'mouse' && setOn(i)}>
        <h3><button type="button" aria-pressed={i === on} onClick={() => setOn(i)} onFocus={() => setOn(i)}>{k.can}</button></h3><p>{k.proof}</p><p className="uses">{k.uses.join(', ')}</p></li>)}</ul>
      <div className="lights" aria-hidden="true">{KIT.map(w => { const n = lit.indexOf(w); return <span key={w} className={n < 0 ? '' : 'lit'} style={{ transitionDelay: n < 0 ? '0s' : `${n * 70}ms` }}>{w}</span>; })}</div>
      <p className="more"><b>From my Cornell MBA, finishing May 2027:</b> financial modeling, valuation, and startup analysis with Big Red Ventures, Cornell’s student-run venture fund. <b>Also in the kit:</b> Excel, BigQuery, Tableau, Alteryx, Salesforce, Microsoft Dynamics, HubSpot, Figma, OpenAI Codex and Zapier.</p>
    </div>
  );
}

// What he is learning, by theme. Each one links to the place on the page where he is testing it.
const QUESTIONS = [
  { topic: 'Energy', ask: 'Can you see tomorrow’s demand coming?', found: 'Mostly. Weather and routine shape the day. When routine breaks, so does the forecast: Christmas Eve was among my worst days.', to: '#peak', see: 'See Grid Pulse' },
  { topic: 'Sustainability', ask: 'Why does clean power go to waste?', found: 'A solar farm can be finished in two years. The power lines it needs can take three or more, so some of that power has nowhere to go.', to: '#midday', see: 'Where I saw it' },
  { topic: 'Climate and resilience', ask: 'What should a building fix before the next storm?', found: 'Often something small. If the electrical room is in the basement, one flood can shut every floor above it.', to: '#resilus', see: 'See Resilus' },
  { topic: 'Affordability', ask: 'Who checks a bill nobody sees?', found: 'Many renters pay for energy through their landlord. In our test, 42 of 70 paid over 10% more than a similar home.', to: '#projects', see: 'See Kilowatch' },
];

// The same menu on every page. On the main page the links scroll; elsewhere they go back to that section.
function Nav({ go, here }: { go: Go; here: Page }) {
  const to = (hash: string) => here === 'home' ? { href: hash } : { href: `/${hash}`, onClick: (e: MouseEvent) => go(e, 'home', hash) };
  const menu = useRef<HTMLDetailsElement>(null), shut = () => { if (menu.current) menu.current.open = false; };
  const links = <><a {...to('#morning')}>Experience</a><a href="/learning" aria-current={here === 'learning' ? 'page' : undefined} onClick={e => go(e, 'learning')}>Learning</a><a {...to('#projects')}>Projects</a><a {...to('#skills')}>Skills</a><a {...to('#contact')}>Contact</a></>;
  useEffect(() => { const out = (e: Event) => { if (!menu.current?.contains(e.target as Node)) shut(); }; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); }; addEventListener('pointerdown', out); addEventListener('keydown', esc); return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc); }; }, []);
  return (
    <nav className="bar" aria-label="Main"><div className="wrap">
      <a className="me" {...(here === 'home' ? { href: '#top' } : { href: '/', onClick: (e: MouseEvent) => go(e, 'home', '#top') })}>Khanjan Patel</a>
      <div className="wide">{links}</div>
      <details className="menu" ref={menu}><summary>Menu</summary><div onClick={shut}>{links}</div></details>
    </div></nav>
  );
}

// same rule as Grid Pulse: misses are compared as shown, to one decimal, so equal numbers are a tie and not a win
const beat = (mine: number, operator: number) => Number(mine.toFixed(1)) < Number(operator.toFixed(1)), tie = (a: number, b: number) => a.toFixed(1) === b.toFixed(1);

function Home({ go }: { go: Go }) {
  useSettle(); const grid = useGrid(), { record } = grid, days = record.slice(-28);
  const [copied, setCopied] = useState('Copy email');
  useEffect(() => { // a link to one section, like /#projects, opens at that section
    const to = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (to) requestAnimationFrame(() => to.scrollIntoView({ behavior: 'instant' }));
  }, []);
  const city = record.filter(r => beat(r.cityMine, r.cityOperator)).length, won = record.filter(r => beat(r.mine, r.operator)).length, ties = record.filter(r => tie(r.mine, r.operator)).length, avg = (k: 'mine' | 'operator') => (record.reduce((s, r) => s + r[k], 0) / record.length).toFixed(1);
  const mail = 'khanjanp3003@gmail.com';
  return (<>
    <Nav go={go} here="home" />
    <main>
      <Hero grid={grid} />
      <section className="hour morning" id="morning"><div className="wrap">
        <Chapter id="morning" />
        <div className="two">
          <div><h2>The risk hiding in a sales pipeline.</h2><p className="big">Sales, finance, marketing and operations each worked from different numbers. I built one model for all of them. It showed that most of the revenue rested on a small group of customers.</p></div>
          <div className="share"><div className="hundred" role="img" aria-label="One hundred dots, ten of them highlighted">{Array.from({ length: 100 }, (_, i) => <i key={i} className={i < 10 ? 'on' : ''} />)}</div><div><div className="n">77%</div><p className="big">of revenue came from 10% of customers, the red dots.</p></div></div>
        </div>
        <ul className="facts">
          <li><b>Weekly to hourly</b>Leaders stopped waiting for a weekly numbers meeting and worked from live data.</li>
          <li><b>5+ hours a week</b>Saved for each person who used to prepare the data by hand.</li>
          <li><b>From report to decision</b>Leadership took my advice on which offerings to drop.</li>
        </ul>
      </div></section>
      <section className="hour midday" id="midday"><div className="wrap">
        <Chapter id="midday" />
        <h2>An energy park five times the size of Paris.</h2>
        <p className="big">At C1 I read an operation through its data. At Khavda I could walk through one. It is being built to become the world’s largest renewable energy park, and I moved between the teams who plan it, build it and run it.</p>
        <p className="big" style={{ marginTop: 16 }}>I expected making clean power to be the hard part. The harder part is saving the midday sun for the evening, and getting it to the people who need it. That’s when I chose energy.</p>
      </div><Field /></section>
      <section className="hour five" id="peak"><div className="wrap">
        <Chapter id="peak" />
        <h2>New York’s power demand, a day ahead.</h2>
        <p className="big">Khavda showed me how power gets made. Back in New York, I wanted to know when people use it. Grid Pulse forecasts every hour of tomorrow, and I score it in public against the operator who runs the grid.</p>
        <div className="pulse"><Chart grid={grid} />
        <div className="score">
          <div><div className="n">{won} of {record.length}</div><p className="big">days since December 1, Grid Pulse came closer than the operator did{ties ? `, with ${ties} tied` : ''}.</p></div>
          <div><div className="days" role="img" aria-label={`The last ${days.length} days. My forecast was closer on ${days.filter(r => beat(r.mine, r.operator)).length}.`}>{days.map(r => <i key={r.date} className={beat(r.mine, r.operator) ? 'won' : tie(r.mine, r.operator) ? 'tie' : ''}>{+r.date.slice(8)}</i>)}</div>
            <p>Solid days are wins{ties ? ', dashed days are ties' : ''}. Statewide, its average hourly miss is {avg('mine')}%, against {avg('operator')}% for the operator. New York City on its own is harder: {city} wins in {record.length}.</p>
            <a className="go" href="https://gridpulseny.vercel.app/">Open Grid Pulse</a></div>
        </div></div>
      </div></section>
      <section className="hour afternoon" id="projects"><div className="wrap">
        <h2>Smaller projects along the way.</h2>
        <div className="work"><div><p className="group">School projects</p><List items={school} /></div><div><p className="group">Client work</p><List items={client} /></div></div>
        <p className="next">I’m also working through four questions about energy and climate. <a href="/learning" onClick={e => go(e, 'learning')}>See what I’m learning</a></p>
      </div></section>
      <section className="hour seven" id="resilus"><div className="wrap">
        <Chapter id="resilus" />
        <h2>Apartment buildings, ready for the next storm.</h2>
        <p className="big">At C1 I looked for risk in a company. Resilus looks for it in the places people live. In 2025, 24 weather and climate disasters cost the US $118.5 billion. We want apartment owners ready before one hits, and back on their feet sooner after.</p>
        <Storm />
        <ul className="facts">
          <li><b>What I do</b>I lead customer discovery. Owners’ answers decide what we build.</li>
          <li><b>Where we are</b>Early stage, starting with prevention.</li>
          <li><b>Own or manage buildings?</b>Tell me how you prepare today. <a href="https://resilus.ai/">Visit resilus.ai</a></li>
        </ul>
        <p className="src">Source: Climate Central, disasters costing $1 billion or more each, in 2026 dollars. The three stages show what Resilus is being designed to do.</p>
      </div></section>
      <section className="hour nine" id="skills"><div className="wrap">
        <h2>What I bring on day one.</h2>
        <p className="big">Five things I’ve already done, and can do for you.</p>
        <Skills />
      </div></section>
      <section className="hour nine" id="evening"><div className="wrap">
        <div className="lead"><h2>Read the player, not the score.</h2><p className="big">Twelve years of national-level tennis taught me to look for the habit behind the shot. Now you try.</p></div>
        <Tennis />
        <p className="cap wide">You play left-handed, against a one-handed backhand. A nod to Rafael Nadal and Roger Federer on clay. The strokes are recorded from real league players: <a href="https://github.com/jdpulgarin/Tennis-MoCap">Tennis-MoCap</a> by J. D. Pulgarin-Giraldo and team, adapted under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</p>
      </div></section>
      <section className="hour nine also"><div className="wrap">
        <div className="off">
          <div><svg viewBox="0 0 300 130" preserveAspectRatio="xMinYMid" aria-hidden="true">{Array.from({ length: 30 }, (_, i) => { const k = 14 + 84 * Math.abs(Math.sin(i * .52)) * (.55 + .45 * Math.abs(Math.sin(i * 1.9))); return <rect key={i} x={i * 10} y={65 - k / 2} width="6" height={k} rx="3" fill={i < 15 ? '#ffd43d' : '#ffc2a6'} />; })}</svg><h3>Music</h3><p>Any language, any country. If the rhythm is right, I’m on my feet. I also play DJ sets as ETF Sessions.</p><a className="go" href="https://www.youtube.com/@ETFMusicSessions">Watch my sets on YouTube</a></div>
          <div><svg viewBox="0 0 300 130" preserveAspectRatio="xMinYMid" aria-hidden="true"><path d="M4 100L52 84L92 104L140 62L176 78L226 34L296 14" fill="none" stroke="#ffc2a6" strokeWidth="6" strokeLinejoin="round" /><circle cx="92" cy="104" r="12" fill="#ffd43d" /></svg><h3>Investing</h3><p>I invest across countries, in stocks, crypto and physical assets. Finding a good company is hard. Finding the right moment is harder. I’m testing a tool that scores 56 energy stocks on timing. It’s an experiment, not advice.</p><a className="go" href="https://energy-buy-zones.vercel.app/">Open Energy Buy Zones</a></div>
        </div>
      </div></section>
      <section className="hour midnight" id="contact"><div className="wrap">
        <h2>So, what are you stuck on?</h2>
        <p className="big">New to me or not, I’d like to hear about it. I’m open to part-time work now and full-time roles from May 2027, in energy, data, product and strategy.</p>
        <div className="reach"><a className="go" href={`mailto:${mail}`}>{mail}</a><button type="button" className="go alt" onClick={() => navigator.clipboard.writeText(mail).then(() => setCopied('Email copied'), () => setCopied('Select the address to copy'))}>{copied}</button><a className="go alt" href="https://www.linkedin.com/in/khanjan-patel30/">LinkedIn</a><a className="go alt" href="https://github.com/Khanjan30">GitHub</a></div>
        <footer><span>Khanjan Patel, New York City</span><span>Demand data: New York Independent System Operator. Window lights are illustrative.</span></footer>
      </div></section>
    </main>
  </>);
}

function Learning({ go }: { go: Go }) {
  return (<>
    <Nav go={go} here="learning" />
    <main><section className="hour afternoon learn" id="questions"><div className="wrap">
      <h1>What I’m still figuring out.</h1>
      <p className="big">Energy and climate keep handing me new questions. Here are four, and how far I’ve got.</p>
      <ul className="qs">{QUESTIONS.map(q => <li key={q.topic}><span className="topic">{q.topic}</span><h3>{q.ask}</h3><p>{q.found} <a href={`/${q.to}`} onClick={e => go(e, 'home', q.to)}>{q.see}</a></p></li>)}</ul>
      <p className="next"><a href="/" onClick={e => go(e, 'home')}>Back to the main page</a></p>
    </div></section></main>
  </>);
}

// Two pages, one site: the main page and /learning. Links switch without a reload, and the back button works.
type Page = 'home' | 'learning';
type Go = (e: MouseEvent, to: Page, hash?: string) => void;
const pageNow = (): Page => /\/learning(\.html)?\/?$/.test(location.pathname) ? 'learning' : 'home';
export default function App() {
  const [page, setPage] = useState<Page>(pageNow), left = useRef(0), target = useRef(''), first = useRef(true);
  const go: Go = (e, to, hash = '') => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; // open in a new tab as usual
    e.preventDefault(); if (to === 'learning') left.current = scrollY; target.current = hash;
    try { history.pushState(null, '', to === 'learning' ? '/learning' : `/${hash}`); } catch { /* fine inside a preview */ }
    setPage(to);
  };
  useEffect(() => { const back = () => { target.current = ''; setPage(pageNow()); }; addEventListener('popstate', back); return () => removeEventListener('popstate', back); }, []);
  useLayoutEffect(() => {
    document.title = page === 'learning' ? 'What I’m learning | Khanjan Patel' : 'Khanjan Patel'; if (first.current) { first.current = false; return; }
    const at = page === 'home' && target.current && document.querySelector(target.current); if (at) at.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: page === 'home' ? left.current : 0, behavior: 'instant' });
  }, [page]);
  return page === 'learning' ? <Learning go={go} /> : <Home go={go} />;
}
