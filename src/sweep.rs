//! Bifurcation diagrams: what a system settles into as one parameter changes.

use crate::model::{Kind, Model};
use crate::orbit::Orbit;

/// The values that make up one column of a bifurcation diagram.
///
/// These are the values the watched variable takes, one per step.
pub fn column(model: &Model, watch: usize, count: usize) -> Vec<f64> {
    let mut orbit = Orbit::new(model);
    orbit.settle();
    if orbit.escaped() {
        return Vec::new();
    }
    match model.kind {
        Kind::Map => iterates(&mut orbit, watch, count),
        Kind::Flow => iterates(&mut orbit, watch, count),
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

/// A copy of the model with one parameter changed.
pub fn with(model: &Model, param: usize, value: f64) -> Model {
    let mut model = model.clone();
    model.params[param].value = value;
    model
}
