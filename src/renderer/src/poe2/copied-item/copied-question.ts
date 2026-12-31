import { officialBase, officialGem, officialUnique } from '../../../../shared/poe2/build/game-names'
import type { CopiedAbout, CopiedItemCard, CopiedResult } from '../../../../shared/poe2/copied-item'
import { withoutCampaignNames } from '../../../../shared/poe2/leveling/spoiler-names'
import type { Poe2Texts } from '../i18n/texts'
import { SLOT_WORDS } from '../live/slot-words'
import { whyFrom } from '../../../../shared/poe2/trade/why-from'
import { sayShare } from '../prices/share-words'
import { sayPaid, sayPrice, sayWorth, type OtherCoins } from '../prices/price-words'
import { nameOfLine, writeNumber } from './adjust-words'
import { sayGemPlace, sayType } from './about-words'
import { asksAbove, isOfBetter } from './CopiedItem'
import { sayAlso, sayCopied, saySet } from './copied-words'
import { sayReasons } from './reason-words'
import { sayServes } from './serves-words'

/** Room for the person's own words beside it, also in the small window's field. */
const LONGEST_IN_QUESTION = 3000

/** Only names of the game's own lists go into the person's sentence. A rare's is drawn by lot, and
 *  copied text can say anything, so its base speaks for it. */
const knownName = ({ name, base }: CopiedItemCard['head']): string | null =>
  officialUnique(name ?? '') ?? officialBase(base ?? '') ?? officialBase(name ?? '')

const withOthers = (value: string, others: OtherCoins | null): string =>
  others ? `${value} (${others.full})` : value

const FROM = {
  worse: 'worthFromQuestion',
  spread: 'worthFromSpreadQuestion',
  other: 'worthFromOtherQuestion'
} as const

/** Both values, each by its name: the app's own, and the one of the lines the person chose. */
function asksFor(card: CopiedItemCard, texts: Poe2Texts): string {
  const { t } = texts
  const own = appAsksFor(card, texts)
  const mine = card.adjusted?.found
  if (!mine) {
    return own
  }
  const { value, of, others, known, trust, why } = sayWorth(mine.worth, texts)
  const said = known
    ? `${withOthers([value, of].filter(Boolean).join(', '), others)} (${trust}: ${why?.toLowerCase()})`
    : value
  return [
    t('adjustQuestionApp', { said: own || t('adjustQuestionNone') }),
    t('adjustQuestionMine', { value: said }),
    ...(asksAbove(card)
      ? [t(isOfBetter(card) ? 'adjustQuestionBetter' : 'adjustQuestionAbove')]
      : [])
  ].join(' ')
}

/** Which lines those were. It goes under the text of the item, and not in what the person says. */
function chosenLines({ adjusted }: CopiedItemCard, texts: Poe2Texts): string {
  const chose = adjusted?.found?.chose ?? []
  return chose.length === 0
    ? ''
    : [
        `\n\n${texts.t('adjustQuestionLines')}\n`,
        ...chose.map((one) => {
          const asked = [
            one.min === null ? null : `≥ ${writeNumber(one.min, texts)}`,
            one.max === undefined ? null : `≤ ${writeNumber(one.max, texts)}`
          ].filter(Boolean)
          return `- ${nameOfLine(one, texts)}${asked.length === 0 ? '' : ` (${asked.join(', ')})`}`
        })
      ].join('\n')
}

/** Only here does the AI hear of a value: the person is asking about this very item. It reads all that
 *  the screen says, in the same words. */
function appAsksFor({ head, price, worth }: CopiedItemCard, texts: Poe2Texts): string {
  const { t } = texts
  const listed = worth && sayWorth(worth, texts)
  if (listed?.known) {
    const trust = `${listed.trust}: ${listed.why?.toLowerCase()}`
    const isFrom = worth?.is === 'range' && worth.atLeast
    return t(isFrom ? FROM[whyFrom(worth)] : 'worthQuestion', {
      value: withOthers([listed.value, listed.of].filter(Boolean).join(', '), listed.others),
      trust
    })
  }
  const estimated = price && sayPrice(price, texts)
  const key = head.rarity === 'unique' ? 'priceOfNameQuestion' : 'priceQuestion'
  if (!estimated?.known) {
    return ''
  }
  const value = withOthers(estimated.value, estimated.others)
  return t(key, { value: estimated.warning ? `${value}, ${t('trustLow')}` : value })
}

/** The build and the person are told apart: without this, the AI takes the piece of the build for the
 *  one they wear. No name of either piece: it is not always one of the game. */
