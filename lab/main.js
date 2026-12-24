// The lab.

import { Client } from './client.js'
import { calm, count, cross, pull, resize } from './ease.js'
import { GELS, find } from './gels.js'
import { Glass } from './glass.js'
import { clamp } from './math.js'
import { Print } from './prints.js'
import { Sheet, pose } from './sheet.js'
import { sliders, tidy } from './sliders.js'
import { FINISHES, Studio } from './studio.js'

const $ = (id) => document.getElementById(id)
const NUDGE = 1e-6

// Three workers, so that a long measurement never holds up the picture.
const draw = new Client()
const measure = new Client()
const sweeper = new Client()

const hold = $('hold')
let glass
let studio
try {
  glass = new Glass($('stage'))
  studio = new Studio(glass.gl)
} catch (e) {
  $('about').textContent = `${e.message} The lab needs it to draw.`
  throw e
}
const print = new Print($('print'), $('print-past'))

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
  day: false,
  shown: [],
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
  $('note').classList.add('on')
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => $('note').classList.remove('on'), 2400)
}

// The picture

let motion = !calm
let growing = false
let fresh = 0
/** Asks for frames for a little longer, enough for everything to glide into place. */
const wake = (time = 1.4) => (fresh = Math.max(fresh, time))

/** Where the camera is going. The studio follows it, so no movement starts or stops at once. */
const want = { angle: studio.angle, tilt: studio.tilt, distance: studio.distance }
/** How fast the orbit still turns after a drag. */
let spin = 0
/** How much of its own turning speed the orbit has, from 0 to 1. */
let pace = 0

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
    const other = now.gel.id === 'silver' ? find('rose') : find('silver')
    now.shown = [{ points: result.a, stops, beads }, { points: result.b, stops: other.stops, beads }]
    glass.dissolve(grow ? 0.8 : 0.4)
    studio.show(now.shown, { jump })
    now.gaps = result.gaps
    onPaper(paintTwins)
  } else {
    if (result.length < 6) note('The orbit leaves at once. Try other values.')
    now.shown = [{ points: result, stops, beads }]
    glass.dissolve(grow ? 0.8 : 0.4)
    studio.show(now.shown, { jump })
    resize($('readout'), facts)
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
  const dt = Math.min(0.05, Math.max(0, time - before) / 1000)
  before = time
  if (growing) {
    // Begin slowly enough to follow by eye, then speed up.
    const slow = now.tab === 'twins' ? 0.07 : 0.16
    studio.grown = Math.min(1, studio.grown + dt * slow * (0.12 + studio.grown * 3))
    growing = studio.grown < 1
  }
  pace += ((motion && !holding ? 1 : 0) - pace) * pull(5, dt)
  if (pace < 0.002) pace = 0
  if (studio.flat) {
    sway += dt * 0.35 * pace
    want.angle += Math.cos(sway) * 0.14 * dt * pace
  } else {
    want.angle += dt * 0.16 * pace
  }
  if (!holding) {
    want.angle += spin * dt
    spin *= 1 - pull(3, dt)
    if (Math.abs(spin) < 0.004) spin = 0
  }
  let far = 0
  for (const key in want) {
    const gap = want[key] - studio[key]
    studio[key] += calm ? gap : gap * pull(13, dt)
    far = Math.max(far, Math.abs(gap))
  }
  studio.shine += ((motion ? 1 : 0) - studio.shine) * pull(6, dt)
  if (growing || studio.shine < 0.01) studio.head = -1
  else studio.head = ((studio.head < 0 ? 0 : studio.head) + dt * 0.022) % 1.03
  const moved = glass.follow()
  const { rolling } = glass
  if (!rolling) fresh -= dt
  // On a small screen the picture can be scrolled out of the window. Then its motion can wait.
  const shown = !glass.roams || hold.getBoundingClientRect().bottom > 0
  const moving = shown && (pace || spin || far > 2e-4 || growing)
  if (document.hidden || !(moved || (!rolling && (moving || holding || glass.busy || fresh > 0)))) return
  glass.frame(dt)
}

