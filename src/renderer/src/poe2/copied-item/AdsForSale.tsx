import { useState } from 'react'
import type { ForSale } from '../../../../shared/poe2/copied-item'
import type { AdjustedAd, AdjustedWorth, AdjustLine } from '../../../../shared/poe2/trade'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { useEachMinute } from '../last-values/use-each-minute'
import { sayAge } from '../last-values/value-age'
import { sayCurrency, sayWorth } from '../prices/price-words'
import { Button } from '../system/Button'
import { nameOfLine } from './adjust-words'

/** With its own marks, so that they stay by the number: +38%. */
const ONE_NUMBER = /([+-]?)\d+(?:[.,]\d+)?(%?)/g

/** The line as the item has it, with the number of the one for sale in its place. */
function aroundNumber(
  line: AdjustLine,
  texts: Poe2Texts
): readonly [string, string, string, string] {
  const name = nameOfLine(line, texts)
  const numbers = line.number || line.isMiddle ? [] : [...name.matchAll(ONE_NUMBER)]
  const [first] = numbers
  return first && numbers.length === 1
    ? [
        name.slice(0, first.index),
        first[1] ?? '',
        first[2] ?? '',
        name.slice(first.index + first[0].length)
      ]
    : [`${name}: `, '', '', '']
}

type Compared = { readonly line: AdjustLine; readonly value: number | null }

/** The line with the number of the ad in it, beside the one of the person's item when `own` is asked for. */
function Has(props: Compared & { texts: Poe2Texts; withOwn?: true }): React.JSX.Element {
  const { line, value, texts, withOwn } = props
  const { t, n } = texts
  const own = line.value!
  const [before, sign, percent, after] = aroundNumber(line, texts)
  return (
    <>
      {before}
      {value === null ? (
        t('adsUnsaid')
      ) : (
        <span
          className="po-change"
          data-turn={value > own ? 'better' : value < own ? 'worse' : 'same'}
        >
          {value === own ? null : (
            <span className="po-said">{t(value > own ? 'adsBetter' : 'adsWorse')} </span>
          )}
          {sign}
          {n(value, 2)}
          {percent}
        </span>
      )}
      {after}
      {withOwn ? <small> {t('adsYours', { value: n(own, 2) })}</small> : null}
    </>
  )
}

/** Only what is not as in the person's item. The worse first: with no room for all, those are not the ones
 *  left out. */
function Differs({
  has,
  lacks,
  ad: { isWhole, more },
  texts
}: {
  has: readonly Compared[]
  lacks: string | null
  ad: AdjustedAd
  texts: Poe2Texts
}): React.JSX.Element {
  const { t, n } = texts
  const said = has.filter(({ value }) => value !== null)
  const worse = said.filter(({ line, value }) => value! < line.value!)
  const better = said.filter(({ line, value }) => value! > line.value!)
  const differs = [...worse, ...better]
  const unsaid = has.length - said.length
  return (
    <span className="ad-differs">
      {lacks ? <span>{lacks}</span> : null}
      {differs.map(({ line, value }) => (
        <span key={line.key}>
          <Has line={line} value={value} texts={texts} />
        </span>
      ))}
      {differs.length === 0 && unsaid === 0 && !lacks ? (
        <span>{t(isWhole ? 'adsSame' : 'adsSameAsked')}</span>
      ) : null}
      {unsaid > 0 ? (
        <span>{t(unsaid === 1 ? 'adsUnsaidOne' : 'adsUnsaidMany', { n: n(unsaid) })}</span>
      ) : null}
      {more.length > 0 ? <span>{t('adsMore', { lines: more.join(', ') })}</span> : null}
    </span>
  )
}

