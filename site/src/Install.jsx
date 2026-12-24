import { useRef, useState } from 'react'
import { usePane } from './glass.jsx'
import { LAB, RELEASES } from './links.js'
import { touch } from './rest.js'

const COMMAND = 'cargo install --git https://github.com/ksanrelay/fractal'
const USES = [
  ['fractal', 'Opens the lab.'],
  ['fractal run lorenz --set rho=24', 'Runs a system and saves the results as CSV and JSON.'],
  ['fractal run my-system.fractal', 'Runs a file you wrote. The same file always gives the same result.'],
]

export default function Install() {
  const pane = useRef(null)
  usePane(pane)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(COMMAND)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // The command is plain text, so it can still be selected by hand.
    }
  }
  return (
    <section className="install" id="install" data-tone="night">
      {touch && <canvas ref={pane} className="pane" aria-hidden="true" />}
      <div className="light" data-liquid="fade" aria-hidden="true" />
      <div className="install-panel under-nav" data-glass="panel">
        <header>
          <h2>Run it locally</h2>
          <p>One program for macOS, Linux and Windows. It works offline, needs no account and sends nothing.</p>
        </header>
        <p className="command">
          <code>{COMMAND}</code>
          <button className="solid small" onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </p>
        <dl>
          {USES.map(([command, text]) => (
            <div key={command}>
              <dt>
                <code>{command}</code>
              </dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <p className="actions">
          <a className="solid" href={RELEASES}>
            Download
          </a>
          <a className="button" data-glass="button" href={LAB}>
            Use it in the browser
          </a>
        </p>
      </div>
    </section>
  )
}
