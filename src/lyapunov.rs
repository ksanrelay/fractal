//! Lyapunov exponents: how fast nearby starting points move apart.
//!
//! The orbit carries a set of tangent vectors along with it. They are straightened with
//! Gram-Schmidt at regular intervals, and the average growth along each one is an exponent.

use crate::model::{Kind, Model};
use crate::orbit::{steps, Orbit};
use crate::solver::{Method, Solver};

/// Steps before counting starts. The tangent vectors begin in arbitrary directions, and need
/// this time to turn into the ones that grow and shrink with the orbit.
const WARM: usize = 5000;
/// Steps between two records of the growth so far. The spread of the records gives the error.
const BLOCK: usize = 5000;

/// Follows an orbit and its tangent vectors.
pub struct Spectrum {
    model: Model,
    /// The state, followed by each tangent vector.
    y: Vec<f64>,
    t: f64,
    step: f64,
    count: usize,
    growth: Vec<f64>,
    records: Vec<Vec<f64>>,
    taken: usize,
    /// Steps into the current lap.
    along: usize,
    solver: Solver,
    /// For an orbit that closes: where a lap starts, and its length in steps.
    lap: Option<(Vec<f64>, usize)>,
}

impl Spectrum {
    /// Prepares to measure the `count` largest exponents. Runs through the skip time first.
    pub fn new(model: &Model, count: usize) -> Spectrum {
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
        Spectrum {
            model: model.clone(),
            y,
            t: orbit.t,
            step: model.step,
            count,
            growth: vec![0.0; count],
            records: Vec::new(),
            taken: 0,
            along: 0,
            solver,
            lap: None,
        }
    }

    /// Prepares to measure every exponent, with the first steps already behind it.
    pub fn whole(model: &Model) -> Option<Spectrum> {
        let mut spectrum = Spectrum::new(model, model.dim());
        // Rounding pushes an orbit off a closed path that is not stable, so each lap starts
        // from the same point again. The exponents are then those of the path itself.
        if let Some(time) = lap(model, &spectrum.y[..model.dim()]) {
            let steps = (time / model.step).round().max(1.0);
            spectrum.step = time / steps;
            spectrum.lap = Some((spectrum.y[..model.dim()].to_vec(), steps as usize));
        }
        spectrum.warm(WARM).then_some(spectrum)
    }

    /// Runs for a while without counting. Returns false if the orbit escaped.
    fn warm(&mut self, steps: usize) -> bool {
        let fine = self.advance(steps);
        self.growth.fill(0.0);
        self.records.clear();
        self.taken = 0;
        fine
    }

