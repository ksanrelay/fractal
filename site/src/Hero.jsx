import { useRef } from 'react'
import { usePane } from './glass.jsx'
import { LAB } from './links.js'

/** At least a billion steps of the Clifford map with the values it has in the lab, turned upright. */
export default function Hero() {
  const pane = useRef(null)
  usePane(pane)
  return (
    <section className="hero" data-tone="night">
      <img
        src="/hero.webp"
        srcSet="/hero.webp 1140w, /hero-large.webp 2160w"
        sizes="(min-width: 761px) and (min-aspect-ratio: 1/1) 80vh, 88vw"
        width="1140"
        height="1359"
        fetchPriority="high"
        alt="The Clifford map: thin folded veils of rose light."
        data-ink
        data-lens
      />
      <div className="pitch">
        <h1 data-ink>The mathematics of chaos</h1>
        <p data-ink>An open-source simulator for chaos theory and nonlinear dynamics. This is two equations, run a billion times.</p>
        <div className="actions under-nav">
          <canvas ref={pane} className="pane" aria-hidden="true" />
          <a className="solid" href={LAB}>
            Open the lab
          </a>
          <a className="button" data-glass="button" href={`${LAB}#clifford`}>
            Explore this shape
          </a>
        </div>
      </div>
    </section>
  )
}
