// The contact sheet: one small studio picture of every built-in system.

import { gelFor } from './gels.js'
import { Studio } from './studio.js'

export class Sheet {
  constructor(dialog, box, systems, client, choose) {
    this.dialog = dialog
    this.client = client
    this.systems = systems
    this.drawn = false
    this.buttons = systems.map(({ id, name }) => {
      const button = document.createElement('button')
      const canvas = document.createElement('canvas')
      canvas.width = 480
      canvas.height = 360
      const title = document.createElement('strong')
      title.textContent = name
      button.append(canvas, title)
      button.onclick = () => {
        dialog.close()
        choose(id)
      }
      box.append(button)
      return { id, button, canvas }
    })
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.close()
    }
  }

  async open(current) {
    for (const { id, button } of this.buttons) button.ariaCurrent = String(id === current)
    this.dialog.showModal()
    if (this.drawn) return
    this.drawn = true
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 360
    const studio = new Studio(canvas, { plate: false, keep: true })
    for (const [i, { id, canvas: print }] of this.buttons.entries()) {
      const system = this.systems[i]
      const points = await this.client.ask('path', { state: { source: system.source }, most: 40000, nudge: 0, settle: true })
      portrait(studio, id, points, system.map)
      print.getContext('2d').drawImage(canvas, 0, 0)
    }
    studio.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

/** The angle each system looks best from, in radians around and above. */
const POSES = {
  lorenz: [1.6, 0.12],
  rossler: [0.5, 0.5],
  thomas: [0.75, 0.45],
  halvorsen: [0.5, 0.35],
  aizawa: [0.4, 0.3],
  chua: [2.1, 0.2],
  duffing: [0.3, 0.55],
  'double-pendulum': [0.25, 0.1],
  'henon-heiles': [0.6, 0.35],
  'three-body': [0.12, 0.08],
  logistic: [0.6, 0.2],
  henon: [0.15, 0.08],
  ikeda: [0.15, 0.08],
  clifford: [0.15, 0.08],
  standard: [0.15, 0.08],
}

export const pose = (id) => POSES[id] ?? [0.6, 0.2]

/** Draws one system alone, close up. */
export function portrait(studio, id, points, beads) {
  ;[studio.angle, studio.tilt] = pose(id)
  studio.distance = 6.4
  studio.show([{ points, stops: gelFor(id).stops, beads }], { jump: true })
  studio.render()
}