/** The orbit sits in the middle of the space that the panels leave free. */
glass.scenes.add((target, ratio, dt) => {
  const { innerWidth: w, innerHeight: h } = window
  const roomy = w > 1120 && h > 640
  const { width, height } = glass.canvas
  if (roomy) {
    const low = $('prints').getBoundingClientRect().top
    const { left, right } = $('prints').getBoundingClientRect()
    studio.shift = [(left + right) / w - 1, 1 - (low + 40) / h]
    studio.render({ x: 0, y: 0, w: width, h: height }, target, dt)
  } else {
    // On a small screen the picture scrolls away with the page.
    const tall = Math.round(hold.offsetHeight * ratio)
    const gone = Math.round((scrollY - glass.lead) * ratio)
    if (gone >= tall) return
    studio.shift = [0, 0]
    studio.render({ x: 0, y: height - tall + gone, w: width, h: tall }, target, dt)
  }
})
addEventListener('pointermove', () => wake(0.3))
if (!glass.roams) addEventListener('scroll', () => wake(0.3), { passive: true })

let holding = false
let moved = 0
hold.onpointerdown = (e) => {
  holding = true
  spin = 0
  moved = e.timeStamp
  hold.setPointerCapture(e.pointerId)
}
hold.onpointermove = (e) => {
  if (!holding) return
  const turn = -e.movementX * 0.008
  const time = Math.max(0.004, (e.timeStamp - moved) / 1000)
  moved = e.timeStamp
  spin += (clamp(turn / time, -5, 5) - spin) * 0.35
  want.angle += turn
  want.tilt = clamp(want.tilt + e.movementY * 0.005, 0.02, 1.3)
}
hold.onpointerup = hold.onpointercancel = (e) => {
  holding = false
  // A hand that stopped before letting go does not throw the orbit.
  if (calm || e.timeStamp - moved > 90) spin = 0
  wake()
}
hold.addEventListener(
  'wheel',
  (e) => {
    // On a small screen the page itself scrolls, so zoom only with a pinch there.
    if (getComputedStyle(document.body).overflow !== 'hidden' && !e.ctrlKey) return
    e.preventDefault()
    want.distance = clamp(want.distance * Math.exp(e.deltaY * 0.0012), 2.6, 12)
    wake()
  },
  { passive: false },
)
hold.onkeydown = (e) => {
  const move = { ArrowLeft: [0.16, 0], ArrowRight: [-0.16, 0], ArrowUp: [0, 0.09], ArrowDown: [0, -0.09] }[e.key]
  if (move) {
    e.preventDefault()
    want.angle += move[0]
    want.tilt = clamp(want.tilt + move[1], 0.02, 1.3)
  } else if (e.key === '+' || e.key === '=') want.distance = clamp(want.distance * 0.9, 2.6, 12)
  else if (e.key === '-') want.distance = clamp(want.distance * 1.1, 2.6, 12)
  wake()
}
new ResizeObserver(() => {
  wake()
  repaint()
}).observe($('print'))

// The readout

function explain({ verdict, chaotic, exponents: all }) {
  const unit = now.about.map ? 'iterations' : 'time units'
  if (verdict === 'Escapes') return 'The orbit runs away and does not come back.'
  if (chaotic) {
    const time = Math.LN10 / all[0]
    return `A small difference grows tenfold every ${time < 10 ? time.toFixed(1) : Math.round(time)} ${unit}.`
  }
  if (verdict === 'Periodic, unstable') return `The path closes, but a small push off it grows tenfold every ${(Math.LN10 / all[0]).toFixed(1)} ${unit}.`
  if (verdict === 'Comes to rest') return 'Every nearby start ends at the same point.'
  if (verdict === 'Quasiperiodic') return 'It never repeats, yet nearby starts stay close.'
  return 'Nearby starts settle into the same rhythm.'
}

/** Steps after which the numbers are shown. The last one is where `fractal run` stops too. */
const STAGES = [15000, 100000, 500000, 2000000]

