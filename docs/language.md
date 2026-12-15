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
| `param rho = 28 from 0 to 200` | A number with a fader. Without a range, one is guessed. |
| `start x = 1, y = 0` | Where the orbit begins. Missing variables start at 0.1. |
| `view x, y, z` | What to draw, as up to three equations. The third points up. |
| `solve rk4 step 0.01` | The solver and its time step. Flows only. |
| `run 100 skip 20` | How long to record, after waiting. Time for a flow, iterations for a map. |
