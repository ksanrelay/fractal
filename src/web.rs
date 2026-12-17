//! The engine's door to JavaScript.
//!
//! Text and numbers cross through three buffers. The page writes into `INPUT`, calls a
//! function, then reads `TEXT` or `DATA`. WebAssembly runs on one thread here, so
//! `thread_local` is only a way to have a global without `unsafe`.

use std::cell::RefCell;

use crate::lyapunov::{largest, Spectrum};
use crate::model::{Find, Model, Plane};
use crate::orbit::{steps, trace, Orbit};
use crate::report::{describe, number, numbers, quote};
use crate::solver::Method;
use crate::sweep::{column, with};
use crate::{dimension, section, systems, verdict};

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static TEXT: RefCell<String> = const { RefCell::new(String::new()) };
    static DATA: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
    static SPECTRUM: RefCell<Option<Spectrum>> = const { RefCell::new(None) };
    static MODEL: RefCell<Option<Model>> = const { RefCell::new(None) };
}

fn say(text: String) {
    TEXT.with_borrow_mut(|t| *t = text);
}

fn give(data: Vec<f64>) -> usize {
    DATA.with_borrow_mut(|d| {
        *d = data;
        d.len()
    })
}

fn with_model<R: Default>(f: impl FnOnce(&mut Model) -> R) -> R {
    MODEL.with_borrow_mut(|m| m.as_mut().map(f).unwrap_or_default())
}

