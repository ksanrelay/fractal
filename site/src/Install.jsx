import { useState } from 'react'
import { LAB, RELEASES } from './links.js'

const COMMAND = 'cargo install --git https://github.com/ksanrelay/fractal'
const USES = [
  ['fractal', 'Opens the lab in your browser. It works without a connection.'],
  ['fractal run lorenz --set rho=24', 'Runs a system without the lab and saves every number as CSV and JSON.'],
  ['fractal run my-system.fractal', 'Does the same for a file you wrote, so anyone can repeat your result.'],
]

export default function Install() {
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
    <section className="install" id="install">
      <header>
        <h2>Keep it on your machine</h2>
        <p>
          One small program for macOS, Linux and Windows. There is no account and nothing is sent anywhere.
        </p>
        <p className="actions">
          <a className="button dark" href={RELEASES}>
            Download
          </a>
          <a className="button" href={LAB}>
            Or stay in the browser
          </a>
        </p>
      </header>
      <div>
        <p className="command">
          <code>{COMMAND}</code>
          <button className="button light" onClick={copy}>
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
      </div>
    </section>
  )
}