let trial = 0
const judge = later(60, async () => {
  const mine = ++trial
  // Short pieces, so that a section or a new value never waits long.
  for (let done = 0; done < STAGES.at(-1); ) {
    const goal = STAGES.find((s) => s > done)
    const steps = Math.min(goal - done, 100000)
    const found = await measure.ask('exponents', { state: state(), steps, fresh: done === 0 })
    if (mine !== trial) return
    done += steps
    if (found.verdict === 'Escapes') done = STAGES.at(-1)
    else if (done < goal) continue
    exponents = found
    resize($('readout'), () => {
      cross($('verdict'), () => ($('verdict').textContent = found.verdict))
      cross($('meaning'), () => ($('meaning').textContent = explain(found)))
      bars(found.exponents)
      facts()
    })
    if (now.tab === 'twins') repaint()
    wake()
  }
})

/** One bar for each exponent. Bars stay from one system to the next, and glide. */
function bars(all) {
  const box = $('exponents')
  const top = Math.max(...all.map(Math.abs), 1e-9)
  while (box.children.length > all.length) box.lastChild.remove()
  all.forEach((l, i) => {
    let row = box.children[i]
    if (!row) {
      row = document.createElement('div')
      row.className = 'exponent'
      row.append(document.createElement('i'), document.createElement('span'))
      row.style.cssText = '--wide:0%;--from:50%;--tone:var(--soft)'
      box.append(row)
      // Lets the browser see the empty bar first, so that it can grow.
      row.getBoundingClientRect()
    }
    // A square root keeps small exponents visible beside large ones.
    const wide = Math.sqrt(Math.abs(l) / top) * 50
    row.style.setProperty('--wide', `${wide}%`)
    row.style.setProperty('--from', `${l < 0 ? 50 - wide : 50}%`)
    row.style.setProperty('--tone', l > 0 ? 'var(--accent)' : 'var(--soft)')
    const digits = Math.abs(l) >= 10 ? 2 : 3
    count(row, l, (v) => {
      const text = v.toFixed(digits)
      row.lastChild.textContent = Number(text) === 0 ? '0.000' : text.replace('-', '−')
    })
  })
}

/** Numbers worth knowing about the run on screen. */
function facts() {
  const { about } = now
  const points = now.shown[0]?.points.length / 3
  const all = exponents?.exponents
  const sum = all?.reduce((a, b) => a + b, 0)
  const space = ['Length', 'Area'][about.vars.length - 1] ?? 'Volume'
  const rows = [
    // Where volumes do not shrink there is no attractor, and so no dimension to give.
    ...(exponents && exponents.size === null ? [] : [['Kaplan-Yorke dimension', exponents?.size ?? null, (v) => v.toFixed(3)]]),
    about.map
      ? [`${space} factor per step`, all?.length ? Math.exp(sum) : null, (v) => v.toFixed(3)]
      : [`${space} growth rate`, all?.length ? sum : null, (v) => (Math.abs(v) < 5e-4 ? '0' : v.toFixed(3).replace('-', '−'))],
    ...(about.map ? [] : [['Time step', now.step, String]]),
    [about.map ? 'Iterations' : 'Points on the orbit', points || null, (v) => Math.round(v).toLocaleString('en')],
  ]
  const box = $('facts')
  const names = rows.map((r) => r[0]).join()
  if (box.dataset.names !== names) {
    cross(box, () => {
      box.dataset.names = names
      box.replaceChildren(
        ...rows.flatMap(([name]) => {
          const dt = document.createElement('dt')
          dt.textContent = name
          return [dt, document.createElement('dd')]
        }),
      )
    })
  }
  rows.forEach(([, value, write], i) => {
    const dd = box.children[i * 2 + 1]
    // A step is a setting, not a measurement, so it does not count up.
    if (write === String) dd.textContent = write(value)
    else if (value === null) {
      cancelAnimationFrame(dd.counting)
      if (!dd.textContent) dd.textContent = '–'
    } else count(dd, value, (v) => (dd.textContent = write(v)))
  })
}

// The prints

const sweep = { param: 0, watch: 0, from: 0, to: 1, home: [0, 1], columns: [], key: '', select: null }
const plane = { var: 0, value: 0, own: true }
let crossings = null
let sizes = null

let waiting
/** Draws a new print over the old one, which fades. */
function onPaper(draw) {
  clearTimeout(waiting)
  print.soften()
  draw()
  mark()
}

/** Keeps the old print until the new one is ready, and says so if that takes long. */
function expect() {
  clearTimeout(waiting)
  waiting = setTimeout(() => onPaper(() => print.say('Computing')), 500)
}

