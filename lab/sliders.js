// A glass slider for every number. The glass is drawn by `glass.js`.

import { count, cross } from './ease.js'

/** Rounds to a sensible number of digits for the size of the range. */
export function tidy(value, span = Math.abs(value) || 1) {
  const digits = Math.max(0, 3 - Math.floor(Math.log10(Math.abs(span) || 1)))
  return Number(value.toFixed(Math.min(digits, 12)))
}

/** One row. It is used again for the next system, so that its thumb can glide to the new value. */
class Row {
  constructor(i) {
    this.root = document.createElement('div')
    this.root.className = 'slider'
    const top = document.createElement('div')
    this.label = document.createElement('label')
    this.number = document.createElement('input')
    this.range = document.createElement('input')
    const { label, number, range } = this
    number.type = 'number'
    number.step = 'any'
    range.type = 'range'
    range.id = label.htmlFor = `slider-${i}`
    range.title = 'Double-click to reset'
    range.dataset.slide = ''
    top.append(label, number)
    this.root.append(top, range)

    range.oninput = () => {
      const value = tidy(Number(range.value), this.span)
      cancelAnimationFrame(this.counting)
      number.value = this.counted = value
      this.change(value)
    }
    range.ondblclick = () => {
      this.show(this.item.rest)
      this.change(this.item.rest)
    }
    number.onchange = () => {
      const value = Number(number.value)
      if (number.value === '' || !Number.isFinite(value)) return this.show(Number(range.value))
      cancelAnimationFrame(this.counting)
      range.value = this.counted = value
      this.change(value)
    }
  }

  get span() {
    return this.item.to - this.item.from
  }

  fill(item, change) {
    this.item = item
    this.change = change
    const { label, number, range } = this
    cross(label, () => (label.textContent = item.name))
    number.ariaLabel = `${item.name}, exact value`
    range.min = item.from
    range.max = item.to
    range.step = this.span / 1000
    this.show(item.value)
  }

  show(value) {
    this.range.value = value
    const last = tidy(value, this.span)
    count(this, last, (v) => (this.number.value = v === last ? last : tidy(v, this.span)))
  }
}

const rows = []

/**
 * @param {HTMLElement} box
 * @param {{ name: string, value: number, from: number, to: number, rest: number }[]} items
 * @param {(index: number, value: number) => void} change
 */
export function sliders(box, items, change) {
  if (!items.length) {
    const p = document.createElement('p')
    p.className = 'empty'
    p.textContent = 'This system has no parameters. Add one in Equations, such as param a = 1 from 0 to 2.'
    box.replaceChildren(p)
    return { set() {} }
  }
  items.forEach((item, i) => {
    rows[i] ??= new Row(i)
    if (rows[i].root.parentNode !== box) box.append(rows[i].root)
    rows[i].fill(item, (value) => change(i, value))
  })
  const used = new Set(rows.slice(0, items.length).map((r) => r.root))
  for (const el of [...box.children]) if (!used.has(el)) el.remove()
  return { set: (i, value) => rows[i]?.show(value) }
}
