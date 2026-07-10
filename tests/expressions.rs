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

#[test]
fn derivatives_match_finite_differences() {
    let all = [
        "x^3 - 2*x",
        "sin(x) * exp(-x)",
        "x / (1 + x^2)",
        "x^1.5",
        "2^x",
        "tanh(x) + atan(x)",
        "sqrt(x) + ln(x)",
        "abs(x - 3)",
        "tan(x) - cosh(x) + sinh(x)",
        "x^x",
        "x^0",
        "mod(3 * x, 2)",
    ];
    for text in all {
        let expr = Expr::compile(text, &|n| (n == "x").then_some(0)).unwrap();
        let (x, h) = (0.8, 1e-6);
        let exact = expr.eval(&[Dual::new(x, 1.0)]).d;
        let rough = (expr.eval::<f64>(&[x + h]) - expr.eval::<f64>(&[x - h])) / (2.0 * h);
        assert!((exact - rough).abs() < 1e-7, "{text}: {exact} against {rough}");
    }
}

#[test]
fn refuses_equations_that_are_nested_too_deeply() {
    let text = format!("{}1{}", "1 + (".repeat(40), ")".repeat(40));
    assert!(Expr::compile(&text, &|_| None).is_err());
}
