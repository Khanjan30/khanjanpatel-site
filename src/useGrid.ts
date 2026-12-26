import { useEffect, useState } from 'react';
import saved from './data/grid.json';
// Grid Pulse saves New York's real demand for the previous day every night, around 2 AM.
// The page starts with the copy it was built with, then swaps in the newest finished day.
const SOURCE = 'https://raw.githubusercontent.com/Khanjan30/ny-grid-daily/main/public/compare.json';
export type Grid = typeof saved;
const day24 = (v: unknown): v is number[] => Array.isArray(v) && v.length === 24 && v.every(n => typeof n === 'number' && n > 5000 && n < 50000);

export function shape(raw: any): Grid | null {
  const done = (raw?.days ?? []).map((d: any) => ({ d, m: d.versions?.[String(d.live_version)] })).filter(({ d, m }: any) => day24(d.actual?.load) && day24(m?.load) && day24(d.operator?.load) && m.score && d.score?.operator);
  if (!done.length) return null;
  const { d, m } = done[done.length - 1];
  return {
    date: d.date, actual: d.actual.load, mine: m.load, operator: d.operator.load,
    record: done.map(({ d, m }: any) => ({ date: d.date, mine: m.score.load, operator: d.score.operator.load, cityMine: m.score.nyc, cityOperator: d.score.operator.nyc })),
  };
}
export function useGrid() {
  const [g, setG] = useState<Grid>(saved);
  useEffect(() => {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000);
    fetch(SOURCE, { signal: stop.signal }).then(r => r.ok ? r.json() : null).then(raw => { const n = shape(raw); if (n && n.date > saved.date) setG(n); }).catch(() => {}).finally(() => clearTimeout(t));
    return () => { clearTimeout(t); stop.abort(); };
  }, []);
  return g;
}
export const longDate = (s: string) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
export const shortDate = (s: string) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const isYesterday = (s: string) => new Date(Date.now() - 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) === s;

// The skyline was drawn for a December day (sunrise 7:18, sunset 16:36).
// This maps any date's hours onto it, so the sky is right in June too.
export function winterHour(h: number, date: string) {
  const d = new Date(date + 'T12:00:00Z'), n = (+d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
  const tilt = -.4093 * Math.cos(2 * Math.PI / 365 * (n + 10)), half = Math.acos(-Math.tan(.7105) * Math.tan(tilt)) * 12 / Math.PI + .07;
  const summer = d.toLocaleString('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' }).includes('EDT');
  const noon = 11.95 + (summer ? 1 : 0), up = noon - half, down = noon + half;
  return h < up ? h / up * 7.3 : h < down ? 7.3 + (h - up) / (down - up) * 9.3 : 16.6 + (h - down) / (24 - down) * 7.4;
}

// The time in New York right now, as an hour from 0 to 23 to the minute. The data ends at 11 PM.
export function hourInNewYork() {
  const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
  return Math.min(23, h % 24 + m / 60);
}
