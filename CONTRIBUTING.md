# Contributing

Thank you for helping. Heliovyn is for people arranging a home, so clear and dependable beats clever.

## Getting started

You need Node.js 22.12 or newer.

```sh
npm ci
npx playwright install chromium firefox webkit
npm run dev
```

Before opening a pull request, run `npm run check`. CI runs the same steps.

## Where things are

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) describes the modules. The engines (`solar`, `geometry`,
`simulation`, `placement`) are plain functions without React or browser APIs, which keeps them easy to test.

## What to keep in mind

- **Calculate, never decorate.** Every light patch, heatmap and number has to come from the simulation.
- **Stay deterministic.** The same room and date must always give the same result.
- **Say what is not known.** Do not present estimates as measurements. See the limitations in the README.
- **Nothing leaves the device.** No analytics, remote fonts, CDNs or outside requests.
- **Keep it reachable.** Everything must work with a keyboard, by touch and on a small phone.
- **Store metres.** Units are only converted in input fields and labels.
- **Changing the room format?** Raise `SCHEMA_VERSION` in `src/rooms/file.ts` and convert older rooms.
- **Add a dependency only when you must.** Its license has to allow free distribution. Run
  `npm run licenses` afterwards.

If you change an engine, run `npm run bench` with nothing else running and commit the new results, better or
worse.