/** Puts the line at the current value of the parameter that is swept. */
function mark() {
  const line = $('marker')
  const { area } = print
  const at = now.params[sweep.param]
  const on = now.tab === 'sweep' && area && at >= area.from && at <= area.to
  line.classList.toggle('on', Boolean(on))
  if (!on) return
  line.style.height = `${$('print').clientHeight - 25 - area.top}px`
  line.style.translate = `${area.left + ((at - area.from) / (area.to - area.from)) * (area.right - area.left)}px ${area.top}px`
}

function paintTwins() {
  print.twins({ gaps: now.gaps, step: now.about.map ? 1 : now.step, rate: exponents?.exponents[0], name: now.about.map ? 'iterations' : 'time' })
}

function paintSweep() {
  if (!now.about.params.length) return onPaper(() => print.say('Add a param in Equations to sweep it'))
  // Nothing has arrived yet. Leave the last print where it is.
  if (!sweep.columns.some(Boolean)) return
  clearTimeout(waiting)
  if (sweep.turn) print.soften()
  sweep.turn = false
  print.sweep({
    ...sweep,
    name: now.about.params[sweep.param].name,
    watch: now.about.vars[sweep.watch],
    growth: true,
  })
  mark()
}

function runSweep() {
  if (!now.about.params.length) return paintSweep()
  const { param, watch, from, to } = sweep
  const rest = state()
  rest.params[param] = 0
  // Moving the swept slider only moves the marker, so there is nothing to redo.
  const key = JSON.stringify([rest, param, watch, from, to])
  if (key === sweep.key) return paintSweep()
  sweep.key = key
  const columns = now.about.map ? 720 : 300
  const old = sweep.columns
  sweep.columns = new Array(columns).fill(null)
  sweep.turn = true
  let count = 0
  sweeper.sweep(
    { state: state(), param, from, to, watch, columns, count: now.about.map ? 160 : 70, steps: now.about.map ? 3000 : 12000 },
    (part, done) => {
      for (const c of part) sweep.columns[c.i] = c
      count += part.length
      // Keep the previous picture until the new one has a shape.
      if (now.tab === 'sweep' && (done || !old.length || count > columns / 16)) paintSweep()
    },
  )
}

async function runSection() {
  const { about } = now
  if (about.map) {
    // A map is already a section, so show its points directly.
    const points = await measure.latest('rows', { state: state() })
    if (!points) return
    const wide = about.vars.length + 1
    const count = Math.min(points.length / wide - 1, 24000)
    const flat = new Float32Array(Math.max(0, count) * 2)
    for (let i = 0; i < count; i++) {
      flat[i * 2] = points[i * wide + 1]
      flat[i * 2 + 1] = about.vars.length > 1 ? points[i * wide + 2] : points[(i + 1) * wide + 1]
    }
    crossings = { points: flat, across: about.vars[0], up: about.vars[1] ?? `next ${about.vars[0]}` }
  } else {
    const points = await measure.latest('crossings', {
      state: state(),
      plane: plane.own ? null : { var: plane.var, value: plane.value },
      count: 4000,
      limit: 3000000,
    })
    if (!points) return
    const wide = about.vars.length
    const beat = plane.own && about.section?.every
    const shown = about.vars.map((_, i) => i).filter((i) => beat || i !== plane.var)
    const [a, b] = [shown[0] ?? 0, shown[1] ?? shown[0] ?? 0]
    const flat = new Float32Array((points.length / wide) * 2)
    for (let i = 0; i < flat.length / 2; i++) {
      flat[i * 2] = points[i * wide + a]
      flat[i * 2 + 1] = points[i * wide + b]
    }
    crossings = { points: flat, across: about.vars[a], up: about.vars[b] }
  }
  if (now.tab === 'section') onPaper(() => print.section(crossings))
}

async function runDimension() {
  const found = await measure.latest('dimensions', { state: state() })
  if (!found) return
  sizes = found
  if (now.tab !== 'dimension') return
  onPaper(() => print.dimension(found))
  caption()
}

