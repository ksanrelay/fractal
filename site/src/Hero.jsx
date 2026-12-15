import { useEffect, useRef, useState } from 'react'
import { Client } from '@lab/client.js'
import { find } from '@lab/gels.js'
import { clamp } from '@lab/math.js'
import { Print } from '@lab/prints.js'
import source from '../../systems/lorenz.fractal?raw'
import { calm, useGlass, useStudio } from './glass.jsx'
import { LAB } from './links.js'

const STATE = { source, params: [10, 28, 8 / 3], solver: 'rk4', step: 0.005 }
const INDIGO = find('indigo').stops
const SILVER = find('silver').stops
const PLANE = 27
const NUDGE = 1e-6

/** Where each step begins, as a share of the scene. The opening comes before the first. */
const STEPS = [
  {
    at: 0.1,
    name: 'Integrate',
    text: 'The Lorenz equations, solved in 18,000 small steps. Each point follows from the one before it, with no randomness.',
  },
  {
    at: 0.32,
    name: 'Section',
    text: 'A plane cuts the orbit at z = 27. The points where it rises through the plane show how thin the attractor is.',
  },
  {
    at: 0.55,
    name: 'Divergence',
    text: 'A second run starts one millionth away. The distance between the two grows until they have nothing in common.',
  },
  {
    at: 0.78,
    name: 'Exponents',
    text: 'Lyapunov exponents give the rate of that growth. One positive value is enough to make long forecasts impossible.',
  },
]

const signed = (v, digits) => v.toFixed(digits).replace('-', '−')

