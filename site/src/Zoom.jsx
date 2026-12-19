import { animate } from 'motion'
import { useEffect, useRef, useState } from 'react'
import { Client } from '@lab/client.js'
import source from '../../systems/logistic.fractal?raw'
import { calm, useGlass } from './glass.jsx'

const HOME = { x0: 2.8, x1: 4, y0: 0, y1: 1 }
const RATE = 5
/** Places worth visiting: each holds a small copy of the whole picture. */
const TOUR = [
  { x0: 3.825, x1: 3.865, y0: 0.44, y1: 0.56 },
  { x0: 3.8475, x1: 3.8505, y0: 0.487, y1: 0.513 },
]

/** White where the map repeats, indigo where it is chaotic. */
const RAMP = [[255, 255, 255], [190, 192, 255], [126, 127, 255], [84, 82, 255], [84, 82, 255]]
function tone(growth) {
  if (!(growth > 0)) return RAMP[0]
  const t = Math.min(0.999, growth / 0.62) * (RAMP.length - 2) + 1
  const i = Math.min(RAMP.length - 2, Math.floor(t))
  return RAMP[i].map((v, k) => v + (RAMP[i + 1][k] - v) * (t - i))
}

function paint(canvas, columns, view, taken) {
  const { width, height } = canvas
  const g = canvas.getContext('2d')
  const image = g.createImageData(width, height)
  const { data } = image
  const wide = width / columns.length
  for (const column of columns) {
    if (!column) continue
    const color = tone(column.growth)
    // Fewer points land in a close-up, so each one has to count for more.
    const ink = Math.min(1, 0.16 / Math.sqrt(taken.y1 - taken.y0) + 0.08)
    const r = taken.x0 + ((taken.x1 - taken.x0) * column.i) / (columns.length - 1)
    const left = Math.floor(((r - view.x0) / (view.x1 - view.x0)) * width)
    const reach = Math.max(1, Math.ceil(wide * ((taken.x1 - taken.x0) / (view.x1 - view.x0))))
    for (const v of column.values) {
      const y = Math.floor((1 - (v - view.y0) / (view.y1 - view.y0)) * height)
      if (y < 0 || y >= height) continue
      const x = left + Math.floor(Math.random() * reach)
      if (x < 0 || x >= width) continue
      const k = (y * width + x) * 4
      for (let c = 0; c < 3; c++) data[k + c] = color[c]
      data[k + 3] = Math.min(255, data[k + 3] + ink * 255)
    }
  }
  g.putImageData(image, 0, 0)
}

