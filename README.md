# khanjanpatel.com

One day on New York's power grid. React, Vite, Tailwind, Motion and Three.js.

- `src/data/projects.ts`: every project on the site. Copy a block to add one.
- `src/useGrid.ts`: loads the previous day's real demand from the ny-grid-daily repository each time the page opens.
- `src/data/grid.json`: backup copy of that data, refreshed on every build.
- `npm install`, then `npm run dev` to work on it. Vercel builds every push.


## Tennis motion
`src/swings.ts` is adapted from [Tennis-MoCap](https://github.com/jdpulgarin/Tennis-MoCap) (Pulgarin-Giraldo et al., 2017) and is shared under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). `src/athlete.ts` plays the recordings and plans the footwork between them.