/** Draws the current print again without measuring anything. */
function repaint() {
  if (!now.about) return
  if (now.tab === 'sweep') paintSweep()
  if (now.tab === 'section' && crossings) print.section(crossings)
  if (now.tab === 'dimension' && sizes) print.dimension(sizes)
  if (now.tab === 'twins' && now.gaps) paintTwins()
  mark()
}

const develop = later(140, () => {
  if (now.tab === 'sweep') runSweep()
  if (now.tab === 'section') runSection()
  if (now.tab === 'dimension') runDimension()
})

const caption = () => cross($('caption'), writeCaption)
function writeCaption() {
  const line = $('caption')
  line.replaceChildren()
  if (now.tab === 'sweep') {
    line.textContent = 'Where the orbit settles for each value. Click to go there, drag to zoom in.'
  } else if (now.tab === 'section') {
    line.textContent = now.about.map
      ? 'Every point the map visits.'
      : plane.own && now.about.section?.every
        ? 'One dot per beat of the driving force.'
        : `One dot each time ${now.about.vars[plane.var]} rises through ${tidy(plane.value)}.`
  } else if (now.tab === 'twins') {
    line.textContent = 'Two orbits that begin one millionth apart, and the distance between them.'
  } else {
    line.textContent = sizes
      ? `Box counting gives about ${sizes.boxes.dimension.toFixed(1)}, and counting close pairs (in colour) about ${sizes.pairs.dimension.toFixed(1)}. Both are estimates.`
      : 'Counting boxes and close pairs.'
  }
}

function choice(label, names, value, change) {
  const select = document.createElement('select')
  select.ariaLabel = label
  for (const [i, name] of names.entries()) select.add(new Option(name, i, false, i === value))
  select.onchange = () => change(Number(select.value))
  return select
}

const options = () => cross($('options'), fillOptions)
function fillOptions() {
  const box = $('options')
  box.replaceChildren()
  const { about } = now
  if (now.tab === 'sweep' && about.params.length) {
    if (sweep.from !== sweep.home[0] || sweep.to !== sweep.home[1]) {
      const back = document.createElement('button')
      back.textContent = 'Zoom out'
      back.onclick = () => zoom(...sweep.home)
      box.append(back)
    }
    box.append(
      choice('Parameter to sweep', about.params.map((p) => p.name), sweep.param, (i) => {
        sweep.param = i
        const { from, to } = about.params[i]
        sweep.home = [from, to]
        zoom(from, to)
      }),
      'watch',
      choice('Variable to watch', about.vars, sweep.watch, (i) => {
        sweep.watch = i
        runSweep()
      }),
    )
  }
  if (now.tab === 'section' && !about.map) {
    const value = document.createElement('input')
    value.type = 'number'
    value.step = 'any'
    value.value = tidy(plane.value)
    value.ariaLabel = 'Height of the section'
    value.onchange = () => {
      plane.own = false
      plane.value = Number(value.value) || 0
      caption()
      runSection()
    }
    const beat = about.section?.every ? ['beat'] : []
    box.append(
      choice('Variable to cut', [...about.vars, ...beat], plane.own && beat.length ? about.vars.length : plane.var, (i) => {
        plane.own = i === about.vars.length
        if (!plane.own) plane.var = i
        options()
        caption()
        runSection()
      }),
    )
    if (!(plane.own && beat.length)) box.append('=', value)
  }
}

function zoom(from, to) {
  sweep.from = from
  sweep.to = to
  options()
  runSweep()
}

/** Sweep print: click to choose a value, drag to zoom. */
{
  const canvas = $('print')
  let grab = null
  const value = (e) => {
    const { left, right, from, to } = print.area
    const x = (e.offsetX - left) / (right - left)
    return from + clamp(x, 0, 1) * (to - from)
  }
  canvas.onpointerdown = (e) => {
    if (now.tab !== 'sweep' || !print.area || !now.about.params.length) return
    grab = { x: e.offsetX, value: value(e) }
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    canvas.style.cursor = now.tab === 'sweep' ? 'crosshair' : ''
    if (!grab || Math.abs(e.offsetX - grab.x) < 6) return
    sweep.select = [grab.value, value(e)].sort((a, b) => a - b)
    paintSweep()
  }
  canvas.onpointerup = (e) => {
    if (!grab) return
    const select = sweep.select
    sweep.select = null
    if (select && Math.abs(e.offsetX - grab.x) > 8) zoom(...select)
    else setParam(sweep.param, tidy(value(e), sweep.to - sweep.from))
    grab = null
  }
  canvas.onpointercancel = () => {
    grab = sweep.select = null
    paintSweep()
  }
}

