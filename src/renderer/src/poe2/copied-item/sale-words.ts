import type { CopiedResult, ItemSale } from '../../../../shared/poe2/copied-item'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import type { CopiedSaid } from './copied-words'

type Sign = NonNullable<CopiedResult['sale']>

/** What follows "it is not for you". */
const SIGNS: Partial<Record<Sign['why'], TextKey>> = {
  unique: 'copiedUnique',
  'many-wanted': 'copiedWanted',
  'some-wanted': 'copiedWanted',
  'fair-together': 'copiedWanted',
  'best-for-others': 'copiedBestForOthers',
  'crafting-base': 'copiedBase',
  'unsure-tier': 'copiedUnsureSale'
}

/** Its modifiers say that others may want it. A guess, only for when there is no value. */
export const mayBeWanted = ({ sale }: CopiedResult): boolean =>
  sale?.answer === 'check-price' || sale?.answer === 'maybe'

const listsWanted = ({ reasons }: CopiedResult): boolean => reasons.some(({ is }) => is === 'mod')

/** What the value found says of an item, by itself. */
export function saySale(sale: 'sell' | 'may-sell', { t }: Poe2Texts): Omit<CopiedSaid, 'text'> {
  return { tone: 'keep', icon: 'shop', answer: t(sale === 'sell' ? 'copiedSell' : 'copiedMaySell') }
}

/** Told to leave it or to sell it, or with no sign of a value: what another build of theirs takes back. */
export const isLetGo = ({ answer, sale: signs }: CopiedResult, sale: ItemSale): boolean =>
  (answer === 'not-better' || answer === 'other-build') &&
  (sale === 'sell' || sale === 'leave' || (sale === 'unknown' && signs?.answer === 'vendor'))

/** The person will not wear it: whether to sell it, by its value or, without one, by its modifiers. */
export function sayNotForYou(result: CopiedResult, sale: ItemSale, texts: Poe2Texts): CopiedSaid {
  const { t } = texts
  const other = result.answer === 'other-build'
  const first = t(other ? 'copiedOtherBuild' : 'copiedNotBetter')
  // The modifiers under it are of what others look for.
  const wanted = listsWanted(result) ? t('copiedOthersWant') : ''
  // Measured beside an empty hand, it may still be of use: never told to be left behind.
  const mayServe = result.answer === 'not-better' && result.place?.emptyHand === true
  const hasSign = mayBeWanted(result)
  if (mayServe && (sale === 'leave' || (sale === 'unknown' && !hasSign))) {
    return { tone: 'quiet', icon: 'close', answer: first, text: wanted }
  }
  switch (sale) {
    case 'sell':
    case 'may-sell':
      return { ...saySale(sale, texts), text: [first, wanted].filter(Boolean).join('. ') }
    case 'leave':
      return {
        tone: 'quiet',
        icon: 'close',
        answer: t('copiedVendor'),
        text: [first, wanted].filter(Boolean).join('. ')
      }
    case 'looking':
      return { tone: 'quiet', icon: 'close', answer: first, text: wanted }
    case 'unknown':
      return bySigns(result, first, texts)
  }
}

function bySigns(result: CopiedResult, first: string, { t }: Poe2Texts): CopiedSaid {
  const { sale } = result
  switch (sale?.answer) {
    case 'check-price':
    case 'maybe': {
      const why = SIGNS[sale.why]
      return {
        tone: 'keep',
        icon: 'shop',
        answer: t(sale.answer === 'maybe' ? 'copiedMaybe' : 'copiedCheckPrice'),
        text: why ? `${first}, ${t(why)}` : first
      }
    }
    // No good sign is no price: only a value ever says to leave it.
    case 'vendor':
      return {
        tone: 'quiet',
        icon: 'close',
        answer: first,
        text: t('copiedNoSign')
      }
    default:
      return {
        tone: 'quiet',
        icon: 'close',
        answer: first,
        text: t('copiedSaleUnknown')
      }
  }
}
