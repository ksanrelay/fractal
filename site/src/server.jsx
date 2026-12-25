import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import App from './App.jsx'
import { DOCUMENTS } from './documents.jsx'
import Guide from './Guide.jsx'
import LegalPage from './LegalPage.jsx'

export const LEGAL = Object.keys(DOCUMENTS)

const PAGES = { '': <App />, fractals: <Guide /> }

/** The HTML of one page. The landing page has the empty name. */
export const render = (page) => renderToString(<StrictMode>{PAGES[page] ?? <LegalPage page={page} />}</StrictMode>)
