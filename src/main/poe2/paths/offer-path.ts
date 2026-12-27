import type { NewPath, NewPathAnswer } from './new-path'
import type { PathDesk } from './path-desk'

type Offering = Pick<PathDesk, 'offer' | 'originalInUse' | 'forgetOffers'>
let desk: Offering | null = null

export function offerPathsTo(source: Offering): void {
  desk = source
}

/** For whatever lets the AI work a path out: keeps it for the person to look at and gives the id of its
 *  card, which `offerReceipt` puts in the answer of the tool. */
export const offerPath = (path: NewPath): Promise<NewPathAnswer> =>
  desk ? desk.offer(path) : Promise.resolve({ ok: false, reason: 'no-build' })

/** The guide's build, whichever path the screens follow: what every path is compared with. */
export const originalInUse = (): ReturnType<PathDesk['originalInUse']> =>
  desk ? desk.originalInUse() : Promise.resolve(null)

/** What the conversations offered and nobody kept goes with them; false when some of it stayed. */
export const forgetOffers = (): Promise<boolean> =>
  desk ? desk.forgetOffers() : Promise.resolve(true)
