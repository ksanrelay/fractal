import { useEffect, useRef } from 'react'
import * as shaders from '@lab/shaders.js'
import { attribute, buffer, program } from '@lab/studio.js'
import { calm } from './glass.jsx'
import { atRest, touch } from './rest.js'

/** The liquid has no sharp detail, so a phone draws it small and stretches it. */
const SHARP = 0.3

/** The moving rose surface. The glass canvas draws it, or on a phone a small canvas of its own. */
export default function Liquid() {
  const place = useRef(null)
  useEffect(() => {
    const canvas = place.current
    const gl = touch && canvas.getContext('webgl2', { antialias: false, alpha: false })
    if (!gl) return
    const p = program(gl, shaders.FLAT, shaders.LIQUID_SKIN)
    const quad = gl.createVertexArray()
    gl.bindVertexArray(quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])))
    attribute(gl, 0, 2, 0, 0)
    let time = 0
    const { wake, stop } = atRest(canvas, (dt) => {
      time += dt
      const w = Math.round(canvas.clientWidth * SHARP)
      const h = Math.round(canvas.clientHeight * SHARP)
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
      gl.viewport(0, 0, w, h)
      gl.useProgram(p.id)
      gl.uniform2f(p.at('uView'), w, h)
      gl.uniform4f(p.at('uBox'), w / 2, h / 2, w / 2, h / 2)
      gl.uniform1f(p.at('uSpread'), 1)
      gl.uniform1f(p.at('uRound'), 0)
      gl.uniform1f(p.at('uTime'), time)
      gl.uniform1f(p.at('uScale'), SHARP)
      gl.uniform1f(p.at('uFade'), 1)
      gl.uniform2f(p.at('uPointer'), -1e4, -1e4)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      return !calm()
    })
    wake()
    return stop
  }, [])
  return touch ? (
    <canvas ref={place} className="light" aria-hidden="true" />
  ) : (
    <div className="light" data-liquid="fade" aria-hidden="true" />
  )
}
