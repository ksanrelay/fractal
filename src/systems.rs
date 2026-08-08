//! The systems that come with Fractal. Each one is an ordinary `.fractal` file.

/// The short name used in commands and links, and the file itself.
pub const ALL: [(&str, &str); 15] = [
    ("lorenz", include_str!("../systems/lorenz.fractal")),
    ("rossler", include_str!("../systems/rossler.fractal")),
    ("thomas", include_str!("../systems/thomas.fractal")),
    ("halvorsen", include_str!("../systems/halvorsen.fractal")),
    ("aizawa", include_str!("../systems/aizawa.fractal")),
    ("chua", include_str!("../systems/chua.fractal")),
    ("duffing", include_str!("../systems/duffing.fractal")),
    ("double-pendulum", include_str!("../systems/double-pendulum.fractal")),
    ("henon-heiles", include_str!("../systems/henon-heiles.fractal")),
    ("three-body", include_str!("../systems/three-body.fractal")),
    ("logistic", include_str!("../systems/logistic.fractal")),
    ("henon", include_str!("../systems/henon.fractal")),
    ("ikeda", include_str!("../systems/ikeda.fractal")),
    ("clifford", include_str!("../systems/clifford.fractal")),
    ("standard", include_str!("../systems/standard.fractal")),
];

pub fn find(name: &str) -> Option<&'static str> {
    ALL.iter().find(|(id, _)| *id == name).map(|(_, source)| *source)
}
