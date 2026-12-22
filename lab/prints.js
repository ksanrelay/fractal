// Measurements, drawn with thin lines on whatever lies behind them.

import { calm } from './ease.js'
import { clamp } from './math.js'

const NIGHT = { ink: '#ffffff', soft: 'rgb(255 255 255 / 0.62)', faint: 'rgb(255 255 255 / 0.10)', dot: 255, accent: '#ff5a7a', quiet: 'rgb(255 255 255 / 0.34)' }
const DAY = { ink: '#000000', soft: 'rgb(0 0 0 / 0.62)', faint: 'rgb(0 0 0 / 0.10)', dot: 0, accent: '#cf1f4b', quiet: 'rgb(0 0 0 / 0.30)' }

/** Round numbers that divide a range into about `count` parts. */
function ticks(from, to, count) {
  const rough = (to - from) / count
  if (!(rough > 0)) return []
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = power * [1, 2, 5, 10].find((m) => m * power >= rough * 0.999)
  const out = []
  for (let i = Math.ceil(from / step); i * step <= to + step * 1e-6; i++) {
    out.push(Number((i * step).toPrecision(12)))
  }
  return out
}

const short = (v) => (Math.abs(v) >= 1e4 || (v !== 0 && Math.abs(v) < 1e-4) ? v.toExponential(0) : String(v))

export class Print {
  /** @param {HTMLCanvasElement} past Lies over `canvas`, and holds the last print while it fades. */
  constructor(canvas, past) {
    this.canvas = canvas
    this.past = past
    this.g = canvas.getContext('2d', { willReadFrequently: true })
    this.look = NIGHT
  }

  set day(on) {
    this.look = on ? DAY : NIGHT
  }

  /** Call before drawing something new. What is on the paper now then fades into it. */
  soften() {
    const { canvas, past } = this
    if (calm || !canvas.width) return
    const old = Number(getComputedStyle(past).opacity)
    const shown = Number(getComputedStyle(canvas).opacity)
    const g = past.getContext('2d')
    if (past.width !== canvas.width || past.height !== canvas.height) {
      past.width = canvas.width
      past.height = canvas.height
    } else {
      // Keep what is left of an earlier fade.
      g.globalCompositeOperation = 'destination-in'
      g.fillStyle = `rgb(0 0 0 / ${old})`
      g.fillRect(0, 0, past.width, past.height)
      g.globalCompositeOperation = 'source-over'
    }
    g.globalAlpha = shown
    g.drawImage(canvas, 0, 0)
    g.globalAlpha = 1
    for (const a of this.fades ?? []) a.cancel()
    this.fades = [
      past.animate({ opacity: [1, 0] }, { duration: 420, easing: 'ease' }),
      canvas.animate({ opacity: [0, 1] }, { duration: 420, easing: 'ease-out' }),
    ]
  }

