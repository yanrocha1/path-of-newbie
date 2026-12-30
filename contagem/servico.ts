import { DurableObject } from 'cloudflare:workers'
import {
  createCounter,
  type Counter,
  type CounterStorage,
  type DayShelf,
  type Numbers,
  type Visit
} from './contar'
import { receive, type ServiceSettings } from './receber'

type Given = Omit<ServiceSettings, 'CONTADOR'> & {
  CONTADOR: { getByName(name: string): Counter }
  DIAS: DayShelf
}

/** There is only one, and only this service reaches it: Cloudflare gives it no address. */
export class Contador extends DurableObject<Given, CounterStorage> implements Counter {
  readonly #counter = createCounter(this.ctx.storage, this.env.DIAS)
  opened(visit: Visit): Promise<number | null> {
    return this.#counter.opened(visit)
  }
  numbers(now: number): Promise<Numbers> {
    return this.#counter.numbers(now)
  }
  alarm(): Promise<void> {
    return this.#counter.tidy(Date.now())
  }
}

export default {
  fetch: (request: Request, given: Given): Promise<Response> =>
    receive(request, { ...given, CONTADOR: given.CONTADOR.getByName('unico') })
}
