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
