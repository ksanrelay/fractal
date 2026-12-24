// Real liquid glass.
//
// Everything on the page that glass can cover is drawn to a texture first. Each piece of
// glass is then a lens: it finds where its light came from with Snell's law and reads that
// place in the texture. There are two layers, so a control can bend the panel under it.
//
// The page marks its elements, and this file follows them around:
//
//   data-glass="panel | bar | button"    a piece of glass, shaped like the element
//   data-drop                            a droplet that follows the selected child
//   data-slide                           a slider made of a groove and a glass thumb
//   data-liquid                          a moving rose surface, for the landing page
//   data-lens                            a place where the orb at the pointer grows and magnifies
//   data-bar                             a canvas in a `nav`, for pages that scroll by touch
//   data-ink                             words and pictures that glass may bend (see `ink.js`
//                                        of the site)

import { pull } from './ease.js'
import { clamp, mix } from './math.js'
import * as shaders from './shaders.js'
import { attribute, buffer, program, smooth, texture } from './studio.js'

const KINDS = {
  panel: { layer: 1, bevel: 26, depth: 30, blur: 4.2, tint: 0.6, rim: 0.7 },
  bar: { layer: 1, bevel: 20, depth: 26, blur: 2.2, tint: 0.24, rim: 0.85 },
  nav: { layer: 3, bevel: 22, depth: 30, blur: 3.4, tint: 0.5, rim: 0.9 },
  button: { layer: 2, bevel: 15, depth: 18, blur: 1.4, tint: 0.1, rim: 0.9 },
  drop: { layer: 2, bevel: 13, depth: 14, blur: 0, tint: 0.12, rim: 1 },
}

/** Pulls a value towards a goal like a weight on a spring. */
class Spring {
  constructor(value, stiff = 320, damp = 26) {
    Object.assign(this, { value, goal: value, speed: 0, stiff, damp })
  }
  step(dt) {
    // Small steps keep a stiff spring stable when a frame takes long.
    const n = Math.ceil(dt / 0.008) || 1
    for (let i = 0; i < n; i++) {
      this.speed += (this.stiff * (this.goal - this.value) - this.damp * this.speed) * (dt / n)
      this.value += this.speed * (dt / n)
    }
    return this.value
  }
  jump(value) {
    this.value = this.goal = value
    this.speed = 0
  }
  get moving() {
    return Math.abs(this.goal - this.value) > 0.002 || Math.abs(this.speed) > 0.01
  }
}

/** Draws flat shapes, placed in CSS pixels of the window. */
class Pen {
  ratio = 1
  /** How far the top of the picture lies above the top of the window. */
  lead = 0
  /** Size of the whole picture in its own pixels. */
  view = { w: 1, h: 1 }

