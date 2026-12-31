import { leftAt } from '../../../shared/poe2/leveling/person-rewards'
import { fingerprintXml } from '../engine/pob-engine-xml'
import type { Standing } from '../copied-item/copied-list-desk'
import { dressedAs } from './dress-engine'
import type { OwnForCopied } from './own-copied'
import type { Played } from './played'

/** By the build as it was read: its text is long, and this is asked at every copy. */
const prints = new WeakMap<object, string>()

function printOf(saved: NonNullable<Played['saved']>): string {
  const print = prints.get(saved) ?? fingerprintXml(saved.xml ?? JSON.stringify(saved.build))
  prints.set(saved, print)
  return print
}

/** Two of the same key give the same numbers for any item. */
export const standingOf = ({ who, saved }: Played, own: OwnForCopied | null): Standing => ({
  key:
    saved &&
    own &&
    fingerprintXml(
      printOf(saved) +
        dressedAs({ ...own, xml: null }).key +
        JSON.stringify(own.rewards ? leftAt(own.rewards, own.level) : null)
    ),
  owner: 'character' in who ? who.character.id : null,
  level: own?.level ?? null
})
