//! Fractal dimension, measured from points on an attractor.

use std::collections::HashSet;

use crate::model::{Kind, Model};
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

/// How many points the boxes are counted with, and how many of them are compared in pairs.
const POINTS: usize = 1_600_000;
const CLOSE: usize = 12_000;

/// Box-counting and correlation dimension. Empty fits if the orbit escapes.
pub fn dimensions(model: &Model) -> (Fit, Fit) {
    let cloud = Cloud::sample(model, POINTS);
    (cloud.boxes(), cloud.thin(CLOSE).pairs())
}

/// Points on an attractor, scaled so that its longest side is 1.
pub struct Cloud {
    points: Vec<f32>,
    /// Numbers per point.
    wide: usize,
    /// Average distance covered in one step of a flow. Zero for a map.
    grain: f64,
}

impl Cloud {
    /// Takes one point per step.
    ///
    /// A driven system is in the same state only if its clock agrees as well, so the clock's
    /// phase joins the point, as a place on a circle.
    pub fn sample(model: &Model, count: usize) -> Cloud {
        let (n, beat) = (model.dim(), model.beat());
        let wide = n + if beat.is_some() { 2 } else { 0 };
        let mut orbit = Orbit::new(model);
        orbit.settle();
        let mut raw = Vec::with_capacity(count * n);
        let mut phases = Vec::new();
        for _ in 0..count {
            orbit.advance();
            if orbit.escaped() {
                return Cloud { points: Vec::new(), wide, grain: 0.0 };
            }
            raw.extend_from_slice(&orbit.x);
            if let Some(beat) = beat {
                phases.push(orbit.t / beat * std::f64::consts::TAU);
            }
        }
        let (mut low, mut high) = (vec![f64::INFINITY; n], vec![f64::NEG_INFINITY; n]);
        for p in raw.chunks(n) {
            for (i, &x) in p.iter().enumerate() {
                low[i] = low[i].min(x);
                high[i] = high[i].max(x);
            }
        }
        let longest = low.iter().zip(&high).map(|(l, h)| h - l).fold(0.0, f64::max);
        // A single resting point has no size. Leave it at the origin.
        let scale = if longest > 1e-9 { 1.0 / longest } else { 0.0 };
        let mut points = Vec::with_capacity(count * wide);
        for (i, p) in raw.chunks(n).enumerate() {
            points.extend(p.iter().zip(&low).map(|(x, l)| ((x - l) * scale) as f32));
            if let Some(phase) = phases.get(i) {
                points.extend([phase.cos(), phase.sin()].map(|v| (0.5 + 0.5 * v) as f32));
            }
        }
        let mut cloud = Cloud { points, wide, grain: 0.0 };
        if model.kind == Kind::Flow {
            let steps = cloud.points.chunks(wide).zip(cloud.points[wide..].chunks(wide));
            cloud.grain = steps.map(|(a, b)| square(a, b).sqrt()).sum::<f64>() / count as f64;
        }
        cloud
    }

    /// Fewer points, spread along the whole run. The spacing varies, because an even one could
    /// fall into step with an orbit that repeats.
    pub fn thin(&self, count: usize) -> Cloud {
        let every = (self.points.len() / self.wide / count).max(1);
        let mut points = Vec::with_capacity(count * self.wide);
        for (i, group) in self.points.chunks(self.wide * every).enumerate() {
            let pick = (i as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15) >> 32;
            let at = pick as usize % (group.len() / self.wide) * self.wide;
            points.extend_from_slice(&group[at..at + self.wide]);
        }
        Cloud { points, wide: self.wide, grain: self.grain }
    }

    /// Counts how many boxes of each size the points fall in.
    pub fn boxes(&self) -> Fit {
        let mut plot = Vec::new();
        let count = self.points.len() / self.wide;
        if count == 0 {
            return Fit::default();
        }
        // Quarter-octave steps from 1/4 of the attractor down.
        let mut boxes: HashSet<u64> = HashSet::new();
        for k in COARSE..44 {
            let size = 2f64.powf(-(k as f64) / 4.0);
            // Below the distance between two steps, a loop falls apart into single points.
            if k > FINE + 4 && size < self.grain {
                break;
            }
            boxes.clear();
            let mut half = 0;
            for (i, p) in self.points.chunks(self.wide).enumerate() {
                boxes.insert(p.iter().fold(0, |key: u64, &x| {
                    // One number for each box. Two boxes never share one in practice.
                    (key ^ (f64::from(x) / size) as u64)
                        .wrapping_mul(0x9e37_79b9_7f4a_7c15)
                        .rotate_left(29)
                }));
                if i + 1 == count / 2 {
                    half = boxes.len();
                }
            }
            // If the second half of the run still finds many new boxes, others are missing too.
            if k > FINE + 4 && boxes.len() as f64 > 1.04 * half as f64 {
                break;
            }
            plot.push((size.ln(), (boxes.len() as f64).ln()));
        }
        // The largest boxes only see the outline.
        let used = (FINE - COARSE, plot.len());
        Fit { dimension: -slope(&plot[used.0..]), points: plot, used }
    }

    /// The Grassberger-Procaccia correlation dimension: how the number of close pairs grows
    /// with distance. The points must lie far apart in time, because neighbours in time are
    /// always close and would look like a line.
    pub fn pairs(&self) -> Fit {
        const BINS: usize = 40;
        // Each bin is a factor of sqrt(2), reaching down from the size of the attractor.
        let mut bins = [0u64; BINS];
        let mut pairs = 0u64;
        for i in 1..self.points.len() / self.wide {
            let (before, rest) = self.points.split_at(i * self.wide);
            let a = &rest[..self.wide];
            // The point just before this one may still lie on the same stretch of the orbit.
            for b in before[..(i - 1) * self.wide].chunks(self.wide) {
                let square = square(a, b);
                pairs += 1;
                let bin = (-square.log2()).max(0.0) as usize;
                if square > 0.0 && bin < BINS {
                    bins[bin] += 1;
                }
            }
        }
        let (mut plot, mut total) = (Vec::new(), 0);
        for (k, n) in bins.iter().enumerate().rev() {
            total += n;
            if total > 0 {
                let size = -(k as f64) * 0.5 * std::f64::consts::LN_2;
                plot.push((size, (total as f64 / pairs as f64).ln()));
            }
        }
        // Fit where pairs are plentiful but still far smaller than the whole attractor.
        // Far below the length of a step, a flow is only a row of points.
        let enough = (1000.0 / pairs as f64).ln();
        let least = (self.grain / 8.0).ln();
        let from = plot.iter().position(|p| p.1 > enough && p.0 > least).unwrap_or(0);
        let to = plot.iter().position(|p| p.0 > (0.07f64).ln()).unwrap_or(plot.len());
        let used = (from.min(to), to);
        Fit { dimension: slope(&plot[used.0..used.1]), points: plot, used }
    }
}

/// The largest box is a quarter of the attractor. The fit starts at a sixteenth.
const COARSE: usize = 8;
const FINE: usize = 16;

fn square(a: &[f32], b: &[f32]) -> f64 {
    a.iter().zip(b).map(|(a, b)| f64::from(a - b).powi(2)).sum()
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