  constructor(gl, skins) {
    this.gl = gl
    this.programs = Object.fromEntries(Object.entries(skins).map(([k, skin]) => [k, program(gl, shaders.FLAT, skin)]))
    this.quad = gl.createVertexArray()
    gl.bindVertexArray(this.quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])))
    attribute(gl, 0, 2, 0, 0)
    gl.bindVertexArray(null)
  }

  /** Prepares a program to cover one box. */
  use(name, { x, y, w, h }, spread = 1) {
    const { gl, ratio, view, lead } = this
    const p = this.programs[name]
    gl.useProgram(p.id)
    gl.bindVertexArray(this.quad)
    gl.uniform2f(p.at('uView'), view.w, view.h)
    gl.uniform4f(p.at('uBox'), (x + w / 2) * ratio, (y + lead + h / 2) * ratio, (w / 2) * ratio, (h / 2) * ratio)
    gl.uniform1f(p.at('uSpread'), spread * ratio)
    return p
  }

  cover() {
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4)
  }

  /** One piece of glass that bends the texture `from`. */
  lens(part, from, show = part.show ?? 1) {
    const { gl, ratio } = this
    const { box, look, tone } = part
    const small = Math.min(box.w, box.h) / 2
    const bevel = Math.min(look.bevel, small)
    const p = this.use('glass', box, tone ? bevel * 3 : 1)
    gl.uniform1f(p.at('uRound'), Math.min(box.round, small) * ratio)
    gl.uniform1f(p.at('uBevel'), bevel * ratio)
    gl.uniform1f(p.at('uDepth'), look.depth * ratio)
    gl.uniform1f(p.at('uBlur'), look.blur && Math.max(0, look.blur + Math.log2(ratio) - 1))
    gl.uniform1f(p.at('uZoom'), look.zoom ?? 1)
    const tint = look.layer === 1 ? mix(look.tint, Math.max(look.tint, 0.7), tone) : look.tint
    const body = look.milk ? 1 : mix(0.075, 1, tone)
    gl.uniform4f(p.at('uTint'), body, body, body, tint)
    gl.uniform1f(p.at('uLift'), mix(1, 0.4, tone) * part.lift.value)
    gl.uniform1f(p.at('uShade'), 0.15 * tone)
    gl.uniform1f(p.at('uShow'), show)
    gl.uniform1f(p.at('uRim'), look.rim)
    texture(gl, p.at('uBack'), 0, from)
    this.cover()
  }
}

/**
 * The bar of a page that scrolls by itself. It stays in place while the page moves, so it
 * has a small canvas of its own, and bends a copy of the large picture.
 */
class Strip extends Pen {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false })
    if (!gl) throw new Error('This browser does not support WebGL 2.')
    super(gl, { glass: shaders.GLASS })
    this.canvas = canvas
    this.back = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.back)
    smooth(gl, gl.LINEAR_MIPMAP_LINEAR)
  }

  /** Copies the large picture. It must have been drawn in this same frame. */
  take(page) {
    const { gl } = this
    this.ratio = page.ratio
    this.view = page.view
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.back)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page.canvas)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  draw(part, lead) {
    const { gl, canvas, ratio, view } = this
    const r = canvas.getBoundingClientRect()
    const w = Math.round(r.width * ratio)
    const h = Math.round(r.height * ratio)
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
    // Whole pixels, or the edge of the bar would shimmer while the page moves.
    this.lead = Math.round(lead * ratio) / ratio
    // The large picture is laid out in full, and this canvas shows the part behind the bar.
    gl.viewport(-Math.round(r.left * ratio), Math.round((r.top + this.lead) * ratio) + h - view.h, view.w, view.h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    // The page fades the canvas together with the bar.
    this.lens(part, this.back, 1)
  }
}

export class Glass extends Pen {
  /**
   * @param {HTMLCanvasElement} canvas Fills the window, behind the page. See also `#roam`.
   * @param {{ orb?: boolean }} options `orb` puts a drop of glass at the pointer.
   */
  constructor(canvas, { orb = false } = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('This browser does not support WebGL 2.')
    super(gl, {
      glass: shaders.GLASS,
      track: shaders.TRACK_SKIN,
      liquid: shaders.LIQUID_SKIN,
      fill: shaders.FILL_SKIN,
      ink: shaders.INK_SKIN,
    })
    this.canvas = canvas
    this.sharp = 2
    this.time = 0
    this.calm = matchMedia('(prefers-reduced-motion: reduce)')
    this.pointer = { x: -1e4, y: -1e4 }
    /** What lies behind everything: 0 is black, 1 is white. */
    this.room = 0
    /** The last picture, while it dissolves into the new one. */
    this.past = null
    this.fading = 0
    /** Functions that draw into the first texture. Each gets `(target, ratio, dt)`. */
    this.scenes = new Set()
    /** Draws words and pictures with `draw()`. Set by the page if it needs them. */
    this.ink = null
    this.parts = new Map()
    this.copy = program(gl, shaders.SCREEN, shaders.COPY)
    this.bare = gl.createVertexArray()
    this.#roam()

    this.listen = new AbortController()
    const { signal } = this.listen
    this.orb = orb ? new Orb() : null
    addEventListener('pointermove', (e) => {
      this.pointer = { x: e.clientX, y: e.clientY }
      if (orb) this.orb.on = e.pointerType !== 'touch'
    }, { signal })
    // A finger that has left the screen points at nothing.
    const leave = (e) => {
      if (e.pointerType === 'touch') this.pointer = { x: -1e4, y: -1e4 }
    }
    addEventListener('pointerup', leave, { signal })
    addEventListener('pointercancel', leave, { signal })
    if (orb) document.documentElement.addEventListener('pointerleave', () => (this.orb.on = false), { signal })
    this.#follow()
  }

