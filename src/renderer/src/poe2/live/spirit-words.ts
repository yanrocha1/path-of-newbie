import type { Poe2CheckUpFinding } from '../../../../shared/poe2/engine'
import type { AheadOf, SpiritShort } from '../../../../shared/poe2/live'
import type { PlayingSpirit } from '../../../../shared/poe2/windows/playing-ahead'
import type { Poe2Texts, TextKey } from '../i18n/texts'

const SPIRIT_WHOSE = {
  lent: 'spiritLent',
  build: 'spiritBuild'
} as const satisfies Partial<Record<AheadOf, TextKey>>

type Texts = Pick<Poe2Texts, 't' | 'n'>

/** What to turn off or get, so that all the Spirit asked fits. */
export function spiritFix(
  { t, n }: Texts,
  gemName: (english: string) => string,
  { asked, has, off, maybe = 0 }: Pick<SpiritShort, 'asked' | 'has' | 'off' | 'maybe'>
): string {
  const short = n(Math.ceil(asked - has))
  const names = off.map(({ name, spirit }) => `${gemName(name)} (${n(spirit)})`).join(' + ')
  if (maybe > 0) {
    const least = n(Math.ceil(asked - has - maybe))
    const values = { least, n: short, maybe: t('rewardsMayGive', { n: n(maybe) }) }
    return names ? t('spiritTurnOffSome', { ...values, names }) : t('spiritGetSome', values)
  }
  return names ? t('spiritTurnOff', { names, n: short }) : t('spiritGet', { n: short })
}

/** The same of a build, as the check-up says it. */
export function spiritOver(
  words: Texts & { readonly gemName: (english: string) => string },
  { short, fit, maybe }: Extract<Poe2CheckUpFinding, { kind: 'spirit' }>
): { title: string; why: string } {
  const { t, n, gemName } = words
  return fit
    ? {
        title: t('checkSpiritFit', { asked: n(fit.asked), has: n(fit.has) }),
        why: spiritFix(words, gemName, { ...fit, ...(maybe && { maybe }) })
      }
    : { title: t('checkSpirit', { n: n(Math.ceil(short)) }), why: t('checkSpiritWhy') }
}

/** What does not fit of the person's Spirit, in one line. */
export function spiritWords(
  texts: Texts,
  gemName: (english: string) => string,
  short: SpiritShort
): PlayingSpirit {
  const { t, n } = texts
  const { of, unsure, asked, has } = short
  // The pieces nobody told of may have it.
  if (unsure || of === 'some') {
    const key = of === 'some' ? 'spiritMaybeSome' : 'spiritMaybe'
    return { text: t(key, { asked: n(asked), has: n(Math.floor(has)) }), sure: false }
  }
  const text = t('spiritNoFit', { fix: spiritFix(texts, gemName, short) })
  return { text: of === 'mine' ? text : `${text} ${t(SPIRIT_WHOSE[of])}`, sure: true }
}