for (const button of $('print-tabs').children) {
  button.onclick = () => {
    const twin = now.tab === 'twins'
    now.tab = button.dataset.print
    for (const b of $('print-tabs').children) b.ariaSelected = String(b === button)
    options()
    caption()
    expect()
    if (now.tab === 'sweep' || (now.tab === 'section' && crossings) || (now.tab === 'dimension' && sizes)) onPaper(repaint)
    else mark()
    develop()
    if (twin !== (now.tab === 'twins')) redraw({ grow: now.tab === 'twins' })
  }
}

// Sliders

function fillBank() {
  const { about } = now
  const params = now.bank === 'params'
  $('tab-params').ariaSelected = String(params)
  $('tab-start').ariaSelected = String(!params)
  const items = params
    ? about.params.map((p, i) => ({ ...p, rest: p.value, value: now.params[i] }))
    : about.vars.map((name, i) => {
        const rest = about.start[i]
        const reach = Math.max(2, Math.abs(rest) * 2)
        return { name, rest, value: now.start[i], from: -reach, to: reach }
      })
  bank = sliders($('sliders'), items, (i, value) => {
    ;(params ? now.params : now.start)[i] = value
    changed()
  })
}
$('tab-params').onclick = () => {
  now.bank = 'params'
  resize($('controls'), fillBank)
  wake()
}
$('tab-start').onclick = () => {
  now.bank = 'start'
  resize($('controls'), fillBank)
  wake()
}

function setParam(i, value) {
  now.params[i] = value
  if (now.bank === 'params') bank.set(i, value)
  changed()
}

$('solver').onchange = () => {
  now.solver = $('solver').value
  changed()
}

function changed() {
  sizes = null
  redraw()
  judge()
  mark()
  develop()
  remember()
  if (!$('editor').hidden && document.activeElement !== $('code')) refreshCode()
}

// Colour and finish

function paint(gel) {
  glass.dissolve(0.6)
  now.gel = gel
  for (const p of now.shown.slice(0, 1)) p.stops = gel.stops
  studio.paint(gel.stops)
  for (const b of $('gels').children) {
    b.ariaChecked = String(b.dataset.gel === gel.id)
    b.tabIndex = b.dataset.gel === gel.id ? 0 : -1
  }
  wake()
}

/** Changes the words in a button, and glides to the width they need. */
function label(button, text) {
  const words = button.querySelector('span')
  resize(button, () => cross(words, () => (words.textContent = text)), 'width')
}

function setRoom(day) {
  glass.dissolve(0.8)
  print.soften()
  now.day = day
  document.body.dataset.tone = day ? 'day' : 'night'
  document.querySelector('meta[name=theme-color]').content = day ? '#ffffff' : '#000000'
  label($('tone'), day ? 'Black room' : 'White room')
  studio.day = glass.room = day ? 1 : 0
  print.day = day
  repaint()
  wake()
}
$('tone').onclick = () => {
  setRoom(!now.day)
  remember()
}

function radio(box, count, make, pick) {
  for (let i = 0; i < count; i++) {
    const b = document.createElement('button')
    b.role = 'radio'
    make(b, i)
    b.onclick = () => pick(i)
    b.onkeydown = (e) => {
      const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
      if (!by) return
      e.preventDefault()
      const next = (i + by + count) % count
      pick(next)
      box.children[next].focus()
    }
    box.append(b)
  }
}
radio(
  $('gels'),
  GELS.length,
  (b, i) => {
    b.dataset.gel = GELS[i].id
    b.ariaLabel = b.title = GELS[i].name
    GELS[i].stops.forEach((c, k) => b.style.setProperty(`--${'abc'[k]}`, c))
  },
  (i) => {
    paint(GELS[i])
    remember()
  },
)
function finish(i) {
  glass.dissolve(0.6)
  studio.finish = i
  for (const [k, b] of [...$('finishes').children].entries()) {
    b.ariaChecked = String(k === i)
    b.tabIndex = k === i ? 0 : -1
  }
  wake()
}
radio(
  $('finishes'),
  FINISHES.length,
  (b, i) => {
    b.textContent = FINISHES[i]
  },
  finish,
)
finish(0)