  /**
   * A finger moves the page without waiting for scripts, so a canvas that stays in the window
   * would always trail behind the words. Where the main pointer is a finger, the canvas lies
   * in the page and moves with it. It is taller than the window, and is drawn again only when
   * the window comes near its edge.
   */
  #roam() {
    this.roams = matchMedia('(pointer: coarse)').matches
    const bar = document.querySelector('canvas[data-bar]')
    if (this.roams && bar) {
      try {
        this.strip = new Strip(bar)
      } catch {
        // Without a second canvas the bar needs the large one to stay in the window.
        this.roams = false
      }
    }
    document.documentElement.classList.toggle('roams', this.roams)
    this.spot = 0
    this.canvas.style.top = ''
    this.last = { y: scrollY, down: true, time: -1e4 }
  }

  /** Call once before each frame. Returns true if the canvas moved and has to be drawn now. */
  follow() {
    if (!this.roams) return false
    const { canvas, last } = this
    const y = scrollY
    if (y !== last.y) Object.assign(last, { y, down: y > last.y, time: performance.now() })
    const tall = canvas.offsetHeight
    const spare = tall - innerHeight
    const ahead = last.down ? this.spot + spare - y : y - this.spot
    const goal = ahead < spare * 0.3 ? y - spare * (last.down ? 0.35 : 0.65) : this.spot
    const spot = Math.round(clamp(goal, 0, Math.max(0, document.body.offsetHeight - tall)))
    const moved = spot !== this.spot
    if (moved) {
      this.spot = spot
      canvas.style.top = `${spot}px`
      // The old picture belongs to the old place.
      this.fading = 0
    }
    this.lead = y - spot
    return moved
  }

  /** Whether a finger is moving the page. Slow motion can wait until it is done. */
  get rolling() {
    return this.roams && performance.now() - this.last.time < 140
  }

  /** Whether a rectangle of the window lies on the canvas. */
  sees({ top, bottom }, margin = 0) {
    return bottom + this.lead > -margin && top + this.lead < this.canvas.clientHeight + margin
  }

  /** Keeps the bar up to date while the page moves under it. Call after each frame. */
  trail(dt) {
    const { strip, drawn } = this
    this.drawn = false
    if (!strip) return
    if (drawn) strip.take(this)
    const part = [...this.parts.values()].find((p) => p.kind?.layer === 3)
    if (!part || strip.view.w < 2) return
    const { tone } = part.el.dataset
    if (!drawn && strip.at === this.lead && strip.tone === tone && !part.busy) return
    part.update(dt, this)
    if (!part.seen) return
    strip.draw(part, this.lead)
    strip.at = this.lead
    strip.tone = tone
  }

  /** Keeps a list of the marked elements, so that a frame does not have to search. */
  #follow() {
    const scan = () => {
      const seen = new Set()
      for (const el of document.querySelectorAll('[data-glass], [data-drop], [data-slide], [data-liquid]')) {
        seen.add(el)
        if (!this.parts.has(el)) this.parts.set(el, new Part(el))
      }
      for (const el of this.parts.keys()) if (!seen.has(el)) this.parts.delete(el)
    }
    scan()
    this.watch = new MutationObserver(scan)
    this.watch.observe(document.body, { childList: true, subtree: true })
  }

  stop() {
    this.watch.disconnect()
    this.listen.abort()
    this.scenes.clear()
  }

  /** Whether something is still in motion and needs another frame. */
  get busy() {
    if (this.fading || this.orb?.busy) return true
    for (const p of this.parts.values()) {
      if (p.kind?.layer === 3 && this.strip) continue
      if (p.busy || (p.liquid && p.shown && p.el.dataset.liquid === 'fade' && !this.calm.matches)) return true
    }
    return false
  }

  #size() {
    const { canvas, gl } = this
    const most = gl.getParameter(gl.MAX_TEXTURE_SIZE) / Math.max(1, canvas.clientWidth, canvas.clientHeight)
    this.ratio = Math.min(window.devicePixelRatio || 1, this.sharp, most)
    const w = Math.max(1, Math.round(canvas.clientWidth * this.ratio))
    const h = Math.max(1, Math.round(canvas.clientHeight * this.ratio))
    if (canvas.width === w && canvas.height === h && this.under) return
    canvas.width = w
    canvas.height = h
    this.view = { w, h }
    for (const old of [this.under, this.over, this.top, this.past]) {
      if (old) {
        gl.deleteFramebuffer(old.frame)
        gl.deleteTexture(old.color)
      }
    }
    if (this.raw) {
      gl.deleteFramebuffer(this.raw.frame)
      this.raw.parts.forEach((r) => gl.deleteRenderbuffer(r))
    }
    this.past = null
    this.fading = 0
    this.under = layer(gl, w, h)
    this.over = layer(gl, w, h)
    this.top = this.orb ? layer(gl, w, h) : null
    this.raw = soft(gl, w, h, this.roams ? 2 : 4)
  }

  /**
   * Blends whatever the scenes show now into whatever they show next. A second call in the
   * middle of a blend starts from the blend, so quick changes run together.
   */
  dissolve(seconds = 0.5) {
    if (this.calm.matches || !this.under) return
    const { gl } = this
    const { width: w, height: h } = this.canvas
    this.past ??= layer(gl, w, h)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.under.frame)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.past.frame)
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    this.fading = 1
    this.pace = 5 / seconds
  }

  #past(dt) {
    if (!this.fading) return
    this.fading *= Math.exp(-this.pace * dt)
    if (this.fading < 0.006) this.fading = 0
    const { gl } = this
    gl.useProgram(this.copy.id)
    gl.bindVertexArray(this.bare)
    texture(gl, this.copy.at('uFrom'), 0, this.past.color)
    gl.blendColor(0, 0, 0, this.fading)
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  frame(dt) {
    const { gl } = this
    if (!this.calm.matches) this.time += dt
    this.#size()
    const { width: w, height: h } = this.canvas
    for (const p of this.parts.values()) p.update(dt, this)
    this.orb?.update(dt, this.pointer, this.calm.matches)
    const parts = [...this.parts.values()].filter((p) => p.seen && !(p.kind?.layer === 3 && this.strip))
    const { orb } = this
    this.drawn = true

    // Under the glass: rooms, liquids, words.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.raw.frame)
    gl.disable(gl.SCISSOR_TEST)
    gl.viewport(0, 0, w, h)
    gl.clearColor(this.room, this.room, this.room, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    for (const draw of this.scenes) draw(this.raw.frame, this.ratio, dt)
    this.#flat(this.raw.frame)
    this.#past(dt)
    for (const p of parts) if (p.liquid && !p.inside) this.#liquid(p)
    this.ink?.draw()
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.raw.frame)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.under.frame)
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    if (orb?.seen || parts.some((p) => p.kind || p.slide || p.drop)) this.#levels(this.under)

    // Panels, and the grooves and fills that lie on them. Often there are none.
    let back = this.under
    if (parts.some((p) => p.kind?.layer === 1 || p.slide || (p.liquid && p.inside))) {
      back = this.over
      this.#flat(back.frame)
      this.#paste(this.under)
      for (const p of parts) if (p.kind?.layer === 1) this.lens(p, this.under.color)
      for (const p of parts) {
        if (p.liquid && p.inside) this.#liquid(p)
        if (p.slide) this.#groove(p)
      }
      this.#levels(back)
    }

    // Controls and drops. The orb needs a copy of them to look through.
    this.#flat(orb?.seen ? this.top.frame : null)
    this.#paste(back)
    for (const p of parts) {
      if (p.kind?.layer === 2) this.lens(p, back.color)
      if (p.slide || p.drop) this.lens(p, back.color)
    }
    // A bar that stays in place while the page moves under it.
    for (const p of parts) if (p.kind?.layer === 3) this.lens(p, back.color)

    if (orb?.seen) {
      this.#levels(this.top)
      this.#flat(null)
      this.#paste(this.top)
      this.lens(orb, this.top.color)
    }
    gl.disable(gl.BLEND)
  }

  #flat(target) {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.SCISSOR_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  #levels(from) {
    const { gl } = this
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, from.color)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  #paste(from) {
    const { gl } = this
    gl.disable(gl.BLEND)
    gl.useProgram(this.copy.id)
    gl.bindVertexArray(this.bare)
    texture(gl, this.copy.at('uFrom'), 0, from.color)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.BLEND)
  }

  /** A plain rectangle, such as the white of a section. */
  fill(box, [r, g, b], a = 1) {
    const p = this.use('fill', box, 0)
    this.gl.uniform4f(p.at('uTint'), r, g, b, a)
    this.cover()
  }

  #groove(part) {
    const { gl, ratio } = this
    const { groove, tone } = part
    const p = this.use('track', groove)
    gl.uniform1f(p.at('uRound'), (groove.h / 2) * ratio)
    gl.uniform1f(p.at('uFill'), groove.fill * ratio)
    const body = 1 - tone
    gl.uniform4f(p.at('uTint'), body, body, body, mix(0.17, 0.13, tone))
    gl.uniform1f(p.at('uShow'), part.show)
    this.cover()
  }

  #liquid(part) {
    const { gl, ratio } = this
    const p = this.use('liquid', part.box)
    gl.uniform1f(p.at('uRound'), part.box.round * ratio)
    gl.uniform1f(p.at('uTime'), this.time)
    gl.uniform1f(p.at('uScale'), ratio * (part.inside ? 0.42 : 1))
    gl.uniform1f(p.at('uFade'), part.el.dataset.liquid === 'fade' ? 1 : 0)
    gl.uniform2f(p.at('uPointer'), this.pointer.x * ratio, (this.pointer.y + this.lead) * ratio)
    this.cover()
  }
}

