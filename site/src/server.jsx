import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import App from './App.jsx'
import { DOCUMENTS } from './documents.jsx'
import LegalPage from './LegalPage.jsx'

export const LEGAL = Object.keys(DOCUMENTS)

/** The HTML of one page. The landing page has the empty name. */
export const render = (page) => renderToString(<StrictMode>{page ? <LegalPage page={page} /> : <App />}</StrictMode>)
