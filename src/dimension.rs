//! Fractal dimension, measured from points on an attractor.

use std::collections::HashSet;

use crate::model::Model;
use crate::orbit::Orbit;

/// A slope read off a log-log plot, together with the plot itself.
#[derive(Clone, Debug, Default)]
pub struct Fit {
    pub dimension: f64,
    /// `(ln size, ln count)` for every size measured.
    pub points: Vec<(f64, f64)>,
    /// The range of `points` the slope was fitted to.
    pub used: (usize, usize),
}

/// Points spread along the orbit, scaled so the longest side of the attractor is 1.
pub fn sample(model: &Model, count: usize, spacing: usize) -> Vec<Vec<f64>> {
    let mut orbit = Orbit::new(model);
    orbit.settle();
    let mut points = Vec::with_capacity(count);
    while points.len() < count {
        for _ in 0..spacing {
            orbit.advance();
        }
        if orbit.escaped() {
            break;
        }
        points.push(orbit.x.clone());
    }
    normalise(&mut points);
    points
}

fn normalise(points: &mut [Vec<f64>]) {
    let Some(first) = points.first() else { return };
    let (mut low, mut high) = (first.clone(), first.clone());
    for p in points.iter() {
        for (i, &x) in p.iter().enumerate() {
            low[i] = low[i].min(x);
            high[i] = high[i].max(x);
        }
    }
    let longest = low.iter().zip(&high).map(|(l, h)| h - l).fold(0.0, f64::max);
    // A single resting point has no size. Leave it at the origin.
    let scale = if longest > 1e-9 { 1.0 / longest } else { 0.0 };
    for p in points.iter_mut() {
        for (x, l) in p.iter_mut().zip(&low) {
            *x = (*x - l) * scale;
        }
    }
}

/// Counts how many boxes of each size the points fall in.
pub fn box_counting(points: &[Vec<f64>]) -> Fit {
    let mut plot = Vec::new();
    // Quarter-octave steps from 1/4 of the attractor down.
    for k in 8..44 {
        let size = 2f64.powf(-f64::from(k) / 4.0);
        let boxes: HashSet<Vec<i32>> =
            points.iter().map(|p| p.iter().map(|x| (x / size) as i32).collect()).collect();
        plot.push((size.ln(), (boxes.len() as f64).ln()));
        // With fewer than about ten points per box, the count measures the sample instead.
        if boxes.len() * 10 > points.len() {
            break;
        }
    }
    let used = (0, plot.len());
    Fit { dimension: -slope(&plot), points: plot, used }
}

/// Least-squares slope.
fn slope(points: &[(f64, f64)]) -> f64 {
    if points.len() < 2 {
        return 0.0;
    }
    let n = points.len() as f64;
    let mx = points.iter().map(|p| p.0).sum::<f64>() / n;
    let my = points.iter().map(|p| p.1).sum::<f64>() / n;
    let top: f64 = points.iter().map(|p| (p.0 - mx) * (p.1 - my)).sum();
    let bottom: f64 = points.iter().map(|p| (p.0 - mx).powi(2)).sum();
    top / bottom
}
