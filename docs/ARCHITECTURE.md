# Architecture

Heliovyn is a static site. All calculations run in the browser, and there is no server.

```mermaid
flowchart TB
  subgraph page["Page"]
    ui["app, ui: tabs, panels, state"]
    editor["editor: plan and 3D view"]
    viz["viz: heatmaps, charts, time control"]
    store["rooms/store: IndexedDB"]
    client["worker/client: jobs, progress, cancel"]
  end
  subgraph thread["Web Worker"]
    runner["worker: queue, time slices"]
    placement["placement: rules, scores"]
    simulation["simulation: exposure over time"]
  end
  subgraph shared["Plain functions used by both"]
    geometry["geometry: rays, clipping"]
    solar["solar: sun position, time zones"]
    model["rooms/model: room, limits"]
  end
  sw["Service worker: offline files"]

  ui --> editor & viz & store & client
  client <--> runner
  runner --> placement & simulation
  placement --> simulation
  simulation --> geometry & solar
  editor --> geometry & solar
  geometry & solar --> model
  sw -.-> page
```

## Modules

| Folder           | Job                                                                         |
| ---------------- | --------------------------------------------------------------------------- |
| `src/solar`      | Sun position, sunrise and sunset, time zones, cities                        |
| `src/geometry`   | Turning sky directions into room directions, rays through windows, clipping |
| `src/simulation` | Exposure over a grid for a day, one spot in detail, one spot for a year     |
| `src/placement`  | Rules, scoring, choosing positions, explaining them                         |
| `src/rooms`      | The room and its limits, units, examples, storage, import and export        |
| `src/worker`     | The message format, the worker and the class that talks to it               |
| `src/editor`     | The interactive plan, snapping, furniture symbols, the 3D view              |
| `src/viz`        | Colour scale, heatmaps, legend, time control, charts                        |
| `src/ui`         | Buttons, fields, dialogs, formatting                                        |
| `src/app`        | State, tabs, panels and pages that connect the rest                         |
| `src/pwa`        | Service worker                                                              |

`solar`, `geometry`, `simulation` and `placement` know nothing about React or the page. The worker, the page, the
tests and the benchmarks all run the same code.

## Decisions

**Generators for long work.** Each long calculation is a generator that yields its progress. The worker resumes it
in slices of about 24 ms and lets messages in between, so a cancel request is seen quickly. Tests run the same
generator to the end without a worker.

**New input replaces old work.** The page describes what it needs. When that changes, the running job is cancelled
and a new one starts after a short pause. The previous picture stays until the new one is ready.

**Canvas for light, SVG for things.** The floor, heatmap and light are painted on a canvas. Walls, windows and
furniture are SVG elements on top, which gives sharp lines, pointer handling, keyboard focus and labels for screen
readers. The 3D view is a small projection drawn on a canvas. It did not need a 3D library.

**One editing path.** Every change goes through a reducer that first brings the room into its limits. The
simulation never sees a window outside its wall, and undo is a list of earlier rooms.

**Versioned storage.** Each stored room and exported file carries a schema version. Files are read field by field,
because they may come from anywhere. The database has its own version for changes to its layout.

**Offline by listing files.** `scripts/build-sw.mjs` lists the built files in the service worker and names the
cache after their contents. Pages load the newest version when online and the stored one otherwise.

**GitHub Pages paths.** The site is served from `/heliovyn/`, which is Vite's `base`. Tabs use the part of the
address after `#`, so no server rules are needed. Set `HELIOVYN_BASE=/` to build for the root of a domain.
