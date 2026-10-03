// Runs the engine away from the page, so that the studio never stutters.

import { Engine } from './engine.js'

const ready = Engine.start()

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

onmessage = async ({ data: { id, job, ...input } }) => {
  const engine = await ready
  if (input.state) engine.tune(input.state)
  const result = jobs[job](engine, input)
  const move = [result, result?.gaps, result?.a, result?.b].filter(ArrayBuffer.isView)
  postMessage({ id, result }, move.map((v) => v.buffer))
}
