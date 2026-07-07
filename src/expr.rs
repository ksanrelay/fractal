//! Turns text such as `x * (rho - z) - y` into a short program for a stack machine.

use crate::scalar::Scalar;

/// The deepest stack an expression may need. Checked while compiling.
const STACK: usize = 32;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Func {
    Sin,
    Cos,
    Tan,
    Asin,
    Acos,
    Atan,
    Sinh,
    Cosh,
    Tanh,
    Exp,
    Ln,
    Sqrt,
    Abs,
    Sign,
    Floor,
    Min,
    Max,
    Mod,
}

impl Func {
    /// The function and how many arguments it takes.
    fn named(name: &str) -> Option<(Func, usize)> {
        Some(match name {
            "sin" => (Func::Sin, 1),
            "cos" => (Func::Cos, 1),
            "tan" => (Func::Tan, 1),
            "asin" => (Func::Asin, 1),
            "acos" => (Func::Acos, 1),
            "atan" => (Func::Atan, 1),
            "sinh" => (Func::Sinh, 1),
            "cosh" => (Func::Cosh, 1),
            "tanh" => (Func::Tanh, 1),
            "exp" => (Func::Exp, 1),
            "ln" | "log" => (Func::Ln, 1),
            "sqrt" => (Func::Sqrt, 1),
            "abs" => (Func::Abs, 1),
            "sign" => (Func::Sign, 1),
            "floor" => (Func::Floor, 1),
            "min" => (Func::Min, 2),
            "max" => (Func::Max, 2),
            "mod" => (Func::Mod, 2),
            _ => return None,
        })
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Op {
    Const(f64),
    Slot(usize),
    Add,
    Sub,
    Mul,
    Div,
    Neg,
    Pow,
    Powi(i32),
    Call(Func),
}

/// A compiled expression.
#[derive(Clone, Debug, Default)]
pub struct Expr {
    ops: Vec<Op>,
}

/// What went wrong, and the column (counted from 0) where it did.
#[derive(Clone, Debug, PartialEq)]
pub struct ExprError {
    pub column: usize,
    pub message: String,
}

fn fail<T>(column: usize, message: impl Into<String>) -> Result<T, ExprError> {
    Err(ExprError { column, message: message.into() })
}

#[derive(Clone, Debug, PartialEq)]
enum Token {
    Number(f64),
    Name(String),
    Symbol(char),
}

fn lex(text: &str) -> Result<Vec<(usize, Token)>, ExprError> {
    let chars: Vec<char> = text.chars().collect();
    let mut tokens = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        let begin = i;
        if c.is_whitespace() {
            i += 1;
        } else if c.is_ascii_digit() || c == '.' {
            while i < chars.len() && (chars[i].is_ascii_digit() || chars[i] == '.') {
                i += 1;
            }
            // An exponent counts only when digits follow, so `2e` stays an error.
            if i < chars.len() && matches!(chars[i], 'e' | 'E') {
                let sign = usize::from(matches!(chars.get(i + 1), Some('+' | '-')));
                if chars.get(i + 1 + sign).is_some_and(|c| c.is_ascii_digit()) {
                    i += 1 + sign;
                    while i < chars.len() && chars[i].is_ascii_digit() {
                        i += 1;
                    }
                }
            }
            let word: String = chars[begin..i].iter().collect();
            match word.parse() {
                Ok(number) => tokens.push((begin, Token::Number(number))),
                Err(_) => return fail(begin, format!("`{word}` is not a number")),
            }
        } else if c.is_alphabetic() || c == '_' {
            while i < chars.len() && (chars[i].is_alphanumeric() || chars[i] == '_') {
                i += 1;
            }
            tokens.push((begin, Token::Name(chars[begin..i].iter().collect())));
        } else if "+-*/^(),".contains(c) {
            tokens.push((begin, Token::Symbol(c)));
            i += 1;
        } else {
            return fail(i, format!("`{c}` does not belong in an equation"));
        }
    }
    Ok(tokens)
}

struct Parser<'a> {
    tokens: Vec<(usize, Token)>,
    at: usize,
    end: usize,
    lookup: &'a dyn Fn(&str) -> Option<usize>,
    ops: Vec<Op>,
}

