// Draws orbits as lit objects, in a black room or a white one.

import { linear } from './gels.js'
import { box, clamp, dot, look, mix, multiply, perspective, unit, cross, minus } from './math.js'
import * as shaders from './shaders.js'

const FLOOR = -1.32
const SIDES = 8
const LAMP = [-0.35, 1, 0.3]
export const FINISHES = ['Lacquer', 'Chrome', 'Glass']

/** Every studio on a page shares one set of compiled shaders. */
const compiled = new WeakMap()

export class Studio {
  /**
   * @param {HTMLCanvasElement | WebGL2RenderingContext} where A canvas of its own, or a
   *   context it shares with the glass.
   * @param {{ ring?: boolean, mirror?: boolean, day?: boolean }} options
   */
  constructor(where, { ring = true, mirror = true, day = false } = {}) {
    const own = where instanceof HTMLCanvasElement
    const gl = own
      ? where.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true })
      : where
    if (!gl) throw new Error('This browser does not support WebGL 2.')
    this.gl = gl
    this.ring = ring ? 1 : 0
    this.mirror = mirror
    this.day = day ? 1 : 0
    this.finish = 0
    this.angle = 0.6
    this.tilt = 0.13
    this.distance = 7.2
    this.shift = [0, 0]
    this.lift = 0
    /** How much of the orbit is drawn, from 0 to 1. */
    this.grown = 1
    /** Where the travelling light is, from 0 to 1. Negative turns it off. */
    this.head = -1
    /** A sheet that cuts the orbit: its height on the third axis, and how visible it is. */
    this.slice = { at: 0, show: 0 }
    this.dim = 1
    this.paths = []
    this.frame = null
    this.#build()
  }

  #build() {
    const gl = this.gl
    const beads = shaders.CAST.replace('precision', '#define BEADS\nprecision')
    this.programs = compiled.get(gl) ?? {
      tube: program(gl, shaders.TUBE, shaders.TUBE_SKIN),
      bead: program(gl, shaders.BEAD, shaders.BEAD_SKIN),
      tubeCast: program(gl, shaders.TUBE, shaders.CAST),
      beadCast: program(gl, shaders.BEAD, beads),
      blur: program(gl, shaders.SCREEN, shaders.BLUR),
      floor: program(gl, shaders.FLOOR, shaders.FLOOR_SKIN),
      sheet: program(gl, shaders.FLOOR, shaders.SHEET_SKIN),
    }
    compiled.set(gl, this.programs)
    const ring = []
    for (let i = 0; i <= SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2
      ring.push(Math.cos(a), Math.sin(a), 0, Math.cos(a), Math.sin(a), 1)
    }
    this.ring = buffer(gl, new Float32Array(ring))
    this.quad = buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]))
    this.empty = gl.createVertexArray()

    this.cast = target(gl, 1024, true)
    this.near = [target(gl, 256), target(gl, 256)]
    this.wide = [target(gl, 128), target(gl, 128)]
    this.flatFloor = gl.createVertexArray()
    gl.bindVertexArray(this.flatFloor)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    attribute(gl, 0, 2, 0, 0)
    gl.bindVertexArray(null)
  }

  /**
   * Replaces what is on show.
   * @param {{ points: Float32Array, stops: string[], beads?: boolean, glow?: number }[]} paths
   *   `glow` makes beads shine, and gives their size.
   * @param {{ jump?: boolean }} options `jump` skips the glide to the new size.
   */
  show(paths, { jump = false } = {}) {
    const gl = this.gl
    const goal = frameOf(paths.filter((p) => !p.glow).map((p) => p.points))
    // A repeating orbit would be drawn on top of itself many times. Once is cleaner.
    if (goal && paths.length === 1 && !paths[0].beads) {
      paths = [{ ...paths[0], points: once(paths[0].points, goal.scale) }]
    }
    const all = paths.map((p) => p.points)
    for (const p of this.paths) p.free()
    this.paths = paths
      .filter((p) => p.points.length >= 6)
      .map((p, i) => new Path(gl, this, p, i))
    if (!goal) return
    goal.radius = paths[0].beads ? beadSize(all[0], goal) : tubeSize(all[0], goal)
    this.goal = goal
    if (jump || !this.frame) this.frame = structuredClone(goal)
  }

  /** Whether the object is a flat sheet, which should not be turned edge-on. */
  get flat() {
    return this.goal?.flat ?? false
  }

  paint(stops, index = 0) {
    const path = this.paths[index]
    if (path) path.stops = new Float32Array(stops.flatMap(linear))
  }

  /**
   * Draws into the current target.
   * @param {{ x: number, y: number, w: number, h: number }} view In pixels from the bottom left.
   * @param {WebGLFramebuffer | null} target
   */
  render(view = { x: 0, y: 0, w: this.gl.drawingBufferWidth, h: this.gl.drawingBufferHeight }, target = null) {
    if (!this.frame || !this.goal) return
    const gl = this.gl
    for (const key of ['scale', 'radius']) {
      this.frame[key] = mix(this.frame[key], this.goal[key], 0.16)
    }
    this.frame.centre = this.frame.centre.map((c, i) => mix(c, this.goal.centre[i], 0.16))

    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    const lampAt = unit(LAMP).map((v) => v * 6)
    const lamp = multiply(box(1.75, 1, 12), look(lampAt, [0, 0, 0], [0, 0, -1]))
    this.#castShadow(lamp)

    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.viewport(view.x, view.y, view.w, view.h)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(view.x, view.y, view.w, view.h)
    gl.clearColor(this.day, this.day, this.day, 1)
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    // On a tall screen, step back so the object still fits the width.
    const aspect = view.w / view.h
    const tilt = clamp(this.tilt, 0.015, 1.5)
    // Tall orbits, and flat ones seen from above, need a little more room as well.
    const tall = this.goal.scale * (this.goal.half[1] * Math.cos(tilt) + this.goal.half[0] * Math.sin(tilt))
    const away = this.distance * Math.max(1, 1.08 / aspect, tall / 1.2)
    const eye = [0, Math.sin(tilt) * away, Math.cos(tilt) * away]
    const aim = [0, -0.06 + this.lift, 0]
    const camera = multiply(perspective(0.44, aspect, 0.2, 60, this.shift), look(eye, aim))
    const forward = unit(minus(eye, aim))
    const right = unit(cross([0, 1, 0], forward))
    const up = cross(forward, right)

    // First the reflection, then the floor over it, then the orbit itself.
    if (this.mirror) this.#orbits(camera, eye, lamp, right, up, FLOOR)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    this.#floor(camera, lamp)
    this.#orbits(camera, eye, lamp, right, up, 0)
    if (this.slice.show > 0.01) this.#sheet(camera)
    gl.disable(gl.SCISSOR_TEST)
  }

  #orbits(camera, eye, lamp, right, up, mirror) {
    const gl = this.gl
    for (const path of this.paths) {
      if (path.glow && mirror) continue
      const p = path.beads ? this.programs.bead : this.programs.tube
      gl.useProgram(p.id)
      this.#place(p, path, camera, right, up)
      gl.uniform1f(p.at('uMirror'), mirror)
      gl.uniform3fv(p.at('uEye'), eye)
      gl.uniformMatrix4fv(p.at('uLamp'), false, lamp)
      gl.uniform1f(p.at('uFinish'), this.finish)
      gl.uniform1f(p.at('uDay'), this.day)
      gl.uniform1f(p.at('uDim'), path.glow ? 1 : this.dim)
      gl.uniform1f(p.at('uGlow'), path.glow ? 1 : 0)
      gl.uniform1f(p.at('uHead'), this.head < 0 || path.glow ? -1 : this.head * path.count)
      gl.uniform1f(p.at('uTail'), Math.max(1, path.count * 0.022))
      texture(gl, p.at('uDepth'), 0, this.cast.depth)
      // Shining beads mark places on the orbit, so the orbit must not hide them.
      if (path.glow) gl.disable(gl.DEPTH_TEST)
      path.draw(path.count * (path.glow ? this.slice.show : this.grown))
      gl.enable(gl.DEPTH_TEST)
    }
  }

  #place(p, path, camera, right, up) {
    const gl = this.gl
    gl.uniformMatrix4fv(p.at('uCamera'), false, camera)
    gl.uniform3fv(p.at('uCentre'), this.frame.centre)
    gl.uniform1f(p.at('uScale'), this.frame.scale)
    gl.uniform2f(p.at('uTurn'), Math.cos(this.angle), Math.sin(this.angle))
    // A second orbit is a little thinner, so it hides inside the first until they part.
    gl.uniform1f(p.at('uRadius'), path.glow || this.frame.radius * (path.index ? 0.92 : 1))
    gl.uniform3fv(p.at('uGel'), path.stops)
    if (path.beads) {
      gl.uniform3fv(p.at('uRight'), right)
      gl.uniform3fv(p.at('uUp'), up)
    }
  }

  #castShadow(lamp) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.cast.frame)
    gl.viewport(0, 0, this.cast.size, this.cast.size)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const facing = unit(LAMP)
    const right = unit(cross([0, 0, -1], facing))
    const up = cross(facing, right)
    for (const path of this.paths) {
      const p = path.beads ? this.programs.beadCast : this.programs.tubeCast
      gl.useProgram(p.id)
      if (path.glow) continue
      this.#place(p, path, lamp, right, up)
      gl.uniform1f(p.at('uMirror'), 0)
      path.draw(path.count * this.grown)
    }
    gl.disable(gl.SCISSOR_TEST)
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(this.empty)
    const p = this.programs.blur
    gl.useProgram(p.id)
    const blur = (from, to, x, y) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame)
      gl.viewport(0, 0, to.size, to.size)
      texture(gl, p.at('uFrom'), 0, from.color)
      gl.uniform2f(p.at('uStep'), x, y)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const [a, b] = this.near
    blur(this.cast, a, 1 / 230, 0)
    blur(a, b, 0, 1 / 230)
    const [c, d] = this.wide
    blur(b, c, 1 / 56, 0)
    blur(c, d, 0, 1 / 56)
    gl.enable(gl.DEPTH_TEST)
  }

  #floor(camera, lamp) {
    const gl = this.gl
    const p = this.programs.floor
    gl.useProgram(p.id)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    gl.uniformMatrix4fv(p.at('uCamera'), false, camera)
    gl.uniformMatrix4fv(p.at('uLamp'), false, lamp)
    gl.uniform1f(p.at('uFloor'), FLOOR)
    gl.uniform1f(p.at('uAngle'), this.angle)
    gl.uniform1f(p.at('uDay'), this.day)
    gl.uniform1f(p.at('uRing'), this.ring)
    texture(gl, p.at('uNear'), 0, this.near[1].color)
    texture(gl, p.at('uWide'), 1, this.wide[1].color)
    gl.bindVertexArray(this.flatFloor)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }

  #sheet(camera) {
    const gl = this.gl
    const p = this.programs.sheet
    gl.useProgram(p.id)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    gl.uniformMatrix4fv(p.at('uCamera'), false, camera)
    gl.uniform1f(p.at('uFloor'), (this.slice.at - this.frame.centre[2]) * this.frame.scale)
    gl.uniform1f(p.at('uDay'), this.day)
    gl.uniform1f(p.at('uShow'), this.slice.show)
    gl.bindVertexArray(this.flatFloor)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }
}

