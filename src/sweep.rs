//! Bifurcation diagrams: what a system settles into as one parameter changes.

use crate::model::{Kind, Model};
use crate::orbit::{steps, Orbit};

/// The values that make up one column of a bifurcation diagram.
///
/// A map gives its iterates. A flow gives the peaks of the watched variable, so one loop is
/// one dot, two alternating loops are two dots, and chaos is a smear.
pub fn column(model: &Model, watch: usize, count: usize) -> Vec<f64> {
    let mut orbit = Orbit::new(model);
    orbit.settle();
    if orbit.escaped() {
        return Vec::new();
    }
    match model.kind {
        Kind::Map => iterates(&mut orbit, watch, count),
        Kind::Flow => peaks(&mut orbit, watch, count),
    }
}

fn iterates(orbit: &mut Orbit, watch: usize, count: usize) -> Vec<f64> {
    let mut values = Vec::with_capacity(count);
    while values.len() < count && !orbit.escaped() {
        values.push(orbit.x[watch]);
        orbit.advance();
    }
    values
}

fn peaks(orbit: &mut Orbit, watch: usize, count: usize) -> Vec<f64> {
    let mut values = Vec::with_capacity(count);
    let mut before = orbit.x[watch];
    orbit.advance();
    let mut now = orbit.x[watch];
    for _ in 0..steps(orbit.model, orbit.model.run).max(1000) {
        orbit.advance();
        if orbit.escaped() || values.len() == count {
            break;
        }
        let after = orbit.x[watch];
        // The tiny margin keeps rounding noise at a fixed point from looking like peaks.
        let margin = 1e-9 * (1.0 + now.abs());
        if now > before && now >= after && now - before.min(after) > margin {
            // Fit a parabola through three points to find the top between samples.
            let bend = before - 2.0 * now + after;
            let lift = if bend == 0.0 { 0.0 } else { (after - before).powi(2) / (8.0 * bend) };
            values.push(now - lift);
        }
        (before, now) = (now, after);
    }
    if values.is_empty() && !orbit.escaped() {
        values.push(now);
    }
    values
}

/// A copy of the model with one parameter changed.
pub fn with(model: &Model, param: usize, value: f64) -> Model {
    let mut model = model.clone();
    model.params[param].value = value;
    model
}
