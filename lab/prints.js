// Measurements, drawn as ink on pale paper.

import { clamp } from './math.js'

const INK = '#1b1d1f'
const SOFT = '#565a5f'
const FAINT = 'rgb(20 21 23 / 0.12)'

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
  constructor(canvas) {
    this.canvas = canvas
    this.g = canvas.getContext('2d', { willReadFrequently: true })
    this.gel = ['#2a1fc4', '#e2408c', '#ffbd4d']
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
    g.font = '12px Archivo, sans-serif'
    this.ratio = ratio
    return { w, h }
  }

  /** Scales and labels. Returns functions that turn values into positions. */
  axes({ left, top, right, bottom }, [x0, x1], [y0, y1], { x: xName, y: yName, yText = short } = {}) {
    const g = this.g
    const x = (v) => left + ((v - x0) / (x1 - x0)) * (right - left)
    const y = (v) => bottom - ((v - y0) / (y1 - y0)) * (bottom - top)
    g.lineWidth = 1
    g.fillStyle = SOFT
    g.strokeStyle = FAINT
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
        if (x(v) > right - 26 && xName) continue
        g.fillText(short(v), x(v), bottom + 6)
      }
      g.fillStyle = INK
      g.textAlign = 'right'
      g.fillText(xName, right, bottom + 6)
    }
    if (yName) {
      g.fillStyle = INK
      g.textAlign = 'left'
      g.fillText(yName, left + 6, top + 1)
    }
    return { x, y }
  }

  say(text) {
    const { w, h } = this.begin()
    this.g.fillStyle = SOFT
    this.g.textAlign = 'center'
    this.g.textBaseline = 'middle'
    this.g.font = '14px Archivo, sans-serif'
    this.g.fillText(text, w / 2, h / 2)
  }

  /** Adds up overlapping dots, so that places visited often come out darker. */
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
          data[k] *= 0.7
          data[k + 1] *= 0.7
          data[k + 2] *= 0.7
        }
      }
    }
    g.putImageData(image, 0, 0)
  }
}
