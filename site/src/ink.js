import { smooth } from '@lab/studio.js'

/**
 * Draws the words and pictures marked `data-ink` on the glass canvas, exactly where the
 * browser put them. The elements themselves stay in place, invisible, so text can still be
 * selected, searched and read aloud. Glass that passes over them can then bend them.
 */
export class Ink {
  #marks = new Map()

  constructor(glass) {
    this.glass = glass
    this.watch = new MutationObserver((all) => {
      for (const { target } of all) {
        const el = (target.nodeType === 1 ? target : target.parentElement)?.closest('[data-ink]')
        if (el && this.#marks.has(el)) this.#marks.get(el).key = ''
      }
      this.#scan()
    })
    this.watch.observe(document.body, { childList: true, subtree: true, characterData: true })
    document.fonts.ready.then(() => this.refresh())
    this.#scan()
  }

  #scan() {
    const now = new Set(document.querySelectorAll('[data-ink]'))
    for (const el of now) if (!this.#marks.has(el)) this.#marks.set(el, { key: '', texture: null })
    for (const [el, mark] of this.#marks) {
      if (now.has(el)) continue
      this.glass.gl.deleteTexture(mark.texture)
      this.#marks.delete(el)
    }
  }

  /** Redraws one element, or all of them, on the next frame. */
  refresh(el) {
    for (const [k, mark] of this.#marks) if (!el || k === el) mark.key = ''
    this.glass.wake?.()
  }

  stop() {
    this.watch.disconnect()
    for (const { texture } of this.#marks.values()) this.glass.gl.deleteTexture(texture)
    this.#marks.clear()
  }

  draw() {
    const { glass } = this
    const { gl, ratio, lead } = glass
    for (const [el, mark] of this.#marks) {
      const r = el.getBoundingClientRect()
      const near = r.width > 0 && glass.sees(r)
      if (!near) {
        // Give the memory back once the element is far away.
        if (mark.texture && (r.bottom < -innerHeight * 2 || r.top > innerHeight * 3)) {
          gl.deleteTexture(mark.texture)
          Object.assign(mark, { texture: null, key: '' })
        }
        continue
      }
      const style = (mark.style ??= getComputedStyle(el))
      if (style.visibility === 'hidden') continue
      const key = `${r.width.toFixed(1)} ${r.height.toFixed(1)} ${ratio}`
      if (mark.key !== key) {
        if (!this.#upload(el, r, mark)) continue
        mark.key = key
      }
      const w = Math.ceil(r.width * ratio) / ratio
      const h = Math.ceil(r.height * ratio) / ratio
      const p = glass.use('ink', { x: Math.round(r.left * ratio) / ratio, y: Math.round((r.top + lead) * ratio) / ratio - lead, w, h }, 0)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, mark.texture)
      gl.uniform1i(p.at('uInk'), 0)
      glass.cover()
    }
  }

  #upload(el, box, mark) {
    const { gl, ratio } = this.glass
    let source = el
    if (!(el instanceof HTMLCanvasElement)) {
      source = document.createElement('canvas')
      source.width = Math.ceil(box.width * ratio)
      source.height = Math.ceil(box.height * ratio)
      const g = source.getContext('2d')
      g.scale(ratio, ratio)
      if (el instanceof HTMLImageElement) {
        if (!el.complete || !el.naturalWidth) return false
        g.beginPath()
        g.roundRect(0, 0, box.width, box.height, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
        g.clip()
        g.imageSmoothingQuality = 'high'
        g.drawImage(el, 0, 0, box.width, box.height)
      } else write(g, el, box)
    }
    if (!source.width || !source.height) return false
    mark.texture ??= gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, mark.texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    smooth(gl, gl.LINEAR)
    return true
  }
}

/** Writes every word where the browser laid it out. */
function write(g, el, box) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  g.textBaseline = 'alphabetic'
  while (walk.nextNode()) {
    const node = walk.currentNode
    const style = getComputedStyle(node.parentElement)
    g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    g.fillStyle = style.color
    if ('letterSpacing' in g) g.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = g.measureText('x')
    for (const { 0: word, index } of node.data.matchAll(/\S+/g)) {
      range.setStart(node, index)
      range.setEnd(node, index + word.length)
      const r = range.getClientRects()[0]
      if (r) g.fillText(word, r.left - box.left, r.top - box.top + (r.height - up - down) / 2 + up)
    }
  }
}
