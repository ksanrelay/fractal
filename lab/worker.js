// Runs the engine away from the page, so that the studio never stutters.

import { Engine } from './engine.js'

const ready = Engine.start()
let latest = 0

const jobs = {
  list: (e) => e.list(),
  load: (e, { source }) => e.load(source),
  file: (e) => e.file(),
  path: (e, { most, nudge, settle }) => e.path(most, nudge, settle),
  twins: (e, { count, nudge, most }) => ({
    gaps: e.twins(count, nudge),
    a: e.path(most, 0, false),
    b: e.path(most, nudge, false),
  }),
  exponents: (e, { steps }) => e.exponents(steps),
  crossings: (e, { plane, count, limit }) => e.crossings(plane, count, limit),
  dimensions: (e, { count, close }) => e.dimensions(count, close),
  rows: (e) => e.rows(),
  column: (e, { param, value, watch, count }) => e.sweep(param, value, watch, count),
}

/** Sends a sweep in parts: every 16th column first, then the ones between. */
async function sweep(engine, id, { state, param, from, to, watch, columns, count, steps }) {
  let batch = []
  let since = performance.now()
  for (const [first, stride] of [[0, 16], [8, 16], [4, 8], [2, 4], [1, 2]]) {
    for (let i = first; i < columns; i += stride) {
      const value = from + ((to - from) * i) / (columns - 1)
      batch.push({
        i,
        values: engine.sweep(param, value, watch, count),
        growth: steps ? engine.growth(param, value, steps) : 0,
      })
      if (performance.now() - since > 60) {
        postMessage({ id, part: batch })
        batch = []
        // Let a newer request in. It replaces this one.
        await new Promise((done) => setTimeout(done))
        if (id !== latest) return
        engine.tune(state)
        since = performance.now()
      }
    }
  }
  postMessage({ id, part: batch, done: true })
}

onmessage = async ({ data: { id, job, ...input } }) => {
  latest = id
  const engine = await ready
  if (input.state) engine.tune(input.state)
  if (job === 'sweep') return sweep(engine, id, input)
  const result = jobs[job](engine, input)
  const move = [result, result?.gaps, result?.a, result?.b].filter(ArrayBuffer.isView)
  postMessage({ id, result }, move.map((v) => v.buffer))
}
