//! Lyapunov exponents: how fast nearby starting points move apart.
//!
//! The orbit carries a set of tangent vectors along with it. They are straightened with
//! Gram-Schmidt at regular intervals, and the average growth along each one is an exponent.

use crate::model::{Kind, Model};
use crate::orbit::Orbit;
use crate::solver::{Method, Solver};

/// Follows an orbit and its tangent vectors.
pub struct Spectrum<'a> {
    model: &'a Model,
    /// The state, followed by each tangent vector.
    y: Vec<f64>,
    t: f64,
    count: usize,
    growth: Vec<f64>,
    elapsed: f64,
    solver: Solver,
}

impl<'a> Spectrum<'a> {
    /// Measures the `count` largest exponents. Runs through the skip time first.
    pub fn new(model: &'a Model, count: usize) -> Spectrum<'a> {
        let mut orbit = Orbit::new(model);
        orbit.settle();
        let n = model.dim();
        let mut y = vec![0.0; n * (1 + count)];
        y[..n].copy_from_slice(&orbit.x);
        for k in 0..count {
            y[n * (1 + k) + k] = 1.0;
        }
        // Only the adaptive method copes with close encounters; RK4 suits everything else.
        let method = if model.method == Method::Rk45 { Method::Rk45 } else { Method::Rk4 };
        let solver = Solver::new(method, y.len());
        Spectrum { model, y, t: orbit.t, count, growth: vec![0.0; count], elapsed: 0.0, solver }
    }

    /// Advances by `steps` steps. Returns false if the orbit escaped.
    pub fn advance(&mut self, steps: usize) -> bool {
        let n = self.model.dim();
        let mut slots = self.model.slots();
        let mut duals = self.model.slots();
        let mut next = self.y.clone();
        let every = if self.model.kind == Kind::Map { 1 } else { 10 };
        for step in 1..=steps {
            let model = self.model;
            let mut f = |t: f64, y: &[f64], out: &mut [f64]| {
                let (x, tangents) = y.split_at(n);
                let (dx, moved) = out.split_at_mut(n);
                model.apply(t, x, dx, &mut slots);
                for (v, dv) in tangents.chunks(n).zip(moved.chunks_mut(n)) {
                    model.tangent(t, x, v, dv, &mut duals);
                }
            };
            match model.kind {
                Kind::Map => {
                    f(self.t, &self.y, &mut next);
                    self.y.copy_from_slice(&next);
                }
                Kind::Flow => self.solver.step(&mut f, self.t, &mut self.y, model.step),
            }
            self.t += model.step;
            self.elapsed += model.step;
            if step % every == 0 || step == steps {
                self.straighten();
                if self.y.iter().any(|v| !v.is_finite()) {
                    return false;
                }
            }
        }
        true
    }

    /// Gram-Schmidt. Records how much each vector grew, then resets its length to one.
    fn straighten(&mut self) {
        let n = self.model.dim();
        let tangents = &mut self.y[n..];
        for k in 0..self.count {
            let (done, rest) = tangents.split_at_mut(k * n);
            let v = &mut rest[..n];
            for u in done.chunks(n) {
                let along: f64 = u.iter().zip(v.iter()).map(|(a, b)| a * b).sum();
                for (v, u) in v.iter_mut().zip(u) {
                    *v -= along * u;
                }
            }
            // The floor keeps a fully contracting direction from becoming ln(0).
            let length = v.iter().map(|v| v * v).sum::<f64>().sqrt().max(1e-300);
            self.growth[k] += length.ln();
            for v in v {
                *v /= length;
            }
        }
    }

    pub fn exponents(&self) -> Vec<f64> {
        let mut all: Vec<f64> = self.growth.iter().map(|g| g / self.elapsed).collect();
        all.sort_by(|a, b| b.total_cmp(a));
        all
    }
}

/// All exponents of a system, largest first. `None` if the orbit escapes.
pub fn spectrum(model: &Model, steps: usize) -> Option<Vec<f64>> {
    let mut spectrum = Spectrum::new(model, model.dim());
    spectrum.advance(steps).then(|| spectrum.exponents())
}

/// The largest exponent only, which is all a sweep needs.
pub fn largest(model: &Model, steps: usize) -> Option<f64> {
    let mut spectrum = Spectrum::new(model, 1);
    spectrum.advance(steps).then(|| spectrum.exponents()[0])
}

/// The Kaplan-Yorke dimension: an attractor's dimension estimated from its exponents.
pub fn kaplan_yorke(exponents: &[f64]) -> f64 {
    let mut sum = 0.0;
    for (i, &l) in exponents.iter().enumerate() {
        if sum + l < 0.0 {
            return i as f64 + sum / l.abs();
        }
        sum += l;
    }
    exponents.len() as f64
}
