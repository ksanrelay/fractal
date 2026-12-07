import Lenis from 'lenis'
import { useEffect } from 'react'
import Gallery from './Gallery.jsx'
import Hero from './Hero.jsx'
import Install from './Install.jsx'
import { FIRM, GUIDE, LAB, REPO } from './links.js'
import Mark from './Mark.jsx'
import Write from './Write.jsx'
import Zoom from './Zoom.jsx'

export default function App() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lenis = new Lenis({ autoRaf: true, anchors: true })
    return () => lenis.destroy()
  }, [])

  return (
    <>
      <nav className="nav" aria-label="Main">
        <a className="brand" href="#top">
          <Mark />
          Fractal
        </a>
        <div>
          <a href="#systems">Systems</a>
          <a href="#install">Install</a>
          <a href={REPO}>GitHub</a>
          <a className="button" href={LAB}>
            Open the lab
          </a>
        </div>
      </nav>
      <main id="top">
        <Hero />
        <Gallery />
        <Zoom />
        <Write />
        <Install />
      </main>
      <footer className="footer">
        <p>
          Made by <a href={FIRM}>Ksan Relay</a>, an independent quantitative finance firm.
        </p>
        <p>
          <a href={REPO}>Source code</a>
          <a href={GUIDE}>Language guide</a>
          <a href={`${REPO}/blob/main/LICENSE`}>MIT license</a>
        </p>
      </footer>
    </>
  )
}
