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
