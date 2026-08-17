use fractal::model::Model;
use fractal::orbit::Orbit;
use fractal::solver::Method;
use fractal::systems;

/// Error after one full turn of a circle.
fn circle_error(method: Method, steps: usize) -> f64 {
    let mut model = Model::parse("x' = y\ny' = -x\nstart x = 1, y = 0").unwrap();
    model.method = method;
    model.step = std::f64::consts::TAU / steps as f64;
    let mut orbit = Orbit::new(&model);
    for _ in 0..steps {
        orbit.advance();
    }
    (orbit.x[0] - 1.0).hypot(orbit.x[1])
}

#[test]
fn each_method_has_its_expected_order() {
    for (method, order) in [(Method::Euler, 1.0), (Method::Midpoint, 2.0), (Method::Rk4, 4.0)] {
        let found = (circle_error(method, 400) / circle_error(method, 800)).log2();
        assert!((found - order).abs() < 0.1, "{method:?} has order {found}");
    }
}

#[test]
fn the_adaptive_method_keeps_its_promise() {
    // Even with one huge step, the error stays near the tolerance.
    assert!(circle_error(Method::Rk45, 1) < 1e-7);
}

#[test]
fn midpoint_keeps_energy_where_rk4_loses_it() {
    let mut model = Model::parse(systems::find("henon-heiles").unwrap()).unwrap();
    let energy = |s: &[f64]| {
        let (x, y, u, v) = (s[0], s[1], s[2], s[3]);
        (x * x + y * y + u * u + v * v) / 2.0 + x * x * y - y.powi(3) / 3.0
    };
    let mut drift = |method| {
        model.method = method;
        model.step = 0.2;
        let mut orbit = Orbit::new(&model);
        let before = energy(&orbit.x);
        for _ in 0..200_000 {
            orbit.advance();
        }
        ((energy(&orbit.x) - before) / before).abs()
    };
    let (midpoint, rk4) = (drift(Method::Midpoint), drift(Method::Rk4));
    assert!(midpoint < 0.01, "midpoint drifted by {midpoint}");
    assert!(rk4 > 3.0 * midpoint, "rk4 drifted by {rk4}, midpoint by {midpoint}");
}

#[test]
fn the_double_pendulum_keeps_its_energy() {
    let model = Model::parse(systems::find("double-pendulum").unwrap()).unwrap();
    // Total energy for equal weights, from angles and momenta.
    let energy = |s: &[f64]| {
        let c = (s[0] - s[1]).cos();
        let u = (s[2] - s[3] * c) / (2.0 - c * c);
        let w = (2.0 * s[3] - s[2] * c) / (2.0 - c * c);
        u * u + w * w / 2.0 + u * w * c - 9.81 * (2.0 * s[0].cos() + s[1].cos())
    };
    let mut orbit = Orbit::new(&model);
    let before = energy(&orbit.x);
    for _ in 0..20_000 {
        orbit.advance();
        assert!((energy(&orbit.x) - before).abs() < 0.05);
    }
}

#[test]
fn the_three_body_path_closes() {
    let model = Model::parse(systems::find("three-body").unwrap()).unwrap();
    let mut orbit = Orbit::new(&model);
    for _ in 0..1000 {
        orbit.advance_by(17.065_216_560_157_96 / 1000.0);
    }
    let miss = (orbit.x[0] - 0.994).hypot(orbit.x[1]);
    assert!(miss < 1e-3, "missed the start by {miss}");
}
