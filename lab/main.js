// The lab.

import { Client } from './client.js'
import { faders, tidy } from './faders.js'
import { GELS, find, gelFor } from './gels.js'
import { clamp } from './math.js'
import { Print } from './prints.js'
import { Sheet, pose } from './sheet.js'
import { FINISHES, Studio } from './studio.js'

const $ = (id) => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const NUDGE = 1e-6

// Three workers, so that a long measurement never holds up the picture.
const draw = new Client()
const measure = new Client()
const sweeper = new Client()

const stage = $('stage')
let studio
try {
  studio = new Studio(stage)
} catch (e) {
  $('about').textContent = `${e.message} The studio needs it to draw.`
  throw e
}
const print = new Print($('print'))

/** Everything that decides what is on screen. */
const now = {
  id: '',
  source: '',
  about: null,
  params: [],
  start: [],
  solver: 'rk4',
  step: 0.01,
  gel: GELS[0],
  tab: 'sweep',
  bank: 'params',
}
let systems = []
let sheet = null
let bank = null
let exponents = null

const state = () => ({
  source: now.source,
  params: [...now.params],
  start: [...now.start],
  solver: now.about.map ? null : now.solver,
  step: now.step,
})
const steps = () => Math.round(now.about.run / now.step)

function later(wait, f) {
  let timer
  return (...args) => {
    clearTimeout(timer)
    timer = setTimeout(() => f(...args), wait)
  }
}

let noteTimer
function note(text) {
  $('note').textContent = text
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => ($('note').textContent = ''), 2400)
}

// The picture

let motion = !calm
let growing = false
let fresh = 0
/** Asks for a few more frames, enough for the object to glide into place. */
const wake = () => (fresh = 70)

async function redraw({ grow = false, jump = false } = {}) {
  const twin = now.tab === 'twins'
  const most = 40000
  const result = twin
    ? await draw.latest('twins', { state: state(), count: steps(), nudge: NUDGE, most })
    : await draw.latest('path', { state: state(), most, nudge: 0, settle: true })
  if (!result || twin !== (now.tab === 'twins')) return
  const beads = now.about.map
  const { stops } = now.gel
  if (twin) {
    const other = now.gel.id === 'chrome' ? find('ember') : find('chrome')
    studio.show([{ points: result.a, stops, beads }, { points: result.b, stops: other.stops, beads }], { jump })
    print.twins({ gaps: result.gaps, step: now.about.map ? 1 : now.step, rate: exponents?.exponents[0], name: now.about.map ? 'iterations' : 'time' })
    now.gaps = result.gaps
  } else {
    if (result.length < 6) note('The orbit leaves at once. Try other values.')
    studio.show([{ points: result, stops, beads }], { jump })
  }
  if (grow && !calm) {
    studio.grown = 0
    growing = true
  }
  wake()
}

let before = 0
let sway = 0
function frame(time) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, (time - before) / 1000)
  before = time
  if (growing) {
    // Begin slowly enough to follow by eye, then speed up.
    const slow = now.tab === 'twins' ? 0.07 : 0.16
    studio.grown = Math.min(1, studio.grown + dt * slow * (0.12 + studio.grown * 3))
    growing = studio.grown < 1
  }
  if (motion && !holding) {
    if (studio.flat) {
      sway += dt * 0.35
      studio.angle = pose(now.id)[0] + Math.sin(sway) * 0.4
    } else {
      studio.angle += dt * 0.16
    }
    studio.head = growing ? -1 : ((studio.head < 0 ? 0 : studio.head) + dt * 0.022) % 1.03
  }
  if (!(motion || growing || holding || fresh-- > 0) || document.hidden) return
  studio.resize()
  studio.render()
}

let holding = false
stage.onpointerdown = (e) => {
  holding = true
  stage.setPointerCapture(e.pointerId)
}
stage.onpointermove = (e) => {
  if (!holding) return
  studio.angle -= e.movementX * 0.008
  studio.tilt = clamp(studio.tilt + e.movementY * 0.005, 0.02, 1.3)
}
stage.onpointerup = stage.onpointercancel = () => {
  holding = false
  wake()
}
stage.addEventListener(
  'wheel',
  (e) => {
    // On a small screen the page itself scrolls, so zoom only with a pinch there.
    if (getComputedStyle(document.body).overflow !== 'hidden' && !e.ctrlKey) return
    e.preventDefault()
    studio.distance = clamp(studio.distance * Math.exp(e.deltaY * 0.0012), 2.6, 12)
    wake()
  },
  { passive: false },
)
stage.onkeydown = (e) => {
  const move = { ArrowLeft: [0.1, 0], ArrowRight: [-0.1, 0], ArrowUp: [0, 0.06], ArrowDown: [0, -0.06] }[e.key]
  if (move) {
    e.preventDefault()
    studio.angle += move[0]
    studio.tilt = clamp(studio.tilt + move[1], 0.02, 1.3)
  } else if (e.key === '+' || e.key === '=') studio.distance = clamp(studio.distance * 0.92, 2.6, 12)
  else if (e.key === '-') studio.distance = clamp(studio.distance * 1.08, 2.6, 12)
  wake()
}
new ResizeObserver(() => {
  wake()
  repaint()
}).observe(stage)

// The readout

function explain({ verdict, chaotic, exponents: all }) {
  const unit = now.about.map ? 'iterations' : 'time units'
  if (verdict === 'Escapes') return 'The orbit runs away and does not come back.'
  if (chaotic) {
    const time = Math.LN10 / all[0]
    return `A small difference grows tenfold every ${time < 10 ? time.toFixed(1) : Math.round(time)} ${unit}.`
  }
  if (verdict === 'Comes to rest') return 'Every nearby start ends at the same point.'
  if (verdict === 'Quasiperiodic') return 'It never repeats, yet nearby starts stay close.'
  return 'Nearby starts settle into the same rhythm.'
}

const judge = later(60, async () => {
  // A quick estimate first, then a careful one.
  for (const most of [15000, now.about.map ? 200000 : clamp(steps() * 4, 100000, 300000)]) {
    const asked = JSON.stringify(state())
    const found = await measure.latest('exponents', { state: state(), steps: most })
    if (!found || asked !== JSON.stringify(state())) return
    exponents = found
    $('verdict').textContent = found.verdict
    $('meaning').textContent = explain(found)
    const top = Math.max(...found.exponents.map(Math.abs), 1e-9)
    $('exponents').replaceChildren(
      ...found.exponents.map((l) => {
        const row = document.createElement('div')
        row.className = 'exponent'
        const bar = document.createElement('i')
        // A square root keeps small exponents visible beside large ones.
        const wide = Math.sqrt(Math.abs(l) / top) * 50
        bar.style.setProperty('--wide', `${wide}%`)
        bar.style.setProperty('--from', `${l < 0 ? 50 - wide : 50}%`)
        bar.style.setProperty('--tone', l > 0 ? 'var(--gel-2)' : '#8b8f94')
        const number = document.createElement('span')
        const text = l.toFixed(Math.abs(l) >= 10 ? 2 : 3)
        number.textContent = Number(text) === 0 ? '0.000' : text.replace('-', '−')
        row.append(bar, number)
        return row
      }),
    )
    $('size').replaceChildren()
    if (found.size) {
      const b = document.createElement('b')
      b.textContent = found.size.toFixed(2)
      $('size').append('Kaplan-Yorke dimension ', b)
    }
    if (now.tab === 'twins') repaint()
  }
})
