/** White where the map repeats, rose where it is chaotic. */
const RAMP = [[255, 214, 222], [255, 150, 170], [255, 100, 134], [250, 80, 116]]

function tone(growth) {
  const t = Math.min(0.999, Math.max(0, growth) / 0.55) * (RAMP.length - 1)
  const i = Math.min(RAMP.length - 2, Math.floor(t))
  return RAMP[i].map((v, k) => v + (RAMP[i + 1][k] - v) * (t - i))
}

/** The few values a column repeats, or null if it is chaotic. */
function repeats(column, fine) {
  if (!column || column.growth > 0.004) return null
  const rows = new Map()
  for (const v of column.values) {
    rows.set(Math.round(v / fine), v)
    if (rows.size > 48) return null
  }
  return [...rows.values()]
}

/**
 * Paints a sweep.
 * @param {HTMLCanvasElement} canvas
 * @param {({ i: number, values: Float32Array, growth: number } | null)[]} columns
 * @param {Range} view What the canvas shows.
 * @param {Range} taken What the columns were computed for. During a zoom the two differ.
 * @param {boolean} quick Uses fewer points, to keep up with an animation.
 * @typedef {{ x0: number, x1: number, y0: number, y1: number }} Range
 */
export function paint(canvas, columns, view, taken, quick = false) {
  const { width, height } = canvas
  if (!width || !height) return
  const ratio = width / canvas.clientWidth
  const g = canvas.getContext('2d')
  const image = g.createImageData(width, height)
  const { data } = image
  const count = new Float32Array(width * height)
  const wide = width / columns.length
  const stretch = (taken.x1 - taken.x0) / (view.x1 - view.x0)
  const reach = Math.max(1, Math.ceil(wide * stretch))
  // Where many points land on one pixel, it turns from rose to white.
  const ink = (0.3 * ratio) / Math.sqrt(Math.min(1, taken.y1 - taken.y0))
  const orderly = []
  const high = (v) => (1 - (v - view.y0) / (view.y1 - view.y0)) * height
  const fine = (view.y1 - view.y0) / height / 2
  const kept = columns.map((c) => repeats(c, fine))

  for (const column of columns) {
    if (!column) continue
    const r = taken.x0 + ((taken.x1 - taken.x0) * column.i) / (columns.length - 1)
    const left = ((r - view.x0) / (view.x1 - view.x0)) * width
    if (left < -reach || left > width) continue
    // A single quiet column inside chaos is too narrow to show as a line.
    const { i } = column
    if (kept[i] && (kept[i - 1] || kept[i + 1])) {
      orderly.push([left, i, kept[i]])
      continue
    }
    const color = tone(column.growth)
    const { values } = column
    const skip = quick ? Math.max(1, Math.floor(values.length / 400)) : 1
    for (let n = 0; n < values.length; n += skip) {
      const y = Math.floor(high(values[n]))
      const x = Math.floor(left + Math.random() * reach)
      if (y < 0 || y >= height || x < 0 || x >= width) continue
      const at = y * width + x
      const seen = (count[at] += ink)
      const light = Math.min(1, Math.max(0, seen - 1) * 0.3)
      for (let c = 0; c < 3; c++) data[at * 4 + c] = color[c] + (255 - color[c]) * light
      data[at * 4 + 3] = Math.min(255, seen * 255)
    }
  }
  g.putImageData(image, 0, 0)

  // Repeating values form lines, so join each value to the nearest one in the next column.
  g.strokeStyle = '#fff'
  g.lineWidth = 2.2 * ratio
  g.lineCap = 'round'
  g.beginPath()
  let last = null
  for (const [left, i, rows] of orderly) {
    const before = last?.[1] === i - 1 ? last : null
    for (const v of rows) {
      const from = before ? before[2].reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) : v
      g.moveTo(before ? before[0] : left, high(from))
      g.lineTo(before ? left : left + reach, high(v))
    }
    last = [left, i, rows]
  }
  g.stroke()
}