/** One or two lines, to be read at a glance. Pressed, it has all its lines. */
function Ad(props: {
  ad: AdjustedAd
  lines: readonly AdjustLine[]
  texts: Poe2Texts
  isOpen: boolean
  compact: boolean
  onPress: () => void
}): React.JSX.Element {
  const { ad, lines, texts, isOpen, compact, onPress } = props
  const { t, n } = texts
  const has = lines
    .filter(({ key }) => Object.hasOwn(ad.has, key))
    .map((line): Compared => ({ line, value: ad.has[line.key] ?? null }))
  const without = lines.filter(({ key }) => ad.lacks?.includes(key))
  const lacks =
    without.length > 0
      ? t('adsLacks', { lines: without.map((line) => nameOfLine(line, texts)).join(', ') })
      : null
  return (
    <li>
      <button type="button" aria-expanded={isOpen} onClick={onPress}>
        <span className="ad-asks">
          <b>
            {n(ad.amount, 2)} {sayCurrency(ad.currency)}
          </b>
          {ad.listedAt === null ? null : <small>{sayAge(ad.listedAt, texts)}</small>}
          {ad.itemLevel === null || (compact && !isOpen) ? null : (
            <small className="ad-level">{t('adsItemLevel', { level: n(ad.itemLevel) })}</small>
          )}
        </span>
        {isOpen ? (
          <span className="ad-has">
            {lacks ? <span>{lacks}</span> : null}
            {has.map(({ line, value }) => (
              <span key={line.key}>
                <Has line={line} value={value} texts={texts} withOwn />
              </span>
            ))}
            {ad.more.length > 0 ? <span>{t('adsMore', { lines: ad.more.join(', ') })}</span> : null}
          </span>
        ) : (
          <Differs has={has} lacks={lacks} ad={ad} texts={texts} />
        )}
      </button>
    </li>
  )
}

const nameOfAd = (at: number, { amount, currency, listedAt }: AdjustedAd): string =>
  [at, amount, currency, listedAt].join(' ')

/** An ad is what somebody asks and not what the item is worth, so no number here is called its value. */
function sayAsked(worth: AdjustedWorth, texts: Poe2Texts): string {
  const { value, known } = sayWorth(worth, texts)
  if (!known) {
    // That there is none is already said over it.
    return worth.is === 'none'
      ? texts.t('adsOfYours')
      : `${texts.t('adsOfYours')} ${value.charAt(0).toUpperCase()}${value.slice(1)}.`
  }
  return texts.t(worth.is === 'range' && worth.atLeast ? 'adsYoursFrom' : 'adsAsked', { value })
}

/** What the last search found: how many there are and the cheapest of them. Never who sells them. */
export function AdsForSale(props: {
  /** `worth`: only of a search of the person. The app's value is above, and nothing here is another one. */
  found: ForSale & { readonly worth?: AdjustedWorth }
  /** The value above is of the price file, and not of this search. */
  isValueOfFile?: boolean
  /** Why none of them asks about the value above. */
  whyNone?: TextKey | null
  /** Of the item, with its own numbers. */
  lines: readonly AdjustLine[]
  texts: Poe2Texts
  /** Another search is on its way: these are of the one before. */
  isPast: boolean
  /** For a narrow place: the level of each item only once it is open. */
  compact: boolean
  onOpenSite: () => void
}): React.JSX.Element {
  const { found, isValueOfFile = false, whyNone, lines, texts, isPast, compact, onOpenSite } = props
  const { t, n } = texts
  useEachMinute()
  const [open, setOpen] = useState<string | null>(null)
  const { total, ads, tryWithout, worth } = found
  const first = lines.find(({ key }) => key === tryWithout)
  return (
    <section className="ads-for-sale" aria-label={t('adsTitle')} aria-busy={isPast || undefined}>
      <header>
        <div role="status">
          <h4>
            {total === 0 ? t('adsNone') : t(total === 1 ? 'adsOne' : 'adsTotal', { n: n(total) })}
          </h4>
          <p>
            {[
              worth ? sayAsked(worth, texts) : t(isValueOfFile ? 'adsOfSite' : 'adsOfValue'),
              total > ads.length &&
                ads.length > 0 &&
                // Said already.
                whyNone !== 'adsValueAbove' &&
                t('adsCheapest', { n: n(ads.length) })
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
          {whyNone ? <p data-why>{t(whyNone, { n: n(ads.length) })}</p> : null}
          {total === 0 && first ? (
            <p>{t('adsTryWithout', { name: nameOfLine(first, texts) })}</p>
          ) : null}
        </div>
        <Button symbol="openOutside" title={t('copiedSearchText')} onClick={onOpenSite}>
          {t('adsOpenSite')}
        </Button>
      </header>
      {ads.length > 0 ? (
        <ol>
          {ads.map((ad, at) => {
            const name = nameOfAd(at, ad)
            return (
              <Ad
                key={name}
                ad={ad}
                lines={lines}
                texts={texts}
                isOpen={name === open}
                compact={compact}
                onPress={() => setOpen(name === open ? null : name)}
              />
            )
          })}
        </ol>
      ) : null}
    </section>
  )
}
