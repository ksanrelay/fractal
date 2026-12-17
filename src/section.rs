//! Poincaré sections: a flow seen only at the moments it crosses a plane.

use crate::model::{wrap, Kind, Model, Plane};
use crate::orbit::Orbit;

/// Collects up to `count` crossings, giving up after `limit` steps.
pub fn section(model: &Model, plane: &Plane, count: usize, limit: usize) -> Vec<Vec<f64>> {
    let mut orbit = Orbit::new(model);
    orbit.settle();
    let mut points = match plane {
        Plane::Rising { var, value } => rising(&mut orbit, *var, *value, count, limit),
        Plane::Every(period) => {
            let period = model.constant(period);
            strobe(&mut orbit, period, count, limit)
        }
    };
    for (var, _) in model.angles.iter().enumerate().filter(|(_, angle)| **angle) {
        for p in &mut points {
            p[var] = wrap(p[var]);
        }
    }
    points
}

fn rising(
    orbit: &mut Orbit,
    var: usize,
    value: f64,
    count: usize,
    limit: usize,
) -> Vec<Vec<f64>> {
    let mut points = Vec::new();
    let mut before = orbit.x.clone();
    for _ in 0..limit {
        if points.len() == count {
            break;
        }
        let since = orbit.t;
        orbit.advance();
        if orbit.escaped() {
            break;
        }
        let model = orbit.model;
        let (below, above) =
            (model.gap(var, before[var], value), model.gap(var, orbit.x[var], value));
        // An angle also changes sign half a turn away from the plane. That is no crossing.
        if below < 0.0 && above >= 0.0 && (!model.angles[var] || above - below < 3.0) {
            let after = (orbit.t, orbit.x.clone());
            if orbit.model.kind == Kind::Flow {
                land(orbit, since, &before, var, value);
            }
            points.push(orbit.x.clone());
            (orbit.t, orbit.x) = after;
        }
        before.copy_from_slice(&orbit.x);
    }
    points
}

/// Finds the crossing inside the last step by repeating it with better and better lengths.
fn land(orbit: &mut Orbit, since: f64, before: &[f64], var: usize, value: f64) {
    let (mut low, mut high) = (0.0, orbit.t - since);
    let (mut below, mut above) =
        (orbit.model.gap(var, before[var], value), orbit.model.gap(var, orbit.x[var], value));
    for _ in 0..8 {
        let h = low + (high - low) * below / (below - above);
        (orbit.t, orbit.x) = (since, before.to_vec());
        orbit.advance_by(h);
        let miss = orbit.model.gap(var, orbit.x[var], value);
        if miss.abs() < 1e-10 || h <= 0.0 {
            break;
        }
        if miss < 0.0 {
            (low, below) = (h, miss);
        } else {
            (high, above) = (h, miss);
        }
    }
}

/// Takes one point per period of a driven system.
fn strobe(orbit: &mut Orbit, period: f64, count: usize, limit: usize) -> Vec<Vec<f64>> {
    if !(period.is_finite() && period > 0.0) {
        return Vec::new();
    }
    // Stretch the step slightly so that a whole number of steps makes one period.
    let per = (period / orbit.model.step).ceil().max(1.0) as usize;
    let h = period / per as f64;
    // Start on a whole period, so that the picture does not depend on the skip time.
    let wait = (orbit.t / period).ceil() * period - orbit.t;
    for _ in 0..per {
        orbit.advance_by(wait / per as f64);
    }
    let mut points = Vec::new();
    for _ in 0..count.min(limit / per) {
        for _ in 0..per {
            orbit.advance_by(h);
        }
        if orbit.escaped() {
            break;
        }
        points.push(orbit.x.clone());
    }
    points
}
