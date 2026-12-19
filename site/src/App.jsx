import Footer from './Footer.jsx'
import Gallery from './Gallery.jsx'
import { GlassPage } from './glass.jsx'
import Hero from './Hero.jsx'
import Install from './Install.jsx'
import Nav from './Nav.jsx'
import Write from './Write.jsx'

export default function App() {
  return (
    <GlassPage>
      <Nav />
      <main id="top">
        <Hero />
        <Gallery />
        <Write />
        <Install />
      </main>
      <Footer />
    </GlassPage>
  )
}