export default function Zoom() {
  const canvas = useRef(null)
  const glass = useGlass()
  const shown = useRef(null)
  shown.current = glass
  const tools = useRef({ columns: [], taken: HOME, view: HOME })
  const [view, setView] = useState(HOME)
  const [step, setStep] = useState(0)

  useEffect(() => {
    const t = tools.current
    t.client = new Client()
    const draw = (columns) => {
      paint(canvas.current, columns, t.view, t.taken)
      shown.current?.ink.refresh(canvas.current)
    }
    const fit = () => {
      const c = canvas.current
      const ratio = Math.min(devicePixelRatio || 1, 2)
      c.width = Math.round(c.clientWidth * ratio)
      c.height = Math.round(c.clientHeight * ratio)
    }
    const develop = () => {
      const { x0, x1, y0, y1 } = t.view
      const columns = new Array(Math.min(1400, Math.round(canvas.current.width / 1.5))).fill(null)
      const deep = Math.min(9000, Math.round(500 / Math.sqrt(y1 - y0)))
      let count = 0
      t.client.sweep(
        { state: { source }, param: 0, watch: 0, from: x0, to: x1, columns: columns.length, count: deep, steps: 1500 },
        (part, done) => {
          for (const c of part) columns[c.i] = c
          count += part.length
          // Hold on to the enlarged old picture until the new one is worth looking at.
          if (!done && count < columns.length / 4 && t.columns.length) return
          t.columns = columns
          t.taken = { x0, x1, y0, y1 }
          draw(columns)
        },
      )
    }
    t.go = (next) => {
      const from = t.view
      setView(next)
      t.glide?.stop()
      const finish = () => {
        t.view = next
        develop()
      }
      if (calm() || !t.columns.length) return finish()
      t.glide = animate(0, 1, {
        duration: 0.9,
        ease: [0.6, 0, 0.2, 1],
        onUpdate: (p) => {
          // Shrink the window by the same factor each moment, so the zoom feels even.
          const at = (a, b) => {
            const s0 = from[b] - from[a]
            const s1 = next[b] - next[a]
            const size = s0 * (s1 / s0) ** p
            const w = s0 === s1 ? p : (s0 - size) / (s0 - s1)
            const low = from[a] + (next[a] - from[a]) * w
            return [low, low + size]
          }
          const [x0, x1] = at('x0', 'x1')
          const [y0, y1] = at('y0', 'y1')
          t.view = { x0, x1, y0, y1 }
          draw(t.columns)
        },
        onComplete: finish,
      })
    }
    // Wait until the section is close before computing anything.
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || t.started) return
      t.started = true
      fit()
      develop()
    }, { rootMargin: '400px' })
    watch.observe(canvas.current)
    const size = new ResizeObserver(() => {
      if (!t.started) return
      fit()
      draw(t.columns)
    })
    size.observe(canvas.current)
    return () => {
      watch.disconnect()
      size.disconnect()
      t.glide?.stop()
      t.client.stop()
      t.started = false
    }
  }, [])

  const into = (e) => {
    const { x0, x1, y0, y1 } = view
    const box = canvas.current.getBoundingClientRect()
    const fx = (e.clientX - box.left) / box.width
    const fy = 1 - (e.clientY - box.top) / box.height
    const [w, h] = [(x1 - x0) / RATE, (y1 - y0) / RATE]
    // Beyond this, ordinary numbers run out of digits.
    if (w < 1e-10) return
    const x = Math.min(x1 - w, Math.max(x0, x0 + fx * (x1 - x0) - w / 2))
    const y = Math.min(y1 - h, Math.max(y0, y0 + fy * (y1 - y0) - h / 2))
    setStep(0)
    tools.current.go({ x0: x, x1: x + w, y0: y, y1: y + h })
  }

  const depth = (HOME.x1 - HOME.x0) / (view.x1 - view.x0)
  const digits = Math.max(2, Math.ceil(-Math.log10(view.x1 - view.x0)) + 2)
  const home = view === HOME

  return (
    <section className="zoom" data-tone="night">
      <header>
        <h2 data-ink>Bifurcations at any depth</h2>
        <p data-ink>
          The logistic map settles on one value, then two, then four, and then on none. White marks periodic behaviour
          and indigo marks chaos. Each view is computed again when you go closer, so detail never runs out.
        </p>
      </header>
      <canvas
        ref={canvas}
        data-ink
        data-lens
        onClick={into}
        role="img"
        aria-label={`Bifurcation diagram of the logistic map for r from ${view.x0.toFixed(digits)} to ${view.x1.toFixed(digits)}`}
      />
      <div className="zoom-scale under-nav">
        <span>r = {view.x0.toFixed(digits)}</span>
        <div className="actions">
          <button
            className="button"
            data-glass="button"
            disabled={step >= TOUR.length}
            onClick={() => {
              tools.current.go(TOUR[step])
              setStep(step + 1)
            }}
          >
            {step === 0 ? 'Go to the period-3 window' : step === 1 ? 'Go closer' : 'Click the diagram to continue'}
          </button>
          <button
            className="button"
            data-glass="button"
            disabled={home}
            onClick={() => {
              tools.current.go(HOME)
              setStep(0)
            }}
          >
            {home ? 'Full view' : `Reset from ${Math.round(depth).toLocaleString('en')}×`}
          </button>
        </div>
        <span>r = {view.x1.toFixed(digits)}</span>
      </div>
    </section>
  )
}
