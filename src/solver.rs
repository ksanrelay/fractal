//! Ways to move a system forward in time.

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Method {
    /// One slope per step. Fast, rough, and a good way to see what a solver error looks like.
    Euler,
}

impl Method {
    pub const ALL: [Method; 1] = [Method::Euler];

    pub fn name(self) -> &'static str {
        match self {
            Method::Euler => "euler",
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
}