/** Where text is typed or a value is dragged, the orb would only be in the way. */
const QUIET = 'input, textarea, select'

/**
 * The drop of glass at the pointer. It trails a little, stretches as it moves, and grows
 * into a magnifying glass over anything marked `data-lens`.
 */
class Orb {
  on = false
  seen = false
  tone = 0
  box = { x: 0, y: 0, w: 0, h: 0, round: 0 }
  look = {}
  lift = new Spring(0)
  x = new Spring(0, 520, 38)
  y = new Spring(0, 520, 38)
  size = new Spring(0, 240, 25)

  get busy() {
    return this.x.moving || this.y.moving || this.size.moving
  }

  update(dt, pointer, calm) {
    const under = this.on ? document.elementFromPoint(pointer.x, pointer.y) : null
    const wide = Boolean(under?.closest('[data-lens]'))
    this.size.goal = !under || under.closest(QUIET) ? 0 : wide ? 176 : 58
    if (under) this.tone = under.closest('[data-tone]')?.dataset.tone === 'day' ? 1 : 0
    // It appears where the pointer is, and does not fly in from its last place.
    if (calm || this.size.value < 1) {
      this.x.jump(pointer.x)
      this.y.jump(pointer.y)
    }
    this.x.goal = pointer.x
    this.y.goal = pointer.y
    this.x.step(dt)
    this.y.step(dt)
    if (calm) this.size.jump(this.size.goal)
    else this.size.step(dt)
    const size = Math.max(0, this.size.value)
    this.seen = size > 1
    if (!this.seen) return
    const reach = size * 0.3
    const sx = Math.min(reach, Math.abs(this.x.speed) * 0.012)
    const sy = Math.min(reach, Math.abs(this.y.speed) * 0.012)
    const w = size + sx - sy * 0.45
    const h = size + sy - sx * 0.45
    this.box = { x: this.x.value - w / 2, y: this.y.value - h / 2, w, h, round: Math.min(w, h) / 2 }
    const big = clamp((size - 58) / 118, 0, 1)
    this.look = { bevel: 24 + big * 10, depth: 16 + big * 18, blur: 0, tint: 0, rim: 1.05, zoom: 1.25 + big * 1.15 }
  }
}