$('again').onclick = () => redraw({ grow: true })
function setMotion(on) {
  motion = on
  $('turn').ariaPressed = String(on)
  label($('turn'), on ? 'Pause' : 'Turn')
  wake()
}
$('turn').onclick = () => setMotion(!motion)
setMotion(motion)

// Opening a system

/** Puts a system on show. `about` comes from the engine. */
function put(id, source, about, given = {}) {
  Object.assign(now, {
    id,
    source,
    about,
    params: about.params.map((p) => given[p.name] ?? p.value),
    start: [...about.start],
    solver: about.solver,
    step: about.step,
    gaps: null,
  })
  label($('pick'), about.name)
  document.title = `${about.name}, Fractal lab`
  $('solver').value = about.solver
  exponents = crossings = sizes = null
  const s = about.sweep ?? { param: 0, watch: 0, from: about.params[0]?.from ?? 0, to: about.params[0]?.to ?? 1 }
  Object.assign(sweep, s, { home: [s.from, s.to], columns: [], key: '', select: null })
  Object.assign(plane, {
    var: about.section?.var ?? 0,
    value: about.section?.value ?? 0,
    own: Boolean(about.section),
  })
  resize($('controls'), () => {
    cross($('title'), () => ($('title').textContent = about.name))
    cross($('about'), () => ($('about').textContent = about.about))
    $('solver-box').hidden = about.map
    fillBank()
  })
  options()
  caption()
  expect()
  wake()
}

/** Turns to the best side of a system the short way round. */
function aim(angle, tilt) {
  const turn = Math.PI * 2
  want.angle = angle + Math.round((studio.angle - angle) / turn) * turn
  want.tilt = tilt
  spin = sway = 0
  if (!now.shown.length) Object.assign(studio, want)
}

async function choose(id, given = {}, gel = now.gel) {
  const system = systems.find((s) => s.id === id) ?? systems[0]
  put(system.id, system.source, system, given)
  aim(...pose(system.id))
  paint(gel)
  if (!$('editor').hidden) refreshCode()
  judge()
  develop()
  remember()
  await redraw({ grow: true, jump: true })
}

$('pick').onclick = () => {
  sheet ??= new Sheet($('sheet'), $('sheet-list'), systems, draw, (id) => choose(id))
  $('room').classList.add('picking')
  sheet.open(now.id, now.day)
  wake()
}
$('close-sheet').onclick = () => $('sheet').close()
$('sheet').onclose = () => {
  $('room').classList.remove('picking')
  wake()
}

// Equations

const code = $('code')
const refreshCode = later(120, async () => {
  // Ask through a job that sets the engine up first, then read the file back.
  code.value = await draw.ask('file', { state: state() })
  codeState('')
})
function codeState(text, bad = false) {
  $('code-state').textContent = text
  $('code-state').classList.toggle('bad', bad)
}
function openEditor(on) {
  $('editor').hidden = !on
  $('edit').ariaExpanded = String(on)
  $('room').classList.toggle('editing', on)
  wake()
  if (on) {
    refreshCode()
    code.focus({ preventScroll: true })
  } else $('edit').focus()
}
$('edit').onclick = () => openEditor($('editor').hidden)
$('close-editor').onclick = () => openEditor(false)

async function compile() {
  const source = code.value
  const found = await draw.ask('load', { source })
  if (source !== code.value) return
  if (!found.good) {
    codeState(`Line ${found.line}: ${found.message}.`, true)
    code.setAttribute('aria-invalid', 'true')
    return
  }
  code.removeAttribute('aria-invalid')
  codeState('Valid. The orbit is up to date.')
  put('own', source, found)
  judge()
  develop()
  remember()
  redraw({ jump: false })
}
code.oninput = later(280, compile)
code.onkeydown = (e) => {
  if (e.key === 'Escape') openEditor(false)
}
$('open-file').onclick = () => $('file').click()
$('file').onchange = async () => {
  const [file] = $('file').files
  if (!file) return
  code.value = await file.text()
  $('file').value = ''
  compile()
}

