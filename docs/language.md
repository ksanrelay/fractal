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
