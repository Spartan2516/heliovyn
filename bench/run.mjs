// Measures the engines and writes bench/results.json and docs/BENCHMARKS.md. Run: npm run bench
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const WARM_UP_MS = 150;
const MIN_RUNS = 9;
const MIN_TOTAL_MS = 250;

const out = await mkdtemp(join(os.tmpdir(), 'heliovyn-bench-'));
await build({
  configFile: false,
  logLevel: 'error',
  build: {
    outDir: out,
    emptyOutDir: true,
    copyPublicDir: false,
    target: 'es2022',
    lib: { entry: 'bench/entry.ts', formats: ['es'], fileName: () => 'bench.mjs' },
  },
});
const engine = await import(pathToFileURL(join(out, 'bench.mjs')).href);
const { DETAIL, EXAMPLES, exposeDay, finish, optimize, spotDay, spotYear, sunPosition } = engine;

function measure(work) {
  for (const end = performance.now() + WARM_UP_MS; performance.now() < end;) work();
  const times = [];
  for (let total = 0; times.length < MIN_RUNS || total < MIN_TOTAL_MS;) {
    const start = performance.now();
    work();
    const time = performance.now() - start;
    times.push(time);
    total += time;
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.min(times.length - 1, Math.floor(q * times.length))];
  return { median: at(0.5), p95: at(0.95), runs: times.length };
}

const walls = ['top', 'right', 'bottom', 'left'];
/** Windows go round the four walls, evenly spaced, so each count sees sun for most of the day. */
function makeRoom(width, depth, count) {
  const perWall = Math.ceil(count / 4);
  const windows = Array.from({ length: count }, (_, i) => {
    const wall = walls[i % 4];
    const length = wall === 'top' || wall === 'bottom' ? width : depth;
    const space = length / perWall;
    const w = Math.min(1.4, space * 0.7);
    const offset = Math.floor(i / 4) * space + (space - w) / 2;
    return { id: `w${i}`, wall, offset, width: w, height: 1.4, sill: 0.8, skyline: 0 };
  });
  return { ...EXAMPLES[0].room, width, depth, windows, furniture: [], zones: [] };
}

const date = '2026-03-20';
const rooms = [
  [3, 3],
  [5, 4],
  [10, 8],
  [20, 20],
];
const counts = [1, 4, 12];
const details = ['quick', 'standard', 'fine'];

const day = [];
for (const [w, d] of rooms) {
  for (const windows of counts) {
    const room = makeRoom(w, d, windows);
    for (const detail of details) {
      const run = () => finish(exposeDay(room, date, 0.75, DETAIL[detail]));
      const { grid, timeline } = run();
      day.push({
        room: `${w} × ${d} m`,
        windows,
        detail,
        points: grid.minutes.length,
        steps: timeline.length,
        ...measure(run),
      });
    }
  }
}

const place = [];
for (const [w, d] of rooms) {
  const room = makeRoom(w, d, 4);
  const item = { ...EXAMPLES[0].room.furniture[0], x: 0.5, y: 0.5 };
  const request = {
    room: { ...room, furniture: [item] },
    item,
    goal: { aim: 'avoid', hours: [{ from: 540, to: 1020 }], height: 0.75 },
    rules: { againstWall: false, keepWindowsClear: true, mayTurn: true, gap: 0.1 },
    dates: [date],
  };
  for (const detail of details) {
    const run = () => finish(optimize({ ...request, settings: DETAIL[detail] }));
    place.push({ room: `${w} × ${d} m`, detail, positions: run().compared, ...measure(run) });
  }
}

const other = [];
for (const windows of counts) {
  const room = makeRoom(5, 4, windows);
  const at = { x: 2, y: 1.5 };
  other.push(
    {
      task: 'One spot, one day, minute by minute',
      windows,
      ...measure(() => spotDay(room, date, 0.75, at)),
    },
    {
      task: 'One spot, every day of a year',
      windows,
      ...measure(() => finish(spotYear(room, 2026, 0.75, at))),
    },
  );
}
const start = Date.UTC(2026, 0, 1);
const batch = measure(() => {
  for (let i = 0; i < 10_000; i++) sunPosition(start + i * 3_000_000, 42.36, -71.06);
});
await rm(out, { recursive: true, force: true });

const cpus = os.cpus();
const environment = {
  measuredOn: new Date().toISOString().slice(0, 10),
  cpu: cpus[0].model.trim(),
  logicalProcessors: cpus.length,
  memoryGB: Math.round(os.totalmem() / 2 ** 30),
  os: `${os.version()} (${os.release()})`,
  runtime: `Node.js ${process.versions.node}, V8 ${process.versions.v8}`,
};
const results = { environment, day, place, other, sunPositionMicroseconds: batch.median / 10 };
await writeFile('bench/results.json', `${JSON.stringify(results, null, 2)}\n`);

const ms = (value) => (value < 10 ? value.toFixed(2) : value.toFixed(1));
const table = (head, rows) =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
await writeFile(
  'docs/BENCHMARKS.md',
  `# Benchmarks

These numbers are written by \`npm run bench\` (${'`'}bench/run.mjs${'`'}), with the raw data in
[\`bench/results.json\`](../bench/results.json). They are measurements from one computer, not a promise
for yours. Phones will be slower.

## Conditions

| | |
| --- | --- |
| Measured on | ${environment.measuredOn} |
| Processor | ${environment.cpu}, ${environment.logicalProcessors} logical processors (one is used) |
| Memory | ${environment.memoryGB} GB |
| System | ${environment.os} |
| Runtime | ${environment.runtime} |

The engines are built by Vite as they are for the app and run on one thread in Node.js, which shares
its JavaScript engine with Chrome. Time to pass messages to the Web Worker and to draw is not
included. Each case warms up for ${WARM_UP_MS} ms, then runs at least ${MIN_RUNS} times and for at least
${MIN_TOTAL_MS} ms. Tables show the median and the 95th percentile in milliseconds.

The rooms are in Boston on ${date}, with windows spread around all four walls.

## Simulating one day

${table(
  ['Room', 'Windows', 'Detail', 'Points', 'Daylight steps', 'Median ms', 'p95 ms'],
  day.map((r) => [
    r.room,
    r.windows,
    r.detail,
    r.points.toLocaleString('en-US'),
    r.steps,
    ms(r.median),
    ms(r.p95),
  ]),
)}

## Finding a place for a desk

Four windows, 9:00 to 17:00, turning allowed. Includes the simulation for those hours.

${table(
  ['Room', 'Detail', 'Allowed positions', 'Median ms', 'p95 ms'],
  place.map((r) => [
    r.room,
    r.detail,
    r.positions.toLocaleString('en-US'),
    ms(r.median),
    ms(r.p95),
  ]),
)}

## Single spots

${table(
  ['Task', 'Windows', 'Median ms', 'p95 ms'],
  other.map((r) => [r.task, r.windows, ms(r.median), ms(r.p95)]),
)}

One solar position takes about ${results.sunPositionMicroseconds.toFixed(2)} microseconds (10,000 at a time).
`,
);
console.log(`Measured ${day.length + place.length + other.length + 1} cases.`);
