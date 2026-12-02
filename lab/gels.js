// The colours an orbit can take. Each is three stops: where the orbit moves slowly, at
// medium speed, and fast.

export const GELS = [
  { id: 'indigo', name: 'Indigo', stops: ['#0b0a63', '#3432ff', '#dfe3ff'] },
  { id: 'silver', name: 'Silver', stops: ['#3b3e46', '#a3a8b4', '#ffffff'] },
  { id: 'azure', name: 'Azure', stops: ['#03286b', '#0a7dff', '#c8f1ff'] },
  { id: 'violet', name: 'Violet', stops: ['#2c0a6e', '#8a3dff', '#f2dcff'] },
  { id: 'ember', name: 'Ember', stops: ['#5c1005', '#ff4b1f', '#ffe0b8'] },
]

export const find = (id) => GELS.find((g) => g.id === id) ?? GELS[0]

/** Turns `#rrggbb` into linear light, which is what the shaders calculate with. */
export function linear(hex) {
  return [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
}
