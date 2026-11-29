import { useMotionValueEvent, useScroll } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Client } from '@lab/client.js'
import { find } from '@lab/gels.js'
import { clamp, mix } from '@lab/math.js'
import source from '../../systems/rossler.fractal?raw'
import { LAB } from './links.js'
import { useStudio } from './useStudio.js'

const LINES = ['Order and chaos', 'are one number apart']
const EMBER = find('ember').stops
const CHROME = find('chrome').stops

/** Scroll position, and the value of c that belongs to it. Flat parts give time to look. */
const ROAD = [
  [0, 2.5], [0.06, 2.5],
  [0.17, 3.4], [0.25, 3.4],
  [0.34, 4.05], [0.42, 4.05],
  [0.55, 5.7], [1, 5.7],
]
/** From here on, a second orbit joins. */
const PAIR = 0.66

const STAGES = [
  { from: 0, title: 'One loop', text: 'At 2.5 the orbit repeats the same loop forever.' },
  { from: 0.13, title: 'Two loops', text: 'Raise the number and the loop splits. Now it takes two turns to come home.' },
  { from: 0.3, title: 'Four loops', text: 'A little more, and it splits again. Eight and sixteen follow almost at once.' },
  { from: 0.46, title: 'Chaos', text: 'Past that point it never repeats. The rule has not changed, only the number.' },
  { from: PAIR, title: 'Two orbits', text: 'Start it twice, one millionth apart. For thirty turns the silver orbit hides inside the red one. Then they part for good.' },
]

function along(p) {
  const i = ROAD.findIndex(([at]) => at >= p)
  if (i <= 0) return ROAD[0][1]
  const [[a, from], [b, to]] = [ROAD[i - 1], ROAD[i]]
  const t = (p - a) / (b - a)
  return mix(from, to, t * t * (3 - 2 * t))
}

/** Each letter takes its width from one peak of the orbit. */
function Headline({ peaks }) {
  const mean = peaks.reduce((a, b) => a + b, 0) / (peaks.length || 1)
  let n = 0
  return (
    <h1 className="headline" aria-label={LINES.join(' ')}>
      {LINES.map((line) => (
        <span className="line" key={line} aria-hidden="true">
          {[...line].map((letter, i) => {
            if (letter === ' ') return ' '
            const peak = peaks[n++ % (peaks.length || 1)] ?? mean
            const width = clamp(97 + (peak / mean - 1) * 105 || 97, 62, 125)
            return (
              <span className="letter" key={i} style={{ fontVariationSettings: `'wdth' ${width.toFixed(1)}` }}>
                {letter}
              </span>
            )
          })}
        </span>
      ))}
    </h1>
  )
}

export default function Hero() {
  const root = useRef(null)
  const canvas = useRef(null)
  const place = useRef(0)
  const [progress, setProgress] = useState(0)
  const [peaks, setPeaks] = useState([])
  const { scrollYProgress } = useScroll({ target: root, offset: ['start start', 'end end'] })

  const studio = useStudio(canvas, { plate: true, sharp: 2 }, (s, dt) => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!calm) s.angle += dt * 0.12
    const wide = s.canvas.clientWidth > 860
    s.distance = wide ? 9.3 : 8.2
    s.shift = wide ? [0.3, -0.25] : [0, -0.02]
    s.tilt = 0.3
    const pair = place.current > PAIR
    s.grown = pair ? clamp((place.current - PAIR) / (0.97 - PAIR), 0.02, 1) : 1
    s.head = pair || calm ? -1 : ((s.head < 0 ? 0 : s.head) + dt * 0.03) % 1.03
  })

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    place.current = p
    setProgress(Math.round(p * 400) / 400)
  })

  const [clients, setClients] = useState(null)
  useEffect(() => {
    const made = { path: new Client(), peaks: new Client() }
    setClients(made)
    return () => {
      made.path.stop()
      made.peaks.stop()
    }
  }, [])

  const c = Math.round(along(progress) * 100) / 100
  const pair = progress > PAIR

  useEffect(() => {
    if (!studio || !clients) return
    let current = true
    const state = { source, params: [0.2, 0.2, c], solver: 'rk4', step: 0.02 }
    const ask = pair
      ? clients.path.latest('twins', { state, count: 2, nudge: 1e-6, most: 20000 })
      : clients.path.latest('path', { state, most: 16000, nudge: 0, settle: true })
    ask.then((found) => {
      if (!found || !current) return
      studio.show(pair
        ? [{ points: found.a, stops: EMBER }, { points: found.b, stops: CHROME }]
        : [{ points: found, stops: EMBER }])
    })
    clients.peaks.latest('column', { state, param: 2, value: c, watch: 0, count: 32 }).then((found) => {
      if (found?.length && current) setPeaks([...found])
    })
    return () => {
      current = false
    }
  }, [studio, clients, c, pair])

  const stage = STAGES.findLastIndex((s) => progress >= s.from)

  /** The fader moves the page, because the page moves the fader. */
  const drive = (value) => {
    const { top, height } = root.current.getBoundingClientRect()
    window.scrollTo({ top: window.scrollY + top + value * (height - window.innerHeight), behavior: 'instant' })
  }

  return (
    <section className="hero" ref={root}>
      <div className="hero-room">
        <canvas ref={canvas} aria-hidden="true" />
        <Headline peaks={peaks} />
        <div className={`pitch ${progress > 0.05 ? 'gone' : ''}`} inert={progress > 0.05}>
          <p>
            Fractal is an open-source lab for chaotic systems. It runs in your browser or on your own machine, and the
            sculpture beside this text is one of its equations, solved live.
          </p>
          <p className="actions">
            <a className="button dark" href={LAB}>
              Open the lab
            </a>
            <a className="button" href="#install">
              Install it
            </a>
          </p>
        </div>
        <div className={`stage ${progress > 0.05 ? '' : 'gone'}`} aria-live="polite">
          <h2>{STAGES[stage].title}</h2>
          <p>{STAGES[stage].text}</p>
        </div>
        <label className="hero-fader">
          <output>{c.toFixed(2)}</output>
          <input
            type="range"
            min="0"
            max="1"
            step="0.005"
            value={progress}
            onChange={(e) => drive(Number(e.target.value))}
            aria-label="Scroll through the route to chaos"
            aria-valuetext={`c is ${c.toFixed(2)}. ${STAGES[stage].title}`}
          />
          <span>c</span>
        </label>
      </div>
    </section>
  )
}
