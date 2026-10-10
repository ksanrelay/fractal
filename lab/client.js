// The page's side of a worker.

export class Client {
  #worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  #waiting = new Map()
  #next = 1

  constructor() {
    this.#worker.onmessage = ({ data }) => {
      const call = this.#waiting.get(data.id)
      if (!call) return
      this.#waiting.delete(data.id)
      call.done(data.result)
    }
  }

  ask(job, input = {}) {
    const id = this.#next++
    return new Promise((done) => {
      this.#waiting.set(id, { done })
      this.#worker.postMessage({ id, job, ...input })
    })
  }

  stop() {
    this.#worker.terminate()
  }
}