// Saving

function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
const fileName = () => (now.id === 'own' ? 'system' : now.id)

const SAVE = {
  picture() {
    // A second studio takes the photograph, so the one on screen is not disturbed.
    const canvas = document.createElement('canvas')
    canvas.width = 3840
    canvas.height = 2400
    const camera = new Studio(canvas, { day: now.day })
    for (const key of ['finish', 'angle', 'tilt', 'distance']) camera[key] = studio[key]
    camera.show(now.shown, { jump: true })
    camera.render()
    canvas.toBlob((blob) => {
      download(blob, `${fileName()}.png`)
      camera.gl.getExtension('WEBGL_lose_context')?.loseContext()
    })
  },
  async points() {
    const rows = await measure.ask('rows', { state: state() })
    const wide = now.about.vars.length + 1
    const lines = [['t', ...now.about.vars].join(',')]
    for (let i = 0; i < rows.length; i += wide) lines.push(rows.subarray(i, i + wide).join(','))
    download(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }), `${fileName()}.csv`)
  },
  async file() {
    const text = await draw.ask('file', { state: state() })
    download(new Blob([text], { type: 'text/plain' }), `${fileName()}.fractal`)
  },
  async link() {
    remember.now()
    try {
      await navigator.clipboard.writeText(location.href)
      note('Link copied')
    } catch {
      note('Copy the address from your browser instead')
    }
  },
}
function menu(open) {
  $('save-list').hidden = !open
  $('save').ariaExpanded = String(open)
  $('room').classList.toggle('saving', open)
  wake()
}
$('save').onclick = () => menu($('save-list').hidden)
document.addEventListener('click', (e) => {
  if (!e.target.closest('#save-list, #save') && !$('save-list').hidden) menu(false)
})
$('save-list').onclick = (e) => {
  const kind = e.target.dataset.save
  if (!kind) return
  menu(false)
  SAVE[kind]()
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('save-list').hidden) {
    menu(false)
    $('save').focus()
  }
})

// Links. A built-in system is its name and numbers; your own is the whole file.

const pack = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_')
const unpack = (text) => new TextDecoder().decode(Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)))

function address() {
  const query = new URLSearchParams()
  now.about.params.forEach((p, i) => {
    if (now.params[i] !== p.value) query.set(p.name, now.params[i])
  })
  if (now.gel !== GELS[0]) query.set('colour', now.gel.id)
  if (now.day) query.set('room', 'white')
  if (now.id === 'own') query.set('code', pack(now.source))
  const rest = query.toString()
  return `#${now.id}${rest ? `?${rest}` : ''}`
}
let written = ''
const remember = later(300, () => remember.now())
remember.now = () => {
  written = address()
  history.replaceState(null, '', written)
}

async function visit() {
  const [id, rest] = location.hash.slice(1).split('?')
  const query = new URLSearchParams(rest)
  const given = {}
  for (const [k, v] of query) if (!['colour', 'code', 'room'].includes(k) && Number.isFinite(Number(v))) given[k] = Number(v)
  const gel = query.has('colour') ? find(query.get('colour')) : GELS[0]
  setRoom(query.get('room') === 'white')
  if (id === 'own' && query.has('code')) {
    try {
      const source = unpack(query.get('code'))
      const about = await draw.ask('load', { source })
      if (about.good) {
        put('own', source, about, given)
        paint(gel)
        judge()
        develop()
        return redraw({ grow: true, jump: true })
      }
    } catch {
      // A damaged link. Fall through to the first system.
    }
    note('That link is damaged, so here is Lorenz instead')
  }
  return choose(id || 'lorenz', given, gel)
}
window.addEventListener('hashchange', () => {
  if (location.hash !== written) visit()
})

const list = await draw.ask('list')
systems = await Promise.all(list.map(async ({ id, source }) => ({ id, source, ...(await draw.ask('load', { source })) })))
if (location.pathname.endsWith('/lab') || location.pathname.endsWith('/lab/')) $('home').href = '/'
await visit()
document.fonts.ready.then(repaint)
requestAnimationFrame(frame)