/** One orbit in graphics memory. */
class Path {
  constructor(gl, studio, { points, stops, beads = false, glow = 0 }, index) {
    this.gl = gl
    this.glow = glow
    this.beads = beads
    this.index = index
    this.stops = new Float32Array(stops.flatMap(linear))
    const n = points.length / 3
    this.count = beads ? n : n - 1
    // One extra point on each side lets the first and last joints see a neighbour.
    const padded = new Float32Array(points.length + 6)
    padded.set(points.subarray(0, 3), 0)
    padded.set(points, 3)
    padded.set(points.subarray(-3), points.length + 3)
    this.at = buffer(gl, padded)
    this.speed = buffer(gl, speeds(points))
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, beads ? studio.quad : studio.ring)
    attribute(gl, 0, beads ? 2 : 3, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.at)
    if (beads) {
      attribute(gl, 1, 3, 12, 12, 1)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.speed)
      attribute(gl, 2, 1, 4, 0, 1)
    } else {
      for (let i = 0; i < 4; i++) attribute(gl, 1 + i, 3, 12, 12 * i, 1)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.speed)
      attribute(gl, 5, 2, 4, 0, 1)
    }
    gl.bindVertexArray(null)
  }

  draw(count) {
    const gl = this.gl
    const n = clamp(Math.floor(count), 0, this.count)
    if (!n) return
    gl.bindVertexArray(this.vao)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.beads ? 4 : (SIDES + 1) * 2, n)
  }

  free() {
    this.gl.deleteBuffer(this.at)
    this.gl.deleteBuffer(this.speed)
    this.gl.deleteVertexArray(this.vao)
  }
}

