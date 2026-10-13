// The page's side of a worker.

export class Client {
  #worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  #waiting = new Map()
  #next = 1
  #queued = null
  #busy = false

  constructor() {
    this.#worker.onmessage = ({ data }) => {
      const call = this.#waiting.get(data.id)
      if (!call) return
      if (data.part) {
        call.part(data.part, Boolean(data.done))
        if (data.done) this.#waiting.delete(data.id)
      } else {
        this.#waiting.delete(data.id)
        call.done(data.result)
      }
    }
  }

  ask(job, input = {}) {
    const id = this.#next++
    return new Promise((done) => {
      this.#waiting.set(id, { done })
      this.#worker.postMessage({ id, job, ...input })
    })
  }

  /**
   * For questions that follow a slider. While one is being answered, only the newest of the
   * others is kept. Skipped questions get `null`.
   */
  async latest(job, input) {
    if (this.#busy) {
      this.#queued?.done(null)
      return new Promise((done) => (this.#queued = { job, input, done }))
    }
    this.#busy = true
    const result = await this.ask(job, input)
    this.#busy = false
    const next = this.#queued
    this.#queued = null
    if (next) this.latest(next.job, next.input).then(next.done)
    return result
  }

  /** Answers arrive in parts. A new sweep cancels the one before it. */
  sweep(input, part) {
    this.#waiting.clear()
    const id = this.#next++
    this.#waiting.set(id, { part })
    this.#worker.postMessage({ id, job: 'sweep', ...input })
  }

  stop() {
    this.#worker.terminate()
  }
}