function whoseIs({ alone, against }: CopiedResult, { t }: Poe2Texts): string {
  if (!alone) {
    return against ? t('copiedAgainstKept') : ''
  }
  const place = alone.slot ? t(SLOT_WORDS[alone.slot]) : t('copiedJewels')
  const unknown = alone.why === 'hands' ? '' : t('copiedWearUnknown', { place })
  return [unknown, alone.goal ? t('copiedOnlyGoal') : ''].filter(Boolean).join(' ')
}

/** Of what nobody wears, the AI hears what it is: nothing was compared, and its name may be anything. */
function askAboutUnworn(card: CopiedItemCard, about: CopiedAbout, texts: Poe2Texts): string {
  const { t } = texts
  const name = officialGem(card.head.name ?? '') ?? knownName(card.head)
  // The build may be somebody else's file, and what it calls a skill can say anything.
  const skills = about.gem?.skills.filter((skill) => officialGem(skill) !== null) ?? []
  const isSaid = about.gem && (about.gem.is !== 'in' || skills.length > 0)
  const place = isSaid ? sayGemPlace({ ...about, gem: { ...about.gem!, skills } }, texts) : ''
  const known = [place, about.type === 'quest' ? '' : asksFor(card, texts)]
  return t(about.type === 'quest' ? 'aboutQuestQuestion' : 'aboutQuestion', {
    type: name ? `${sayType(about, texts)}, ${name}` : sayType(about, texts),
    known: known
      .filter(Boolean)
      .map((part) => `${part}${/[.!?]$/.test(part) ? '' : '.'} `)
      .join('')
  })
}

/** Without the names the person did not want. In Portuguese they are not all known, so nothing of what a
 *  quest item says goes. */
function textOfUnworn({ head, text }: CopiedItemCard, { type, hidden }: CopiedAbout): string {
  if (!hidden) {
    return text
  }
  const isUnsure = type === 'quest' && head.said !== undefined
  return withoutCampaignNames(isUnsure ? text.split(/^-{8}\s*$/m)[0]! : text)
}

const withText = (question: string, texts: Poe2Texts, card: CopiedItemCard): string => {
  const { t } = texts
  const text = card.about ? textOfUnworn(card, card.about) : card.text
  return `${question}\n\n${t('copiedTextBelow')}\n\n${text.trim().replaceAll('\r\n', '\n').slice(0, LONGEST_IN_QUESTION)}${chosenLines(card, texts)}`
}

/** Written where the person writes, for them to change and send. */
export function askAboutCopied(card: CopiedItemCard, texts: Poe2Texts): string {
  const { about } = card
  const question = about ? askAboutUnworn(card, about, texts) : askAboutWorn(card, texts)
  return withText(question, texts, card)
}

/** Nobody sells these, or the app has no idea of what they are. */
const NOT_SOLD: ReadonlySet<CopiedAbout['type']> = new Set(['quest', 'other', 'unknown'])
const GEMS: ReadonlySet<CopiedAbout['type']> = new Set(['gem', 'support'])

/** Whether to offer the question of the item serving the person: they wear it or it is a gem, and the
 *  game did not say that they cannot use it. */
export const mayServe = ({ about, head }: CopiedItemCard): boolean =>
  !head.unusable && (!about || GEMS.has(about.type))

/** To find another of what nobody wears; null for anything else. */
export const askForAlike = (card: CopiedItemCard, texts: Poe2Texts): string | null =>
  card.about && !NOT_SOLD.has(card.about.type)
    ? withText(texts.t('askAlikeText'), texts, card)
    : null

function askAboutWorn(card: CopiedItemCard, texts: Poe2Texts): string {
  const { head, result } = card
  const { t } = texts
  const written = ({ needs, reasons }: Pick<CopiedResult, 'needs' | 'reasons'>): string =>
    sayReasons([...needs, ...reasons], texts)
      .map(({ label, before, after }) =>
        before && after ? `${label}: ${before} → ${after}` : after ? `${label} (${after})` : label
      )
      .join('; ')
  const also = result?.also
  const parts = result
    ? [written(result), saySet(result, texts), also && sayAlso(also, texts).title]
    : []
  const lent = result?.lent ? t('copiedLent') : ''
  const whose = result ? whoseIs(result, texts) : ''
  const paid = card.paid ? sayPaid(card.paid, texts) : ''
  const share = sayShare(card, texts)?.full ?? ''
  const serves = card.serves ? sayServes(card.serves, texts) : ''
  const reasons = [
    whose,
    ...parts,
    also && written(also),
    lent,
    serves,
    share,
    asksFor(card, texts),
    paid
  ]
    .filter(Boolean)
    .map((part) => `${part}${/[.!?]$/.test(part!) ? '' : '.'} `)
    .join('')
  return t('copiedQuestion', {
    name: knownName(head) ?? t('copiedUnnamed'),
    answer: result ? sayCopied({ ...card, result }, texts).answer : '',
    reasons
  })
}
