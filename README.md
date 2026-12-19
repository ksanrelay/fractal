# Fractal

A studio for chaos.

Fractal simulates systems that follow exact rules and still cannot be predicted for long.
It shows their orbits as lit objects in a grey photo studio, puts every number on a fader,
and measures how chaotic they are. Everything runs on your computer.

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
Lyapunov exponents 0.4192  -1.6231
Kaplan-Yorke size  1.258
Box dimension      1.250
Correlation dim.   1.198
Sweep              a from 0.9 to 1.42
Saved 4 files in henon-run
```

## In the lab

- **Fifteen systems**, from Lorenz and the double pendulum to the Hénon and Ikeda maps.
- **Sweep** one parameter and watch loops double into chaos. Click to go there, drag to zoom.
- **Section** cuts through an orbit and shows the pattern inside.
- **Twins** starts two orbits one millionth apart and tracks how they separate.
- **Dimension** counts boxes and close pairs to measure how rough an attractor is.
- **Equations** lets you edit the system while it turns.
- **Save** a picture, the orbit as CSV, the experiment, or a link to exactly what you see.
