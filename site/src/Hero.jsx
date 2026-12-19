import { useEffect, useRef } from 'react'
import { Client } from '@lab/client.js'
import { find } from '@lab/gels.js'
import { clamp } from '@lab/math.js'
import source from '../../systems/lorenz.fractal?raw'
import { calm, useGlass, useStudio } from './glass.jsx'
import { LAB } from './links.js'

/** How long the orbit takes to draw itself, once, when the page opens. */
const SECONDS = 2.2

export default function Hero() {
  const room = useRef(null)
  const glass = useGlass()
  const drawn = useRef(-1)
  const pose = useRef({ angle: 1.6, tilt: 0.12 })
  const grip = useRef(null)

  const studio = useStudio(room, { ring: false, mirror: false }, (s, dt, box) => {
    const wide = box.width > 900
    s.distance = wide ? 6.3 : 7.4
    s.shift = wide ? [0.4, 0.02] : [0, 0.4]
    Object.assign(s, pose.current)
    if (drawn.current < 0) return false
    drawn.current = calm() ? 1 : Math.min(1, drawn.current + dt / SECONDS)
    const t = drawn.current
    s.grown = Math.max(0.005, t * t * (3 - 2 * t))
    s.head = t < 1 ? s.grown : -1
    return t < 1
  })

  useEffect(() => {
    if (!studio) return
    const client = new Client()
    let current = true
    client.ask('path', { state: { source }, most: 18000, nudge: 0, settle: true }).then((points) => {
      if (!current) return
      studio.show([{ points, stops: find('indigo').stops }], { jump: true })
      drawn.current = 0
      glass.wake()
      client.stop()
    })
    return () => {
      current = false
      client.stop()
    }
  }, [studio])

  const turn = (across, down = 0) => {
    const p = pose.current
    pose.current = { angle: p.angle + across, tilt: clamp(p.tilt + down, 0.02, 1.2) }
    glass?.wake()
  }

  return (
    <section className="hero" data-tone="night" ref={room}>
      <div
        className="hero-orbit"
        tabIndex="0"
        role="application"
        aria-label="A Lorenz orbit. Drag it or use the left and right arrow keys to turn it."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          grip.current = [e.clientX, e.clientY]
        }}
        onPointerMove={(e) => {
          if (!grip.current) return
          const [x, y] = grip.current
          grip.current = [e.clientX, e.clientY]
          turn((x - e.clientX) * 0.007, e.pointerType === 'touch' ? 0 : (e.clientY - y) * 0.004)
        }}
        onPointerUp={() => (grip.current = null)}
        onPointerCancel={() => (grip.current = null)}
        onKeyDown={(e) => {
          const way = { ArrowLeft: 1, ArrowRight: -1 }[e.key]
          if (!way) return
          e.preventDefault()
          turn(way * 0.08)
        }}
      />
      <div className="pitch">
        <h1 data-ink>Chaos, measured</h1>
        <p data-ink>
          Fractal is an open-source laboratory for nonlinear dynamics. Simulate a system, measure how predictable it
          is, and map where it changes.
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
    </section>
  )
}
