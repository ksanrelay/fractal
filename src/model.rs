//! Reads `.fractal` files.
//!
//! One line says one thing. `x' = ...` is a rate of change, so the system is a flow.
//! `x -> ...` is the next value, so the system is a map. See `docs/language.md`.

use crate::expr::{Expr, ExprError};
use crate::scalar::{Dual, Scalar};
use crate::solver::Method;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kind {
    Flow,
    Map,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Param {
    pub name: String,
    pub value: f64,
    pub from: f64,
    pub to: f64,
    line: usize,
}

/// Where a Poincaré section takes its points.
#[derive(Clone, Debug)]
pub enum Plane {
    /// Each time a variable rises through a value.
    Rising { var: usize, value: f64 },
    /// Once per period, for systems driven by a clock.
    Every(Expr),
}

/// A measurement the file asks for.
#[derive(Clone, Debug)]
pub enum Find {
    Exponents,
    Dimension,
    Section(Plane),
    Sweep { param: usize, from: f64, to: f64, watch: usize },
}

#[derive(Clone, Debug)]
pub struct Model {
    pub name: String,
    pub about: String,
    pub kind: Kind,
    pub vars: Vec<String>,
    pub params: Vec<Param>,
    pub start: Vec<f64>,
    /// Variables that are angles, where a full turn leads back to the same place.
    pub angles: Vec<bool>,
    pub method: Method,
    /// Time between two recorded points. Always 1 for a map.
    pub step: f64,
    /// How long to record, in time units or iterations.
    pub run: f64,
    /// How long to wait before recording.
    pub skip: f64,
    pub finds: Vec<Find>,
    lets: Vec<Expr>,
    rules: Vec<Expr>,
    view: Vec<Expr>,
    lines: Vec<String>,
    start_line: Option<usize>,
    solve_line: Option<usize>,
}

/// A mistake in a file. Lines and columns are counted from 1.
#[derive(Clone, Debug, PartialEq)]
pub struct ModelError {
    pub line: usize,
    pub column: usize,
    pub message: String,
}

impl std::fmt::Display for ModelError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "line {}, column {}: {}", self.line, self.column, self.message)
    }
}

impl std::error::Error for ModelError {}

/// A piece of a line that remembers where it came from.
#[derive(Clone, Copy)]
struct Piece<'a> {
    text: &'a str,
    line: usize,
    column: usize,
}

impl<'a> Piece<'a> {
    fn fail<T>(&self, message: impl Into<String>) -> Result<T, ModelError> {
        Err(ModelError {
            line: self.line + 1,
            column: self.column + 1,
            message: message.into(),
        })
    }

    /// The part starting at byte `at`, without surrounding spaces.
    fn cut(&self, from: usize, to: usize) -> Piece<'a> {
        let raw = &self.text[from..to];
        let lead = raw.len() - raw.trim_start().len();
        let column = self.column + self.text[..from + lead].chars().count();
        Piece { text: raw.trim(), line: self.line, column }
    }

    fn split(&self, mark: &str) -> Option<(Piece<'a>, Piece<'a>)> {
        let at = self.text.find(mark)?;
        Some((self.cut(0, at), self.cut(at + mark.len(), self.text.len())))
    }

    /// Splits on commas that are not inside brackets.
    fn list(&self) -> Vec<Piece<'a>> {
        let (mut parts, mut depth, mut begin) = (Vec::new(), 0, 0);
        for (i, c) in self.text.char_indices() {
            match c {
                '(' => depth += 1,
                ')' => depth -= 1,
                ',' if depth == 0 => {
                    parts.push(self.cut(begin, i));
                    begin = i + 1;
                }
                _ => {}
            }
        }
        parts.push(self.cut(begin, self.text.len()));
        parts
    }

    fn compile(&self, lookup: &dyn Fn(&str) -> Option<usize>) -> Result<Expr, ModelError> {
        Expr::compile(self.text, lookup).map_err(|e: ExprError| ModelError {
            line: self.line + 1,
            column: self.column + e.column + 1,
            message: e.message,
        })
    }

    /// A number, or arithmetic on numbers such as `8/3`.
    fn number(&self) -> Result<f64, ModelError> {
        let value = self.compile(&|_| None)?.eval::<f64>(&[]);
        if value.is_finite() {
            Ok(value)
        } else {
            self.fail("this is not a finite number")
        }
    }

    fn name(&self) -> Result<String, ModelError> {
        let mut chars = self.text.chars();
        let good = chars.next().is_some_and(|c| c.is_alphabetic() || c == '_')
            && chars.all(|c| c.is_alphanumeric() || c == '_');
        if !good {
            return self.fail(format!("`{}` is not a usable name", self.text));
        }
        if matches!(self.text, "t" | "pi" | "e") {
            return self.fail(format!("`{}` already has a meaning", self.text));
        }
        Ok(self.text.to_string())
    }
}

