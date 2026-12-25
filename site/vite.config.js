import { cpSync, createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const PAGES = ['.', 'fractals', 'privacy', 'terms', 'disclaimer']
const lab = fileURLToPath(new URL('../lab', import.meta.url))
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
}

/** Serves the lab at /lab, exactly as it is, both here and in the finished site. */
const serveLab = {
  name: 'lab',
  configureServer(server) {
    server.middlewares.use('/lab/', (req, res, next) => {
      const path = decodeURIComponent(req.url.split('?')[0])
      const file = join(lab, path === '/' ? 'index.html' : path)
      if (!file.startsWith(lab) || !existsSync(file) || !statSync(file).isFile()) return next()
      res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
      createReadStream(file).pipe(res)
    })
  },
  writeBundle({ dir }) {
    cpSync(lab, join(dir, 'lab'), { recursive: true })
  },
}

export default defineConfig({
  plugins: [react(), serveLab],
  resolve: { alias: { '@lab': lab } },
  server: { fs: { allow: ['..'] } },
  worker: { format: 'es' },
  // Fonts and the engine stay as files, so that the page and the lab can share a cache.
  build: {
    assetsInlineLimit: 0,
    rollupOptions: { input: PAGES.map((page) => fileURLToPath(new URL(`${page}/index.html`, import.meta.url))) },
  },
})
