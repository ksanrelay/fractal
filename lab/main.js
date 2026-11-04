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
