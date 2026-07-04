//! Numbers the expression evaluator can work with.
//!
//! Evaluating with `f64` gives a value. Evaluating with `Dual` gives the value and its
//! exact derivative along one direction, which is how the engine gets Jacobians without
//! asking anyone to write them down.

use std::ops::{Add, Div, Mul, Neg, Sub};

pub trait Scalar:
    Copy
    + Add<Output = Self>
    + Sub<Output = Self>
    + Mul<Output = Self>
    + Div<Output = Self>
    + Neg<Output = Self>
{
    fn constant(value: f64) -> Self;
    fn value(self) -> f64;
    /// Applies a function whose value and slope at this point are already known.
    fn chain(self, value: f64, slope: f64) -> Self;
}

impl Scalar for f64 {
    fn constant(value: f64) -> Self {
        value
    }
    fn value(self) -> f64 {
        self
    }
    fn chain(self, value: f64, _slope: f64) -> Self {
        value
    }
}
