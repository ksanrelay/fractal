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
