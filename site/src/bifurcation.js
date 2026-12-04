/** Rose for chaos: pale where it is weak, deep where it is strong. */
const RAMP = [[255, 214, 222], [255, 150, 170], [255, 100, 134], [250, 80, 116]]

/** @param {number} strength From 0 to 1. */
function tone(strength) {
  const t = Math.min(0.999, Math.max(0, strength)) * (RAMP.length - 1)
  const i = Math.min(RAMP.length - 2, Math.floor(t))
  return RAMP[i].map((v, k) => v + (RAMP[i + 1][k] - v) * (t - i))
}

/** The few values a column repeats, or null if it is chaotic. */
function repeats(column, fine) {
  const rows = new Map()
  for (const v of column.values) {
    rows.set(Math.round(v / fine), v)
    if (rows.size > 48) return null
  }
  return [...rows.values()]
}

/**
 * Paints a sweep on a new canvas.
 * @param {{ values: Float32Array, growth: number }[]} columns From left to right.
 * @param {Range} range What the columns were computed for.
 * @param {number} ratio Canvas pixels for each pixel of the page.
 * @typedef {{ x0: number, x1: number, y0: number, y1: number }} Range
 */
export function paint(columns, { y0, y1 }, width, height, ratio) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')
  const image = g.createImageData(width, height)
  const { data } = image
  const count = new Float32Array(width * height)
  const wide = width / columns.length
  const reach = Math.ceil(wide)
  // Where many points land on one pixel, it turns from rose to white.
  const ink = Math.min(0.65, (0.3 * ratio) / Math.sqrt(Math.min(1, y1 - y0)))
  const high = (v) => (1 - (v - y0) / (y1 - y0)) * height
  const kept = columns.map((c) => repeats(c, (y1 - y0) / height / 2))
  // A single quiet column inside chaos is too narrow to show as a line.
  const isLine = (i) => kept[i] && (kept[i - 1] || kept[i + 1])

  // Closer views hold weaker chaos, so measure each picture against its own strongest part.
  const growths = columns.map((c) => c.growth).filter((v) => v > 0).sort((a, b) => a - b)
  const strong = growths[Math.floor(growths.length * 0.85)] || 1

  columns.forEach(({ values, growth }, i) => {
    if (isLine(i)) return
    const color = tone(growth / strong)
    for (const v of values) {
      const y = Math.floor(high(v))
      const x = Math.floor(i * wide + Math.random() * reach)
      if (y < 0 || y >= height || x >= width) continue
      const at = y * width + x
      const seen = (count[at] += ink)
      const light = Math.min(1, Math.max(0, seen - 1) * 0.3)
      for (let c = 0; c < 3; c++) data[at * 4 + c] = color[c] + (255 - color[c]) * light
      data[at * 4 + 3] = Math.min(255, seen * 255)
    }
  })
  g.putImageData(image, 0, 0)

  // Repeating values form lines, so join each value to the nearest one in the column before.
  g.strokeStyle = '#fff'
  g.lineWidth = 2.2 * ratio
  g.lineCap = 'round'
  g.beginPath()
  kept.forEach((rows, i) => {
    if (!isLine(i)) return
    const before = kept[i - 1]
    for (const v of rows) {
      const from = before ? before.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) : v
      g.moveTo((before ? i - 1 : i) * wide, high(from))
      g.lineTo((before ? i : i + 1) * wide, high(v))
    }
  })
  g.stroke()
  return canvas
}
