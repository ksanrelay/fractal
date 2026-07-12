//! Ways to move a system forward in time.

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Method {
    /// One slope per step. Fast, rough, and a good way to see what a solver error looks like.
    Euler,
    /// The classic four-slope Runge-Kutta method.
    Rk4,
    /// Dormand-Prince: measures its own error and picks its own step size.
    Rk45,
    /// Implicit midpoint: symplectic, so energy does not drift in Hamiltonian systems.
    Midpoint,
}

impl Method {
    pub const ALL: [Method; 4] = [Method::Euler, Method::Rk4, Method::Rk45, Method::Midpoint];

    pub fn name(self) -> &'static str {
        match self {
            Method::Euler => "euler",
            Method::Rk4 => "rk4",
            Method::Rk45 => "rk45",
            Method::Midpoint => "midpoint",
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
    next: Vec<f64>,
    /// The step size the adaptive method found useful last time.
    pace: f64,
    /// Error allowed per step by the adaptive method.
    pub tolerance: f64,
}

/// Dormand-Prince coefficients.
const C: [f64; 7] = [0.0, 0.2, 0.3, 0.8, 8.0 / 9.0, 1.0, 1.0];
const A: [&[f64]; 7] = [
    &[],
    &[1.0 / 5.0],
    &[3.0 / 40.0, 9.0 / 40.0],
    &[44.0 / 45.0, -56.0 / 15.0, 32.0 / 9.0],
    &[19372.0 / 6561.0, -25360.0 / 2187.0, 64448.0 / 6561.0, -212.0 / 729.0],
    &[9017.0 / 3168.0, -355.0 / 33.0, 46732.0 / 5247.0, 49.0 / 176.0, -5103.0 / 18656.0],
    &[35.0 / 384.0, 0.0, 500.0 / 1113.0, 125.0 / 192.0, -2187.0 / 6784.0, 11.0 / 84.0],
];
/// Fifth-order weights minus fourth-order weights.
const E: [f64; 7] = [
    71.0 / 57600.0,
    0.0,
    -71.0 / 16695.0,
    71.0 / 1920.0,
    -17253.0 / 339200.0,
    22.0 / 525.0,
    -1.0 / 40.0,
];

impl Solver {
    pub fn new(method: Method, dim: usize) -> Solver {
        Solver {
            method,
            slopes: vec![vec![0.0; dim]; 7],
            mid: vec![0.0; dim],
            next: vec![0.0; dim],
            pace: f64::INFINITY,
            tolerance: 1e-9,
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
            Method::Rk45 => self.rk45(f, t, x, h),
            Method::Midpoint => self.midpoint(f, t, x, h),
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

    fn rk45(
        &mut self,
        f: &mut impl FnMut(f64, &[f64], &mut [f64]),
        t: f64,
        x: &mut [f64],
        h: f64,
    ) {
        let (mut now, end, least) = (t, t + h, h * 1e-7);
        while end - now > h * 1e-12 {
            let size = self.pace.min(end - now);
            for stage in 0..7 {
                self.mid.copy_from_slice(x);
                for (weight, slope) in A[stage].iter().zip(&self.slopes) {
                    for (m, k) in self.mid.iter_mut().zip(slope) {
                        *m += size * weight * k;
                    }
                }
                f(now + C[stage] * size, &self.mid, &mut self.slopes[stage]);
            }
            // The last stage is evaluated at the fifth-order result.
            let mut error: f64 = 0.0;
            for i in 0..x.len() {
                let miss: f64 = E.iter().zip(&self.slopes).map(|(e, k)| e * k[i]).sum();
                let scale = self.tolerance * (1.0 + x[i].abs().max(self.mid[i].abs()));
                error = error.max((size * miss).abs() / scale);
            }
            let good = error <= 1.0 || size <= least;
            if good {
                now += size;
                x.copy_from_slice(&self.mid);
            }
            // A NaN error means the orbit has blown up. Leave quickly; the caller checks.
            if !error.is_finite() {
                x.fill(f64::NAN);
                return;
            }
            let change = (0.9 * error.max(1e-10).powf(-0.2)).clamp(0.2, 5.0);
            // A step cut short by `end` says nothing against the larger pace.
            if !good || size * change > self.pace || size >= self.pace {
                self.pace = (size * change).max(least);
            }
        }
    }

    fn midpoint(
        &mut self,
        f: &mut impl FnMut(f64, &[f64], &mut [f64]),
        t: f64,
        x: &mut [f64],
        h: f64,
    ) {
        f(t, x, &mut self.slopes[0]);
        for (i, n) in self.next.iter_mut().enumerate() {
            *n = x[i] + h * self.slopes[0][i];
        }
        // Solve next = x + h f((x + next) / 2) by repeated substitution.
        for _ in 0..50 {
            for (i, m) in self.mid.iter_mut().enumerate() {
                *m = 0.5 * (x[i] + self.next[i]);
            }
            f(t + 0.5 * h, &self.mid, &mut self.slopes[0]);
            let mut moved: f64 = 0.0;
            for (i, n) in self.next.iter_mut().enumerate() {
                let better = x[i] + h * self.slopes[0][i];
                moved = moved.max((better - *n).abs() / (1.0 + better.abs()));
                *n = better;
            }
            if moved < 1e-14 {
                break;
            }
        }
        x.copy_from_slice(&self.next);
    }
}
