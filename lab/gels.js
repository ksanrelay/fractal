// A gel is a sheet of coloured film that goes over a studio lamp. Here each gel is three
// colours: where the orbit moves slowly, at medium speed, and fast.

export const GELS = [
  { id: 'ember', name: 'Ember', stops: ['#5a0d22', '#ea3a1c', '#ffbe78'] },
  { id: 'cobalt', name: 'Cobalt', stops: ['#0c1d7d', '#1d54ff', '#92e4ff'] },
  { id: 'orchid', name: 'Orchid', stops: ['#470a63', '#de2797', '#ffb9c6'] },
  { id: 'jade', name: 'Jade', stops: ['#053b42', '#05a47c', '#d9f47a'] },
  { id: 'amber', name: 'Amber', stops: ['#7a2c00', '#f79a05', '#fff0a8'] },
  { id: 'dusk', name: 'Dusk', stops: ['#2a1fc4', '#e2408c', '#ffbd4d'] },
  { id: 'signal', name: 'Signal', stops: ['#ff4a26', '#8b39de', '#1a46ff'] },
  { id: 'chrome', name: 'Chrome', stops: ['#34373b', '#9b9fa4', '#f6f7f8'] },
]

/** The gel each built-in system opens with. */
const FIRST = {
  lorenz: 'dusk',
  rossler: 'ember',
  thomas: 'jade',
  halvorsen: 'cobalt',
  aizawa: 'orchid',
  chua: 'amber',
  duffing: 'signal',
  'double-pendulum': 'cobalt',
  'henon-heiles': 'ember',
  'three-body': 'orchid',
  logistic: 'jade',
  henon: 'cobalt',
  ikeda: 'dusk',
  clifford: 'ember',
  standard: 'amber',
}

export const gelFor = (id) => find(FIRST[id])
export const find = (id) => GELS.find((g) => g.id === id) ?? GELS[5]

/** Turns `#rrggbb` into linear light, which is what the shaders calculate with. */
export function linear(hex) {
  return [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
}
