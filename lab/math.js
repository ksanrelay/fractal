// The few matrix operations the studio needs. Matrices are column-major, as WebGL expects.

export function multiply(a, b) {
  const out = new Float32Array(16)
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
    }
  }
  return out
}

/** `shift` slides the picture sideways or up without changing its perspective. */
export function perspective(fov, aspect, near, far, shift = [0, 0]) {
  const f = 1 / Math.tan(fov / 2)
  const d = 1 / (near - far)
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    -shift[0], -shift[1], (near + far) * d, -1,
    0, 0, 2 * near * far * d, 0,
  ])
}

export function box(half, near, far) {
  const d = 1 / (near - far)
  return new Float32Array([
    1 / half, 0, 0, 0,
    0, 1 / half, 0, 0,
    0, 0, 2 * d, 0,
    0, 0, (near + far) * d, 1,
  ])
}

export function look(eye, target, up = [0, 1, 0]) {
  const z = unit(minus(eye, target))
  const x = unit(cross(up, z))
  const y = cross(z, x)
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ])
}

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export function unit(v) {
  const size = Math.hypot(...v) || 1
  return v.map((x) => x / size)
}
export const mix = (a, b, t) => a + (b - a) * t
export const clamp = (x, low, high) => Math.min(high, Math.max(low, x))