/// `x' = ...` or `x -> ...`, if the line is one of those.
fn rule<'a>(line: &Piece<'a>) -> Option<(Kind, Piece<'a>, Piece<'a>)> {
    if let Some((name, body)) = line.split("->") {
        return Some((Kind::Map, name, body));
    }
    let (name, body) = line.split("=")?;
    let bare = name.text.strip_suffix('\'')?;
    Some((Kind::Flow, Piece { text: bare.trim_end(), ..name }, body))
}

const WORDS: &str = "name, about, param, let, start, angle, view, solve, run or find";

impl Model {
    pub fn parse(source: &str) -> Result<Model, ModelError> {
        let lines: Vec<String> = source.lines().map(str::to_string).collect();
        let mut model = Model {
            name: "Untitled".into(),
            about: String::new(),
            kind: Kind::Flow,
            vars: Vec::new(),
            params: Vec::new(),
            start: Vec::new(),
            angles: Vec::new(),
            method: Method::Rk4,
            step: 0.01,
            run: 100.0,
            skip: 0.0,
            finds: Vec::new(),
            lets: Vec::new(),
            rules: Vec::new(),
            view: Vec::new(),
            lines: Vec::new(),
            start_line: None,
            solve_line: None,
        };
        let (mut rules, mut lets, mut view, mut start, mut finds) =
            (Vec::new(), Vec::new(), None, None, Vec::new());
        let (mut stepped, mut ran, mut angles) = (false, false, None);

        // First pass: learn every name, so that lines may come in any order.
        for (number, text) in lines.iter().enumerate() {
            let code = text.split('#').next().unwrap_or("");
            let line = Piece { text: code, line: number, column: 0 }.cut(0, code.len());
            if line.text.is_empty() {
                continue;
            }
            let space = line.text.find(char::is_whitespace).unwrap_or(line.text.len());
            let word = &line.text[..space];
            let rest = line.cut(space, line.text.len());
            match word {
                "name" => model.name = rest.text.to_string(),
                "about" => model.about = rest.text.to_string(),
                "param" => {
                    let param = parse_param(&rest, number)?;
                    model.params.push(param);
                }
                "let" => match rest.split("=") {
                    Some((name, body)) => lets.push((name, body)),
                    None => return rest.fail("write this as `let name = equation`"),
                },
                "start" => {
                    model.start_line = Some(number);
                    start = Some(rest);
                }
                "angle" => angles = Some(rest),
                "view" => view = Some(rest),
                "solve" => {
                    model.solve_line = Some(number);
                    let (method, step) = parse_solve(&rest)?;
                    model.method = method;
                    if let Some(step) = step {
                        (model.step, stepped) = (step, true);
                    }
                }
                "run" => {
                    let (run, skip) = match rest.split("skip") {
                        Some((run, skip)) => (run.number()?, skip.number()?),
                        None => (rest.number()?, 0.0),
                    };
                    if run <= 0.0 || skip < 0.0 {
                        return rest.fail("time to run must be positive");
                    }
                    (model.run, model.skip, ran) = (run, skip, true);
                }
                "find" => finds.push(rest),
                _ => match rule(&line) {
                    Some((kind, name, body)) => {
                        if !rules.is_empty() && kind != model.kind {
                            return line.fail("use either `x' =` or `x ->`, not both");
                        }
                        model.kind = kind;
                        model.vars.push(name.name()?);
                        rules.push((name, body));
                    }
                    None => {
                        return line.fail(format!(
                            "a line starts with {WORDS}, or gives an equation like `x' = y`"
                        ))
                    }
                },
            }
        }

        if rules.is_empty() {
            let line = lines.len().max(1);
            let message = "add at least one equation, such as `x' = -x`".into();
            return Err(ModelError { line, column: 1, message });
        }
        if model.kind == Kind::Map {
            if stepped {
                return Err(ModelError {
                    line: model.solve_line.unwrap_or(0) + 1,
                    column: 1,
                    message: "a map has no step size".into(),
                });
            }
            model.step = 1.0;
            if !ran {
                model.run = 20_000.0;
            }
        }

        // Every name gets one slot: variables, parameters, `let` names, then time.
        let mut names = model.vars.clone();
        names.extend(model.params.iter().map(|p| p.name.clone()));
        for (name, _) in &lets {
            names.push(name.name()?);
        }
        for (i, name) in names.iter().enumerate() {
            if names[..i].contains(name) {
                let line = lines.iter().rposition(|l| l.contains(name.as_str())).unwrap_or(0);
                let message = format!("`{name}` is defined twice");
                return Err(ModelError { line: line + 1, column: 1, message });
            }
        }
        let clock = names.len();
        let first_let = model.vars.len() + model.params.len();
        let known = |limit: usize| {
            let names = &names;
            move |name: &str| {
                if name == "t" {
                    return Some(clock);
                }
                names.iter().position(|n| n == name).filter(|&slot| slot < limit)
            }
        };

        // Second pass: compile. A `let` may use the ones above it.
        for (i, (_, body)) in lets.iter().enumerate() {
            model.lets.push(body.compile(&known(first_let + i))?);
        }
        for (_, body) in &rules {
            model.rules.push(body.compile(&known(clock))?);
        }
        if let Some(view) = view {
            let parts = view.list();
            if parts.len() > 3 {
                return view.fail("a view has at most three parts");
            }
            for part in parts {
                model.view.push(part.compile(&known(clock))?);
            }
        } else {
            for name in model.vars.iter().take(3) {
                let whole = Piece { text: name, line: 0, column: 0 };
                model.view.push(whole.compile(&known(clock))?);
            }
        }
        model.start = vec![0.1; model.vars.len()];
        if let Some(start) = start {
            for part in start.list() {
                let Some((name, value)) = part.split("=") else {
                    return part.fail("write this as `start x = 1, y = 0`");
                };
                match model.vars.iter().position(|v| v == name.text) {
                    Some(i) => model.start[i] = value.number()?,
                    None => return name.fail(format!("no equation for `{}`", name.text)),
                }
            }
        }
        model.angles = vec![false; model.vars.len()];
        for name in angles.iter().flat_map(Piece::list) {
            match model.vars.iter().position(|v| v == name.text) {
                Some(i) => model.angles[i] = true,
                None => return name.fail(format!("no equation for `{}`", name.text)),
            }
        }
        for find in finds {
            let find = model.parse_find(&find, &known(clock))?;
            model.finds.push(find);
        }
        model.lines = lines;
        Ok(model)
    }

