import { DurableObject } from 'cloudflare:workers'
import { createGate, type Gate, type GateStorage, type Question, type Visit } from './porteiro'
import { photosKept, receive, type ServiceSettings } from './receber'

/** There is only one, and only this service reaches it: Cloudflare gives it no address. */
export class Porteiro extends DurableObject<Given, GateStorage> implements Gate {
  readonly #gate = createGate(this.ctx.storage, () => photosKept(this.env.RELATOS))
  enter(visit: Visit): ReturnType<Gate['enter']> {
    return this.#gate.enter(visit)
  }
  done(id: string): Promise<void> {
    return this.#gate.done(id)
  }
  release(id: string): Promise<void> {
    return this.#gate.release(id)
  }
  opens(question: Question): ReturnType<Gate['opens']> {
    return this.#gate.opens(question)
  }
  alarm(): Promise<void> {
    return this.#gate.tidy(Date.now())
  }
}

type Given = Omit<ServiceSettings, 'PORTEIRO'> & { PORTEIRO: { getByName(name: string): Gate } }

export default {
  fetch: (request: Request, given: Given): Promise<Response> =>
    receive(request, { ...given, PORTEIRO: given.PORTEIRO.getByName('unico') })
}
