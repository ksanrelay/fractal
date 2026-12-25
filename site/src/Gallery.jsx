import { LAB } from './links.js'
import { SYSTEMS } from './systems.js'

export default function Gallery() {
  return (
    <section className="gallery" id="systems" data-tone="day">
      <header>
        <h2 data-ink>Fifteen dynamical systems included</h2>
        <p data-ink>
          Ten flows and five maps from physics, engineering and mathematics. Open one in the lab to change its equations,
          measure its Lyapunov exponents and plot its bifurcation diagram.
        </p>
      </header>
      <ul>
        {SYSTEMS.map(({ id, name, line }) => (
          <li key={id}>
            <a href={`${LAB}#${id}?room=white`}>
              <img src={`/systems/${id}.webp`} alt={`${name}, plotted in Fractal`} width="720" height="540" loading="lazy" decoding="async" data-ink data-lens />
              <strong data-ink>{name}</strong>
              <span data-ink>{line}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