/** One marked element, and how it moves. */
class Part {
  constructor(el) {
    this.el = el
    const { glass, drop, slide, liquid } = el.dataset
    this.kind = glass ? KINDS[glass] : null
    this.drop = drop !== undefined
    this.slide = slide !== undefined
    this.liquid = liquid !== undefined
    this.look = { ...(this.kind ?? KINDS.drop) }
    this.lift = new Spring(0, 260, 30)
    this.springs = null
    this.box = { x: 0, y: 0, w: 0, h: 0, round: 0 }
    /** A liquid that fills a control lies on top of the panels. */
    this.inside = this.liquid && Boolean(el.closest('[data-glass]'))
    this.style = getComputedStyle(el)
    /** Everything it lies in. If one of those fades, the glass fades with it. */
    this.around = []
    for (let up = el; up && up !== document.body; up = up.parentElement) this.around.push(getComputedStyle(up))
    this.show = 1
  }

  get busy() {
    return this.seen && (this.changing || this.lift.moving || Object.values(this.springs ?? {}).some((s) => s.moving))
  }

  update(dt, glass) {
    const { el, box } = this
    const { pointer } = glass
    const r = el.getBoundingClientRect()
    this.seen =
      r.width > 0 && glass.sees(r, 60) && r.right > -60 && r.left < innerWidth + 60 &&
      this.style.visibility !== 'hidden'
    /** In the window itself, and not only on the canvas. */
    this.shown = this.seen && r.bottom > 0 && r.top < innerHeight
    if (!this.seen) return
    const show = this.around.reduce((all, s) => all * s.opacity, 1)
    const room = el.closest('[data-tone]')?.dataset.tone === 'day' ? 1 : 0
    // The first time there is nothing to change from.
    this.tone = this.tone === undefined ? room : mix(this.tone, room, pull(7, dt))
    if (Math.abs(this.tone - room) < 0.004) this.tone = room
    this.changing = show !== this.show || this.tone !== room
    this.show = show
    if (show < 0.004) this.seen = false
    if (this.slide) return this.#slide(r, dt)
    if (this.drop) return this.#drop(dt)
    const over =
      pointer.x > r.left && pointer.x < r.right && pointer.y > r.top && pointer.y < r.bottom
    this.lift.goal = this.kind?.layer === 2 && over && !el.disabled ? 1 : 0
    this.lift.step(dt)
    const grow = this.kind?.layer === 2 ? this.lift.value * 1.5 : 0
    Object.assign(box, { x: r.left - grow, y: r.top - grow, w: r.width + grow * 2, h: r.height + grow * 2 })
    const { borderTopLeftRadius: round } = this.style
    box.round = round.endsWith('%') ? (box.w * parseFloat(round)) / 100 : parseFloat(round) || 0
  }