impl Parser<'_> {
    fn column(&self) -> usize {
        self.tokens.get(self.at).map_or(self.end, |t| t.0)
    }

    fn take(&mut self, symbol: char) -> bool {
        let found =
            matches!(self.tokens.get(self.at), Some((_, Token::Symbol(c))) if *c == symbol);
        self.at += usize::from(found);
        found
    }

    fn sum(&mut self) -> Result<(), ExprError> {
        self.product()?;
        loop {
            if self.take('+') {
                self.product()?;
                self.ops.push(Op::Add);
            } else if self.take('-') {
                self.product()?;
                self.ops.push(Op::Sub);
            } else {
                return Ok(());
            }
        }
    }

    fn product(&mut self) -> Result<(), ExprError> {
        self.unary()?;
        loop {
            if self.take('*') {
                self.unary()?;
                self.ops.push(Op::Mul);
            } else if self.take('/') {
                self.unary()?;
                self.ops.push(Op::Div);
            } else {
                return Ok(());
            }
        }
    }

    /// A leading minus binds looser than a power, so `-x^2` means `-(x^2)`.
    fn unary(&mut self) -> Result<(), ExprError> {
        if self.take('-') {
            self.unary()?;
            self.ops.push(Op::Neg);
            Ok(())
        } else if self.take('+') {
            self.unary()
        } else {
            self.power()
        }
    }

    fn power(&mut self) -> Result<(), ExprError> {
        self.atom()?;
        if self.take('^') {
            let before = self.ops.len();
            self.unary()?;
            // Whole-number powers are common and much faster than `powf`.
            match self.ops[before..] {
                [Op::Const(n)] if n.fract() == 0.0 && n.abs() <= 16.0 => {
                    self.ops.pop();
                    self.ops.push(Op::Powi(n as i32));
                }
                _ => self.ops.push(Op::Pow),
            }
        }
        Ok(())
    }

    fn atom(&mut self) -> Result<(), ExprError> {
        let column = self.column();
        if self.take('(') {
            self.sum()?;
            if !self.take(')') {
                return fail(self.column(), "a closing `)` is missing");
            }
            return Ok(());
        }
        match self.tokens.get(self.at).cloned() {
            Some((_, Token::Number(n))) => {
                self.at += 1;
                self.ops.push(Op::Const(n));
                Ok(())
            }
            Some((_, Token::Name(name))) => {
                self.at += 1;
                self.name(&name, column)
            }
            Some((_, Token::Symbol(c))) => fail(column, format!("did not expect `{c}` here")),
            None => fail(column, "the equation stops too early"),
        }
    }

    fn name(&mut self, name: &str, column: usize) -> Result<(), ExprError> {
        if self.take('(') {
            let Some((func, wanted)) = Func::named(name) else {
                return fail(column, format!("there is no function called `{name}`"));
            };
            let mut given = 0;
            loop {
                self.sum()?;
                given += 1;
                if !self.take(',') {
                    break;
                }
            }
            if !self.take(')') {
                return fail(self.column(), "a closing `)` is missing");
            }
            if given != wanted {
                return fail(column, format!("`{name}` takes {wanted} value(s), not {given}"));
            }
            self.ops.push(Op::Call(func));
            return Ok(());
        }
        if let Some(slot) = (self.lookup)(name) {
            self.ops.push(Op::Slot(slot));
            return Ok(());
        }
        match name {
            "pi" => self.ops.push(Op::Const(std::f64::consts::PI)),
            "e" => self.ops.push(Op::Const(std::f64::consts::E)),
            _ => return fail(column, format!("`{name}` is not defined")),
        }
        Ok(())
    }
}

impl Expr {
    /// Compiles `text`. `lookup` says which slot holds the value of a name.
    pub fn compile(
        text: &str,
        lookup: &dyn Fn(&str) -> Option<usize>,
    ) -> Result<Expr, ExprError> {
        let end = text.trim_end().chars().count();
        let mut parser = Parser { tokens: lex(text)?, at: 0, end, lookup, ops: Vec::new() };
        parser.sum()?;
        if parser.at < parser.tokens.len() {
            return fail(parser.column(), "did not expect anything here");
        }
        let expr = Expr { ops: parser.ops };
        if expr.depth() > STACK {
            return fail(0, "this equation is nested too deeply, split it with `let`");
        }
        Ok(expr)
    }

