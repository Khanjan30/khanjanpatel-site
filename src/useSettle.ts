import { useEffect } from 'react';
// The lock-in. When scrolling stops between two sections, the page glides on to the one you were heading for.
// It waits until you have stopped, never fights a scroll in progress, and leaves sections taller than the screen free to read.
export function useSettle() {
  useEffect(() => {
    const on = matchMedia('(min-width:821px) and (min-height:540px) and (prefers-reduced-motion:no-preference)'); let rest = scrollY, wait = 0, held = false;
    const settle = () => {
      if (!on.matches || held) return; const y = scrollY, bar = (document.querySelector('.bar') as HTMLElement).offsetHeight, view = innerHeight - bar;
      const parts = [...document.querySelectorAll<HTMLElement>('.hero,.hour')].map(e => { const r = e.getBoundingClientRect(), top = Math.max(0, r.top + y - bar); return { top, last: Math.max(top, r.bottom + y - bar - view) }; }); // last: the lowest you can go and still see only this section
      let i = parts.length - 1; while (i > 0 && parts[i].top > y + 1) i--; const a = parts[i], b = parts[i + 1];
      if (!b || y <= a.last + 1) { rest = y; return; }
      const k = (y - a.last) / (b.top - a.last), to = y >= rest ? k > .08 ? b.top : a.last : k < .92 ? a.last : b.top; rest = to; scrollTo({ top: to, behavior: 'smooth' });
    };
    const later = () => { clearTimeout(wait); wait = window.setTimeout(() => { const y = scrollY; requestAnimationFrame(() => requestAnimationFrame(() => scrollY === y ? settle() : later())); }, 170); }, down = () => { held = true; }, up = () => { held = false; later(); }; // held: dragging the scroll bar or selecting text
    addEventListener('scroll', later, { passive: true }); addEventListener('wheel', later, { passive: true }); addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    return () => { clearTimeout(wait); removeEventListener('scroll', later); removeEventListener('wheel', later); removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  }, []);
}
