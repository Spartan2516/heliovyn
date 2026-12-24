# Tests

Results from 24 December 2026, version 0.1.0. CI runs the same checks on every push.

| Check                        | Result                         |
| ---------------------------- | ------------------------------ |
| Unit tests (Vitest)          | 132 passed                     |
| Browser tests (Playwright)   | 43 passed, 1 skipped           |
| Formatting, lint, type check | no errors                      |
| Production build             | succeeds, 519 kB offline cache |

The skipped test needs a touch screen, so it runs in the phone profile and not on desktop.

## Coverage of the unit tests

| Folder           | Lines | Branches |
| ---------------- | ----- | -------- |
| `src/solar`      | 100%  | 98.2%    |
| `src/geometry`   | 100%  | 96.6%    |
| `src/simulation` | 100%  | 90.5%    |
| `src/placement`  | 98.2% | 90.8%    |
| `src/rooms`      | 96.0% | 92.8%    |
| `src/worker`     | 98.8% | 90.6%    |
| Everything       | 41.4% | 36.2%    |

The total is low because the interface has almost no unit tests. The browser tests exercise it, but they do not add
to these numbers.

## What is checked

**Sun position.** 1,200 positions against the NREL Solar Position Algorithm: ten places and five years from 2000 to 2099. Azimuth is compared as an angle on the sky, because compass direction loses its meaning near the zenith.

| Quantity                     | Largest difference |
| ---------------------------- | ------------------ |
| Azimuth                      | 0.0092°            |
| Elevation without refraction | 0.0083°            |
| Elevation with refraction    | 0.0082°            |

`scripts/solar-reference.py` creates the reference file with pvlib 0.16.2. Other tests cover clock changes, polar day
and night, and the example published with the reference algorithm.

**Geometry.** Known cases worked out by hand, wall thickness, window edges, and 60,000 random rays that compare the
fast test with the full one. Patches of light in 3D must add up to the area of the window.

**Simulation.** Night, empty rooms, overlapping windows, finer grids agreeing with coarser ones, identical repeats.

**Placement.** Every rule in all three examples, footprint averages against a plain sum, the best score against every
position compared, turning, several dates, identical repeats, and rooms where nothing fits.

**Rooms.** Limits, units, import of damaged or hostile files, storage and deletion.

**Worker.** Progress, cancelling running and waiting jobs, errors and recovery.

**Browser.** The whole path from an empty room to a recommendation in Chromium, Firefox and WebKit. In Chromium, on
desktop and phone sizes: dragging, touch, keyboard, undo, saving, import and export, offline use, automated
accessibility checks (axe) on every screen, and no requests to other sites.

## Run them

```sh
npm run coverage
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
```

To test a published copy, set `HELIOVYN_URL` to its address before `npm run test:e2e`.