  /** The droplet stretches in the direction it travels, and keeps its volume. */
  #drop(dt) {
    const chosen = this.el.querySelector('[aria-selected="true"], [aria-checked="true"], [aria-current="true"]')
    const r = chosen?.getBoundingClientRect()
    if (!r?.width) {
      this.seen = false
      return
    }
    const home = this.el.getBoundingClientRect()
    // Measured from the group, so that scrolling does not count as movement.
    const goal = { x: r.left - home.left, y: r.top - home.top, w: r.width, h: r.height }
    if (!this.springs) {
      this.springs = Object.fromEntries(Object.entries(goal).map(([k, v]) => [k, new Spring(v, 380, 30)]))
    }
    for (const k in goal) {
      this.springs[k].goal = goal[k]
      this.springs[k].step(dt)
    }
    const { x, y, w, h } = this.springs
    const sx = Math.min(26, Math.abs(x.speed) * 0.02)
    const sy = Math.min(26, Math.abs(y.speed) * 0.02)
    this.box = {
      x: home.left + x.value - sx / 2 + sy * 0.05,
      y: home.top + y.value - sy / 2 + sx * 0.05,
      w: w.value + sx - sy * 0.1,
      h: h.value + sy - sx * 0.1,
      round: parseFloat(getComputedStyle(chosen).borderTopLeftRadius) || 0,
    }
  }

  #slide(r, dt) {
    const { el } = this
    const held = el.matches(':active')
    const share = (el.value - el.min) / (el.max - el.min || 1)
    this.springs ??= { at: new Spring(share, 900, 52), size: new Spring(0, 420, 22) }
    const { at, size } = this.springs
    at.goal = share
    // While held, the thumb follows the finger closely, but does not jump to a click.
    if (held) {
      const step = (share - at.value) * pull(30, dt)
      at.speed = step / Math.max(dt, 0.008)
      at.value += step
    }
    size.goal = held ? 1 : el.matches(':hover, :focus-visible') ? 0.35 : 0
    at.step(held ? 0 : dt)
    size.step(dt)
    const [tw, th] = [44 + size.value * 14, 28 + size.value * 8]
    const reach = r.width - 44
    const x = r.left + 22 + clamp(at.value, 0, 1) * reach
    const y = r.top + r.height / 2
    const stretch = Math.min(12, Math.abs(at.speed) * 2.2)
    this.groove = { x: r.left, y: y - 4, w: r.width, h: 8, fill: x - r.left }
    this.box = { x: x - (tw + stretch) / 2, y: y - (th - stretch * 0.35) / 2, w: tw + stretch, h: th - stretch * 0.35, round: th / 2 }
    this.lift.goal = size.goal
    this.lift.step(dt)
    // Milky at rest, clear when held.
    const rest = 1 - clamp(size.value, 0, 1)
    this.look = { bevel: th / 2, depth: 9 + size.value * 7, blur: 0, tint: rest * mix(0.06, 0.4, this.tone), milk: true, rim: 1.5, zoom: 2.1 - size.value * 0.5 }
  }
}

function layer(gl, w, h) {
  const frame = gl.createFramebuffer()
  const color = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, color)
  gl.texStorage2D(gl.TEXTURE_2D, Math.min(7, Math.floor(Math.log2(Math.max(w, h))) + 1), gl.RGBA8, w, h)
  smooth(gl, gl.LINEAR_MIPMAP_LINEAR)
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0)
  return { frame, color }
}

/** A target with smooth edges and depth. */
function soft(gl, w, h, most) {
  const frame = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  const samples = Math.min(most, gl.getParameter(gl.MAX_SAMPLES))
  const parts = [
    [gl.RGBA8, gl.COLOR_ATTACHMENT0],
    [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
  ].map(([format, place]) => {
    const r = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, r)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, r)
    return r
  })
  return { frame, parts }
}
