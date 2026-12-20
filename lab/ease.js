// Small transitions for things on the page. Each one starts from what is on screen at that
// moment, so a new change never waits for the last one and never jumps.

import { clamp } from './math.js'

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const CURVE = 'cubic-bezier(0.3, 0.7, 0.2, 1)'

/** The part of a gap to close in `dt` seconds. The same on slow and fast screens. */
export const pull = (rate, dt) => 1 - Math.exp(-rate * dt)

/** Runs a change that alters the size of an element, and glides from the old size to the new. */
export function resize(el, change, side = 'height') {
  const from = el.getBoundingClientRect()[side]
  el.sizing?.cancel()
  change()
  const to = el.getBoundingClientRect()[side]
  if (calm || !from || !to || Math.abs(from - to) < 0.5) return
  el.sizing = el.animate(
    { [side]: [`${from}px`, `${to}px`], overflow: ['clip', 'clip'] },
    { duration: 460, easing: CURVE },
  )
}

/** Runs a change to the contents of an element, and blends the old contents into the new. */
export function cross(el, change) {
  const old = el.cloneNode(true)
  // A copy of a menu forgets what was chosen in it.
  const chosen = [...el.querySelectorAll('select')].map((s) => s.selectedIndex)
  old.querySelectorAll('select').forEach((s, i) => (s.selectedIndex = chosen[i]))
  const text = el.textContent
  const place = { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }
  const { opacity: shown, font, letterSpacing, color } = getComputedStyle(el)
  change()
  if (calm || el.textContent === text || !place.width || !el.offsetParent) return
  el.animate({ opacity: [0, 1] }, { duration: 380, easing: 'ease' })
  if (!text) return
  for (const n of [old, ...old.querySelectorAll('*')]) {
    n.removeAttribute('id')
    for (const mark in n.dataset) delete n.dataset[mark]
  }
  old.inert = true
  old.ariaHidden = 'true'
  for (const side in place) old.style[side] = `${place[side]}px`
  Object.assign(old.style, { position: 'absolute', margin: 0, pointerEvents: 'none', font, letterSpacing, color })
  el.offsetParent.append(old)
  old.animate({ opacity: [Number(shown), 0] }, { duration: 260, easing: 'ease' }).onfinish = () => old.remove()
}

/** Counts from the number on show to a new one. `write` puts it on the page. */
export function count(key, to, write) {
  cancelAnimationFrame(key.counting)
  const from = key.counted
  if (calm || !Number.isFinite(from) || !Number.isFinite(to) || from === to) {
    key.counted = to
    return write(to)
  }
  let start
  const step = (time) => {
    start ??= time
    const t = clamp((time - start) / 460, 0, 1)
    key.counted = t < 1 ? from + (to - from) * (1 - (1 - t) ** 3) : to
    write(key.counted)
    if (t < 1) key.counting = requestAnimationFrame(step)
  }
  key.counting = requestAnimationFrame(step)
}
