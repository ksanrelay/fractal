# Fractal: development plan

Fractal is a small open-source studio for chaos, made by Ksan Relay. It simulates
systems whose behaviour is fully determined and still impossible to predict far ahead,
shows their orbits as lit objects in a grey photo studio, and measures how chaotic they
are.

This file is the working plan. Tasks are ticked as they are finished.

## Ground rules

- **Minimal.** A few things done well. The idea file is a menu, not a scope.
- **Runs anywhere.** Everything is computed on the visitor's own machine. Hosting means
  static files only, with no accounts, no telemetry and no paid services.
- **One engine.** The terminal, the lab and the landing page run the same Rust code, so
  they can never disagree.
- **Checked.** Every measurement is tested against a published or exact value.
- **Beautiful.** The lab is a grey studio. Colour belongs to the object on show.

## Stack

| Part | Choice | Reason |
|---|---|---|
| Engine | Rust, no dependencies | Fast, and compiles to both targets below |
| Browser engine | WebAssembly, plain exports | No server and no binding generator |
| Command line | `clap` | Standard argument parsing and help text |
| Local server | `tiny_http` | Small, no async runtime |
| Lab | Plain HTML, CSS and JavaScript | No build step, embedded in the binary |
| 3D | WebGL 2, own renderer in `lab/studio.js` | Full control of light and shadow, shared by lab and site |
| Landing page | React, Vite, Motion, Lenis | Static output, scroll-driven story |
| Type | Archivo, a variable font with a width axis | The width of a letter can carry data |
| Hosting | Vercel | Static files at `fractal.ksanrelay.in`, lab at `/lab` |

## Layout

```
src/
  scalar.rs      plain numbers, and numbers that carry a derivative
  expr.rs        equation compiler
  model.rs       the .fractal language
  solver.rs      Euler, RK4, adaptive RK45, implicit midpoint
  orbit.rs       following one starting point
  lyapunov.rs    Lyapunov spectrum and Kaplan-Yorke dimension
  sweep.rs       bifurcation diagrams
  section.rs     Poincaré sections
  dimension.rs   box counting and correlation dimension
  verdict.rs     chaotic, periodic, quasiperiodic, at rest, or escaping
  report.rs      experiment runner, CSV and JSON
  web.rs         the engine's door to JavaScript
  main.rs        the `fractal` command
  server.rs      serves the lab on this computer
systems/         built-in systems, each an ordinary .fractal file
lab/             the browser lab, including the compiled engine.wasm
site/            landing page
tests/           engine tests
docs/            language guide, release notes, pictures
examples/        experiments to run and edit
scripts/         build helpers
```

## Look

A photographer's studio: a grey paper backdrop that curves from floor to wall, one large
soft lamp above, a tall lamp on each side, and a turntable set into the floor. The orbit
hangs in the middle as a lacquered, chrome or clay object and throws a soft shadow.

- **Greys** carry the room, the panels and the text.
- **Gels** carry the colour. Each gel is a set of three colours for slow, medium and fast.
- **The desk** below the studio is dark graphite, with one vertical fader per parameter.
- **Prints** on the desk hold the measurements, drawn as ink on pale paper.

## Build stages

### Stage 1: Engine

Goal: read a system from a text file and follow it through time.

- [ ] Expression compiler with exact derivatives
- [ ] The `.fractal` language, with line and column in every error
- [ ] Four solvers: Euler, RK4, adaptive RK45, implicit midpoint (symplectic)
- [ ] Fifteen built-in systems
- [ ] Tests for order of accuracy, energy and closed orbits

### Stage 2: Measurements

Goal: say how chaotic a system is, with numbers that match the literature.

- [ ] Lyapunov spectrum and Kaplan-Yorke dimension
- [ ] Bifurcation sweeps
- [ ] Poincaré sections, including once per beat for driven systems
- [ ] Box-counting and correlation dimension
- [ ] Verdict in plain words
- [ ] Tests against known values for Lorenz, Rössler, Hénon and the logistic map

### Stage 3: Command line

Goal: reproduce an experiment without opening anything.

- [ ] `fractal run`, for a file or a built-in system, with `--set` and `--solver`
- [ ] Results folder: experiment file, trajectory, section, sweep and report
- [ ] `fractal list`
- [ ] `fractal` opens the lab in the browser

### Stage 4: Studio

Goal: make an orbit look like an object worth photographing.

- [ ] WebAssembly build of the engine
- [ ] Backdrop, lamps, turntable, soft coloured shadows
- [ ] Tubes for flows and beads for maps, sized by how dense the orbit is
- [ ] Final light, framing and wall lettering
- [ ] Gels and finishes checked on every system

### Stage 5: Lab

Goal: explore, measure and save, all in one screen.

- [ ] Turntable, tilt and zoom
- [ ] Parameter and start faders
- [ ] System picker with a small studio picture of each system
- [ ] Readout: verdict, exponents, dimension
- [ ] Sweep print, with click to set and drag to zoom
- [ ] Section, twins and dimension prints
- [ ] Equation editor with live errors
- [ ] Save as picture, CSV, `.fractal` file or link
- [ ] Phone layout, keyboard use and reduced motion

### Stage 6: Landing page

Goal: show what chaos is in one scroll, then hand over the lab.

- [ ] React and Vite project in `site/`
- [ ] Opening scene: scrolling raises one number and a single loop turns into chaos
- [ ] Headline whose letter widths follow the orbit's own peaks
- [ ] Gallery of systems
- [ ] Bifurcation diagram that can be zoomed without end
- [ ] Section on writing your own system
- [ ] Install section
- [ ] Lab served at `/lab`
- [ ] Hosting configuration for `fractal.ksanrelay.in`
- [ ] Checked at phone and desktop widths

### Stage 7: Release

Goal: publish v0.1.0.

- [ ] README and language guide
- [ ] Continuous integration: format, lint, tests, WebAssembly build
- [ ] Release workflow with macOS, Linux and Windows binaries
- [ ] Tag `v0.1.0` and publish the release

## Progress

| Stage | State |
|---|---|
| 1. Engine | In progress |
| 2. Measurements | Not started |
| 3. Command line | Not started |
| 4. Studio | Not started |
| 5. Lab | Not started |
| 6. Landing page | Not started |
| 7. Release | Not started |

## Parked ideas

These are in the idea file and can come after the first release:

- Networks of coupled systems and synchronisation
- Noise and stochastic differential equations
- Multifractal analysis
- Following Hopf and saddle-node bifurcations directly
- Basins of attraction
- Automatic search for periodic orbits and chaotic regions
