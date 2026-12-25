// Runs after `vite build`. Writes the finished words of every page into its HTML, so that search
// engines, link previews and visitors on slow lines have them before any script runs. Also
// writes the sitemap.

import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const HOME = 'https://fractal.ksanrelay.in'
const at = (path) => new URL(`dist/${path}`, import.meta.url)

// The modules ask about the pointer and about motion as they load. The answer here is a desktop.
globalThis.matchMedia = () => ({ matches: false })

const vite = await createServer({
  root: new URL('.', import.meta.url).pathname,
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
  logLevel: 'error',
})
try {
  const { LEGAL, render } = await vite.ssrLoadModule('/src/server.jsx')
  const { SYSTEMS } = await vite.ssrLoadModule('/src/systems.js')

  const EMPTY = '<div id="root"></div>'
  for (const page of ['', ...LEGAL]) {
    const file = at(page ? `${page}/index.html` : 'index.html')
    const html = readFileSync(file, 'utf8')
    if (!html.includes(EMPTY)) throw new Error(`No empty root in ${file.pathname}`)
    writeFileSync(file, html.replace(EMPTY, () => `<div id="root">${render(page)}</div>`))
  }

  const pictures = ['hero-large', ...SYSTEMS.map(({ id }) => `systems/${id}`)]
    .map((name) => `\n    <image:image><image:loc>${HOME}/${name}.webp</image:loc></image:image>`)
    .join('')
  const urls = ['', 'lab/', ...LEGAL.map((page) => `${page}/`)]
    .map((path) => `  <url>\n    <loc>${HOME}/${path}</loc>${path ? '' : pictures}\n  </url>`)
    .join('\n')
  writeFileSync(
    at('sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls}
</urlset>
`,
  )
} finally {
  await vite.close()
}
