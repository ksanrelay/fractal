import { LAB } from './links.js'

/** At least a billion steps of the Clifford map with the values it has in the lab, turned upright. */
export default function Hero() {
  return (
    <section className="hero" data-tone="night">
      <img
        src="/hero.webp"
        srcSet="/hero.webp 1140w, /hero-large.webp 2160w"
        sizes="(min-width: 761px) and (min-aspect-ratio: 1/1) 80vh, 88vw"
        width="1140"
        height="1359"
        alt="The Clifford map: thin folded veils of rose light."
        data-ink
        data-lens
      />
      <div className="pitch">
        <h1 data-ink>Find where order ends</h1>
        <p data-ink>An open-source laboratory for chaos. This is two equations, repeated a billion times.</p>
        <div className="actions under-nav">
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
