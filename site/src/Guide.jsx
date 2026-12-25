import Footer from './Footer.jsx'
import { LAB, REPO } from './links.js'
import Mark from './Mark.jsx'

const CONTENTS = [
  ['definition', 'Definition'],
  ['examples', 'Examples'],
  ['dimension', 'Fractal dimension'],
  ['chaos', 'Fractals and chaos'],
  ['nature', 'In nature'],
  ['markets', 'In markets'],
  ['make-one', 'Make one'],
]

function Picture({ src, alt, first = false, children }) {
  return (
    <figure>
      <img src={src} alt={alt} width="720" height="540" loading={first ? 'eager' : 'lazy'} decoding="async" />
      <figcaption>{children}</figcaption>
    </figure>
  )
}

function Table({ caption, head, rows }) {
  return (
    <div className="table">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, ...cells]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {cells.map((cell, i) => (
                <td key={head[i + 1]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** What a fractal is. The measured numbers are printed by `fractal run`, so update them with the engine. */
export default function Guide() {
  return (
    <>
      <div className="legal guide" data-tone="day">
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
          <nav aria-label="On this page">
            {CONTENTS.map(([id, name]) => (
              <a key={id} href={`#${id}`}>
                {name}
              </a>
            ))}
          </nav>
          <article>
            <h1>What is a fractal?</h1>
            <p className="intro">
              A fractal is a shape that shows new detail however far you zoom in. Many fractals are self-similar, which
              means that small parts look like the whole. Their roughness is measured by a fractal dimension, which is
              often not a whole number.
            </p>
            <Picture first src="/fractals/mandelbrot.webp" alt="The Mandelbrot set in black, with a rose glow along its edge">
              The Mandelbrot set. Its edge never becomes smooth, at any magnification.
            </Picture>

            <section id="definition">
              <h2>Definition</h2>
              <p>
                Zoom in on a circle and it soon looks like a straight line. Zoom in on a fractal and it stays as
                intricate as before. Benoit Mandelbrot named these shapes in 1975, from the Latin <i>fractus</i>, broken.
              </p>
              <p>
                Mandelbrot defined a fractal as a set whose Hausdorff dimension is larger than its topological dimension.
                In plain words, it fills more space than a shape of its kind should. That definition leaves out some
                shapes that most people call fractals, so mathematicians often use a list of typical properties instead:
              </p>
              <ul>
                <li>It has detail at every scale.</li>
                <li>It is too irregular for ordinary geometry to describe.</li>
                <li>It is often self-similar, exactly or on average.</li>
                <li>It often comes from a short rule, repeated.</li>
              </ul>
            </section>

            <section id="examples">
              <h2>Examples of fractals</h2>
              <div className="pictures">
                <Picture src="/fractals/koch.webp" alt="The Koch snowflake, a six-pointed outline with ever smaller points">
                  <strong>Koch snowflake.</strong> Replace the middle third of every edge with two sides of a smaller
                  triangle, and repeat. The edge grows without limit around a finite area.
                </Picture>
                <Picture src="/fractals/sierpinski.webp" alt="The Sierpiński triangle, a triangle made of ever smaller triangles">
                  <strong>Sierpiński triangle.</strong> Remove the middle quarter of a triangle, then do the same to the
                  three triangles that remain.
                </Picture>
                <Picture src="/fractals/fern.webp" alt="The Barnsley fern, in which every leaf is a small copy of the fern">
                  <strong>Barnsley fern.</strong> Four simple transformations, chosen at random again and again, draw a
                  fern whose leaves are ferns.
                </Picture>
                <Picture src="/systems/ikeda.webp" alt="The Ikeda attractor, a spiral made of many thin layers">
                  <strong>Ikeda attractor.</strong> A model of light in an optical ring. Each layer of the spiral is made
                  of thinner layers.
                </Picture>
              </div>
              <p>
                The Mandelbrot set also has a short rule. Start at zero, then square the number and add a
                constant <i>c</i>, over and over. If the result stays bounded, <i>c</i> belongs to the set.
              </p>
            </section>

            <section id="dimension">
              <h2>Fractal dimension</h2>
              <p>
                A line has dimension 1 and a filled square has dimension 2. A fractal can lie between them. The Koch
                curve is made of 4 copies of itself, each 3 times smaller, so its dimension is log 4 / log 3, about 1.26.
              </p>
              <Table
                caption="Known dimensions"
                head={['Fractal', 'Rule', 'Dimension']}
                rows={[
                  ['Cantor set', '2 copies, 3 times smaller', '0.631'],
                  ['Koch curve', '4 copies, 3 times smaller', '1.262'],
                  ['Sierpiński triangle', '3 copies, 2 times smaller', '1.585'],
                  ['Edge of the Mandelbrot set', 'Proved by Mitsuhiro Shishikura', '2'],
                ]}
              />
              <p>
                Most fractals are not made of exact copies, so their dimension has to be measured. Box counting covers
                the shape with a grid and counts the boxes it touches. As the boxes shrink, the speed at which the count
                grows gives the dimension.
              </p>
            </section>

            <section id="chaos">
              <h2>Fractals and chaos</h2>
              <p>
                A chaotic system stretches nearby states apart and folds them back, endlessly. That leaves layers within
                layers, and the shape its motion settles on is often a fractal called a strange attractor. Chaos is about
                how a system moves, and a fractal is a shape, so either one can exist without the other.
              </p>
              <Table
                caption="Strange attractors, measured with Fractal"
                head={['Attractor', 'Box counting', 'Correlation', 'Kaplan-Yorke']}
                rows={[
                  [<a key="henon" href={`${LAB}#henon`}>Hénon</a>, '1.24', '1.20', '1.258'],
                  [<a key="ikeda" href={`${LAB}#ikeda`}>Ikeda</a>, '1.72', '1.70', '1.707'],
                  [<a key="lorenz" href={`${LAB}#lorenz`}>Lorenz</a>, '1.93', '2.06', '2.062'],
                  [<a key="halvorsen" href={`${LAB}#halvorsen`}>Halvorsen</a>, '2.01', '1.98', '2.139'],
                ]}
              />
              <p>
                The three methods define dimension differently and work from a finite number of points, so they do not
                agree exactly. The engine that measured them is <a href={REPO}>open source</a>.
              </p>
            </section>

            <section id="nature">
              <h2>Fractals in nature</h2>
              <p>
                Coastlines, river networks, lightning, trees, lungs and Romanesco broccoli all repeat their form across a
                range of sizes. The range is limited, because a real fern stops at its cells, so these are approximate
                fractals. In 1967 Mandelbrot used measurements by Lewis Fry Richardson to give the west coast of Britain
                a dimension of about 1.25. The shorter the ruler, the longer the coast.
              </p>
            </section>

            <section id="markets">
              <h2>Fractals in markets</h2>
              <p>
                Mandelbrot studied cotton prices in 1963 and found far more large moves than the bell curve allows, with a
                similar pattern over different lengths of time. Self-similarity of this kind is statistical. It describes
                how rough prices are and does not predict where they go next.
              </p>
            </section>

            <section id="make-one">
              <h2>Make a fractal yourself</h2>
              <p>
                Open the <a href={`${LAB}#henon`}>Hénon map in the lab</a>. It takes two short equations. Look closely
                and the curve is several curves, side by side. Then change a number and watch the shape change, or{' '}
                <a href="/#write">write equations of your own</a>. It is free and runs in your browser.
              </p>
            </section>
          </article>
        </main>
      </div>
      <Footer />
    </>
  )
}
