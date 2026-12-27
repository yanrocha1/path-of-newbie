import type { Poe2FlaskValue, Poe2FlaskValues } from '../../../shared/poe2/engine'
import { inParts, type EngineReading } from './pob-engine-readings'
import {
  asList,
  asRec,
  normalizeChange,
  normalizeMeasured,
  numOrNull,
  type Rec
} from './pob-engine-upgrade-values'

const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : [])

function valueOf(raw: Rec): Poe2FlaskValue {
  const { gain, worse } = normalizeChange(raw)
  const candidate = numOrNull(raw.candidate)
  return {
    slot: String(raw.slot ?? ''),
    kind: raw.kind === 'charm' ? 'charm' : 'flask',
    from: raw.from === 'worn' || raw.from === 'pasted' ? raw.from : 'plain',
    candidate: candidate === null ? null : candidate - 1,
    name: String(raw.name ?? ''),
    trigger: typeof raw.trigger === 'string' ? raw.trigger : null,
    buffs: texts(raw.buffs),
    unread: texts(raw.unread),
    recovery: asList(raw.recovery).map((one) => ({
      kind: one.kind === 'mana' ? 'mana' : 'life',
      amount: numOrNull(one.amount) ?? 0,
      instant: numOrNull(one.instant) ?? 0,
      seconds: numOrNull(one.seconds) ?? 0
    })),
    seconds: numOrNull(raw.seconds) ?? 0,
    uses: numOrNull(raw.uses),
    active: raw.active === true,
    gain,
    worse
  }
}

/** What each flask and charm changes while it lasts: the worn ones, the ones the person pasted, and
 *  the plain ones of their level. */
export const flaskValues =
  (pieces: readonly string[]): EngineReading<Poe2FlaskValues> =>
  (send) =>
    inParts(
      async (cursor) => {
        const root = asRec(await send({ op: 'flaskValues', params: { pieces, cursor } }))
        return {
          values: {
            measured: normalizeMeasured(root.measured),
            values: asList(root.values).map(valueOf)
          },
          nextCursor: numOrNull(root.nextCursor)
        }
      },
      (parts) => (parts[0] ? { ...parts[0], values: parts.flatMap(({ values }) => values) } : null)
    )
