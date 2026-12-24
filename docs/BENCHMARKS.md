# Benchmarks

These numbers are written by `npm run bench` (`bench/run.mjs`), with the raw data in
[`bench/results.json`](../bench/results.json). They are measurements from one computer, not a promise
for yours. Phones will be slower.

## Conditions

|             |                                                                     |
| ----------- | ------------------------------------------------------------------- |
| Measured on | 2026-12-24                                                          |
| Processor   | Intel(R) Core(TM) Ultra 7 265F, 20 logical processors (one is used) |
| Memory      | 16 GB                                                               |
| System      | Windows 11 Home (10.0.26300)                                        |
| Runtime     | Node.js 26.15.1, V8 14.6.202.34-node.59                             |

The engines are built by Vite as they are for the app and run on one thread in Node.js, which shares
its JavaScript engine with Chrome. Time to pass messages to the Web Worker and to draw is not
included. Each case warms up for 150 ms, then runs at least 9 times and for at least
250 ms. Tables show the median and the 95th percentile in milliseconds.

The rooms are in Boston on 2026-03-20, with windows spread around all four walls.

## Simulating one day

| Room      | Windows | Detail   | Points  | Daylight steps | Median ms | p95 ms |
| --------- | ------- | -------- | ------- | -------------- | --------- | ------ |
| 3 × 3 m   | 1       | quick    | 225     | 73             | 0.09      | 0.10   |
| 3 × 3 m   | 1       | standard | 900     | 145            | 0.27      | 0.30   |
| 3 × 3 m   | 1       | fine     | 3,600   | 364            | 1.83      | 1.98   |
| 3 × 3 m   | 4       | quick    | 225     | 73             | 0.13      | 0.15   |
| 3 × 3 m   | 4       | standard | 900     | 145            | 0.54      | 0.68   |
| 3 × 3 m   | 4       | fine     | 3,600   | 364            | 4.27      | 4.51   |
| 3 × 3 m   | 12      | quick    | 225     | 73             | 0.22      | 0.26   |
| 3 × 3 m   | 12      | standard | 900     | 145            | 1.12      | 1.22   |
| 3 × 3 m   | 12      | fine     | 3,600   | 364            | 9.91      | 10.1   |
| 5 × 4 m   | 1       | quick    | 500     | 73             | 0.09      | 0.12   |
| 5 × 4 m   | 1       | standard | 2,000   | 145            | 0.44      | 0.48   |
| 5 × 4 m   | 1       | fine     | 8,000   | 364            | 3.21      | 3.42   |
| 5 × 4 m   | 4       | quick    | 500     | 73             | 0.18      | 0.20   |
| 5 × 4 m   | 4       | standard | 2,000   | 145            | 0.98      | 1.13   |
| 5 × 4 m   | 4       | fine     | 8,000   | 364            | 8.06      | 8.40   |
| 5 × 4 m   | 12      | quick    | 500     | 73             | 0.39      | 0.43   |
| 5 × 4 m   | 12      | standard | 2,000   | 145            | 2.44      | 2.64   |
| 5 × 4 m   | 12      | fine     | 8,000   | 364            | 21.5      | 22.2   |
| 10 × 8 m  | 1       | quick    | 2,000   | 73             | 0.22      | 0.25   |
| 10 × 8 m  | 1       | standard | 8,000   | 145            | 1.19      | 1.26   |
| 10 × 8 m  | 1       | fine     | 32,000  | 364            | 10.3      | 10.5   |
| 10 × 8 m  | 4       | quick    | 2,000   | 73             | 0.45      | 0.49   |
| 10 × 8 m  | 4       | standard | 8,000   | 145            | 2.93      | 3.19   |
| 10 × 8 m  | 4       | fine     | 32,000  | 364            | 26.0      | 26.7   |
| 10 × 8 m  | 12      | quick    | 2,000   | 73             | 1.17      | 1.26   |
| 10 × 8 m  | 12      | standard | 8,000   | 145            | 8.17      | 8.47   |
| 10 × 8 m  | 12      | fine     | 32,000  | 364            | 76.3      | 78.3   |
| 20 × 20 m | 1       | quick    | 10,000  | 73             | 0.74      | 0.79   |
| 20 × 20 m | 1       | standard | 40,000  | 145            | 4.93      | 5.21   |
| 20 × 20 m | 1       | fine     | 160,000 | 364            | 46.5      | 48.0   |
| 20 × 20 m | 4       | quick    | 10,000  | 73             | 1.69      | 1.78   |
| 20 × 20 m | 4       | standard | 40,000  | 145            | 12.0      | 12.3   |
| 20 × 20 m | 4       | fine     | 160,000 | 364            | 115.2     | 117.9  |
| 20 × 20 m | 12      | quick    | 10,000  | 73             | 4.78      | 4.95   |
| 20 × 20 m | 12      | standard | 40,000  | 145            | 35.3      | 36.0   |
| 20 × 20 m | 12      | fine     | 160,000 | 364            | 344.2     | 348.3  |

## Finding a place for a desk

Four windows, 9:00 to 17:00, turning allowed. Includes the simulation for those hours.

| Room      | Detail   | Allowed positions | Median ms | p95 ms |
| --------- | -------- | ----------------- | --------- | ------ |
| 3 × 3 m   | quick    | 234               | 0.24      | 0.39   |
| 3 × 3 m   | standard | 816               | 0.74      | 0.96   |
| 3 × 3 m   | fine     | 3,102             | 3.93      | 4.48   |
| 5 × 4 m   | quick    | 664               | 0.35      | 0.44   |
| 5 × 4 m   | standard | 2,446             | 1.32      | 1.75   |
| 5 × 4 m   | fine     | 9,502             | 8.07      | 8.42   |
| 10 × 8 m  | quick    | 3,304             | 1.08      | 1.45   |
| 10 × 8 m  | standard | 12,736            | 5.37      | 5.89   |
| 10 × 8 m  | fine     | 50,302            | 31.4      | 42.7   |
| 20 × 20 m | quick    | 18,424            | 6.61      | 7.88   |
| 20 × 20 m | standard | 72,556            | 31.7      | 40.6   |
| 20 × 20 m | fine     | 288,702           | 177.6     | 211.3  |

## Single spots

| Task                                | Windows | Median ms | p95 ms |
| ----------------------------------- | ------- | --------- | ------ |
| One spot, one day, minute by minute | 1       | 0.42      | 0.45   |
| One spot, every day of a year       | 1       | 19.5      | 21.2   |
| One spot, one day, minute by minute | 4       | 0.46      | 0.54   |
| One spot, every day of a year       | 4       | 20.8      | 21.2   |
| One spot, one day, minute by minute | 12      | 0.61      | 0.83   |
| One spot, every day of a year       | 12      | 24.6      | 27.6   |

One solar position takes about 0.24 microseconds (10,000 at a time).
