import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'

/** Brings a page to life. The finished site already holds its HTML, the development server does not. */
export function mount(page) {
  const root = document.getElementById('root')
  const app = <StrictMode>{page}</StrictMode>
  if (root.firstChild) hydrateRoot(root, app)
  else createRoot(root).render(app)
}
