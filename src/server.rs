//! Serves the lab to this computer only. The files are built into the program.

use std::process::{Command, Stdio};

use tiny_http::{Header, Response, Server};

/// Path, content type and contents.
type File = (&'static str, &'static str, &'static [u8]);

macro_rules! lab {
    ($($name:literal $kind:literal),* $(,)?) => {
        &[$((concat!("/", $name), $kind, include_bytes!(concat!("../lab/", $name)))),*]
    };
}

const FILES: &[File] = lab![
    "index.html" "text/html; charset=utf-8",
    "style.css" "text/css; charset=utf-8",
    "main.js" "text/javascript; charset=utf-8",
    "engine.js" "text/javascript; charset=utf-8",
    "client.js" "text/javascript; charset=utf-8",
    "worker.js" "text/javascript; charset=utf-8",
    "glass.js" "text/javascript; charset=utf-8",
    "studio.js" "text/javascript; charset=utf-8",
    "shaders.js" "text/javascript; charset=utf-8",
    "math.js" "text/javascript; charset=utf-8",
    "ease.js" "text/javascript; charset=utf-8",
    "gels.js" "text/javascript; charset=utf-8",
    "sliders.js" "text/javascript; charset=utf-8",
    "prints.js" "text/javascript; charset=utf-8",
    "sheet.js" "text/javascript; charset=utf-8",
    "engine.wasm" "application/wasm",
    "geist.woff2" "font/woff2",
    "icon.svg" "image/svg+xml",
];

pub fn serve(port: u16, open: bool) -> Result<(), String> {
    let server = Server::http(("127.0.0.1", port)).map_err(|e| {
        format!("could not start on port {port}: {e}. Try another one with `--port`")
    })?;
    let url = format!("http://127.0.0.1:{port}");
    println!("The lab is open at {url}");
    println!("Press Ctrl+C to close it.");
    if open {
        launch(&url);
    }
    for request in server.incoming_requests() {
        let path = request.url().split(['?', '#']).next().unwrap_or("/");
        let path = if path == "/" { "/index.html" } else { path };
        // A browser that hangs up early is not a problem worth reporting.
        let _ = match FILES.iter().find(|(name, _, _)| *name == path) {
            Some((_, kind, body)) => {
                let kind = Header::from_bytes("Content-Type", *kind).expect("valid header");
                let fresh =
                    Header::from_bytes("Cache-Control", "no-cache").expect("valid header");
                request.respond(Response::from_data(*body).with_header(kind).with_header(fresh))
            }
            None => request.respond(Response::from_string("Not found").with_status_code(404)),
        };
    }
    Ok(())
}

/// Asks the operating system to open the default browser.
fn launch(url: &str) {
    let (program, args): (&str, &[&str]) = if cfg!(target_os = "macos") {
        ("open", &[])
    } else if cfg!(target_os = "windows") {
        ("cmd", &["/C", "start"])
    } else {
        ("xdg-open", &[])
    };
    // Without a browser, the printed address is enough.
    let _ = Command::new(program)
        .args(args)
        .arg(url)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}