    /// Advances by `steps` steps. Returns false if the orbit escaped.
    pub fn advance(&mut self, steps: usize) -> bool {
        let n = self.model.dim();
        let mut slots = self.model.slots();
        let mut duals = self.model.slots();
        let mut next = self.y.clone();
        let every = if self.model.kind == Kind::Map { 1 } else { 10 };
        for step in 1..=steps {
            let model = &self.model;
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
                Kind::Flow => self.solver.step(&mut f, self.t, &mut self.y, self.step),
            }
            self.t += self.step;
            self.taken += 1;
            self.along += 1;
            if let Some((home, _)) = self.lap.as_ref().filter(|(_, lap)| self.along == *lap) {
                self.y[..n].copy_from_slice(home);
                self.along = 0;
            }
            if step % every == 0 || step == steps {
                self.straighten();
                if self.taken / BLOCK > self.records.len() {
                    self.records.push(self.growth.clone());
                }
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

    fn elapsed(&self) -> f64 {
        self.taken as f64 * self.step
    }

    /// Exponents, largest first, each with its standard error.
    pub fn measured(&self) -> Vec<(f64, f64)> {
        let mut all: Vec<(f64, f64)> =
            (0..self.count).map(|k| (self.growth[k] / self.elapsed(), self.error(k))).collect();
        // A driven system has the clock as one more direction. It neither grows nor shrinks.
        if self.model.kind == Kind::Flow && self.model.driven() {
            all.push((0.0, 0.0));
        }
        all.sort_by(|a, b| b.0.total_cmp(&a.0));
        all
    }

    pub fn exponents(&self) -> Vec<f64> {
        self.measured().into_iter().map(|(value, _)| value).collect()
    }

    /// The spread between twenty parts of the run, as a standard error of the whole.
    fn error(&self, k: usize) -> f64 {
        const PARTS: usize = 20;
        let long = self.records.len() / PARTS;
        if long == 0 {
            return f64::NAN;
        }
        let at = |i: usize| if i == 0 { 0.0 } else { self.records[i * long - 1][k] };
        let time = (long * BLOCK) as f64 * self.step;
        let parts: Vec<f64> = (0..PARTS).map(|i| (at(i + 1) - at(i)) / time).collect();
        let mean = parts.iter().sum::<f64>() / PARTS as f64;
        let square: f64 = parts.iter().map(|p| (p - mean).powi(2)).sum();
        (square / ((PARTS - 1) * PARTS) as f64).sqrt()
    }

    /// Closer to zero than this, an exponent counts as zero. A finite run never gives an exact
    /// zero, but the difference shrinks as the run gets longer.
    pub fn noise(&self) -> f64 {
        let top = self.exponents().iter().fold(1.0, |m: f64, l| m.max(l.abs()));
        (4.0 / self.elapsed()).max(1e-3) * top.sqrt()
    }

    /// Whether the orbit is a closed path that is followed again and again.
    pub fn closed(&self) -> bool {
        self.lap.is_some()
    }

    /// The Kaplan-Yorke dimension. `None` where volumes do not shrink, because such a system
    /// has no attractor to give a dimension to.
    pub fn size(&self) -> Option<f64> {
        let noise = self.noise();
        let mut all = self.exponents();
        let top = all.iter().fold(0.0, |m: f64, l| m.max(l.abs()));
        if all.iter().sum::<f64>() >= -1e-3 * top {
            return None;
        }
        for l in all.iter_mut().filter(|l| l.abs() <= noise) {
            *l = 0.0;
        }
        Some(kaplan_yorke(&all))
    }
}

/// The time an orbit takes to come back to `home`, if that happens at the end of its run.
fn lap(model: &Model, home: &[f64]) -> Option<f64> {
    if model.kind == Kind::Map || model.driven() {
        return None;
    }
    let mut orbit = Orbit::from(model, home.to_vec());
    let away = |x: &[f64]| x.iter().zip(home).map(|(a, b)| (a - b).powi(2)).sum::<f64>().sqrt();
    let count = steps(model, model.run);
    let (mut size, mut best) = (0.0f64, (f64::INFINITY, 0.0, Vec::new()));
    for i in 0..count + count / 100 + 1 {
        let before = (orbit.t, orbit.x.clone());
        orbit.advance();
        let gap = away(&orbit.x);
        size = size.max(gap);
        if i >= count - count / 100 && gap < best.0 {
            best = (gap, before.0, before.1);
        }
    }
    let (_, since, before) = best;
    if before.is_empty() {
        return None;
    }
    // The closest point lies between two steps. Repeat the last one with a better length.
    let (mut slots, mut speed) = (model.slots(), vec![0.0; home.len()]);
    let mut h = model.step;
    for _ in 0..6 {
        (orbit.t, orbit.x) = (since, before.clone());
        orbit.advance_by(h);
        if away(&orbit.x) < 1e-5 * size && size > 1e-3 {
            return Some(orbit.t);
        }
        model.apply(orbit.t, &orbit.x, &mut speed, &mut slots);
        let along: f64 = (0..home.len()).map(|i| (home[i] - orbit.x[i]) * speed[i]).sum();
        let square: f64 = speed.iter().map(|v| v * v).sum();
        h = (h + along / square).clamp(0.0, 2.0 * model.step);
        if !h.is_finite() {
            return None;
        }
    }
    None
}

/// All exponents of a system, largest first. `None` if the orbit escapes.
pub fn spectrum(model: &Model, steps: usize) -> Option<Spectrum> {
    let mut spectrum = Spectrum::whole(model)?;
    spectrum.advance(steps).then_some(spectrum)
}

/// The largest exponent only, which is all a sweep needs.
pub fn largest(model: &Model, steps: usize) -> Option<f64> {
    let mut spectrum = Spectrum::new(model, 1);
    (spectrum.warm(steps / 5) && spectrum.advance(steps))
        .then(|| spectrum.growth[0] / spectrum.elapsed())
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
