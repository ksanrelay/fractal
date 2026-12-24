/** Where the main pointer is a finger, the page keeps to plain elements that scroll by themselves. */
export const touch = matchMedia('(pointer: coarse)').matches

/**
 * Calls `draw(dt)` for each frame while `el` is in the window and no finger moves the page, so
 * that a phone has nothing to do but scroll. `draw` returns false once nothing moves any more.
 * Returns `wake`, which draws at least one more frame, and `stop`.
 */
export function atRest(el, draw) {
  let frame = 0
  let timer = 0
  let seen = false
  let busy = false
  let before = 0
  const next = () => {
    if (!frame && seen && !busy) frame = requestAnimationFrame(loop)
  }
  const loop = (time) => {
    frame = 0
    const dt = Math.min(0.05, Math.max(0, time - before) / 1000)
    before = time
    if (draw(dt) !== false) next()
  }
  const hold = () => {
    busy = true
    cancelAnimationFrame(frame)
    frame = 0
    clearTimeout(timer)
    timer = setTimeout(() => {
      busy = false
      next()
    }, 180)
  }
  const events = ['touchstart', 'touchmove', 'scroll']
  for (const e of events) addEventListener(e, hold, { passive: true })
  const watch = new IntersectionObserver(([{ isIntersecting }]) => {
    seen = isIntersecting
    next()
  })
  watch.observe(el)
  return {
    /** Also draws out of sight, so that nothing is blank when it scrolls into the window. */
    wake() {
      draw(0)
      next()
    },
    stop() {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      watch.disconnect()
      for (const e of events) removeEventListener(e, hold)
    },
  }
}
