//! The `fractal` command.

mod server;

use std::path::{Path, PathBuf};
use std::process::ExitCode;

use clap::{Parser, Subcommand};
use fractal::model::{Kind, Model};
use fractal::solver::Method;
use fractal::{report, systems};

/// A laboratory for nonlinear dynamics. Run it without a command to open the lab in your browser.
#[derive(Parser)]
#[command(version)]
struct Cli {
    #[command(subcommand)]
    command: Option<Command>,

    /// Port for the lab
    #[arg(long, default_value_t = 4848)]
    port: u16,

    /// Start the lab without opening a browser
    #[arg(long)]
    no_open: bool,
}

#[derive(Subcommand)]
enum Command {
    /// Run an experiment and save the results in a folder
    Run {
        /// A `.fractal` file, or the name of a built-in system
        experiment: String,
        /// Change a parameter, for example `--set rho=24`
        #[arg(long = "set", value_name = "NAME=VALUE")]
        set: Vec<String>,
        /// Use another solver: euler, rk4, rk45 or midpoint
        #[arg(long)]
        solver: Option<String>,
        /// Folder for the results [default: <name>-run]
        #[arg(long)]
        out: Option<PathBuf>,
    },
    /// List the built-in systems
    List,
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    let result = match cli.command {
        None => server::serve(cli.port, !cli.no_open),
        Some(Command::List) => {
            list();
            Ok(())
        }
        Some(Command::Run { experiment, set, solver, out }) => {
            run(&experiment, &set, solver.as_deref(), out)
        }
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("fractal: {message}");
            ExitCode::FAILURE
        }
    }
}

fn list() {
    for (id, source) in systems::ALL {
        let model = Model::parse(source).expect("built-in systems are valid");
        println!("{id:<16} {}", model.about);
    }
}

/// Finds the source text and a short name for the results folder.
fn open(experiment: &str) -> Result<(String, String), String> {
    let path = Path::new(experiment);
    if path.is_file() {
        let source = std::fs::read_to_string(path)
            .map_err(|e| format!("could not read {experiment}: {e}"))?;
        let stem = path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
        return Ok((stem, source));
    }
    match systems::find(experiment) {
        Some(source) => Ok((experiment.to_string(), source.to_string())),
        None => Err(format!(
            "there is no file or built-in system called `{experiment}`. \
             `fractal list` shows the built-in ones."
        )),
    }
}

fn run(
    experiment: &str,
    set: &[String],
    solver: Option<&str>,
    out: Option<PathBuf>,
) -> Result<(), String> {
    let (stem, source) = open(experiment)?;
    let mut model = Model::parse(&source).map_err(|e| format!("{experiment}, {e}"))?;
    for change in set {
        let (name, value) = change
            .split_once('=')
            .ok_or_else(|| format!("`{change}` should look like `rho=24`"))?;
        let value = value.trim().parse().map_err(|_| format!("`{value}` is not a number"))?;
        let param = model
            .params
            .iter_mut()
            .find(|p| p.name == name.trim())
            .ok_or_else(|| format!("{} has no param called `{name}`", model.name))?;
        param.value = value;
    }
    if let Some(name) = solver {
        if model.kind == Kind::Map {
            return Err(format!("{} is a map, so it needs no solver", model.name));
        }
        model.method = Method::named(name).ok_or_else(|| {
            format!("`{name}` is not a solver. Use euler, rk4, rk45 or midpoint")
        })?;
    }

    println!("{}", model.name);
    let report = report::run(&model);
    for line in &report.lines {
        println!("{line}");
    }
    let folder = out.unwrap_or_else(|| PathBuf::from(format!("{stem}-run")));
    let failed = |e: std::io::Error| format!("could not write to {}: {e}", folder.display());
    std::fs::create_dir_all(&folder).map_err(failed)?;
    for (name, text) in &report.files {
        std::fs::write(folder.join(name), text).map_err(failed)?;
    }
    println!("Saved {} files in {}", report.files.len(), folder.display());
    Ok(())
}