/** Speed at each point as a rank from 0 to 1, so every gel shows its whole range. */
function speeds(points) {
  const n = points.length / 3
  const raw = new Float32Array(n)
  for (let i = 0; i < n - 1; i++) {
    raw[i] = Math.hypot(
      points[i * 3 + 3] - points[i * 3],
      points[i * 3 + 4] - points[i * 3 + 1],
      points[i * 3 + 5] - points[i * 3 + 2],
    )
  }
  raw[n - 1] = raw[n - 2]
  const sorted = raw.slice().sort()
  const [low, high] = [sorted[Math.floor(n * 0.03)], sorted[Math.floor(n * 0.97)]]
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    out[i] = high > low ? clamp((raw[i] - low) / (high - low), 0, 1) ** 0.8 : 0.5
  }
  return out
}

/** Centre and scale that fit every point in the studio. */
function frameOf(all) {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const points of all) {
    for (let i = 0; i < points.length; i++) {
      const v = points[i]
      if (v < low[i % 3]) low[i % 3] = v
      if (v > high[i % 3]) high[i % 3] = v
    }
  }
  if (!Number.isFinite(low[0])) return null
  const size = low.map((l, i) => high[i] - l)
  const wide = Math.hypot(size[0], size[1])
  const longest = Math.max(size[0], size[1], size[2], wide * 0.8, 1e-6)
  return {
    centre: low.map((l, i) => (l + high[i]) / 2),
    scale: 2.15 / longest,
    half: [wide / 2, size[2] / 2],
    flat: Math.min(size[0], size[1]) < longest * 0.02,
  }
}

