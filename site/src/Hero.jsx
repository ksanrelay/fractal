import { animate } from 'motion'
import { useEffect, useRef, useState } from 'react'
import { Client } from '@lab/client.js'
import source from '../../systems/logistic.fractal?raw'
import { paint } from './bifurcation.js'
import { calm, useGlass } from './glass.jsx'
import { LAB } from './links.js'

// The range leaves an empty corner for the words: at the lower left on a wide screen, and
// below the whole diagram on a phone.
const WIDE = { x0: 2.5, x1: 4, y0: -0.22, y1: 1.06 }
const TALL = { x0: 2.8, x1: 4, y0: -0.98, y1: 1.16 }
const RATE = 5
/** Places worth visiting: each holds a small copy of the whole picture. */
const TOUR = [
  { x0: 3.825, x1: 3.865, y0: 0.44, y1: 0.56 },
  { x0: 3.8475, x1: 3.8505, y0: 0.487, y1: 0.513 },
]
const LENS = 88

export default function Hero() {
  const canvas = useRef(null)
  const glass = useGlass()
  const shown = useRef(null)
  shown.current = glass
  const tools = useRef({ columns: [], taken: WIDE, view: WIDE, home: WIDE })
  /** Null while the whole diagram is on show. */
  const [view, setView] = useState(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    const t = tools.current
    t.client = new Client()
    const refresh = () => shown.current?.ink.refresh(canvas.current)
    const draw = (quick) => {
      // On the way out, the whole diagram covers more than the last close view does.
      const wide = t.whole && t.view.x1 - t.view.x0 > 2.5 * (t.taken.x1 - t.taken.x0)
      const { columns, taken } = wide ? t.whole : t
      paint(canvas.current, columns, t.view, taken, quick)
      refresh()
    }
    const fit = () => {
      const c = canvas.current
      const ratio = Math.min(devicePixelRatio || 1, 2)
      c.width = Math.round(c.clientWidth * ratio)
      c.height = Math.round(c.clientHeight * ratio)
      const home = c.clientWidth > 760 ? WIDE : TALL
      if (home === t.home) return false
      const atHome = t.view === t.home
      t.home = home
      t.whole = null
      if (atHome) t.view = home
      return atHome
    }

    /** Uncovers the finished diagram from left to right, once. */
    const unveil = () => {
      const c = canvas.current
      t.opened = true
      if (calm()) return draw()
      paint(c, t.columns, t.view, t.taken)
      const whole = document.createElement('canvas')
      whole.width = c.width
      whole.height = c.height
      whole.getContext('2d').drawImage(c, 0, 0)
      const g = c.getContext('2d')
      g.clearRect(0, 0, c.width, c.height)
      t.glide = animate(0, 1, {
        duration: 1.8,
        ease: [0.5, 0, 0.2, 1],
        onUpdate: (p) => {
          const w = Math.round(c.width * p)
          g.clearRect(0, 0, c.width, c.height)
          if (w) g.drawImage(whole, 0, 0, w, c.height, 0, 0, w, c.height)
          refresh()
        },
      })
    }

    const develop = () => {
      if (t.whole && t.view === t.home) {
        Object.assign(t, t.whole)
        return draw()
      }
      const place = t.view
      const { x0, x1, y0, y1 } = place
      const columns = new Array(Math.min(2000, Math.max(300, Math.round(canvas.current.width / 1.5)))).fill(null)
      const count = Math.min(9000, Math.round(1200 / Math.sqrt(Math.min(1, y1 - y0))))
      let ready = 0
      t.client.sweep(
        { state: { source }, param: 0, watch: 0, from: x0, to: x1, columns: columns.length, count, steps: 1500 },
        (part, done) => {
          for (const c of part) columns[c.i] = c
          ready += part.length
          // Hold on to the picture there is until the new one is worth looking at.
          if (!done && (!t.opened || ready < columns.length / 4)) return
          t.columns = columns
          t.taken = place
          if (done && place === t.home) t.whole = { columns, taken: place }
          if (t.opened) draw()
          else unveil()
        },
      )
    }

    t.go = (next) => {
      const from = t.view
      setView(next === t.home ? null : next)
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
          draw(true)
        },
        onComplete: finish,
      })
    }

    fit()
    develop()
    const size = new ResizeObserver(() => {
      const c = canvas.current
      const ratio = Math.min(devicePixelRatio || 1, 2)
      if (c.width === Math.round(c.clientWidth * ratio) && c.height === Math.round(c.clientHeight * ratio)) return
      const changed = fit()
      if (!t.opened) return
      t.glide?.complete()
      if (changed) develop()
      else draw()
    })
    size.observe(canvas.current)
    return () => {
      size.disconnect()
      t.glide?.stop()
      t.client.stop()
      t.opened = false
      t.columns = []
    }
  }, [])

  const place = (e) => {
    const box = canvas.current.getBoundingClientRect()
    return [(e.clientX - box.left) / box.width, 1 - (e.clientY - box.top) / box.height, box]
  }

  const into = (e) => {
    const { x0, x1, y0, y1 } = tools.current.view
    const [fx, fy] = place(e)
    const [w, h] = [(x1 - x0) / RATE, (y1 - y0) / RATE]
    // Beyond this, ordinary numbers run out of digits.
    if (w < 1e-10) return
    const x = Math.min(x1 - w, Math.max(x0, x0 + fx * (x1 - x0) - w / 2))
    const y = Math.min(y1 - h, Math.max(y0, y0 + fy * (y1 - y0) - h / 2))
    setStep(TOUR.length)
    tools.current.go({ x0: x, x1: x + w, y0: y, y1: y + h })
  }

  /** The orb magnifies only where there is something to see. */
  const look = (e) => {
    const { columns, view: v } = tools.current
    if (!columns.length) return
    const [fx, fy, box] = place(e)
    const near = LENS / box.width
    const value = v.y0 + fy * (v.y1 - v.y0)
    const tall = (LENS / box.height) * (v.y1 - v.y0)
    let found = false
    for (let f = fx - near; f <= fx + near && !found; f += near / 5) {
      const values = columns[Math.round(f * (columns.length - 1))]?.values
      if (!values) continue
      for (let n = 0; n < values.length && !found; n += 7) found = Math.abs(values[n] - value) < tall
    }
    if (found !== canvas.current.hasAttribute('data-lens')) canvas.current.toggleAttribute('data-lens', found)
  }

  const depth = view ? (tools.current.home.x1 - tools.current.home.x0) / (view.x1 - view.x0) : 1
  const digits = view ? Math.max(2, Math.ceil(-Math.log10(view.x1 - view.x0)) + 2) : 2

  return (
    <section className="hero" data-tone="night">
      <canvas
        ref={canvas}
        data-ink
        onClick={into}
        onPointerMove={look}
        role="img"
        aria-label="Bifurcation diagram of the logistic map. One line splits into two, then four, and then into chaos."
      />
      <div className={view ? 'pitch away' : 'pitch'} inert={Boolean(view)}>
        <h1 data-ink>Find where order ends</h1>
        <p data-ink>
          Fractal is an open-source laboratory for nonlinear dynamics. Here, one equation settles on a single value,
          splits again and again, and turns into chaos.
        </p>
        <div className="actions under-nav">
          <a className="solid" href={LAB}>
            Open the lab
          </a>
          <a className="button" data-glass="button" href="#install">
            Install
          </a>
        </div>
      </div>
      <div className="zoom-tools under-nav">
        {view && (
          <p data-glass="bar" aria-live="polite">
            r from {view.x0.toFixed(digits)} to {view.x1.toFixed(digits)}
          </p>
        )}
        {step < TOUR.length && (
          <button
            className="button"
            data-glass="button"
            onClick={() => {
              tools.current.go(TOUR[step])
              setStep(step + 1)
            }}
          >
            {step ? 'Zoom in further' : 'Zoom in'}
          </button>
        )}
        {view && (
          <button
            className="button"
            data-glass="button"
            onClick={() => {
              tools.current.go(tools.current.home)
              setStep(0)
            }}
          >
            Reset from {Math.round(depth).toLocaleString('en')}×
          </button>
        )}
      </div>
    </section>
  )
}
