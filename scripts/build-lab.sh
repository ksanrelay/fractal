#!/bin/sh
# Compiles the engine for the browser. Run this after changing anything in `src/`.
#
# The result is kept in Git, so that `cargo install` works without the extra target.
set -e
cd "$(dirname "$0")/.."
cargo build --release --lib --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/fractal.wasm lab/engine.wasm
ls -l lab/engine.wasm
