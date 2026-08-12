use fractal::model::{Kind, Model};
use fractal::solver::Method;
use fractal::systems;

fn mistake(source: &str) -> String {
    Model::parse(source).unwrap_err().to_string()
}

#[test]
fn reads_every_built_in_system() {
    for (id, source) in systems::ALL {
        let model = Model::parse(source).unwrap_or_else(|e| panic!("{id}: {e}"));
        assert!(!model.about.is_empty(), "{id} has no description");
        assert!(!model.finds.is_empty(), "{id} measures nothing");
    }
}

#[test]
fn reads_a_flow() {
    let model = Model::parse(
        "name Test\nparam k = 1/2 from 0 to 1\nx' = -k * x # decay\nstart x = 3\n\
         solve euler step 0.1\nrun 5 skip 2",
    )
    .unwrap();
    assert_eq!(model.kind, Kind::Flow);
    assert_eq!(model.params[0].value, 0.5);
    assert_eq!(model.start, [3.0]);
    assert_eq!((model.method, model.step), (Method::Euler, 0.1));
    assert_eq!((model.run, model.skip), (5.0, 2.0));
}

#[test]
fn lines_may_come_in_any_order() {
    let model = Model::parse("start y = 2\nx' = y\ny' = -k * x\nparam k = 4").unwrap();
    let (mut out, mut slots) = ([0.0; 2], model.slots());
    model.apply(0.0, &[1.0, 5.0], &mut out, &mut slots);
    assert_eq!(out, [5.0, -4.0]);
}

#[test]
fn a_let_can_use_the_one_above_it() {
    let model = Model::parse("let a = x + 1\nlet b = a * 2\nx -> b").unwrap();
    assert_eq!(model.kind, Kind::Map);
    let (mut out, mut slots) = ([0.0], model.slots());
    model.apply(0.0, &[3.0], &mut out, &mut slots);
    assert_eq!(out, [8.0]);
    assert!(mistake("let b = a\nlet a = x\nx -> b").contains("`a` is not defined"));
}

#[test]
fn explains_mistakes_with_their_position() {
    assert_eq!(mistake("x' = y"), "line 1, column 6: `y` is not defined");
    assert_eq!(mistake("\nx' = 2 *"), "line 2, column 9: the equation stops too early");
    assert!(mistake("").contains("at least one equation"));
    assert!(mistake("x' = x\ny -> x").contains("not both"));
    assert!(mistake("x' = x\nx' = 2").contains("defined twice"));
    assert!(mistake("param t = 1\nx' = t").contains("already has a meaning"));
    assert!(mistake("x' = x\nsolve magic").contains("rk45"));
    assert!(mistake("x' = x\nfind sweep q from 0 to 1 watch x").contains("no param"));
    assert!(mistake("hello").contains("a line starts with"));
    assert!(mistake("param a = 1 from 3 to 2\nx' = a").contains("smaller to a larger"));
}

#[test]
fn writes_changes_back_into_the_file() {
    let mut model = Model::parse(systems::find("lorenz").unwrap()).unwrap();
    model.params[1].value = 99.5;
    model.start[2] = 7.0;
    model.method = Method::Midpoint;
    let again = Model::parse(&model.source()).unwrap();
    assert_eq!(again.params[1].value, 99.5);
    assert_eq!(again.params[2].value, 8.0 / 3.0);
    assert_eq!(again.start, [1.0, 1.0, 7.0]);
    assert_eq!(again.method, Method::Midpoint);
    assert_eq!(again.about, model.about);
}
