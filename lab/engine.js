// Talks to the WebAssembly engine. See `src/web.rs` for the other side.

const encoder = new TextEncoder()
const decoder = new TextDecoder()
export const SOLVERS = ['euler', 'rk4', 'rk45', 'midpoint']

export class Engine {
  static async start() {
    const url = new URL('./engine.wasm', import.meta.url)
    const bytes = await (await fetch(url)).arrayBuffer()
    const { instance } = await WebAssembly.instantiate(bytes)
    return new Engine(instance.exports)
  }

  constructor(wasm) {
    this.wasm = wasm
    this.source = null
  }

  #text() {
    const { memory, text, text_size } = this.wasm
    return decoder.decode(new Uint8Array(memory.buffer, text(), text_size()))
  }

  /** Copies numbers out, because the engine reuses its memory. */
  #data(size) {
    return new Float64Array(this.wasm.memory.buffer, this.wasm.data(), size).slice()
  }

  list() {
    this.wasm.list()
    return JSON.parse(this.#text())
  }

  /** Returns a description of the system, or `{ line, column, message }`. */
  load(source) {
    const bytes = encoder.encode(source)
    const at = this.wasm.input(bytes.length)
    new Uint8Array(this.wasm.memory.buffer, at, bytes.length).set(bytes)
    const good = Boolean(this.wasm.load())
    if (good) this.source = source
    return { good, ...JSON.parse(this.#text()) }
  }

  /** Makes the engine match what the page shows. */
  tune({ source, params, start, solver, step }) {
    if (source !== this.source) this.load(source)
    params?.forEach((v, i) => this.wasm.set_param(i, v))
    start?.forEach((v, i) => this.wasm.set_start(i, v))
    if (solver) this.wasm.set_solver(SOLVERS.indexOf(solver), step)
  }

  file() {
    this.wasm.source()
    return this.#text()
  }

  path(most = 40000, nudge = 0, settle = true) {
    return Float32Array.from(this.#data(this.wasm.path(most, nudge, settle)))
  }

  twins(count, nudge) {
    return this.#data(this.wasm.twins(count, nudge))
  }

  /** Goes on from the last call, unless `fresh`. */
  exponents(steps, fresh = true) {
    this.wasm.exponents(steps, fresh)
    return JSON.parse(this.#text())
  }

  sweep(param, value, watch, count) {
    return this.#data(this.wasm.sweep(param, value, watch, count))
  }

  growth(param, value, steps) {
    return this.wasm.growth(param, value, steps)
  }

  crossings(plane, count, limit) {
    const { crossings, crossings_at } = this.wasm
    return this.#data(
      plane ? crossings_at(plane.var, plane.value, count, limit) : crossings(count, limit),
    )
  }

  dimensions() {
    this.wasm.dimensions()
    return JSON.parse(this.#text())
  }

  rows() {
    return this.#data(this.wasm.rows())
  }
}
