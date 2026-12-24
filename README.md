<p align="center">
  <img src="public/icons/icon.svg" width="72" alt="" />
</p>
<h1 align="center">Heliovyn</h1>
<p align="center"><strong>Design around the sun.</strong></p>
<p align="center">
  <a href="https://spartan2516.github.io/heliovyn/">Open the app</a> ·
  <a href="docs/FEATURES.md">Features</a> ·
  <a href="docs/MATH.md">Mathematics</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a>
</p>
<p align="center">
  <a href="https://github.com/Spartan2516/heliovyn/actions/workflows/ci.yml"><img src="https://github.com/Spartan2516/heliovyn/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2b2a27" alt="MIT License" /></a>
</p>

Heliovyn shows where direct sunlight falls in a room, minute by minute and season by season. Then it finds the best
place for a desk, a chair or a plant around the hours that matter to you.

It is free, runs entirely in your browser, works offline and keeps your rooms on your device.

![A bedroom plan with a patch of morning sun crossing the desk, and a time control showing the height of the sun](docs/images/sunlight.png)

## What you can do with it

**Find a place for your desk.** Choose the piece, the hours and a goal. Heliovyn compares every allowed position and
explains the best three. In the example bedroom on 21 December, the desk gets 3 h 37 min of direct sun between 9:00
and 17:00. The best place along a wall gets 5 minutes.

![Three numbered suggestions for a desk on a heatmap of the room](docs/images/placement.png)

**Draw your own room.** Drag windows and furniture on the plan, set which way the room faces and pick a city.

![The room editor with a living room, a compass dial and lists of windows and furniture](docs/images/editor.png)

**Look at it in 3D,** and play the day from sunrise to sunset.

![A 3D view of a room with two shafts of light falling on the floor and a wall](docs/images/three.png)

**See the whole year.** Low winter sun reaches much deeper than summer sun, so the best place can change.

![Four heatmaps of the same room, one for each season](docs/images/seasons.png)

**Compare two apartments** before you choose one.

![Two rooms side by side with heatmaps and a chart of sunlight through the day](docs/images/compare.png)

Three example rooms are included, so there is something to try right away. The full list is in
[docs/FEATURES.md](docs/FEATURES.md).

## How it works

1. **Sun.** Published astronomical equations give the sun's direction for a place and time. They stay within 0.01° of
   the NREL reference algorithm at all 1,200 tested points.
2. **Rays.** For each point in the room, a ray towards the sun either passes through a window or hits a wall. Adding
   up the lit moments gives hours of direct sun.
3. **Placement.** Every allowed position on a grid is scored by the sun over its footprint during your hours, with
   small preferences for walls and for moving less.

[docs/MATH.md](docs/MATH.md) has the equations, and [docs/PLACEMENT.md](docs/PLACEMENT.md) has the scoring. The
result is the best of the positions that were sampled, not a guaranteed optimum.

```mermaid
flowchart LR
  room["Room, place, date"] --> page["Page: React, SVG, Canvas"]
  page <-->|"jobs, progress, results"| worker
  page <--> db[("IndexedDB")]
  subgraph worker["Web Worker"]
    solar["Solar position"] --> rays["Ray geometry"] --> exposure["Exposure grid"] --> place["Placement scores"]
  end
```

## Known limitations

Heliovyn estimates **direct sunlight under a clear sky**. Use it to compare places, not as a measurement. It does not
model:

- **Weather.** Real days usually have less sun than shown.
- **Reflected or scattered daylight.** A place without direct sun can still be bright.
- **Buildings, trees, balconies, curtains and window frames.** Each window has one simple setting that hides the sun
  below an angle.
- **Shadows cast by furniture.**
- **Rooms that are not rectangular,** skylights and sloped ceilings.
- **Heat, screen glare or plant health.** Hours of sun are only one part of these.

Results also depend on the direction you enter. Phone compasses can be off by several degrees indoors.

## Tests and performance

|                                                                           | Measured                          |
| ------------------------------------------------------------------------- | --------------------------------- |
| Unit tests                                                                | 132 passed                        |
| Browser tests in Chromium, Firefox and WebKit                             | 43 passed, 1 skipped (touch only) |
| Line coverage of the calculation engines                                  | 98 to 100%                        |
| Line coverage of all code, unit tests only                                | 41%                               |
| Simulate a day in a 5 × 4 m room with 4 windows (2,000 points, 145 steps) | 0.98 ms                           |
| The same at fine detail (8,000 points, 364 steps)                         | 8.06 ms                           |
| Compare 2,446 places for a desk in that room                              | 1.32 ms                           |
| Largest case: 20 × 20 m, 12 windows, 160,000 points                       | 344 ms                            |

Times are medians of the calculation alone, on one thread in Node.js 26 on an Intel Core Ultra 7 265F desktop.
Phones will be slower.

Details and conditions are in [docs/TESTING.md](docs/TESTING.md) and [docs/BENCHMARKS.md](docs/BENCHMARKS.md).

## Run it yourself

You need Node.js 22.12 or newer.

```sh
git clone https://github.com/Spartan2516/heliovyn.git
cd heliovyn
npm ci
npm run dev
```

| Command            | What it does                                                         |
| ------------------ | -------------------------------------------------------------------- |
| `npm run build`    | Builds the site into `dist`                                          |
| `npm run preview`  | Serves the build at <http://localhost:4174/heliovyn/>                |
| `npm test`         | Runs the unit tests. `npm run coverage` adds coverage                |
| `npm run test:e2e` | Runs the browser tests. First run `npx playwright install` and build |
| `npm run check`    | Runs everything CI runs                                              |
| `npm run bench`    | Measures performance and updates the results                         |

## Privacy

No accounts, tracking, ads or outside requests. A Content Security Policy blocks requests to other sites. Rooms are
stored in your browser until you delete them, and browsers may clear storage themselves, so export rooms you want to
keep.

## Credits

Built with [React](https://react.dev), [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com) and
[idb](https://github.com/jakearchibald/idb). The typefaces are Jost and Hanken Grotesk, both under the SIL Open Font
License. Every license is in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

The solar equations follow Jean Meeus, _Astronomical Algorithms_. Reference data for the tests comes from
[pvlib](https://pvlib-python.readthedocs.io/) and the NREL Solar Position Algorithm by Reda and Andreas.

## Contributing

Ideas, bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and
[SECURITY.md](SECURITY.md).

Made by [Yash Patel](https://yashpatel.me). Released under the [MIT License](LICENSE).
