import { LAB } from './links.js'
import { SYSTEMS } from './systems.js'

export default function Gallery() {
  return (
    <section className="gallery" id="systems">
      <header>
        <h2>Fifteen systems, ready to turn</h2>
        <p>
          Weather, circuits, stars and rabbits. Pick one, and it opens in the lab with every number on a fader.
        </p>
      </header>
      <ul>
        {SYSTEMS.map(({ id, name, line, big }) => (
          <li key={id} className={big ? 'big' : undefined}>
            <a href={`${LAB}#${id}`}>
              <img src={`/systems/${id}.webp`} alt="" width="960" height="720" loading="lazy" />
              <strong>{name}</strong>
              <span>{line}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