/** Cuts an orbit after one full round, if it repeats. */
function once(points, scale) {
  const n = points.length / 3
  const at = (i) => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]]
  /** Distance from point `i` to the piece of orbit between `k - 1` and `k + 1`. */
  const gap = (i, k) => {
    const p = at(i)
    let best = Infinity
    for (const j of [Math.max(0, k - 1), k]) {
      const a = at(j)
      const along = minus(at(j + 1), a)
      const size = dot(along, along)
      const t = size ? clamp(dot(minus(p, a), along) / size, 0, 1) : 0
      best = Math.min(best, Math.hypot(...p.map((v, c) => v - a[c] - along[c] * t)))
    }
    return best * scale
  }
  for (let i = 30; i < n / 2; i++) {
    if (gap(i, 0) > 0.004) continue
    let same = true
    for (let s = 1; s < 12 && same; s++) {
      const k = Math.floor((i * s) / 12)
      same = gap(i + k, k) < 0.006
    }
    // Two extra points close the seam.
    if (same) return points.slice(0, (i + 2) * 3)
  }
  return points
}

/** Sparse orbits get thick tubes and dense ones get fine wire. */
function tubeSize(points, { centre, scale }) {
  const cells = new Set()
  for (let i = 0; i < points.length; i += 3) {
    let key = 0
    for (let k = 0; k < 3; k++) {
      key = key * 64 + clamp(Math.floor(((points[i + k] - centre[k]) * scale + 1.4) * 22), 0, 63)
    }
    cells.add(key)
  }
  return clamp(0.86 / Math.sqrt(cells.size), 0.0075, 0.062)
}

function beadSize(points, { centre, scale }) {
  const cells = new Set()
  for (let i = 0; i < points.length; i += 3) {
    const x = Math.floor((points[i] - centre[0]) * scale * 60)
    const z = Math.floor((points[i + 2] - centre[2]) * scale * 60)
    cells.add(x * 1000 + z)
  }
  return clamp(0.4 / Math.sqrt(cells.size), 0.0068, 0.06)
}

export function program(gl, vertex, fragment) {
  const id = gl.createProgram()
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(kind)
    gl.shaderSource(s, text)
    gl.compileShader(s)
    gl.attachShader(id, s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getShaderInfoLog(s))
    }
  }
  gl.linkProgram(id)
  if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(gl.getProgramInfoLog(id))
  }
  const places = new Map()
  const at = (name) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(id, name))
    return places.get(name)
  }
  return { id, at }
}

export function buffer(gl, data) {
  const b = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, b)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  return b
}

export function attribute(gl, index, size, stride, offset, divisor = 0) {
  gl.enableVertexAttribArray(index)
  gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride, offset)
  gl.vertexAttribDivisor(index, divisor)
}

export function texture(gl, place, unitNumber, id) {
  gl.activeTexture(gl.TEXTURE0 + unitNumber)
  gl.bindTexture(gl.TEXTURE_2D, id)
  gl.uniform1i(place, unitNumber)
}

export function smooth(gl, small = gl.LINEAR) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
}

function target(gl, size, deep = false) {
  const frame = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  const color = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, color)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  smooth(gl)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0)
  let depth = null
  if (deep) {
    depth = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, depth)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
  }
  return { frame, color, depth, size }
}
