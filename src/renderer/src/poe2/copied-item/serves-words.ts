import type { ClassNameId } from '../../../../shared/poe2/class-names'
import type { CopiedOther, CopiedServes } from '../../../../shared/poe2/copied-item'
import { baseClassOf } from '../../../../shared/poe2/live/game-class-names'
import { artName } from '../art/class-art'
import type { Poe2Texts } from '../i18n/texts'

/** Portuguese goes by how the game writes the class. */
const HERS: readonly ClassNameId[] = ['witch', 'sorceress', 'ranger', 'huntress']

function whomOf({ className, isAnother }: CopiedOther, { t }: Poe2Texts): string {
  if (!className) {
    return t('servesAnother')
  }
  const name = artName(className)
  return isAnother
    ? t('servesAnotherOf', { name })
    : t(HERS.includes(baseClassOf(className)) ? 'servesHer' : 'servesHis', { name })
}

function whatOf({ gain, ready }: CopiedServes, { t, n }: Poe2Texts): string {
  if (!gain) {
    return t(ready ? 'servesBetterReady' : 'servesBetter')
  }
  const what = t(gain.what === 'damage' ? 'servesDamage' : 'servesLife', { n: n(gain.percent) })
  return ready ? t('servesReady', { what }) : what
}

/** The one line about another build of the person: whose, how much, and against what. */
export const sayServes = (serves: CopiedServes, texts: Poe2Texts): string =>
  texts.t('servesFor', { whom: whomOf(serves, texts), what: whatOf(serves, texts) })

/** As long as the line about this build may be. */
export const longestServes = (other: CopiedOther, texts: Poe2Texts): string =>
  sayServes({ ...other, gain: { what: 'effectiveLife', percent: 888 }, ready: true }, texts)
