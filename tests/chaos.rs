//! Checks the measurements against published values.

use fractal::dimension::{box_counting, correlation, sample};
use fractal::lyapunov::{kaplan_yorke, largest, spectrum};
use fractal::model::{Find, Model};
use fractal::report::pairs;
use fractal::section::section;
use fractal::sweep::{column, with};
use fractal::systems;
use fractal::verdict::{verdict, Verdict};

fn system(id: &str) -> Model {
    Model::parse(systems::find(id).unwrap()).unwrap()
}

fn near(found: f64, expected: f64, margin: f64) {
    assert!((found - expected).abs() < margin, "found {found}, expected {expected}");
}

#[test]
fn lorenz_exponents() {
    let found = spectrum(&system("lorenz"), 400_000).unwrap();
    near(found[0], 0.9056, 0.02);
    near(found[1], 0.0, 0.01);
    // Volumes shrink at a constant rate, so the sum is known exactly.
    near(found.iter().sum(), -(10.0 + 1.0 + 8.0 / 3.0), 1e-3);
    near(kaplan_yorke(&found), 2.062, 0.005);
}

#[test]
fn rossler_exponents() {
    let found = spectrum(&system("rossler"), 400_000).unwrap();
    near(found[0], 0.0714, 0.008);
    near(found[1], 0.0, 0.004);
}

#[test]
fn map_exponents() {
    let found = spectrum(&system("henon"), 200_000).unwrap();
    near(found[0], 0.419, 0.005);
    near(found[0] + found[1], 0.3f64.ln(), 1e-6);
    // At r = 4 the logistic map doubles distances: its exponent is ln 2.
    near(largest(&with(&system("logistic"), 0, 4.0), 200_000).unwrap(), 2f64.ln(), 0.005);
}

#[test]
fn the_logistic_map_doubles_its_period() {
    let model = system("logistic");
    for (r, expected) in [
        (2.8, Verdict::Rest),
        (3.2, Verdict::Periodic(2)),
        (3.5, Verdict::Periodic(4)),
        (3.55, Verdict::Periodic(8)),
        (3.83, Verdict::Periodic(3)),
        (3.9, Verdict::Chaotic),
    ] {
        let model = with(&model, 0, r);
        let found = spectrum(&model, 100_000);
        assert_eq!(verdict(&model, found.as_deref()), expected, "r = {r}");
    }
}
