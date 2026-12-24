import { LAB } from './links.js'
import { SYSTEMS } from './systems.js'

export default function Gallery() {
  return (
    <section className="gallery" id="systems" data-tone="day">
      <header>
        <h2 data-ink>Fifteen systems included</h2>
        <p data-ink>
          Ten flows and five maps from physics, engineering and mathematics. Each opens in the lab with its equations,
          sliders and measurements ready.
        </p>
      </header>
      <ul>
        {SYSTEMS.map(({ id, name, line }) => (
          <li key={id}>
            <a href={`${LAB}#${id}?room=white`}>
              <img src={`/systems/${id}.webp`} alt="" width="720" height="540" loading="lazy" decoding="async" data-ink data-lens />
              <strong data-ink>{name}</strong>
              <span data-ink>{line}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
