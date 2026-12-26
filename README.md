# khanjanpatel.com

One day on New York's power grid. React, Vite, Tailwind, Motion and Three.js.

- `src/data/projects.ts`: every project on the site. Copy a block to add one.
- `src/useGrid.ts`: loads the previous day's real demand from the ny-grid-daily repository each time the page opens.
- `src/data/grid.json`: backup copy of that data, refreshed on every build.
- `npm install`, then `npm run dev` to work on it. Vercel builds every push.
