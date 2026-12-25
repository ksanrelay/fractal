# Fractal: development plan

Fractal is a small open-source laboratory for nonlinear dynamics, made by Ksan Relay. It simulates
systems whose behaviour is fully determined and still impossible to predict far ahead,
shows their orbits as lit objects, and measures how chaotic they are.

This file is the working plan. Tasks are ticked as they are finished.

## Ground rules

- **Minimal.** A few things done well. The idea file is a menu, not a scope.
- **Runs anywhere.** Everything is computed on the visitor's own machine. Hosting means
  static files only, with no accounts, no telemetry and no paid services.
- **One engine.** The terminal, the lab and the landing page run the same Rust code, so
  they can never disagree.
- **Checked.** Every measurement is tested against a published or exact value.
- **Beautiful.** Black, white and one accent. Glass that behaves like glass.

## Stack

| Part | Choice | Reason |
|---|---|---|
| Engine | Rust, no dependencies | Fast, and compiles to both targets below |
| Browser engine | WebAssembly, plain exports | No server and no binding generator |
| Command line | `clap` | Standard argument parsing and help text |
| Local server | `tiny_http` | Small, no async runtime |
| Lab | Plain HTML, CSS and JavaScript | No build step, embedded in the binary |
| 3D | WebGL 2, own renderer in `lab/studio.js` | Full control of light and shadow, shared by lab and site |
| Glass | WebGL 2, own compositor in `lab/glass.js` | Refracts the real page, which CSS filters cannot do in every browser |
| Landing page | React, Vite, Motion, Lenis | Static output, animated page |
| Type | Geist | The typeface of the Ksan Relay site |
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

A black room or a white one, with nothing in it but the orbit and the instruments. The
interface is liquid glass, drawn in WebGL and never imitated with CSS.

- **Black and white** carry the rooms, the panels and the text. Black is `#000`, white is
  `#fff`.
- **Rose**, a soft red close to pink, is the one accent: the orbit, the chosen value, chaos in a plot.
- **Glass** is a lens. `lab/glass.js` draws the page to a texture, and every panel, button
  and slider then bends that picture with Snell's law, once per colour. There are two
  layers, so a control also bends the panel under it.
- **Liquid** is the only kind of gradient, and only the landing page has it. The lab has none.
- **Motion** in the lab always starts from what is on screen. `lab/ease.js` and the glass blend
  old into new, so nothing jumps. With reduced motion switched on, changes are instant.

## Build stages

### Stage 1: Engine

Goal: read a system from a text file and follow it through time.

- [x] Expression compiler with exact derivatives
- [x] The `.fractal` language, with line and column in every error
- [x] Four solvers: Euler, RK4, adaptive RK45, implicit midpoint (symplectic)
- [x] Fifteen built-in systems
- [x] Tests for order of accuracy, energy and closed orbits

### Stage 2: Measurements

Goal: say how chaotic a system is, with numbers that match the literature.

- [x] Lyapunov spectrum and Kaplan-Yorke dimension
- [x] Bifurcation sweeps
- [x] Poincaré sections, including once per beat for driven systems
- [x] Box-counting and correlation dimension
- [x] Verdict in plain words
- [x] Tests against known values for Lorenz, Rössler, Hénon and the logistic map

### Stage 3: Command line

Goal: reproduce an experiment without opening anything.

- [x] `fractal run`, for a file or a built-in system, with `--set` and `--solver`
- [x] Results folder: experiment file, trajectory, section, sweep and report
- [x] `fractal list`
- [x] `fractal` opens the lab in the browser

### Stage 4: Studio

Goal: make an orbit look like an object worth photographing.

- [x] WebAssembly build of the engine
- [x] Backdrop, lamps, turntable, soft coloured shadows
- [x] Tubes for flows and beads for maps, sized by how dense the orbit is
- [x] Final light, framing and wall lettering
- [x] Gels and finishes checked on every system

### Stage 5: Lab

Goal: explore, measure and save, all in one screen.

- [x] Turntable, tilt and zoom
- [x] Parameter and start faders
- [x] System picker with a small studio picture of each system
- [x] Readout: verdict, exponents, dimension
- [x] Sweep print, with click to set and drag to zoom
- [x] Section, twins and dimension prints
- [x] Equation editor with live errors
- [x] Save as picture, CSV, `.fractal` file or link
- [x] Phone layout, keyboard use and reduced motion

### Stage 6: Landing page

Goal: show what chaos is in one scroll, then hand over the lab.

- [x] React and Vite project in `site/`
- [x] Opening scene: scrolling raises one number and a single loop turns into chaos
- [x] Headline whose letter widths follow the orbit's own peaks
- [x] Gallery of systems
- [x] Bifurcation diagram that can be zoomed without end
- [x] Section on writing your own system
- [x] Install section
- [x] Lab served at `/lab`
- [x] Hosting configuration for `fractal.ksanrelay.in`
- [x] Checked at phone and desktop widths

### Stage 7: Release

Goal: publish v0.1.0.

- [x] README and language guide
- [x] Continuous integration: format, lint, tests, WebAssembly build
- [x] Release workflow with macOS, Linux and Windows binaries
- [x] Tag `v0.1.0` and publish the release

### Stage 8: Glass

Goal: a professional instrument in black, white and rose. Replaces the grey studio of
v0.1.0.

- [x] Glass compositor with refraction, frosting, dispersion and rim light
- [x] Glass sliders, tabs and buttons that move like liquid
- [x] Black room, white room, floor ring and reflection
- [x] New lab interface with more figures in the readout
- [x] Still opening scene: the Clifford map as one finished picture of a billion steps
- [x] The page draws a frame only when something changes
- [x] Words and pictures of the landing page drawn on the glass canvas
- [x] Glass orb at the pointer of the landing page, which magnifies the opening picture and the gallery
- [x] Slower scrolling
- [x] New logo: one stem that divides into two arms and reads as F. Files are in `docs/logo`
- [x] No liquid in the lab, and every action there glides or blends
- [x] Figures checked against published values and independent calculations: longer runs, standard
  errors, the clock of driven systems, angles, closed paths
- [x] Footer, privacy policy, terms of use and disclaimer
- [x] Search: every page is written out as HTML by `site/prerender.js`, with a sitemap and structured data
- [x] A guide at `/fractals/` that answers the search "what is a fractal", with dimensions measured by the engine
- [ ] Safari, Firefox and a real phone
- [x] Release `v0.2.0`

## Progress

| Stage | State |
|---|---|
| 1. Engine | Done |
| 2. Measurements | Done |
| 3. Command line | Done |
| 4. Studio | Done |
| 5. Lab | Done |
| 6. Landing page | Done |
| 7. Release | Done |
| 8. Glass | Released as v0.2.0. Safari, Firefox and a real phone still to be checked |

## Parked ideas

These are in the idea file and can come after the first release:

- Networks of coupled systems and synchronisation
- Noise and stochastic differential equations
- Multifractal analysis
- Following Hopf and saddle-node bifurcations directly
- Basins of attraction
- Automatic search for periodic orbits and chaotic regions
