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