  /** Clears the paper and returns its size in CSS pixels. */
  begin() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (this.canvas.width !== Math.round(w * ratio) || this.canvas.height !== Math.round(h * ratio)) {
      this.canvas.width = Math.round(w * ratio)
      this.canvas.height = Math.round(h * ratio)
    }
    const g = this.g
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    g.clearRect(0, 0, w, h)
    g.font = '12px Geist, sans-serif'
    this.ratio = ratio
    return { w, h }
  }

  /** Scales and labels. Returns functions that turn values into positions. */
  axes({ left, top, right, bottom }, [x0, x1], [y0, y1], { x: xName, y: yName, yText = short } = {}) {
    const g = this.g
    const x = (v) => left + ((v - x0) / (x1 - x0)) * (right - left)
    const y = (v) => bottom - ((v - y0) / (y1 - y0)) * (bottom - top)
    g.lineWidth = 1
    g.fillStyle = this.look.soft
    g.strokeStyle = this.look.faint
    g.textBaseline = 'middle'
    g.textAlign = 'right'
    for (const v of ticks(y0, y1, Math.max(2, (bottom - top) / 38))) {
      g.beginPath()
      g.moveTo(left, y(v))
      g.lineTo(right, y(v))
      g.stroke()
      g.fillText(yText(v), left - 7, y(v))
    }
    g.textAlign = 'center'
    g.textBaseline = 'top'
    if (xName !== undefined) {
      for (const v of ticks(x0, x1, (right - left) / 90)) {
        // Leave room for the name at the end of the axis.
        if (xName && x(v) + g.measureText(short(v)).width / 2 > right - g.measureText(xName).width - 10) continue
        g.fillText(short(v), x(v), bottom + 6)
      }
      g.fillStyle = this.look.ink
      g.textAlign = 'right'
      g.fillText(xName, right, bottom + 6)
    }
    if (yName) {
      g.fillStyle = this.look.ink
      g.textAlign = 'left'
      g.fillText(yName, left + 6, top + 1)
    }
    return { x, y }
  }

  say(text) {
    const { w, h } = this.begin()
    this.area = null
    this.g.fillStyle = this.look.soft
    this.g.textAlign = 'center'
    this.g.textBaseline = 'middle'
    this.g.font = '14px Geist, sans-serif'
    this.g.fillText(text, w / 2, h / 2)
  }

  /** Adds up overlapping dots, so that places visited often stand out. */
  dots(points, size, strength) {
    const { canvas, g, ratio } = this
    const image = g.getImageData(0, 0, canvas.width, canvas.height)
    const { data, width, height } = image
    const s = Math.max(1, Math.round(size * ratio))
    for (let i = 0; i < points.length; i += 2) {
      const px = Math.round(points[i] * ratio - s / 2)
      const py = Math.round(points[i + 1] * ratio - s / 2)
      for (let a = Math.max(0, px); a < Math.min(width, px + s); a++) {
        for (let b = Math.max(0, py); b < Math.min(height, py + s); b++) {
          const k = (b * width + a) * 4
          data[k + 3] = Math.min(255, data[k + 3] + strength * 255)
          data[k] = data[k + 1] = data[k + 2] = this.look.dot
        }
      }
    }
    g.putImageData(image, 0, 0)
  }

  /** Bifurcation diagram above, largest exponent below. */
  sweep({ columns, from, to, name, watch, growth, select }) {
    const { w, h } = this.begin()
    const found = columns.filter(Boolean)
    const strip = growth && h > 150 ? 42 : 0
    const plot = { left: 46, right: w - 14, top: 9, bottom: h - 25 - strip }
    this.area = { ...plot, from, to }
    // Leave out the most extreme values, so that a few strays cannot flatten the picture.
    const all = Float64Array.from(found.flatMap((c) => [...c.values])).sort()
    const low = all[Math.floor(all.length * 0.002)]
    const high = all[Math.ceil(all.length * 0.998) - 1]
    if (!all.length) return this.say('Nothing stays in range here')
    const pad = (high - low || 1) * 0.05
    const { x, y } = this.axes(plot, [from, to], [low - pad, high + pad], { y: watch })
    const wide = (plot.right - plot.left) / columns.length
    const points = []
    for (const c of found) {
      const at = x(from + ((to - from) * c.i) / (columns.length - 1))
      c.values.forEach((v, n) => {
        // Scattered sideways, but always in the same way, so that a new drawing does not flicker.
        const aside = (((c.i * 73856093) ^ (n * 19349663)) & 1023) / 1024 - 0.5
        if (v >= low - pad && v <= high + pad) points.push(at + aside * wide, y(v))
      })
    }
    this.dots(points, 1, 0.34)

    const g = this.g
    if (strip) {
      const mid = plot.bottom + strip * 0.62
      const top = Math.max(0.05, ...found.map((c) => c.growth || 0))
      const reach = Math.max(1, (plot.right - plot.left) / columns.length)
      for (const c of found) {
        if (!Number.isFinite(c.growth)) continue
        const at = x(from + ((to - from) * c.i) / (columns.length - 1))
        const tall = clamp(c.growth / top, -0.55, 1) * strip * 0.55
        g.fillStyle = c.growth > 0 ? this.look.accent : this.look.quiet
        g.fillRect(at - reach / 2, mid - Math.max(0, tall), reach + 0.5, Math.max(1, Math.abs(tall)))
      }
      g.fillStyle = this.look.soft
      g.textAlign = 'right'
      g.textBaseline = 'middle'
      g.fillText('λ', plot.left - 7, mid)
    }
    g.fillStyle = this.look.soft
    g.textBaseline = 'top'
    g.textAlign = 'center'
    for (const v of ticks(from, to, (plot.right - plot.left) / 90)) {
      if (x(v) < plot.right - 30) g.fillText(short(v), x(v), h - 19)
    }
    g.fillStyle = this.look.ink
    g.textAlign = 'right'
    g.fillText(name, plot.right, h - 19)

    if (select) {
      g.fillStyle = this.look.faint
      g.fillRect(x(select[0]), plot.top, x(select[1]) - x(select[0]), h - 25 - plot.top)
    }
  }

  section({ points, across, up }) {
    const { w, h } = this.begin()
    const n = points.length / 2
    if (n < 1) return this.say('The orbit never crosses here. Try another value.')
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (let i = 0; i < points.length; i += 2) {
      x0 = Math.min(x0, points[i])
      x1 = Math.max(x1, points[i])
      y0 = Math.min(y0, points[i + 1])
      y1 = Math.max(y1, points[i + 1])
    }
    const px = (x1 - x0) * 0.05 || 0.5
    const py = (y1 - y0) * 0.07 || 0.5
    const plot = { left: 52, right: w - 14, top: 9, bottom: h - 25 }
    const { x, y } = this.axes(plot, [x0 - px, x1 + px], [y0 - py, y1 + py], { x: across, y: up })
    const flat = new Float32Array(points.length)
    for (let i = 0; i < points.length; i += 2) {
      flat[i] = x(points[i])
      flat[i + 1] = y(points[i + 1])
    }
    this.dots(flat, n > 1500 ? 1.4 : 2.4, 0.8)
  }

  /** Distance between two orbits on a logarithmic scale. */
  twins({ gaps, step, rate, name }) {
    const { w, h } = this.begin()
    if (gaps.length < 2) return this.say('The orbit leaves too soon to compare')
    const logs = Array.from(gaps, (v) => Math.log10(Math.max(v, 1e-12)))
    const low = Math.floor(Math.min(...logs.slice(0, 50), -6))
    const high = Math.ceil(logs.reduce((a, b) => Math.max(a, b), -Infinity))
    const plot = { left: 52, right: w - 14, top: 9, bottom: h - 25 }
    const time = (gaps.length - 1) * step
    const { x, y } = this.axes(plot, [0, time], [low, high + 0.2], {
      x: name,
      y: 'distance',
      yText: (v) => (Number.isInteger(v) ? short(10 ** v) : ''),
    })
    const g = this.g
    if (rate > 0) {
      g.strokeStyle = this.look.accent
      g.lineWidth = 2
      const end = Math.min(time, ((high - logs[0]) * Math.LN10) / rate)
      g.beginPath()
      g.moveTo(x(0), y(logs[0]))
      g.lineTo(x(end), y(logs[0] + (rate * end) / Math.LN10))
      g.stroke()
    }
    g.strokeStyle = this.look.ink
    g.lineWidth = 1.2
    g.beginPath()
    const skip = Math.max(1, Math.floor(gaps.length / ((plot.right - plot.left) * 2)))
    for (let i = 0; i < gaps.length; i += skip) g.lineTo(x(i * step), y(Math.max(low, logs[i])))
    g.stroke()
  }

  dimension({ boxes, pairs }) {
    const { w, h } = this.begin()
    const plot = { left: 52, right: w - 14, top: 9, bottom: h - 25 }
    const read = (fit) => {
      const out = []
      for (let i = 0; i < fit.points.length; i += 2) out.push([fit.points[i] / Math.LN10, fit.points[i + 1] / Math.LN10])
      return out
    }
    const a = read(boxes)
    const b = read(pairs)
    if (a.length < 2 || b.length < 2) return this.say('There is nothing to measure here')
    // Both plots share one frame, each stretched to fill it.
    const all = [...a, ...b].map((p) => p[0])
    const x0 = Math.max(-4, Math.min(...all))
    const frame = this.axes(plot, [x0, 0], [0, 1], {
      x: 'size',
      yText: () => '',
    })
    const g = this.g
    for (const [points, fit, tone] of [[a, boxes, this.look.ink], [b, pairs, this.look.accent]]) {
      const ys = points.filter((p) => p[0] >= x0).map((p) => p[1])
      const [low, high] = [Math.min(...ys), Math.max(...ys)]
      const y = (v) => frame.y(0.05 + (0.88 * (v - low)) / (high - low || 1))
      const used = points.slice(...fit.used)
      if (used.length > 1) {
        const mx = used.reduce((s, p) => s + p[0], 0) / used.length
        const my = used.reduce((s, p) => s + p[1], 0) / used.length
        const slope = points === a ? -fit.dimension : fit.dimension
        g.strokeStyle = tone
        g.lineWidth = 2
        g.beginPath()
        for (const px of [used[0][0], used.at(-1)[0]]) g.lineTo(frame.x(px), y(my + slope * (px - mx)))
        g.stroke()
      }
      g.fillStyle = tone
      for (const [px, py] of points) {
        if (px < x0) continue
        g.beginPath()
        g.arc(frame.x(px), y(py), 3, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
}
