import { useEffect, useRef, useState } from 'react'
import { Client } from '@lab/client.js'
import { find } from '@lab/gels.js'
import { calm, usePane, useStudio } from './glass.jsx'
import { GUIDE, LAB } from './links.js'
import { touch } from './rest.js'

const FIRST = `name My system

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
const GEL = find('rose')

const pack = (text) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_')

export default function Write() {
  const room = useRef(null)
  const pane = useRef(null)
  const glass = usePane(pane, { day: true })
  const [text, setText] = useState(FIRST)
  const [state, setState] = useState({ good: true, text: 'Edit a number to see the orbit change.' })
  const [client, setClient] = useState(null)
  const studio = useStudio(glass, room, { day: true }, (s, dt, box) => {
    if (!calm()) {
      s.angle += dt * 0.12
      s.head = ((s.head < 0 ? 0 : s.head) + dt * 0.03) % 1.03
    }
    const wide = box.width > 900
    // On a phone the orbit stands above the panel, and its reflection reaches under the glass.
    s.shift = touch ? [0, 180 / box.height] : wide ? [0.38, 0] : [0, 0.52]
    s.distance = touch || wide ? 7.2 : 13
    return !calm()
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
      const points = await client.ask('path', { state: { source: text }, most: touch ? 12000 : 40000, nudge: 0, settle: true })
      if (!current) return
      if (points.length < 6) {
        setState({ good: false, text: 'This orbit flies away at once. Try smaller numbers.' })
        return
      }
      studio.show([{ points, stops: GEL.stops, beads: about.map }])
      studio.wake()
      setState({ good: true, text: `Valid. ${about.vars.length} variables, ${about.params.length} parameters.` })
    }, 220)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [studio, client, text])

  return (
    <section className="write" id="write" data-tone="day" ref={touch ? null : room}>
      {touch && <canvas ref={pane} className="pane" aria-hidden="true" />}
      {touch && <div ref={room} className="orbit" />}
      <div className="write-panel under-nav" data-glass="panel">
        <h2>Write your own equations</h2>
        <p>
          A system is a short text file: one line for each variable. Derivatives, exponents and dimensions are worked
          out for you.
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
        <p id="write-state" role="status" className={state.good ? 'state' : 'state bad'}>
          {state.text}
        </p>
        <p className="actions">
          <a className="solid" href={`${LAB}#own?code=${pack(text)}&room=white`}>
            Continue in the lab
          </a>
          <a className="button" data-glass="button" href={GUIDE}>
            Language guide
          </a>
        </p>
      </div>
    </section>
  )
}
