//! Ways to move a system forward in time.

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Method {
    /// One slope per step. Fast, rough, and a good way to see what a solver error looks like.
    Euler,
    /// The classic four-slope Runge-Kutta method.
    Rk4,
}

impl Method {
    pub const ALL: [Method; 2] = [Method::Euler, Method::Rk4];

    pub fn name(self) -> &'static str {
        match self {
            Method::Euler => "euler",
            Method::Rk4 => "rk4",
        }
    }

    pub fn named(name: &str) -> Option<Method> {
        Method::ALL.into_iter().find(|m| m.name() == name)
    }
}

/// Keeps the working memory for one system of equations.
pub struct Solver {
    method: Method,
    slopes: Vec<Vec<f64>>,
    mid: Vec<f64>,
}

impl Solver {
    pub fn new(method: Method, dim: usize) -> Solver {
        Solver {
            method,
            slopes: vec![vec![0.0; dim]; 4],
            mid: vec![0.0; dim],
        }
    }

    /// Moves `x` from time `t` to `t + h`. `f(t, x, out)` writes the rates of change.
    pub fn step(
        &mut self,
        f: &mut impl FnMut(f64, &[f64], &mut [f64]),
        t: f64,
        x: &mut [f64],
        h: f64,
    ) {
        match self.method {
            Method::Euler => self.euler(f, t, x, h),
            Method::Rk4 => self.rk4(f, t, x, h),
        }
    }

    fn euler(
        &mut self,
        f: &mut impl FnMut(f64, &[f64], &mut [f64]),
        t: f64,
        x: &mut [f64],
        h: f64,
    ) {
        f(t, x, &mut self.slopes[0]);
        for (x, k) in x.iter_mut().zip(&self.slopes[0]) {
            *x += h * k;
        }
    }

    fn rk4(
        &mut self,
        f: &mut impl FnMut(f64, &[f64], &mut [f64]),
        t: f64,
        x: &mut [f64],
        h: f64,
    ) {
        f(t, x, &mut self.slopes[0]);
        for (stage, part) in [(1, 0.5), (2, 0.5), (3, 1.0)] {
            for (i, m) in self.mid.iter_mut().enumerate() {
                *m = x[i] + h * part * self.slopes[stage - 1][i];
            }
            f(t + h * part, &self.mid, &mut self.slopes[stage]);
        }
        let k = &self.slopes;
        for (i, x) in x.iter_mut().enumerate() {
            *x += h / 6.0 * (k[0][i] + 2.0 * k[1][i] + 2.0 * k[2][i] + k[3][i]);
        }
    }
}
