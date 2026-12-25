import { FIRM, GUIDE, LAB, LICENSE, LINKEDIN, RELEASES, REPO } from './links.js'

const COLUMNS = [
  [
    'Fractal',
    [
      ['Open the lab', LAB],
      ['What is a fractal?', '/fractals/'],
      ['Download', RELEASES],
      ['Language guide', GUIDE],
      ['Source code', REPO],
    ],
  ],
  [
    'Ksan Relay',
    [
      ['About', `${FIRM}/about`],
      ['Research', `${FIRM}/research`],
      ['Open source', `${FIRM}/open-source`],
      ['Contact', `${FIRM}/contact`],
      ['LinkedIn', LINKEDIN],
    ],
  ],
  [
    'Legal',
    [
      ['Privacy policy', '/privacy/'],
      ['Terms of use', '/terms/'],
      ['Disclaimer', '/disclaimer/'],
      ['MIT license', LICENSE],
    ],
  ],
]

/** The mark of the firm. */
function Relay() {
  return (
    <svg viewBox="-256 -256 512 512" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="22">
        <path d="M-206.9 -62 A216 216 0 0 1 206.9 -62" />
        <path d="M-206.9 62 A216 216 0 0 0 -48 210.6" />
        <path d="M48 210.6 A216 216 0 0 0 206.9 62" />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M-200 0 H-143 C-108 0 -82 -78 -54 -78 C-26 -78 -16 -34 0 0 C16 34 26 78 54 78 C82 78 108 0 143 0 H200"
        />
      </g>
      <g fill="currentColor">
        <circle cx="-216" cy="0" r="34" />
        <circle cx="216" cy="0" r="34" />
      </g>
    </svg>
  )
}

export default function Footer() {
  return (
    <footer className="footer" data-tone="night">
      <div className="footer-top">
        <a className="firm" href={FIRM}>
          <Relay />
          <strong>Ksan Relay</strong>
          <span>Fractal is made and released by Ksan Relay, an independent quantitative finance firm.</span>
        </a>
        <nav aria-label="Footer">
          {COLUMNS.map(([title, links]) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(([text, to]) => (
                  <li key={text}>
                    <a href={to}>{text}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="footer-end">
        <p>
          Fractal is a tool for research and learning. Nothing here is investment advice. Ksan Relay trades only its own
          capital and does not accept or manage money for others.
        </p>
        <p>© 2026 Ksan Relay. Code under the MIT license.</p>
      </div>
    </footer>
  )
}
