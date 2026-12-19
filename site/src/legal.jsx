import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Footer from './Footer.jsx'
import { LAB } from './links.js'
import Mark from './Mark.jsx'
import { DOCUMENTS } from './documents.jsx'
import './style.css'

const NAMES = Object.keys(DOCUMENTS)
const here = document.body.dataset.page
const { title, intro, sections } = DOCUMENTS[here]
const anchor = (text) => text.toLowerCase().replace(/[^a-z]+/g, '-')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <div className="legal" data-tone="day">
      <header>
        <a className="brand" href="/">
          <Mark />
          Fractal
        </a>
        <a className="solid" href={LAB}>
          Open the lab
        </a>
      </header>
      <main>
        <nav aria-label="Legal documents">
          {NAMES.map((name) => (
            <a key={name} href={`/${name}/`} aria-current={name === here ? 'page' : undefined}>
              {DOCUMENTS[name].title}
            </a>
          ))}
        </nav>
        <article>
          <h1>{title}</h1>
          <p className="date">
            Last updated <time dateTime="2026-12-23">23 December 2026</time>
          </p>
          <p className="intro">{intro}</p>
          {sections.map(([name, body]) => (
            <section key={name} id={anchor(name)}>
              <h2>{name}</h2>
              {body}
            </section>
          ))}
        </article>
      </main>
    </div>
    <Footer />
  </StrictMode>,
)
