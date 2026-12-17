//! Checks the measurements against published values.

use fractal::dimension::dimensions;
use fractal::lyapunov::{kaplan_yorke, largest, spectrum};
use fractal::model::{Find, Model, Plane};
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
    let spectrum = spectrum(&system("lorenz"), 1_000_000).unwrap();
    let found = spectrum.exponents();
    near(found[0], 0.9056, 0.004);
    near(found[1], 0.0, 0.001);
    // The stated error must be about as large as the real one.
    let error = spectrum.measured()[0].1;
    assert!(error > 2e-4 && error < 4e-3, "error {error}");
    // Volumes shrink at a constant rate, so the sum is known exactly.
    near(found.iter().sum(), -(10.0 + 1.0 + 8.0 / 3.0), 1e-3);
    near(kaplan_yorke(&found), 2.062, 0.002);
    near(spectrum.size().unwrap(), 2.062, 0.002);
}

#[test]
fn rossler_exponents() {
    let found = spectrum(&system("rossler"), 1_000_000).unwrap().exponents();
    near(found[0], 0.0714, 0.004);
    near(found[1], 0.0, 0.001);
}

#[test]
fn map_exponents() {
    let found = spectrum(&system("henon"), 500_000).unwrap().exponents();
    near(found[0], 0.4192, 0.002);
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
        assert_eq!(verdict(&model, found.as_ref()), expected, "r = {r}");
    }
}

#[test]
fn flows_get_the_right_verdict() {
    let judge = |model: &Model| verdict(model, spectrum(model, 300_000).as_ref());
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
    let near_both = |model: &Model, boxes: f64, pairs: f64, margin: f64| {
        let found = dimensions(model);
        near(found.0.dimension, boxes, margin);
        near(found.1.dimension, pairs, margin);
    };
    near_both(&system("henon"), 1.26, 1.22, 0.04);
    near(dimensions(&system("lorenz")).1.dimension, 2.05, 0.05);
    // A plain loop is a line, whatever space it sits in.
    let circle = Model::parse("x' = y\ny' = -x\nstart x = 1, y = 0").unwrap();
    near_both(&circle, 1.0, 1.0, 0.03);
}

#[test]
fn the_clock_counts_as_a_dimension() {
    let duffing = system("duffing");
    let found = spectrum(&duffing, 1_000_000).unwrap();
    let all = found.exponents();
    assert_eq!((all.len(), all[1]), (3, 0.0));
    // Friction alone shrinks areas, so the sum is known exactly.
    near(all.iter().sum(), -0.3, 1e-4);
    let size = found.size().unwrap();
    near(size, 2.26, 0.03);
    // Three ways to measure one attractor must agree.
    let (boxes, pairs) = dimensions(&duffing);
    near(boxes.dimension, size, 0.1);
    near(pairs.dimension, size, 0.25);
}

#[test]
fn a_loop_has_dimension_one() {
    let found = spectrum(&with(&system("rossler"), 2, 2.5), 300_000).unwrap();
    near(found.size().unwrap(), 1.0, 1e-9);
}

#[test]
fn without_shrinking_there_is_no_attractor() {
    for id in ["henon-heiles", "double-pendulum", "standard"] {
        let found = spectrum(&system(id), 100_000).unwrap();
        near(found.exponents().iter().sum(), 0.0, 1e-3);
        assert_eq!(found.size(), None, "{id}");
    }
}

#[test]
fn the_three_body_path_closes_but_is_not_stable() {
    let model = system("three-body");
    let found = spectrum(&model, 50_000).unwrap();
    assert!(found.closed());
    assert_eq!(verdict(&model, Some(&found)), Verdict::Unstable);
}

#[test]
fn a_pendulum_that_turns_over_still_crosses_the_section() {
    let model = system("double-pendulum");
    let plane = Plane::Rising { var: 0, value: 0.0 };
    let points = section(&model, &plane, 500, 1_000_000);
    assert_eq!(points.len(), 500);
    for p in points {
        near(p[0], 0.0, 1e-8);
        assert!(p[1].abs() <= std::f64::consts::PI);
    }
}
