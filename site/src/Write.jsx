import { useEffect, useRef, useState } from 'react'
import { Client } from '@lab/client.js'
import { find } from '@lab/gels.js'
import { GUIDE, LAB } from './links.js'
import { useStudio } from './useStudio.js'

const FIRST = `name My first attractor

param a = 3 from 1 to 5
param b = 2.7 from 1 to 4
param c = 1.7 from 0 to 3

x' = y - a * x + b * y * z
y' = c * y - x * z + z
z' = 2 * x * y - 9 * z

start x = 1, y = 1, z = 0
solve rk4 step 0.004
run 80 skip 10
`
const GEL = find('signal')

const pack = (text) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_')

export default function Write() {
  const canvas = useRef(null)
  const [text, setText] = useState(FIRST)
  const [state, setState] = useState({ good: true, text: 'Change a number and watch.' })
  const [client, setClient] = useState(null)
  const studio = useStudio(canvas, { plate: true }, (s, dt) => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!calm) {
      s.angle += dt * 0.14
      s.head = ((s.head < 0 ? 0 : s.head) + dt * 0.03) % 1.03
    }
    const wide = s.canvas.clientWidth > 860
    s.shift = wide ? [0.4, 0] : [0, 0]
    s.distance = 7.4
  })

  useEffect(() => {
    const made = new Client()
    setClient(made)
    return () => made.stop()
  }, [])

  useEffect(() => {
    if (!studio || !client) return
    let current = true
    const timer = setTimeout(async () => {
      const about = await client.ask('load', { source: text })
      if (!current) return
      if (!about.good) {
        setState({ good: false, text: `Line ${about.line}: ${about.message}.` })
        return
      }
      const points = await client.ask('path', { state: { source: text }, most: 40000, nudge: 0, settle: true })
      if (!current) return
      if (points.length < 6) {
        setState({ good: false, text: 'This orbit flies away at once. Try smaller numbers.' })
        return
      }
      studio.show([{ points, stops: GEL.stops, beads: about.map }])
      setState({ good: true, text: `${about.name} is on the turntable.` })
    }, 220)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [studio, client, text])

  return (
    <section className="write">
      <canvas ref={canvas} aria-hidden="true" />
      <div className="write-panel">
        <h2>Write your own</h2>
        <p>
          A system is a short text file. One line says how fast x changes, the next does y. This one is live, so edit it
          here.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck="false"
          autoCapitalize="off"
          autoComplete="off"
          aria-label="Your system"
          aria-describedby="write-state"
          data-lenis-prevent
        />
        <p id="write-state" role="status" className={state.good ? undefined : 'bad'}>
          {state.text}
        </p>
        <p className="actions">
          <a className="button dark" href={`${LAB}#own?code=${pack(text)}&gel=signal`}>
            Continue in the lab
          </a>
          <a className="button" href={GUIDE}>
            Read the guide
          </a>
        </p>
      </div>
    </section>
  )
}
