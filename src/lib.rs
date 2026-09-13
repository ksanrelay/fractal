//! The Fractal engine: models, solvers and chaos measurements.
//!
//! The same code runs in the command line program and, compiled to WebAssembly, in the lab.

pub mod scalar;

pub mod expr;

pub mod model;

pub mod solver;

pub mod systems;

pub mod orbit;

pub mod lyapunov;

pub mod sweep;

pub mod section;

pub mod dimension;

pub mod verdict;

pub mod report;

#[cfg(target_arch = "wasm32")]
mod web;