export default function Hero() {
  const root = useRef(null)
  const room = useRef(null)
  const paper = useRef(null)
  const live = useRef([])
  const data = useRef({})
  const place = useRef(0)
  const glass = useGlass()
  const [step, setStep] = useState(-1)
  const [found, setFound] = useState({})

  const studio = useStudio(room, { ring: true }, (s, dt, box) => {
    const p = clamp(-root.current.getBoundingClientRect().top / (root.current.offsetHeight - innerHeight), 0, 1)
    place.current = p
    const now = STEPS.findLastIndex((x) => p >= x.at)
    if (now !== step) setStep(now)
    const share = now < 0 ? 0 : clamp((p - STEPS[now].at) / ((STEPS[now + 1]?.at ?? 1) - STEPS[now].at), 0, 1)
    const ease = (from, to) => from + (to - from) * Math.min(1, dt * 3.2)
    const wide = box.width > 900
    const open = now < 0

    if (!calm()) s.angle += dt * 0.1
    s.distance = ease(s.distance, wide ? (open ? 7.0 : 7.9) : 7.6)
    s.shift = wide ? [ease(s.shift[0], open ? 0.36 : -0.3), 0.04] : [0, 0.34]
    s.tilt = ease(s.tilt, now === 1 ? 0.42 : 0.12)
    s.slice.at = PLANE
    s.slice.show = ease(s.slice.show, now === 1 ? 1 : 0)
    s.dim = ease(s.dim, now === 1 ? 0.3 : 1)
    const drawn = now === 0 || now === 2 ? clamp(share * 1.15, 0.01, 1) : 1
    s.grown = open || now === 1 || now === 3 ? ease(s.grown, 1) : drawn
    s.head = calm() || now === 1 || now === 2 ? -1 : now === 0 ? s.grown : ((s.head < 0 ? 0 : s.head) + dt * 0.02) % 1.03

    // Numbers that change every frame go straight to the page.
    const { rows, gaps } = data.current
    const put = (i, text) => {
      if (live.current[i]) live.current[i].textContent = text
    }
    if (now === 0 && rows) {
      const n = rows.length / 4
      const i = Math.min(n - 1, Math.floor(s.grown * n)) * 4
      put(0, (rows[i] - rows[0]).toFixed(2))
      for (const k of [1, 2, 3]) put(k, signed(rows[i + k], 3))
    }
    if (now === 2 && gaps) {
      const i = Math.min(gaps.length - 1, Math.floor(s.grown * gaps.length))
      put(0, (i * STATE.step).toFixed(1))
      put(1, gaps[i] < 0.01 ? gaps[i].toExponential(1).replace('-', '−') : gaps[i].toFixed(2))
    }
  })

  useEffect(() => {
    if (!studio) return
    const client = new Client()
    let current = true
    ;(async () => {
      const orbit = await client.ask('path', { state: STATE, most: 18000, nudge: 0, settle: true })
      if (!current) return
      data.current.orbit = orbit
      studio.angle = 1.25
      studio.show([{ points: orbit, stops: INDIGO }], { jump: true })
      const exponents = await client.ask('exponents', { state: STATE, steps: 200000 })
      const cuts = await client.ask('crossings', { state: STATE, plane: { var: 2, value: PLANE }, count: 3000, limit: 3000000 })
      const twins = await client.ask('twins', { state: STATE, count: 9000, nudge: NUDGE, most: 18000 })
      const rows = await client.ask('rows', { state: STATE })
      if (!current) return
      Object.assign(data.current, { rows, cuts, twins, gaps: twins.gaps })
      setFound({ exponents, crossings: cuts.length / 3 })
    })()
    return () => {
      current = false
      client.stop()
    }
  }, [studio])

  // What stands in the room.
  const pair = step === 2
  useEffect(() => {
    const { orbit, cuts, twins } = data.current
    if (!studio || !orbit) return
    studio.show(pair && twins
      ? [{ points: twins.a, stops: INDIGO }, { points: twins.b, stops: SILVER }]
      : [{ points: orbit, stops: INDIGO }, ...(cuts ? [{ points: cuts.slice(0, 2400), stops: SILVER, beads: true, glow: 0.011 }] : [])])
  }, [studio, pair, found])

  // What is plotted on the panel.
  useEffect(() => {
    if (!paper.current) return
    const print = new Print(paper.current)
    const draw = () => {
      const { cuts, gaps } = data.current
      if (step === 1 && cuts) {
        const flat = new Float32Array((cuts.length / 3) * 2)
        for (let i = 0; i < flat.length / 2; i++) flat.set([cuts[i * 3], cuts[i * 3 + 1]], i * 2)
        print.section({ points: flat, across: 'x', up: 'y' })
      }
      if (step === 2 && gaps) print.twins({ gaps, step: STATE.step, rate: found.exponents?.exponents[0], name: 'time' })
    }
    draw()
    const size = new ResizeObserver(draw)
    size.observe(paper.current)
    return () => size.disconnect()
  }, [step, found])

  const go = (i) => {
    const { top } = root.current.getBoundingClientRect()
    const end = STEPS[i + 1]?.at ?? 1
    // Land where the step has something to show.
    const at = STEPS[i].at + (end - STEPS[i].at) * 0.55
    const y = scrollY + top + at * (root.current.offsetHeight - innerHeight)
    if (glass?.lenis) glass.lenis.scrollTo(y, { duration: 1.8 })
    else scrollTo({ top: y })
  }

  const set = (i) => (el) => {
    live.current[i] = el
  }
  const { exponents } = found
  const top = exponents?.exponents[0]

  return (
    <section className="hero" ref={root} data-tone="night" id="method">
      <div className="hero-room" ref={room}>
        <div className="light" data-liquid="corners" data-power="0.9" aria-hidden="true" />
        <div className={step < 0 ? 'pitch' : 'pitch away'} inert={step >= 0}>
          <h1>Chaos, measured</h1>
          <p>
            Fractal is an open-source laboratory for nonlinear dynamics. Simulate a system, measure how predictable it
            is, and map where its behaviour changes. All of it runs on your own machine.
          </p>
          <p className="actions">
            <a className="solid" href={LAB}>
              Open the lab
            </a>
            <a className="button" data-glass="button" href="#install">
              Install
            </a>
          </p>
        </div>

        {step >= 0 && (
          <article className="reading" data-glass="panel" aria-live="polite">
            <h2>{STEPS[step].name}</h2>
            <p>{STEPS[step].text}</p>
            {(step === 1 || step === 2) && <canvas ref={paper} key={step} role="img" aria-label={step === 1 ? 'Section of the orbit in x and y' : 'Distance between the two runs over time'} />}
            {step === 0 && (
              <>
                <pre>{"x' = σ (y − x)\ny' = x (ρ − z) − y\nz' = x y − β z"}</pre>
                <Facts key="a" rows={[['Time', '0.00', set(0)], ['x', '', set(1)], ['y', '', set(2)], ['z', '', set(3)], ['Solver', 'Runge-Kutta 4'], ['Time step', '0.005']]} />
              </>
            )}
            {step === 1 && <Facts key="b" rows={[['Plane', `z = ${PLANE}`], ['Crossings', found.crossings?.toLocaleString('en') ?? '']]} />}
            {step === 2 && <Facts key="c" rows={[['Time', '0.0', set(0)], ['Distance', '', set(1)], ['Distance at start', '0.000001']]} />}
            {step === 3 && exponents && (
              <>
                <ul className="bars">
                  {exponents.exponents.map((v, i) => (
                    <li key={i}>
                      <i style={{ '--from': `${v < 0 ? 50 - Math.min(50, (Math.abs(v) / 15) * 50) : 50}%`, '--wide': `${Math.max(0.6, Math.min(50, (Math.abs(v) / 15) * 50))}%` }} className={v > 0.01 ? 'up' : undefined} />
                      <span>{signed(v, 3)}</span>
                    </li>
                  ))}
                </ul>
                <Facts key="d" rows={[['Behaviour', exponents.verdict], ['Kaplan-Yorke dimension', exponents.size.toFixed(3)], ['One digit of accuracy lost every', `${(Math.LN10 / top).toFixed(1)} time units`]]} />
              </>
            )}
          </article>
        )}

        <div className="steps" data-glass="bar">
          <div data-drop role="group" aria-label="How Fractal measures an orbit">
            {STEPS.map(({ name }, i) => (
              <button key={name} aria-current={i === step} onClick={() => go(i)}>
                {name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function Facts({ rows }) {
  return (
    <dl className="facts">
      {rows.map(([name, value, ref]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd ref={ref}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
