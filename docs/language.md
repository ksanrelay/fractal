# The `.fractal` language

A system is a plain text file. Each line says one thing, and the lines may come in any
order. Anything after `#` is a comment.

```
name Lorenz
about A simplified model of heated air.

param sigma = 10 from 0 to 30
param rho = 28 from 0 to 200
param beta = 8/3 from 0 to 6

x' = sigma * (y - x)
y' = x * (rho - z) - y
z' = x * y - beta * z

start x = 1, y = 1, z = 20
solve rk4 step 0.005
run 90 skip 20

find exponents
find section z = 27
find sweep rho from 0 to 200 watch x
```

## Equations

| Line | Meaning |
|---|---|
| `x' = y - x` | How fast `x` changes. The system is a flow. |
| `x -> 1 - x^2` | The next value of `x`. The system is a map. |
| `let r = x^2 + y^2` | A name for part of an equation. It may use the `let` lines above it. |

A file uses either `'` or `->`, not both.

Equations understand `+ - * / ^`, brackets, `pi`, `e`, the time `t`, and these functions:
`sin` `cos` `tan` `asin` `acos` `atan` `sinh` `cosh` `tanh` `exp` `ln` `sqrt` `abs`
`sign` `floor` `min(a, b)` `max(a, b)` `mod(a, b)`.

## Settings

| Line | Meaning |
|---|---|
| `name Lorenz` | The title. |
| `about ...` | One sentence shown in the lab. |
| `param rho = 28 from 0 to 200` | A number with a slider. Without a range, one is guessed. |
| `start x = 1, y = 0` | Where the orbit begins. Missing variables start at 0.1. |
| `angle a, b` | These variables are angles: after a full turn they are back at the same place. |
| `view x, y, z` | What to draw, as up to three equations. The third points up. |
| `solve rk4 step 0.01` | The solver and its time step. Flows only. |
| `run 100 skip 20` | How long to record, after waiting. Time for a flow, iterations for a map. |

## Solvers

| Name | Use it for |
|---|---|
| `euler` | Seeing what a poor solver does to an orbit. |
| `rk4` | Almost everything. |
| `rk45` | Orbits that are slow in one place and very fast in another. It picks its own steps. |
| `midpoint` | Systems that keep their energy, such as a pendulum without friction. |

## Measurements

`find` lines tell `fractal run` what to measure. The lab uses them as its first settings.

| Line | Result |
|---|---|
| `find exponents` | All Lyapunov exponents, the Kaplan-Yorke dimension, and a verdict. |
| `find dimension` | Box-counting and correlation dimension. |
| `find section z = 27` | Every point where `z` rises through 27. |
| `find section every 2 * pi / omega` | One point per period, for a system driven by a clock. |
| `find sweep rho from 0 to 200 watch x` | A bifurcation diagram. |

## How the numbers are made

- **Exponents** come from 2 million steps, after a warm-up. `fractal run` prints a standard
  error for each one: the spread between twenty parts of the run.
- **A driven system** has its clock as one more direction, with an exponent of exactly 0. Its
  dimension counts the clock too, so write the `find section every` line to name the period.
- **The Kaplan-Yorke dimension** is given only where volumes shrink. A system that keeps its
  energy, such as a pendulum without friction, has no attractor to measure.
- **A path that closes** at the end of its `run` is followed again and again, so its exponents
  are those of the path itself, even if the path is not stable.
- **Box and correlation dimensions** are estimates from 1.6 million points. Expect them to be
  right to about 0.1, and lower for the correlation dimension where an orbit visits some parts
  far more often than others.

## Results

`fractal run lorenz` makes a folder called `lorenz-run`:

| File | Contents |
|---|---|
| `experiment.fractal` | The exact system that ran, including changes made with `--set`. |
| `trajectory.csv` | Time and every variable, one row per step. |
| `section.csv` | Section points, if the file asks for them. |
| `sweep.csv` | Parameter value and settled value, if the file asks for a sweep. |
| `report.json` | The measurements. |

Running `experiment.fractal` again on the same machine gives the same numbers. The lab may differ
in the last digits, because a browser rounds sines and cosines in its own way.
