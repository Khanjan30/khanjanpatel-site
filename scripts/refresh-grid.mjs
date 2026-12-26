// Refreshes the built-in copy of the data. Runs before each build; keeps the old copy if it cannot connect.
import { readFileSync, writeFileSync } from 'node:fs';
const f = 'src/data/grid.json', src = readFileSync('src/useGrid.ts', 'utf8').match(/https:\S+compare\.json/)[0];
try {
  const raw = process.argv[2] ? JSON.parse(readFileSync(process.argv[2])) : await (await fetch(src, { signal: AbortSignal.timeout(15000) })).json();
  const done = raw.days.map(d => ({ d, m: d.versions[d.live_version] })).filter(({ d, m }) => d.actual?.load?.length === 24 && m?.score && d.score?.operator), { d, m } = done.at(-1);
  writeFileSync(f, JSON.stringify({ date: d.date, actual: d.actual.load, mine: m.load, operator: d.operator.load, record: done.map(({ d, m }) => ({ date: d.date, mine: m.score.load, operator: d.score.operator.load, cityMine: m.score.nyc, cityOperator: d.score.operator.nyc })) }));
  console.log('grid data:', d.date);
} catch (e) { console.log('kept saved grid data:', e.message); }