    fn parse_find(
        &self,
        text: &Piece,
        lookup: &dyn Fn(&str) -> Option<usize>,
    ) -> Result<Find, ModelError> {
        let var = |p: &Piece| match self.vars.iter().position(|v| v == p.text) {
            Some(i) => Ok(i),
            None => p.fail(format!("there is no variable called `{}`", p.text)),
        };
        let space = text.text.find(char::is_whitespace).unwrap_or(text.text.len());
        let rest = text.cut(space, text.text.len());
        match &text.text[..space] {
            "exponents" => Ok(Find::Exponents),
            "dimension" => Ok(Find::Dimension),
            "section" => {
                if let Some(period) = rest.text.strip_prefix("every ") {
                    let period = rest.cut(rest.text.len() - period.len(), rest.text.len());
                    return Ok(Find::Section(Plane::Every(period.compile(lookup)?)));
                }
                match rest.split("=") {
                    Some((name, value)) => Ok(Find::Section(Plane::Rising {
                        var: var(&name)?,
                        value: value.number()?,
                    })),
                    None => rest.fail("write this as `find section z = 27`"),
                }
            }
            "sweep" => {
                let usage = "write this as `find sweep r from 0 to 4 watch x`";
                let Some((name, range)) = rest.split(" from ") else { return rest.fail(usage) };
                let Some((range, watch)) = range.split(" watch ") else {
                    return rest.fail(usage);
                };
                let Some((from, to)) = range.split(" to ") else { return rest.fail(usage) };
                let Some(param) = self.params.iter().position(|p| p.name == name.text) else {
                    return name.fail(format!("there is no param called `{}`", name.text));
                };
                Ok(Find::Sweep {
                    param,
                    from: from.number()?,
                    to: to.number()?,
                    watch: var(&watch)?,
                })
            }
            _ => text.fail("you can find exponents, dimension, section or sweep"),
        }
    }

    pub fn dim(&self) -> usize {
        self.vars.len()
    }

    /// Room for every value an equation may read. Pass this to the functions below.
    pub fn slots<S: Scalar>(&self) -> Vec<S> {
        vec![S::constant(0.0); self.dim() + self.params.len() + self.lets.len() + 1]
    }

    fn fill<S: Scalar>(&self, t: f64, slots: &mut [S]) {
        let n = self.dim();
        for (slot, param) in slots[n..].iter_mut().zip(&self.params) {
            *slot = S::constant(param.value);
        }
        slots[n + self.params.len() + self.lets.len()] = S::constant(t);
        for (i, expr) in self.lets.iter().enumerate() {
            slots[n + self.params.len() + i] = expr.eval(slots);
        }
    }

