import { animate } from 'motion'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Client } from '@lab/client.js'
import logistic from '../../systems/logistic.fractal?raw'
import { paint } from './bifurcation.js'
import { calm, useGlass } from './glass.jsx'
import { LAB } from './links.js'

// The range leaves an empty corner for the words, at the lower left.
const WIDE = { x0: 2.5, x1: 4, y0: -0.22, y1: 1.06 }
/** The two closer views. Each holds a small copy of the whole picture. */
const CLOSER = [
  { x0: 3.825, x1: 3.865, y0: 0.44, y1: 0.56 },
  { x0: 3.8475, x1: 3.8505, y0: 0.487, y1: 0.513 },
]
// Near a split the values settle slowly, so wait longer than the file does.
const source = logistic.replace(/skip \d+/, 'skip 12000')
/** Size of the cells that say where the orb has something to magnify, in pixels. */
const CELL = 24
const REACH = 3

/** Shrinks a picture to a coarse grid, to look up quickly where it is empty. */
function cells(image, { clientWidth, clientHeight }) {
  const small = document.createElement('canvas')
  small.width = Math.ceil(clientWidth / CELL)
  small.height = Math.ceil(clientHeight / CELL)
  const g = small.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, small.width, small.height)
  return g.getImageData(0, 0, small.width, small.height)
}

/** Draws a view from the pictures there are, the closest one last. */
function show(canvas, pictures, view) {
  const { width, height } = canvas
  const g = canvas.getContext('2d')
  const [vw, vh] = [view.x1 - view.x0, view.y1 - view.y0]
  g.clearRect(0, 0, width, height)
  pictures.forEach(({ range, image }, i) => {
    if (!image) return
    const [rw, rh] = [range.x1 - range.x0, range.y1 - range.y0]
    const x0 = Math.max(range.x0, view.x0)
    const x1 = Math.min(range.x1, view.x1)
    const y0 = Math.max(range.y0, view.y0)
    const y1 = Math.min(range.y1, view.y1)
    // A closer picture fades in as it grows, so that its edge does not show.
    const seen = i ? Math.min(1, Math.max(0, (rw / vw - 0.06) / 0.4)) : 1
    if (x1 <= x0 || y1 <= y0 || !seen) return
    const to = [((x0 - view.x0) / vw) * width, ((view.y1 - y1) / vh) * height, ((x1 - x0) / vw) * width, ((y1 - y0) / vh) * height]
    g.globalAlpha = seen
    g.fillStyle = '#000'
    if (i) g.fillRect(...to)
    g.drawImage(
      image,
      ((x0 - range.x0) / rw) * image.width,
      ((range.y1 - y1) / rh) * image.height,
      ((x1 - x0) / rw) * image.width,
      ((y1 - y0) / rh) * image.height,
      ...to,
    )
  })
  g.globalAlpha = 1
}

const narrow = matchMedia('(max-width: 760px)')

/** A diagram needs width. A phone gets one picture made for its shape. */
export default function Hero() {
  const small = useSyncExternalStore(
    (tell) => {
      narrow.addEventListener('change', tell)
      return () => narrow.removeEventListener('change', tell)
    },
    () => narrow.matches,
  )
  return small ? <Portrait /> : <Diagram />
}

/** One billion steps of the Clifford map with the values it has in the lab, turned upright. */
function Portrait() {
  return (
    <section className="hero portrait" data-tone="night">
      <img src="/hero.webp" width="1140" height="1359" alt="The Clifford map: thin folded veils of rose light." data-ink />
      <div className="pitch">
        <h1 data-ink>Find where order ends</h1>
        <p data-ink>An open-source laboratory for chaos. This is two equations, repeated a billion times.</p>
        <div className="actions under-nav">
          <a className="solid" href={LAB}>
            Open the lab
          </a>
          <a className="button" data-glass="button" href={`${LAB}#clifford`}>
            Explore this shape
          </a>
        </div>
      </div>
    </section>
  )
}

