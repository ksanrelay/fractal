<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo/logo-white.svg">
    <img src="docs/logo/logo-black.svg" alt="Fractal" height="64">
  </picture>
</h1>

A laboratory for nonlinear dynamics.

Fractal simulates systems that follow exact rules and still cannot be predicted for long.
It draws their orbits as lit objects, puts every number on a slider, and measures how
chaotic they are. Everything runs on your computer.

![The Fractal lab showing the Lorenz system](docs/lab.jpg)

**[Open the lab](https://fractal.ksanrelay.in/lab/)** in your browser, or keep it on your
machine.

## Install

With [Rust](https://rustup.rs):

```sh
cargo install --git https://github.com/ksanrelay/fractal
```

Ready-made programs for macOS, Linux and Windows are on the
[releases page](https://github.com/ksanrelay/fractal/releases).

## Use

```sh
fractal                             # open the lab in your browser
fractal list                        # the systems that come with it
fractal run lorenz --set rho=24     # run one without the lab and save the numbers
fractal run my-system.fractal       # run your own
```

```
$ fractal run henon
Hénon map
Behaviour          Chaotic
Lyapunov exponents    0.4190   -1.6230
Standard errors       0.0002    0.0002
Kaplan-Yorke dim.  1.258
Box dimension      1.24
Correlation dim.   1.20
Sweep              a from 0.9 to 1.42
Saved 4 files in henon-run
```

## In the lab

- **Fifteen systems**, from Lorenz and the double pendulum to the Hénon and Ikeda maps.
- **Bifurcation** sweeps one parameter and shows loops doubling into chaos. Click to go there, drag to zoom.
- **Section** cuts through an orbit and shows the pattern inside.
- **Divergence** starts two orbits one millionth apart and tracks how they separate.
- **Dimension** counts boxes and close pairs to measure how rough an attractor is.
- **Equations** lets you edit the system while it turns.
- **Save** a picture, the orbit as CSV, the experiment, or a link to exactly what you see.

## Write a system

```
name Rössler

param c = 5.7 from 1 to 14

x' = -y - z
y' = x + 0.2 * y
z' = 0.2 + z * (x - c)

start x = 1, y = 1, z = 0
solve rk4 step 0.02
run 320 skip 200

find exponents
find sweep c from 2 to 8 watch x
```

The [language guide](docs/language.md) covers every line. More files are in
[`systems`](systems) and [`examples`](examples).

## How it works

One Rust engine, without dependencies, does all the mathematics. The `fractal` program uses
it directly. The lab uses the same code compiled to WebAssembly, so both give the same
numbers. Derivatives come from automatic differentiation, so a new system needs nothing but
its equations. The tests compare results with published values.

## Develop

```sh
cargo test                  # engine tests
./scripts/build-lab.sh      # rebuild lab/engine.wasm after changing src/
cargo run                   # open the lab
cd site && npm install && npm run dev    # landing page
```

`build-lab.sh` needs `rustup target add wasm32-unknown-unknown`. The plan and its progress
are in [`dev.md`](dev.md).

## License

[MIT](LICENSE). Made by [Ksan Relay](https://ksanrelay.in). The Geist typeface is under
the [SIL Open Font License](lab/geist-LICENSE.txt).
