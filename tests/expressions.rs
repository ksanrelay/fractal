use fractal::expr::Expr;
use fractal::scalar::Dual;

fn value(text: &str) -> f64 {
    Expr::compile(text, &|_| None).unwrap().eval::<f64>(&[])
}

fn mistake(text: &str) -> (usize, String) {
    let error = Expr::compile(text, &|n| (n == "x").then_some(0)).unwrap_err();
    (error.column, error.message)
}

#[test]
fn follows_the_usual_order_of_operations() {
    assert_eq!(value("1 + 2 * 3"), 7.0);
    assert_eq!(value("(1 + 2) * 3"), 9.0);
    assert_eq!(value("8 / 4 / 2"), 1.0);
    assert_eq!(value("-2^2"), -4.0);
    assert_eq!(value("2^3^2"), 512.0);
    assert_eq!(value("2^-1"), 0.5);
    assert_eq!(value("1.5e2 - 5e-1"), 149.5);
}

#[test]
fn knows_functions_and_constants() {
    assert!((value("sin(pi / 6)") - 0.5).abs() < 1e-15);
    assert_eq!(value("ln(e)"), 1.0);
    assert_eq!(value("max(2, min(5, 3))"), 3.0);
    assert_eq!(value("mod(-1, 4)"), 3.0);
}

#[test]
fn points_at_mistakes() {
    assert_eq!(mistake("x + y"), (4, "`y` is not defined".into()));
    assert_eq!(mistake("x * (x + 1").0, 10);
    assert_eq!(mistake("x $ 2"), (2, "`$` does not belong in an equation".into()));
    assert_eq!(mistake("sin(x, x)").1, "`sin` takes 1 value(s), not 2");
    assert_eq!(mistake("x +").1, "the equation stops too early");
    assert_eq!(mistake("2 x").1, "did not expect anything here");
}
