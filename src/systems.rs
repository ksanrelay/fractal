//! The systems that come with Fractal. Each one is an ordinary `.fractal` file.

/// The short name used in commands and links, and the file itself.
pub const ALL: [(&str, &str); 3] = [
    ("lorenz", include_str!("../systems/lorenz.fractal")),
    ("rossler", include_str!("../systems/rossler.fractal")),
    ("thomas", include_str!("../systems/thomas.fractal")),
];

pub fn find(name: &str) -> Option<&'static str> {
    ALL.iter().find(|(id, _)| *id == name).map(|(_, source)| *source)
}
