//! Follows one starting point through a system.

use crate::model::{Kind, Model};
use crate::solver::Solver;

/// Beyond this distance an orbit counts as escaped.
const FAR: f64 = 1e7;

pub struct Orbit<'a> {
    pub model: &'a Model,
    pub t: f64,
    pub x: Vec<f64>,
    solver: Solver,
    slots: Vec<f64>,
    scratch: Vec<f64>,
}

impl<'a> Orbit<'a> {
    pub fn new(model: &'a Model) -> Orbit<'a> {
        Orbit::from(model, model.start.clone())
    }

    pub fn from(model: &'a Model, x: Vec<f64>) -> Orbit<'a> {
        Orbit {
            model,
            t: 0.0,
            solver: Solver::new(model.method, x.len()),
            slots: model.slots(),
            scratch: x.clone(),
            x,
        }
    }

    /// Moves one step (flow) or one iteration (map) ahead.
    pub fn advance(&mut self) {
        self.advance_by(self.model.step);
    }

    /// Moves a flow ahead by `h`. A map always moves one iteration.
    pub fn advance_by(&mut self, h: f64) {
        match self.model.kind {
            Kind::Map => {
                self.model.apply(self.t, &self.x, &mut self.scratch, &mut self.slots);
                self.x.copy_from_slice(&self.scratch);
                self.t += 1.0;
            }
            Kind::Flow => {
                let (model, slots) = (self.model, &mut self.slots);
                let mut f = |t: f64, x: &[f64], out: &mut [f64]| model.apply(t, x, out, slots);
                self.solver.step(&mut f, self.t, &mut self.x, h);
                self.t += h;
            }
        }
    }

    /// Runs through the time the file asks to skip.
    pub fn settle(&mut self) {
        for _ in 0..steps(self.model, self.model.skip) {
            self.advance();
            if self.escaped() {
                break;
            }
        }
    }

    pub fn escaped(&self) -> bool {
        self.x.iter().any(|x| !x.is_finite() || x.abs() > FAR)
    }

    pub fn look(&mut self) -> [f64; 3] {
        self.model.look(self.t, &self.x, &mut self.slots)
    }
}

/// How many steps cover the given time.
pub fn steps(model: &Model, time: f64) -> usize {
    (time / model.step).round().max(0.0) as usize
}

/// Every recorded state of a run, one row per step, with time first.
pub fn trace(model: &Model) -> Vec<Vec<f64>> {
    let mut orbit = Orbit::new(model);
    orbit.settle();
    let mut rows = Vec::new();
    for _ in 0..=steps(model, model.run) {
        if orbit.escaped() {
            break;
        }
        let mut row = vec![orbit.t];
        row.extend(&orbit.x);
        rows.push(row);
        orbit.advance();
    }
    rows
}
