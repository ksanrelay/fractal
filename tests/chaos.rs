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

#[test]
fn flows_get_the_right_verdict() {
    let judge = |model: &Model| {
        let steps = fractal::report::exponent_steps(model);
        verdict(model, spectrum(model, steps).as_deref())
    };
    let lorenz = system("lorenz");
    assert_eq!(judge(&lorenz), Verdict::Chaotic);
    assert_eq!(judge(&with(&lorenz, 1, 10.0)), Verdict::Rest);
    assert_eq!(judge(&with(&lorenz, 1, 160.0)), Verdict::Periodic(1));
    let rossler = system("rossler");
    assert_eq!(judge(&rossler), Verdict::Chaotic);
    assert_eq!(judge(&with(&rossler, 2, 2.5)), Verdict::Periodic(1));
    let duffing = system("duffing");
    assert_eq!(judge(&duffing), Verdict::Chaotic);
    assert_eq!(judge(&with(&duffing, 1, 0.2)), Verdict::Periodic(1));
    let escapes = Model::parse("x' = x^2\nstart x = 1").unwrap();
    assert_eq!(judge(&escapes), Verdict::Escapes);
}

/// How many clearly different values a column holds.
fn groups(mut values: Vec<f64>, gap: f64) -> usize {
    values.sort_by(f64::total_cmp);
    1 + values.windows(2).filter(|w| w[1] - w[0] > gap).count()
}

#[test]
fn rossler_peaks_double_on_the_way_to_chaos() {
    let model = system("rossler");
    assert_eq!(groups(column(&with(&model, 2, 2.5), 0, 40), 0.05), 1);
    assert_eq!(groups(column(&with(&model, 2, 3.5), 0, 40), 0.05), 2);
    assert_eq!(groups(column(&with(&model, 2, 4.0), 0, 40), 0.05), 4);
    assert!(groups(column(&model, 0, 200), 0.05) > 20);
}

#[test]
fn section_points_lie_on_the_plane() {
    let model = system("lorenz");
    let plane = model.finds.iter().find_map(|f| match f {
        Find::Section(plane) => Some(plane.clone()),
        _ => None,
    });
    let points = section(&model, &plane.unwrap(), 200, 1_000_000);
    assert_eq!(points.len(), 200);
    for p in points {
        near(p[2], 27.0, 1e-8);
    }
}

#[test]
fn a_periodic_driven_system_gives_one_section_point() {
    let model = with(&system("duffing"), 1, 0.2);
    let Some(Find::Section(plane)) =
        model.finds.iter().find(|f| matches!(f, Find::Section(_))).cloned()
    else {
        panic!("duffing has no section");
    };
    let points = section(&model, &plane, 50, 1_000_000);
    for p in &points[20..] {
        near(p[0], points[20][0], 1e-6);
    }
}

#[test]
fn dimensions_of_known_shapes() {
    let henon = system("henon");
    near(box_counting(&sample(&henon, 400_000, 1)).dimension, 1.26, 0.05);
    near(correlation(&sample(&henon, 6000, 1), 1).dimension, 1.21, 0.05);
    let lorenz = system("lorenz");
    let (spacing, apart) = pairs(&lorenz);
    near(correlation(&sample(&lorenz, 6000, spacing), apart).dimension, 2.05, 0.08);
    // A plain loop is a line, whatever space it sits in.
    let circle = Model::parse("x' = y\ny' = -x\nstart x = 1, y = 0").unwrap();
    near(box_counting(&sample(&circle, 100_000, 1)).dimension, 1.0, 0.08);
}
