import Gallery from './Gallery.jsx'
import { GlassPage, Lens } from './glass.jsx'
import Hero from './Hero.jsx'
import Install from './Install.jsx'
import { FIRM, GUIDE, REPO } from './links.js'
import Method from './Method.jsx'
import Nav from './Nav.jsx'
import Write from './Write.jsx'
import Zoom from './Zoom.jsx'

export default function App() {
  return (
    <GlassPage>
      <Nav />
      <main id="top">
        <Hero />
        <Method />
        <Gallery />
        <Zoom />
        <Write />
        <Install />
      </main>
      <footer className="footer" data-tone="night">
        <p>
          Made by <a href={FIRM}>Ksan Relay</a>, an independent quantitative finance firm.
        </p>
        <p>
          <a href={REPO}>Source code</a>
          <a href={GUIDE}>Language guide</a>
          <a href={`${REPO}/blob/main/LICENSE`}>MIT license</a>
        </p>
      </footer>
      <Lens />
    </GlassPage>
  )
}
