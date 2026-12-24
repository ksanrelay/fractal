import Lenis from 'lenis'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Glass } from '@lab/glass.js'
import { Studio } from '@lab/studio.js'
import { Ink } from './ink.js'
import { atRest, touch } from './rest.js'

const Shared = createContext(null)
export const useGlass = () => useContext(Shared)
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The one canvas behind the page. Everything that glass can bend is drawn on it. */
export function GlassPage({ children }) {
  const canvas = useRef(null)
  const [glass, setGlass] = useState(null)

  useEffect(() => {
    // A canvas that is drawn by script cannot keep up with a finger. Phones and tablets show
    // the words and pictures themselves, and `style.css` gives them panels to match.
    if (touch) return
    let made
    try {
      made = new Glass(canvas.current, { orb: true })
    } catch {
      // Without WebGL 2 the page falls back to plain text on black and white.
      return
    }
    made.ink = new Ink(made)
    document.documentElement.classList.add('glass-on')
    // White sections go under everything else.
    made.scenes.add(() => {
      for (const el of document.querySelectorAll('section[data-tone="day"]')) {
        const { left: x, top: y, width: w, height: h } = el.getBoundingClientRect()
        if (y < innerHeight && y + h > 0) made.fill({ x, y, w, h }, [1, 1, 1])
      }
    })

    // A frame is drawn only when something changes. Otherwise the page rests.
    let fresh = 30
    made.wake = (frames = 30) => {
      fresh = Math.max(fresh, frames)
    }
    const wake = () => made.wake()
    document.documentElement.addEventListener('pointerleave', wake)
    const events = ['scroll', 'resize', 'pointermove', 'pointerdown', 'keydown', 'focusin']
    for (const e of events) addEventListener(e, wake, { passive: true })
    // Pictures finish loading at any time, and `load` does not bubble.
    document.addEventListener('load', wake, true)
    const watch = new MutationObserver(wake)
    watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
    setGlass(made)

    // A long glide: each frame covers a small part of the way that is left. The wheel does not
    // set the goal at once either. Its push is handed over bit by bit, so that scrolling
    // starts as softly as it stops.
    let push = 0
    const lenis = calm() ? null : new Lenis({
      lerp: 0.03,
      virtualScroll: ({ deltaY, event }) => {
        if (event.type !== 'wheel' || event.ctrlKey || event.target.closest?.('[data-lenis-prevent]')) return true
        event.preventDefault()
        push += deltaY * 0.5
        return false
      },
      // Links start gently as well as stop gently.
      anchors: { duration: 3, easing: (t) => (1 - Math.cos(Math.PI * t)) / 2 },
    })
    made.lenis = lenis
    let before = performance.now()
    let frame = requestAnimationFrame(function loop(time) {
      frame = requestAnimationFrame(loop)
      const dt = Math.min(0.05, Math.max(0, time - before) / 1000)
      before = time
      // Scroll first, then draw, so that the canvas and the page never drift apart.
      if (Math.abs(push) > 0.1) {
        const part = push * (1 - Math.exp(-dt / 0.28))
        push -= part
        lenis.scrollTo(lenis.targetScroll + part, { programmatic: false, lerp: 0.034 })
      }
      lenis?.raf(time)
      if (fresh-- > 0 || made.moving || made.busy) {
        made.moving = false
        made.frame(dt)
      }
    })
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
      for (const e of events) removeEventListener(e, wake)
      document.removeEventListener('load', wake, true)
      document.documentElement.removeEventListener('pointerleave', wake)
      lenis?.destroy()
      made.ink.stop()
      made.stop()
      document.documentElement.classList.remove('glass-on')
    }
  }, [])

  return (
    <Shared.Provider value={glass}>
      <canvas ref={canvas} className="stage" aria-hidden="true" />
      {children}
    </Shared.Provider>
  )
}

/**
 * Puts a studio behind an element, or into it if it is a canvas. `tick(studio, dt, box)` runs before each frame that shows it,
 * and returns false once nothing moves any more.
 * Returns the studio, or null until it is ready.
 */
export function useStudio(place, options, tick) {
  const glass = useGlass()
  const [studio, setStudio] = useState(null)
  const step = useRef(tick)
  useEffect(() => {
    step.current = tick
  })
  useEffect(() => {
    if (touch) return alone(place.current, options, step, setStudio)
    if (!glass) return
    const made = new Studio(glass.gl, options)
    const scene = (target, ratio, dt) => {
      const r = place.current?.getBoundingClientRect()
      if (!r || r.bottom <= 0 || r.top >= innerHeight) return
      if (step.current(made, dt, r) !== false) glass.moving = true
      made.render({
        x: Math.round(r.left * ratio),
        y: Math.round(glass.canvas.height - r.bottom * ratio),
        w: Math.round(r.width * ratio),
        h: Math.round(r.height * ratio),
      }, target)
    }
    glass.scenes.add(scene)
    made.wake = () => glass.wake()
    setStudio(made)
    return () => glass.scenes.delete(scene)
    // The studio is made once per place.
  }, [glass])
  return studio
}

/** A studio on a canvas of its own, which scrolls with the page. */
function alone(canvas, options, step, ready) {
  let studio
  try {
    studio = new Studio(canvas, options)
  } catch {
    return
  }
  const { wake, stop } = atRest(canvas, (dt) => {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio || 1, 2)
    const size = { width: Math.round(w * ratio), height: Math.round(h * ratio) }
    if (canvas.width !== size.width || canvas.height !== size.height) Object.assign(canvas, size)
    const more = step.current(studio, dt, { width: w, height: h })
    studio.render(undefined, null, dt)
    return more
  })
  studio.wake = wake
  ready(studio)
  return stop
}
