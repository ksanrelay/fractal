//! Poincaré sections: a flow seen only at the moments it crosses a plane.

use crate::model::{Kind, Model, Plane};
use crate::orbit::Orbit;

/// Collects up to `count` crossings, giving up after `limit` steps.
pub fn section(model: &Model, plane: &Plane, count: usize, limit: usize) -> Vec<Vec<f64>> {
    let mut orbit = Orbit::new(model);
    orbit.settle();
    match plane {
        Plane::Rising { var, value } => rising(&mut orbit, *var, *value, count, limit),
        Plane::Every(_) => Vec::new(),
    }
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
        if before[var] < value && orbit.x[var] >= value {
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
    let (mut below, mut above) = (before[var] - value, orbit.x[var] - value);
    for _ in 0..8 {
        let h = low + (high - low) * below / (below - above);
        (orbit.t, orbit.x) = (since, before.to_vec());
        orbit.advance_by(h);
        let miss = orbit.x[var] - value;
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
