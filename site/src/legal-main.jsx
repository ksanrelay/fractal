import LegalPage from './LegalPage.jsx'
import { mount } from './mount.jsx'
import './style.css'

mount(<LegalPage page={document.body.dataset.page} />)
