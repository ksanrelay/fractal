// A glass slider for every number. The glass is drawn by `glass.js`.


/** Rounds to a sensible number of digits for the size of the range. */
export function tidy(value, span = Math.abs(value) || 1) {
  const digits = Math.max(0, 3 - Math.floor(Math.log10(Math.abs(span) || 1)))
  return Number(value.toFixed(Math.min(digits, 12)))
}

/**
 * @param {HTMLElement} box
 * @param {{ name: string, value: number, from: number, to: number, rest: number }[]} items
 * @param {(index: number, value: number) => void} change
 */
export function sliders(box, items, change) {
  box.replaceChildren()
  if (!items.length) {
    const p = document.createElement('p')
    p.className = 'empty'
    p.textContent = 'This system has no parameters. Add one in Equations, such as param a = 1 from 0 to 2.'
    box.append(p)
    return { set() {} }
  }
  const all = items.map(({ name, value: first, from, to, rest }, i) => {
    const root = document.createElement('div')
    root.className = 'slider'
    const top = document.createElement('div')
    const label = document.createElement('label')
    label.htmlFor = `slider-${i}`
    label.textContent = name
    const number = document.createElement('input')
    number.type = 'number'
    number.step = 'any'
    number.ariaLabel = `${name}, exact value`
    const range = document.createElement('input')
    range.type = 'range'
    range.id = label.htmlFor
    range.min = from
    range.max = to
    range.step = (to - from) / 1000
    range.title = 'Double-click to reset'
    range.dataset.slide = ''
    top.append(label, number)
    root.append(top, range)

    const show = (value) => {
      number.value = tidy(value, to - from)
      range.value = value
    }
    show(first)
    range.oninput = () => {
      const value = tidy(Number(range.value), to - from)
      number.value = value
      change(i, value)
    }
    range.ondblclick = () => {
      show(rest)
      change(i, rest)
    }
    number.onchange = () => {
      const value = Number(number.value)
      if (number.value === '' || !Number.isFinite(value)) return show(Number(range.value))
      range.value = value
      change(i, value)
    }
    box.append(root)
    return show
  })
  return { set: (i, value) => all[i]?.(value) }
}
