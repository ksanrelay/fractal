//! Runs an experiment and turns the results into files.

use std::fmt::Write;

use crate::model::{Find, Kind, Model, Plane};
use crate::orbit::{steps, trace};
use crate::sweep::{column, with};
use crate::{dimension, lyapunov, section, verdict};

/// Everything an experiment produced.
pub struct Report {
    pub lines: Vec<String>,
    /// File names and their contents.
    pub files: Vec<(&'static str, String)>,
}

/// How many steps to spend on exponents.
pub fn exponent_steps(model: &Model) -> usize {
    match model.kind {
        Kind::Map => 200_000,
        Kind::Flow => (steps(model, model.run) * 4).clamp(100_000, 400_000),
    }
}

pub fn run(model: &Model) -> Report {
    let mut lines = Vec::new();
    let mut files = vec![("experiment.fractal", model.source())];
    let mut facts = vec![("system", quote(&model.name))];

    let rows = trace(model);
    files.push(("trajectory.csv", csv(model, "t", rows.iter())));
    facts.push(("points", rows.len().to_string()));

    for find in &model.finds {
        match find {
            Find::Exponents => {
                let found = lyapunov::spectrum(model, exponent_steps(model));
                let word = verdict::verdict(model, found.as_deref()).text();
                lines.push(format!("Behaviour          {word}"));
                facts.push(("behaviour", quote(&word)));
                if let Some(all) = found {
                    let text: Vec<String> = all.iter().map(|l| format!("{l:.4}")).collect();
                    lines.push(format!("Lyapunov exponents {}", text.join("  ")));
                    facts.push(("exponents", numbers(&all)));
                    let size = lyapunov::kaplan_yorke(&all);
                    lines.push(format!("Kaplan-Yorke size  {size:.3}"));
                    facts.push(("kaplan_yorke", number(size)));
                }
            }
            Find::Dimension => {
                let boxes = dimension::box_counting(&dimension::sample(model, 400_000, 1));
                let (spacing, apart) = pairs(model);
                let close =
                    dimension::correlation(&dimension::sample(model, 6000, spacing), apart);
                lines.push(format!("Box dimension      {:.3}", boxes.dimension));
                lines.push(format!("Correlation dim.   {:.3}", close.dimension));
                facts.push(("box_dimension", number(boxes.dimension)));
                facts.push(("correlation_dimension", number(close.dimension)));
            }
            Find::Section(plane) => {
                let points = section::section(model, plane, 4000, 4_000_000);
                lines.push(format!("Section            {} points", points.len()));
                facts.push(("section_points", points.len().to_string()));
                if let Plane::Rising { var, value } = plane {
                    let place = format!("{} = {value}", model.vars[*var]);
                    facts.push(("section", quote(&place)));
                }
                files.push(("section.csv", csv(model, "", points.iter())));
            }
            Find::Sweep { param, from, to, watch } => {
                let name = &model.params[*param].name;
                let mut text = format!("{name},{}\n", model.vars[*watch]);
                for i in 0..400 {
                    let value = from + (to - from) * f64::from(i) / 399.0;
                    for y in column(&with(model, *param, value), *watch, 100) {
                        let _ = writeln!(text, "{value},{y}");
                    }
                }
                lines.push(format!("Sweep              {name} from {from} to {to}"));
                files.push(("sweep.csv", text));
            }
        }
    }
    let body: Vec<String> = facts.iter().map(|(k, v)| format!("  \"{k}\": {v}")).collect();
    files.push(("report.json", format!("{{\n{}\n}}\n", body.join(",\n"))));
    Report { lines, files }
}

/// Sample spacing and time gap for the correlation dimension. A flow needs both, because
/// neighbours in time are always close and would look like a one-dimensional line.
pub fn pairs(model: &Model) -> (usize, usize) {
    match model.kind {
        Kind::Map => (1, 1),
        Kind::Flow => (((0.2 / model.step) as usize).max(1), 20),
    }
}

fn csv<'a>(model: &Model, first: &str, rows: impl Iterator<Item = &'a Vec<f64>>) -> String {
    let mut text = String::new();
    if !first.is_empty() {
        text.push_str(first);
        text.push(',');
    }
    text.push_str(&model.vars.join(","));
    text.push('\n');
    for row in rows {
        let cells: Vec<String> = row.iter().map(f64::to_string).collect();
        text.push_str(&cells.join(","));
        text.push('\n');
    }
    text
}

/// The model as JSON, for the lab.
pub fn describe(model: &Model) -> String {
    let params: Vec<String> = model
        .params
        .iter()
        .map(|p| {
            format!(
                "{{\"name\":{},\"value\":{},\"from\":{},\"to\":{}}}",
                quote(&p.name),
                number(p.value),
                number(p.from),
                number(p.to)
            )
        })
        .collect();
    let vars: Vec<String> = model.vars.iter().map(|v| quote(v)).collect();
    let (mut sweep, mut plane) = ("null".to_string(), "null".to_string());
    for find in &model.finds {
        match find {
            Find::Sweep { param, from, to, watch } => {
                sweep = format!(
                    "{{\"param\":{param},\"from\":{},\"to\":{},\"watch\":{watch}}}",
                    number(*from),
                    number(*to)
                );
            }
            Find::Section(Plane::Rising { var, value }) => {
                plane = format!("{{\"var\":{var},\"value\":{}}}", number(*value));
            }
            Find::Section(Plane::Every(period)) => {
                plane = format!("{{\"every\":{}}}", number(model.constant(period)));
            }
            _ => {}
        }
    }
    format!(
        "{{\"name\":{},\"about\":{},\"map\":{},\"vars\":[{}],\"params\":[{}],\"start\":{},\
         \"solver\":{},\"step\":{},\"run\":{},\"skip\":{},\"sweep\":{sweep},\"section\":{plane}}}",
        quote(&model.name),
        quote(&model.about),
        model.kind == Kind::Map,
        vars.join(","),
        params.join(","),
        numbers(&model.start),
        quote(model.method.name()),
        number(model.step),
        number(model.run),
        number(model.skip),
    )
}

pub fn number(value: f64) -> String {
    // JSON has no way to write infinity or NaN.
    if value.is_finite() {
        value.to_string()
    } else {
        "null".into()
    }
}

pub fn numbers(values: &[f64]) -> String {
    let all: Vec<String> = values.iter().map(|&v| number(v)).collect();
    format!("[{}]", all.join(","))
}

pub fn quote(text: &str) -> String {
    let mut out = String::from('"');
    for c in text.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c if (c as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}