/// Makes room for `size` bytes of text and says where to put them.
#[no_mangle]
pub extern "C" fn input(size: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|i| {
        i.clear();
        i.resize(size, 0);
        i.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn text() -> *const u8 {
    TEXT.with_borrow(|t| t.as_ptr())
}

#[no_mangle]
pub extern "C" fn text_size() -> usize {
    TEXT.with_borrow(|t| t.len())
}

#[no_mangle]
pub extern "C" fn data() -> *const f64 {
    DATA.with_borrow(|d| d.as_ptr())
}

/// Writes `[{"id": "lorenz", "source": "..."}, ...]` as text.
#[no_mangle]
pub extern "C" fn list() {
    let all: Vec<String> = systems::ALL
        .iter()
        .map(|(id, source)| format!("{{\"id\":{},\"source\":{}}}", quote(id), quote(source)))
        .collect();
    say(format!("[{}]", all.join(",")));
}

/// Reads the file in `INPUT`. On success the text describes the model; on failure the text
/// describes the mistake and the previous model stays.
#[no_mangle]
pub extern "C" fn load() -> bool {
    let source = INPUT.with_borrow(|i| String::from_utf8_lossy(i).into_owned());
    match Model::parse(&source) {
        Ok(model) => {
            say(describe(&model));
            MODEL.with_borrow_mut(|m| *m = Some(model));
            true
        }
        Err(e) => {
            say(format!(
                "{{\"line\":{},\"column\":{},\"message\":{}}}",
                e.line,
                e.column,
                quote(&e.message)
            ));
            false
        }
    }
}

#[no_mangle]
pub extern "C" fn set_param(index: usize, value: f64) {
    with_model(|m| m.params[index].value = value);
}

#[no_mangle]
pub extern "C" fn set_start(index: usize, value: f64) {
    with_model(|m| m.start[index] = value);
}

#[no_mangle]
pub extern "C" fn set_solver(index: usize, step: f64) {
    with_model(|m| {
        m.method = Method::ALL[index];
        m.step = step;
    });
}

/// The current model as a `.fractal` file.
#[no_mangle]
pub extern "C" fn source() {
    say(with_model(|m| m.source()));
}

/// Points to draw, three numbers each. `nudge` moves the start a little, to compare two
/// orbits that begin almost together; a nudged run keeps its settling time.
#[no_mangle]
pub extern "C" fn path(most: usize, nudge: f64, settle: bool) -> usize {
    give(with_model(|m| {
        let mut x = m.start.clone();
        x[0] += nudge;
        let mut orbit = Orbit::from(m, x);
        if settle {
            orbit.settle();
        }
        let count = steps(m, m.run).min(most);
        let mut points = Vec::with_capacity(count * 3);
        for _ in 0..count {
            if orbit.escaped() {
                break;
            }
            points.extend(orbit.look());
            orbit.advance();
        }
        points
    }))
}

/// Distance between two orbits over time, for a start moved by `nudge`.
#[no_mangle]
pub extern "C" fn twins(count: usize, nudge: f64) -> usize {
    give(with_model(|m| {
        let mut x = m.start.clone();
        x[0] += nudge;
        let (mut a, mut b) = (Orbit::new(m), Orbit::from(m, x));
        let mut gaps = Vec::with_capacity(count);
        while gaps.len() < count && !a.escaped() && !b.escaped() {
            let gap: f64 = (0..m.dim()).map(|i| m.gap(i, a.x[i], b.x[i]).powi(2)).sum();
            gaps.push(gap.sqrt());
            a.advance();
            b.advance();
        }
        gaps
    }))
}

/// Exponents, the dimension they imply and a verdict, as text. Unless `fresh`, this goes on
/// from where the last call stopped, so the numbers get better with every call.
#[no_mangle]
pub extern "C" fn exponents(steps: usize, fresh: bool) {
    say(with_model(|m| {
        let kept = if fresh { None } else { SPECTRUM.take() };
        let found =
            kept.or_else(|| Spectrum::whole(m)).and_then(|mut s| s.advance(steps).then_some(s));
        let word = verdict::verdict(m, found.as_ref());
        let all = found.as_ref().map(Spectrum::exponents).unwrap_or_default();
        let size = found.as_ref().and_then(Spectrum::size);
        SPECTRUM.set(found);
        format!(
            "{{\"verdict\":{},\"chaotic\":{},\"exponents\":{},\"size\":{}}}",
            quote(&word.text()),
            word == verdict::Verdict::Chaotic,
            numbers(&all),
            number(size.unwrap_or(f64::NAN))
        )
    }));
}

/// One column of a bifurcation diagram.
#[no_mangle]
pub extern "C" fn sweep(param: usize, value: f64, watch: usize, count: usize) -> usize {
    give(with_model(|m| column(&with(m, param, value), watch, count)))
}

/// The largest exponent with one parameter changed. NaN if the orbit escapes.
#[no_mangle]
pub extern "C" fn growth(param: usize, value: f64, most: usize) -> f64 {
    let found =
        MODEL.with_borrow(|m| m.as_ref().and_then(|m| largest(&with(m, param, value), most)));
    found.unwrap_or(f64::NAN)
}

/// The section the file asks for, one state per point.
#[no_mangle]
pub extern "C" fn crossings(count: usize, limit: usize) -> usize {
    give(with_model(|m| {
        let plane = m.finds.iter().find_map(|f| match f {
            Find::Section(plane) => Some(plane.clone()),
            _ => None,
        });
        plane.map_or(Vec::new(), |p| section::section(m, &p, count, limit).concat())
    }))
}

/// A section through any variable at any value.
#[no_mangle]
pub extern "C" fn crossings_at(var: usize, value: f64, count: usize, limit: usize) -> usize {
    give(with_model(|m| {
        section::section(m, &Plane::Rising { var, value }, count, limit).concat()
    }))
}

/// Box-counting and correlation fits, as text.
#[no_mangle]
pub extern "C" fn dimensions() {
    say(with_model(|m| {
        let (boxes, near) = dimension::dimensions(m);
        format!("{{\"boxes\":{},\"pairs\":{}}}", fit(&boxes), fit(&near))
    }));
}

fn fit(fit: &dimension::Fit) -> String {
    let flat: Vec<f64> = fit.points.iter().flat_map(|p| [p.0, p.1]).collect();
    format!(
        "{{\"dimension\":{},\"points\":{},\"used\":[{},{}]}}",
        number(fit.dimension),
        numbers(&flat),
        fit.used.0,
        fit.used.1
    )
}

/// Every recorded state as rows of time and variables, for export.
#[no_mangle]
pub extern "C" fn rows() -> usize {
    give(with_model(|m| trace(m).concat()))
}
