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
        const r = el.getBoundingClientRect()
        if (made.sees(r)) made.fill({ x: r.left, y: r.top, w: r.width, h: r.height }, [1, 1, 1])
      }
    })

    // A frame is drawn only when something changes. Otherwise the page rests.
    // A phone has less to give, and there nothing follows the pointer.
    const { roams } = made
    let fresh = 30
    made.wake = (frames = roams ? 3 : 30) => {
      fresh = Math.max(fresh, frames)
    }
    const wake = () => made.wake()
    document.documentElement.addEventListener('pointerleave', wake)
    const events = ['resize', 'pointerdown', 'keydown', 'focusin', ...(roams ? ['pointerup'] : ['scroll', 'pointermove'])]
    for (const e of events) addEventListener(e, wake, { passive: true })
    // Pictures finish loading at any time, and `load` does not bubble.
    document.addEventListener('load', wake, true)
    // The bar and the canvas itself change while a phone scrolls, and neither is in the picture.
    const watch = new MutationObserver((all) => {
      if (!roams || all.some(({ target }) => !target.closest?.('.nav, .stage'))) wake()
    })
    watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
    setGlass(made)

    // A long glide: each frame covers a small part of the way that is left. The wheel does not
    // set the goal at once either. Its push is handed over bit by bit, so that scrolling
    // starts as softly as it stops. A finger expects the page to stick to it, so phones and
    // tablets keep their own scrolling.
    let push = 0
    const lenis = calm() || roams ? null : new Lenis({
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
    let rolled = false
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
      const moved = made.follow()
      const { rolling } = made
      // Whatever came into the window on the way starts to move once the page rests.
      if (rolled && !rolling) made.wake(1)
      rolled = rolling
      if (moved || fresh > 0 || (!rolling && (made.moving || made.busy))) {
        fresh--
        made.moving = false
        made.frame(dt)
      }
      made.trail(dt)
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
      if (!r || !glass.sees(r)) return
      const shown = r.bottom > 0 && r.top < innerHeight
      if (step.current(made, dt, r) !== false && shown) glass.moving = true
      made.render({
        x: Math.round(r.left * ratio),
        y: Math.round(glass.canvas.height - (r.bottom + glass.lead) * ratio),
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
