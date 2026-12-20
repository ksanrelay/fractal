// The list of systems, with a small picture of each one.

import { calm } from './ease.js'
import { GELS } from './gels.js'
import { Studio } from './studio.js'

export class Sheet {
  constructor(dialog, box, systems, client, choose) {
    this.dialog = dialog
    this.client = client
    this.systems = systems
    /** Which room the pictures were taken in, if any. */
    this.drawn = null
    this.buttons = systems.map(({ id, name, map, vars }) => {
      const button = document.createElement('button')
      const canvas = document.createElement('canvas')
      canvas.width = 480
      canvas.height = 360
      const title = document.createElement('strong')
      title.textContent = name
      const kind = document.createElement('span')
      kind.textContent = `${map ? 'Map' : 'Flow'}, ${vars.length} ${vars.length === 1 ? 'variable' : 'variables'}`
      button.append(canvas, title, kind)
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

  async open(current, day) {
    for (const { id, button } of this.buttons) button.ariaCurrent = String(id === current)
    this.dialog.showModal()
    if (this.drawn === day) return
    this.drawn = day
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 360
    const studio = new Studio(canvas, { ring: false, day })
    for (const [i, { id, canvas: print }] of this.buttons.entries()) {
      const system = this.systems[i]
      const points = await this.client.ask('path', { state: { source: system.source }, most: 40000, nudge: 0, settle: true })
      portrait(studio, id, points, system.map)
      print.getContext('2d').drawImage(canvas, 0, 0)
      print.classList.add('ready')
      if (!calm) print.animate({ opacity: [0, 1] }, { duration: 400, easing: 'ease' })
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
  studio.distance = 6.6
  studio.show([{ points, stops: GELS[0].stops, beads }], { jump: true })
  studio.render()
}
