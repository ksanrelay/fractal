import { useEffect, useState } from 'react'
import { LAB, REPO } from './links.js'
import Mark from './Mark.jsx'

export default function Nav() {
  const [tone, setTone] = useState('night')
  const [away, setAway] = useState(false)
  useEffect(() => {
    // The bar takes the tone of the section below it.
    const look = () => {
      const under = [...document.querySelectorAll('section[data-tone]')].find((s) => {
        const r = s.getBoundingClientRect()
        return r.top <= 44 && r.bottom > 44
      })
      setTone(under?.dataset.tone ?? 'night')
      // The footer has its own links, so the bar leaves it alone.
      setAway(document.querySelector('.footer-top').getBoundingClientRect().top < 90)
      // Fields cannot be drawn on the canvas, so they are cut off where the bar begins. On a
      // phone the bar has its own canvas, which covers them.
      if (document.documentElement.classList.contains('roams')) return
      for (const el of document.querySelectorAll('.under-nav')) {
        const hidden = Math.max(0, 76 - el.getBoundingClientRect().top)
        el.style.clipPath = hidden ? `inset(${hidden}px 0 0 0)` : ''
      }
    }
    look()
    addEventListener('scroll', look, { passive: true })
    addEventListener('resize', look)
    return () => {
      removeEventListener('scroll', look)
      removeEventListener('resize', look)
    }
  }, [])
  return (
    <nav className={away ? 'nav away' : 'nav'} aria-label="Main" data-tone={tone} data-glass="nav">
      <canvas data-bar aria-hidden="true" />
      <a className="brand" href="#top">
        <Mark />
        Fractal
      </a>
      <div className="nav-links">
        <a href="#systems">Systems</a>
        <a href="#write">Equations</a>
        <a href="#install">Install</a>
        <a href={REPO}>GitHub</a>
      </div>
      <a className="solid" href={LAB}>
        Open the lab
      </a>
    </nav>
  )
}
