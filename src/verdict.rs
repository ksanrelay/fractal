//! Says in one word what a system is doing.

use crate::lyapunov::Spectrum;
use crate::model::{Kind, Model};
use crate::orbit::{steps, Orbit};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Verdict {
    Chaotic,
    /// Repeats. For a map, the number is the length of the cycle.
    Periodic(usize),
    /// Repeats, but only as long as nothing disturbs it.
    Unstable,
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
            Verdict::Unstable => "Periodic, unstable".into(),
            Verdict::Quasiperiodic => "Quasiperiodic".into(),
            Verdict::Rest => "Comes to rest".into(),
            Verdict::Escapes => "Escapes".into(),
        }
    }
}

/// Judges by the exponents.
pub fn verdict(model: &Model, spectrum: Option<&Spectrum>) -> Verdict {
    let Some(spectrum) = spectrum else { return Verdict::Escapes };
    let (exponents, noise) = (spectrum.exponents(), spectrum.noise());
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
            None if top > noise => Verdict::Chaotic,
            None => Verdict::Quasiperiodic,
        };
    }
    if top > noise {
        return if spectrum.closed() { Verdict::Unstable } else { Verdict::Chaotic };
    }
    if still(&mut orbit) {
        return Verdict::Rest;
    }
    // One exponent is always zero: the one along the orbit, or along the clock that drives it.
    let zeros = exponents.iter().filter(|e| e.abs() <= noise).count();
    if zeros <= 1 {
        Verdict::Periodic(1)
    } else {
        Verdict::Quasiperiodic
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
