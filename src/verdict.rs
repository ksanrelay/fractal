//! Says in one word what a system is doing.

use crate::model::{Kind, Model};
use crate::orbit::{steps, Orbit};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Verdict {
    Chaotic,
    /// Repeats. For a map, the number is the length of the cycle.
    Periodic(usize),
    /// Never repeats, but nearby points stay together.
    Quasiperiodic,
    Rest,
    Escapes,
}

impl Verdict {
    pub fn text(self) -> String {
        match self {
            Verdict::Chaotic => "Chaotic".into(),
            Verdict::Periodic(n) if n > 1 => format!("Repeats every {n}"),
            Verdict::Periodic(_) => "Periodic".into(),
            Verdict::Quasiperiodic => "Quasiperiodic".into(),
            Verdict::Rest => "Comes to rest".into(),
            Verdict::Escapes => "Escapes".into(),
        }
    }
}

/// Judges by the exponents, which are sorted from largest to smallest.
pub fn verdict(model: &Model, exponents: Option<&[f64]>) -> Verdict {
    let Some(exponents) = exponents else { return Verdict::Escapes };
    let mut orbit = Orbit::new(model);
    orbit.settle();
    if orbit.escaped() {
        return Verdict::Escapes;
    }
    let top = exponents[0];
    if model.kind == Kind::Map {
        return match cycle(&mut orbit) {
            Some(1) => Verdict::Rest,
            Some(n) => Verdict::Periodic(n),
            None if top > 1e-3 => Verdict::Chaotic,
            None => Verdict::Quasiperiodic,
        };
    }
    // A finite run never gives an exact zero, so allow for the typical drift.
    let noise = 0.012 * exponents.iter().fold(1.0, |m: f64, e| m.max(e.abs())).sqrt();
    if top > noise {
        return Verdict::Chaotic;
    }
    if still(&mut orbit) {
        return Verdict::Rest;
    }
    // Without a clock, one exponent is always zero: the one along the orbit itself.
    let zeros = exponents.iter().filter(|e| e.abs() <= noise).count();
    match (model.driven(), zeros) {
        (true, 0) | (false, 0..=1) => Verdict::Periodic(1),
        _ => Verdict::Quasiperiodic,
    }
}

/// The length of the cycle a map has settled into, if it is 64 or shorter.
fn cycle(orbit: &mut Orbit) -> Option<usize> {
    for _ in 0..5000 {
        orbit.advance();
    }
    let home = orbit.x.clone();
    (1..=64).find(|_| {
        orbit.advance();
        orbit.x.iter().zip(&home).all(|(a, b)| (a - b).abs() < 1e-7 * (1.0 + b.abs()))
    })
}

/// Whether a flow has stopped moving.
fn still(orbit: &mut Orbit) -> bool {
    for _ in 0..steps(orbit.model, orbit.model.run) {
        orbit.advance();
    }
    let home = orbit.x.clone();
    (0..2000).all(|_| {
        orbit.advance();
        orbit.x.iter().zip(&home).all(|(a, b)| (a - b).abs() < 1e-3 * (1.0 + b.abs()))
    })
}
