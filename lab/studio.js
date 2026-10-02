// Draws orbits as lit objects in a grey studio.

import { linear } from './gels.js'
import { box, clamp, dot, look, mix, multiply, perspective, unit, cross, minus } from './math.js'
import * as shaders from './shaders.js'

const FLOOR = -1.32
const SIDES = 8
const LAMP = [-0.35, 1, 0.3]
export const FINISHES = ['Lacquer', 'Chrome', 'Clay']

export class Studio {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ plate?: boolean, sharp?: number, keep?: boolean }} options
   */
  constructor(canvas, { plate = true, sharp = 2, keep = false } = {}) {
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: keep,
      powerPreference: 'high-performance',
    })
    if (!gl) throw new Error('This browser does not support WebGL 2.')
    this.canvas = canvas
    this.gl = gl
    this.sharp = sharp
    this.plate = plate ? 1 : 0
    this.finish = 0
    this.angle = 0.6
    this.tilt = 0.13
    this.distance = 7.2
    this.shift = [0, 0]
    this.tone = 1
    /** How much of the orbit is drawn, from 0 to 1. */
    this.grown = 1
    /** Where the travelling light is, from 0 to 1. Negative turns it off. */
    this.head = -1
    this.paths = []
    this.frame = null
    this.sign = { half: [0, 0], at: [0, 0] }
    this.#build()
  }

  #build() {
    const gl = this.gl
    const beads = shaders.CAST.replace('precision', '#define BEADS\nprecision')
    this.programs = {
      tube: program(gl, shaders.TUBE, shaders.TUBE_SKIN),
      bead: program(gl, shaders.BEAD, shaders.BEAD_SKIN),
      tubeCast: program(gl, shaders.TUBE, shaders.CAST),
      beadCast: program(gl, shaders.BEAD, beads),
      blur: program(gl, shaders.SCREEN, shaders.BLUR),
      set: program(gl, shaders.SET, shaders.SET_SKIN),
    }
    const ring = []
    for (let i = 0; i <= SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2
      ring.push(Math.cos(a), Math.sin(a), 0, Math.cos(a), Math.sin(a), 1)
    }
    this.ring = buffer(gl, new Float32Array(ring))
    this.quad = buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]))
    this.set = this.#backdrop()
    this.empty = gl.createVertexArray()

    this.cast = target(gl, 1024, true)
    this.near = [target(gl, 256), target(gl, 256)]
    this.wide = [target(gl, 128), target(gl, 128)]
    this.signTexture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.signTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    gl.enable(gl.DEPTH_TEST)
  }

  /** Floor, curve and wall as one strip, like a roll of paper. */
  #backdrop() {
    const gl = this.gl
    const [front, back, curve, top, wide] = [9, -2.6, 2.6, 12, 26]
    const profile = [[front, FLOOR, 0, 1]]
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * (Math.PI / 2)
      profile.push([
        back - Math.sin(a) * curve,
        FLOOR + curve - Math.cos(a) * curve,
        Math.sin(a),
        Math.cos(a),
      ])
    }
    profile.push([back - curve, top, 1, 0])
    const data = []
    for (const [z, y, nz, ny] of profile) {
      for (const x of [-wide, wide]) data.push(x, y, z, 0, ny, nz)
    }
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer(gl, new Float32Array(data)))
    attribute(gl, 0, 3, 24, 0)
    attribute(gl, 1, 3, 24, 12)
    gl.bindVertexArray(null)
    return { vao, count: data.length / 6 }
  }

  /**
   * Replaces what is on show.
   * @param {{ points: Float32Array, stops: string[], beads?: boolean }[]} paths
   * @param {{ jump?: boolean }} options `jump` skips the glide to the new size.
   */
  show(paths, { jump = false } = {}) {
    const gl = this.gl
    const goal = frameOf(paths.map((p) => p.points))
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

  /** Paints a word on the wall. */
  write(text, { font = 'Archivo', height = 0.95, at = [0, 0.75], widest = 8.6 } = {}) {
    const gl = this.gl
    const c = document.createElement('canvas')
    const g = c.getContext('2d')
    const face = `600 300px ${font}, sans-serif`
    g.font = face
    if ('fontStretch' in g) g.fontStretch = 'expanded'
    const size = Math.max(1, g.measureText(text).width)
    c.width = Math.min(4096, Math.ceil(size) + 40)
    c.height = 420
    g.font = face
    if ('fontStretch' in g) g.fontStretch = 'expanded'
    g.textBaseline = 'middle'
    g.fillText(text, 20, 215, c.width - 40)
    gl.bindTexture(gl.TEXTURE_2D, this.signTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    gl.generateMipmap(gl.TEXTURE_2D)
    smooth(gl, gl.LINEAR_MIPMAP_LINEAR)
    let half = [(height * c.width) / c.height, height]
    if (half[0] > widest / 2) half = half.map((h) => (h * widest) / 2 / half[0])
    this.sign = { half: text ? half : [0, 0], at }
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, this.sharp)
    const w = Math.max(1, Math.round(this.canvas.clientWidth * ratio))
    const h = Math.max(1, Math.round(this.canvas.clientHeight * ratio))
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
  }

  render() {
    if (!this.frame || !this.goal) return
    const gl = this.gl
    for (const key of ['scale', 'radius']) {
      this.frame[key] = mix(this.frame[key], this.goal[key], 0.16)
    }
    this.frame.centre = this.frame.centre.map((c, i) => mix(c, this.goal.centre[i], 0.16))

    const lampAt = unit(LAMP).map((v) => v * 6)
    const lamp = multiply(box(1.75, 1, 12), look(lampAt, [0, 0, 0], [0, 0, -1]))
    this.#castShadow(lamp)

    const { width, height } = this.canvas
    gl.viewport(0, 0, width, height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    // On a tall screen, step back so the object still fits the width.
    const aspect = width / height
    const away = this.distance * Math.max(1, 1.08 / aspect)
    const tilt = clamp(this.tilt, 0.015, 1.35)
    const eye = [0, Math.sin(tilt) * away, Math.cos(tilt) * away]
    const aim = [0, -0.06, 0]
    const view = look(eye, aim)
    const camera = multiply(perspective(0.44, aspect, 0.5, 60, this.shift), view)

    this.#drawSet(camera, lamp, Math.min(1, aspect / 1.3))
    const forward = unit(minus(eye, aim))
    const right = unit(cross([0, 1, 0], forward))
    const up = cross(forward, right)
    for (const path of this.paths) {
      const p = path.beads ? this.programs.bead : this.programs.tube
      gl.useProgram(p.id)
      this.#place(p, path, camera, right, up)
      gl.uniform3fv(p.at('uEye'), eye)
      gl.uniformMatrix4fv(p.at('uLamp'), false, lamp)
      gl.uniform1f(p.at('uFinish'), this.finish)
      const count = path.count * this.grown
      gl.uniform1f(p.at('uHead'), this.head < 0 ? -1 : this.head * path.count)
      gl.uniform1f(p.at('uTail'), Math.max(1, path.count * 0.022))
      texture(gl, p.at('uDepth'), 0, this.cast.depth)
      path.draw(count)
    }
  }

  #place(p, path, camera, right, up) {
    const gl = this.gl
    gl.uniformMatrix4fv(p.at('uCamera'), false, camera)
    gl.uniform3fv(p.at('uCentre'), this.frame.centre)
    gl.uniform1f(p.at('uScale'), this.frame.scale)
    gl.uniform2f(p.at('uTurn'), Math.cos(this.angle), Math.sin(this.angle))
    // A second orbit is a little thinner, so it hides inside the first until they part.
    gl.uniform1f(p.at('uRadius'), this.frame.radius * (path.index ? 0.92 : 1))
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
      this.#place(p, path, lamp, right, up)
      path.draw(path.count * this.grown)
    }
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

  #drawSet(camera, lamp, room) {
    const gl = this.gl
    const p = this.programs.set
    gl.useProgram(p.id)
    gl.uniformMatrix4fv(p.at('uCamera'), false, camera)
    gl.uniformMatrix4fv(p.at('uLamp'), false, lamp)
    gl.uniform1f(p.at('uAngle'), this.angle)
    gl.uniform1f(p.at('uPlate'), this.plate)
    gl.uniform1f(p.at('uTone'), this.tone)
    gl.uniform4f(p.at('uSignBox'), ...this.sign.at, ...this.sign.half.map((h) => h * room))
    texture(gl, p.at('uNear'), 0, this.near[1].color)
    texture(gl, p.at('uWide'), 1, this.wide[1].color)
    texture(gl, p.at('uSign'), 2, this.signTexture)
    gl.bindVertexArray(this.set.vao)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.set.count)
  }
}

/** One orbit in graphics memory. */
class Path {
  constructor(gl, studio, { points, stops, beads = false }, index) {
    this.gl = gl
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

function program(gl, vertex, fragment) {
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

function buffer(gl, data) {
  const b = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, b)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  return b
}

function attribute(gl, index, size, stride, offset, divisor = 0) {
  gl.enableVertexAttribArray(index)
  gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride, offset)
  gl.vertexAttribDivisor(index, divisor)
}

function texture(gl, place, unitNumber, id) {
  gl.activeTexture(gl.TEXTURE0 + unitNumber)
  gl.bindTexture(gl.TEXTURE_2D, id)
  gl.uniform1i(place, unitNumber)
}

function smooth(gl, small = gl.LINEAR) {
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
