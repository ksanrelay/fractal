import Lenis from 'lenis'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Glass } from '@lab/glass.js'
import { Studio } from '@lab/studio.js'
import { Ink } from './ink.js'

const Shared = createContext(null)
export const useGlass = () => useContext(Shared)
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The one canvas behind the page. Everything that glass can bend is drawn on it. */
export function GlassPage({ children }) {
  const canvas = useRef(null)
  const [glass, setGlass] = useState(null)

  useEffect(() => {
    let made
    try {
      made = new Glass(canvas.current)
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
      syncTouch: true,
      syncTouchLerp: 0.045,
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
 * Puts a studio behind an element. `tick(studio, dt, box)` runs before each frame that shows it,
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
    setStudio(made)
    return () => glass.scenes.delete(scene)
    // The studio is made once per place.
  }, [glass])
  return studio
}

/** A magnifying glass that follows the pointer over anything marked `data-lens`. */
export function Lens() {
  const lens = useRef(null)
  useEffect(() => {
    if (!matchMedia('(hover: hover)').matches) return
    const at = { x: 0, y: 0, size: 0 }
    const to = { x: 0, y: 0, size: 0 }
    let frame = 0
    const move = () => {
      const s = calm() ? 1 : 0.2
      for (const k in at) at[k] += (to[k] - at[k]) * s
      const size = at.size < 1 ? 0 : at.size
      Object.assign(lens.current.style, {
        width: `${size}px`,
        height: `${size}px`,
        transform: `translate(${at.x - size / 2}px, ${at.y - size / 2}px)`,
      })
      const still = Math.abs(to.size - at.size) < 0.5 && Math.hypot(to.x - at.x, to.y - at.y) < 0.2
      frame = still ? 0 : requestAnimationFrame(move)
    }
    const point = (x, y) => {
      const over = document.elementFromPoint(x, y)?.closest('[data-lens]')
      to.size = over ? 176 : 0
      if (over && at.size < 1) Object.assign(at, { x, y })
      Object.assign(to, { x, y })
      frame ||= requestAnimationFrame(move)
    }
    const onMove = (e) => point(e.clientX, e.clientY)
    const onScroll = () => at.size > 1 && point(to.x, to.y)
    const onLeave = () => {
      to.size = 0
      frame ||= requestAnimationFrame(move)
    }
    addEventListener('pointermove', onMove)
    addEventListener('scroll', onScroll, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', onMove)
      removeEventListener('scroll', onScroll)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [])
  return <div ref={lens} className="lens" data-glass="lens" aria-hidden="true" />
}
