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
