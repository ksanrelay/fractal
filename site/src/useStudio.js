import { useEffect, useRef, useState } from 'react'
import { Studio } from '@lab/studio.js'

/**
 * Keeps a studio running on a canvas while it is on screen.
 * `tick(studio, dt)` runs before each frame. Returns the studio, or null until it is ready.
 */
export function useStudio(canvas, options, tick) {
  const [studio, setStudio] = useState(null)
  const step = useRef(tick)
  useEffect(() => {
    step.current = tick
  })

  useEffect(() => {
    let made
    try {
      made = new Studio(canvas.current, options)
    } catch {
      // Without WebGL 2 the words still stand on their own.
      return
    }
    setStudio(made)
    let seen = false
    let frame = 0
    let before = 0
    const loop = (time) => {
      const dt = Math.min(0.05, (time - before) / 1000)
      before = time
      step.current?.(made, dt)
      made.resize()
      made.render()
      frame = seen ? requestAnimationFrame(loop) : 0
    }
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting
      if (seen && !frame) frame = requestAnimationFrame(loop)
    })
    watch.observe(canvas.current)
    return () => {
      seen = false
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
    // The studio is made once per canvas.
  }, [])
  return studio
}