function Diagram() {
  const canvas = useRef(null)
  const glass = useGlass()
  const shown = useRef(null)
  shown.current = glass
  const tools = useRef({ pictures: [WIDE, ...CLOSER].map((range) => ({ range })) })
  /** 0 is the whole diagram. */
  const [level, setLevel] = useState(0)

  useEffect(() => {
    const t = tools.current
    const { pictures } = t
    const c = canvas.current
    const client = new Client()
    let opened = false
    let glide
    let later
    t.level = 0
    t.view = pictures[0].range

    const refresh = () => shown.current?.ink.refresh(c)
    const draw = () => {
      show(c, pictures, t.view)
      refresh()
    }
    const size = () => {
      const ratio = Math.min(devicePixelRatio || 1, 2)
      return [Math.round(c.clientWidth * ratio), Math.round(c.clientHeight * ratio), ratio]
    }

    /** Uncovers the diagram from left to right, once. */
    const unveil = () => {
      opened = true
      if (calm()) return draw()
      const g = c.getContext('2d')
      const { image } = pictures[0]
      glide = animate(0, 1, {
        duration: 1.8,
        ease: [0.5, 0, 0.2, 1],
        onUpdate: (p) => {
          const w = Math.round(c.width * p)
          g.clearRect(0, 0, c.width, c.height)
          if (w) g.drawImage(image, 0, 0, w, c.height, 0, 0, w, c.height)
          refresh()
        },
      })
    }

    /** Computes the pictures one after another, so that a closer view is ready before it is asked for. */
    const develop = (i = 0) => {
      const picture = pictures[i]
      if (!picture) return
      const [width, height, ratio] = size()
      const { range } = picture
      const columns = new Array(Math.min(2000, Math.max(300, Math.round(width / 1.5))))
      const count = Math.min(9000, Math.round(1200 / Math.sqrt(Math.min(1, range.y1 - range.y0))))
      client.sweep(
        { state: { source }, param: 0, watch: 0, from: range.x0, to: range.x1, columns: columns.length, count, steps: 1500 },
        (part, done) => {
          for (const column of part) columns[column.i] = column
          if (!done) return
          picture.image = paint(columns, range, width, height, ratio)
          picture.cells = cells(picture.image, c)
          if (!opened) unveil()
          else if (!glide || glide.state === 'finished') draw()
          develop(i + 1)
        },
      )
    }

    const fit = () => {
      const [width, height] = size()
      if (!width || (c.width === width && c.height === height)) return false
      c.width = width
      c.height = height
      return true
    }

    t.go = (next) => {
      const from = t.view
      const to = pictures[next].range
      t.level = next
      setLevel(next)
      glide?.stop()
      if (calm()) {
        t.view = to
        return draw()
      }
      glide = animate(0, 1, {
        duration: 1.5,
        ease: [0.6, 0, 0.2, 1],
        onUpdate: (p) => {
          // Shrink the window by the same factor each moment, so the zoom feels even.
          const at = (a, b) => {
            const s0 = from[b] - from[a]
            const s1 = to[b] - to[a]
            const span = s0 * (s1 / s0) ** p
            const w = Math.abs(s0 - s1) < 1e-12 ? p : (s0 - span) / (s0 - s1)
            const low = from[a] + (to[a] - from[a]) * w
            return [low, low + span]
          }
          const [x0, x1] = at('x0', 'x1')
          const [y0, y1] = at('y0', 'y1')
          t.view = p === 1 ? to : { x0, x1, y0, y1 }
          draw()
        },
      })
    }

    fit()
    develop()
    const watch = new ResizeObserver(() => {
      if (!fit()) return
      if (opened) {
        glide?.stop()
        glide = null
        t.view = pictures[t.level].range
        draw()
      }
      // Stretch the old pictures while the window changes, and compute new ones after.
      clearTimeout(later)
      later = setTimeout(() => develop(), 200)
    })
    watch.observe(c)
    return () => {
      watch.disconnect()
      clearTimeout(later)
      glide?.stop()
      client.stop()
    }
  }, [])

  /** The orb magnifies only where there is something to see. */
  const look = (e) => {
    const cells = tools.current.pictures[level].cells
    if (!cells) return
    const box = canvas.current.getBoundingClientRect()
    const x = Math.floor(((e.clientX - box.left) / box.width) * cells.width)
    const y = Math.floor(((e.clientY - box.top) / box.height) * cells.height)
    let found = false
    for (let i = -REACH; i <= REACH; i++) {
      for (let j = -REACH; j <= REACH; j++) {
        const [cx, cy] = [x + i, y + j]
        if (cx < 0 || cy < 0 || cx >= cells.width || cy >= cells.height) continue
        if (cells.data[(cy * cells.width + cx) * 4 + 3] > 6) found = true
      }
    }
    canvas.current.toggleAttribute('data-lens', found)
  }

  const { range } = tools.current.pictures[level]
  const home = tools.current.pictures[0].range
  const depth = Math.round((home.x1 - home.x0) / (range.x1 - range.x0))
  const digits = level + 3

  return (
    <section className="hero" data-tone="night">
      <canvas
        ref={canvas}
        data-ink
        onPointerMove={look}
        role="img"
        aria-label="Bifurcation diagram of the logistic map. One line splits into two, then four, and then into chaos."
      />
      <div className={level ? 'pitch away' : 'pitch'} inert={level > 0}>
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
        {level > 0 && (
          <p data-glass="bar" aria-live="polite">
            r from {range.x0.toFixed(digits)} to {range.x1.toFixed(digits)}
          </p>
        )}
        {level < CLOSER.length && (
          <button className="button" data-glass="button" onClick={() => tools.current.go(level + 1)}>
            {level ? 'Zoom in further' : 'Zoom in'}
          </button>
        )}
        {level > 0 && (
          <button className="button" data-glass="button" onClick={() => tools.current.go(0)}>
            Reset from {depth}×
          </button>
        )}
      </div>
    </section>
  )
}