    fn depth(&self) -> usize {
        let (mut now, mut most) = (0, 0);
        for op in &self.ops {
            match op {
                Op::Const(_) | Op::Slot(_) => now += 1,
                Op::Add | Op::Sub | Op::Mul | Op::Div | Op::Pow => now -= 1,
                Op::Call(Func::Min | Func::Max | Func::Mod) => now -= 1,
                _ => {}
            }
            most = most.max(now);
        }
        most
    }

    /// Whether the expression reads the given slot.
    pub fn reads(&self, slot: usize) -> bool {
        self.ops.contains(&Op::Slot(slot))
    }

    pub fn eval<S: Scalar>(&self, slots: &[S]) -> S {
        let mut stack = [S::constant(0.0); STACK];
        let mut top = 0;
        for op in &self.ops {
            match *op {
                Op::Const(value) => {
                    stack[top] = S::constant(value);
                    top += 1;
                }
                Op::Slot(slot) => {
                    stack[top] = slots[slot];
                    top += 1;
                }
                Op::Neg => stack[top - 1] = -stack[top - 1],
                Op::Powi(n) => {
                    let x = stack[top - 1];
                    let v = x.value();
                    let slope = if n == 0 { 0.0 } else { f64::from(n) * v.powi(n - 1) };
                    stack[top - 1] = x.chain(v.powi(n), slope);
                }
                Op::Call(func) if !matches!(func, Func::Min | Func::Max | Func::Mod) => {
                    stack[top - 1] = call(func, stack[top - 1]);
                }
                _ => {
                    let (a, b) = (stack[top - 2], stack[top - 1]);
                    top -= 1;
                    stack[top - 1] = pair(*op, a, b);
                }
            }
        }
        stack[0]
    }
}

fn call<S: Scalar>(func: Func, x: S) -> S {
    let v = x.value();
    let (value, slope) = match func {
        Func::Sin => (v.sin(), v.cos()),
        Func::Cos => (v.cos(), -v.sin()),
        Func::Tan => (v.tan(), 1.0 + v.tan().powi(2)),
        Func::Asin => (v.asin(), 1.0 / (1.0 - v * v).sqrt()),
        Func::Acos => (v.acos(), -1.0 / (1.0 - v * v).sqrt()),
        Func::Atan => (v.atan(), 1.0 / (1.0 + v * v)),
        Func::Sinh => (v.sinh(), v.cosh()),
        Func::Cosh => (v.cosh(), v.sinh()),
        Func::Tanh => (v.tanh(), 1.0 - v.tanh().powi(2)),
        Func::Exp => (v.exp(), v.exp()),
        Func::Ln => (v.ln(), 1.0 / v),
        Func::Sqrt => (v.sqrt(), 0.5 / v.sqrt()),
        Func::Abs => (v.abs(), v.signum()),
        Func::Sign => (v.signum(), 0.0),
        Func::Floor => (v.floor(), 0.0),
        Func::Min | Func::Max | Func::Mod => unreachable!("these take two values"),
    };
    x.chain(value, slope)
}

fn pair<S: Scalar>(op: Op, a: S, b: S) -> S {
    match op {
        Op::Add => a + b,
        Op::Sub => a - b,
        Op::Mul => a * b,
        Op::Div => a / b,
        Op::Pow => {
            let (x, n) = (a.value(), b.value());
            let value = x.powf(n);
            let log = if x > 0.0 { x.ln() } else { 0.0 };
            // d(x^n) = n x^(n-1) dx + x^n ln(x) dn. Each half starts from zero.
            let base = a.chain(value, n * x.powf(n - 1.0));
            base + b.chain(0.0, value * log)
        }
        Op::Call(Func::Min) => {
            if a.value() <= b.value() {
                a
            } else {
                b
            }
        }
        Op::Call(Func::Max) => {
            if a.value() >= b.value() {
                a
            } else {
                b
            }
        }
        // Wraps into [0, b). The slope with respect to `a` is one.
        Op::Call(Func::Mod) => a.chain(a.value().rem_euclid(b.value()), 1.0),
        _ => unreachable!("handled by the caller"),
    }
}