    /// Rates of change for a flow, or the next point for a map.
    pub fn apply(&self, t: f64, x: &[f64], out: &mut [f64], slots: &mut [f64]) {
        slots[..x.len()].copy_from_slice(x);
        self.fill(t, slots);
        for (o, rule) in out.iter_mut().zip(&self.rules) {
            *o = rule.eval(slots);
        }
    }

    /// The Jacobian at `x` multiplied by `v`, exact up to rounding.
    pub fn tangent(&self, t: f64, x: &[f64], v: &[f64], out: &mut [f64], slots: &mut [Dual]) {
        for (slot, (&x, &v)) in slots.iter_mut().zip(x.iter().zip(v)) {
            *slot = Dual::new(x, v);
        }
        self.fill(t, slots);
        for (o, rule) in out.iter_mut().zip(&self.rules) {
            *o = rule.eval(slots).d;
        }
    }

    /// Where a state is drawn. Missing axes are zero.
    pub fn look(&self, t: f64, x: &[f64], slots: &mut [f64]) -> [f64; 3] {
        slots[..x.len()].copy_from_slice(x);
        self.fill(t, slots);
        let mut point = [0.0; 3];
        for (p, expr) in point.iter_mut().zip(&self.view) {
            *p = expr.eval(slots);
        }
        point
    }

    /// Evaluates an expression that depends on parameters only, such as a period.
    pub fn constant(&self, expr: &Expr) -> f64 {
        let mut slots = self.slots::<f64>();
        self.fill(0.0, &mut slots);
        expr.eval(&slots)
    }

    /// The way from `b` to `a` in one variable. For an angle this is the short way round.
    pub fn gap(&self, var: usize, a: f64, b: f64) -> f64 {
        if self.angles[var] {
            wrap(a - b)
        } else {
            a - b
        }
    }

    /// The period of the clock that drives the system, if the file names one with
    /// `find section every`.
    pub fn beat(&self) -> Option<f64> {
        let period = self.finds.iter().find_map(|f| match f {
            Find::Section(Plane::Every(period)) => Some(self.constant(period)),
            _ => None,
        })?;
        (self.driven() && period.is_finite() && period > 0.0).then_some(period)
    }

    /// Whether the equations mention time, as a driven oscillator does.
    pub fn driven(&self) -> bool {
        let clock = self.dim() + self.params.len() + self.lets.len();
        self.rules.iter().chain(&self.lets).any(|e| e.reads(clock))
    }

    /// The file again, with the current parameters, start and solver written in.
    pub fn source(&self) -> String {
        let mut lines = self.lines.clone();
        for p in &self.params {
            lines[p.line] =
                format!("param {} = {} from {} to {}", p.name, p.value, p.from, p.to);
        }
        let start: Vec<String> =
            self.vars.iter().zip(&self.start).map(|(v, x)| format!("{v} = {x}")).collect();
        let start = format!("start {}", start.join(", "));
        match self.start_line {
            Some(line) => lines[line] = start,
            None => lines.push(start),
        }
        if self.kind == Kind::Flow {
            let solve = format!("solve {} step {}", self.method.name(), self.step);
            match self.solve_line {
                Some(line) => lines[line] = solve,
                None => lines.push(solve),
            }
        }
        lines.join("\n") + "\n"
    }
}

/// The same angle, between minus and plus half a turn.
pub fn wrap(angle: f64) -> f64 {
    use std::f64::consts::PI;
    (angle + PI).rem_euclid(2.0 * PI) - PI
}

/// `rho = 28 from 0 to 60`. Without a range, one is guessed around the value.
fn parse_param(text: &Piece, line: usize) -> Result<Param, ModelError> {
    let Some((name, value)) = text.split("=") else {
        return text.fail("write this as `param rho = 28 from 0 to 60`");
    };
    let name = name.name()?;
    let Some((value, range)) = value.split(" from ") else {
        let value = value.number()?;
        let reach = if value == 0.0 { 1.0 } else { value.abs() };
        return Ok(Param { name, value, from: value - reach, to: value + reach, line });
    };
    let Some((from, to)) = range.split(" to ") else {
        return range.fail("a range needs both ends, such as `from 0 to 60`");
    };
    let (value, from, to) = (value.number()?, from.number()?, to.number()?);
    if from >= to {
        return range.fail("the range must go from a smaller to a larger number");
    }
    Ok(Param { name, value, from, to, line })
}

fn parse_solve(text: &Piece) -> Result<(Method, Option<f64>), ModelError> {
    let (method, step) = match text.split(" step ") {
        Some((method, step)) => {
            let size = step.number()?;
            if size <= 0.0 {
                return step.fail("a step must be larger than zero");
            }
            (method, Some(size))
        }
        None => (*text, None),
    };
    match Method::named(method.text) {
        Some(method) => Ok((method, step)),
        None => method.fail("the solvers are euler, rk4, rk45 and midpoint"),
    }
}
