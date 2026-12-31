import type { AdjustedFound } from '../../../../shared/poe2/copied-item'
import type { AdjustedAd, AdjustLine } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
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

function Has(props: {
  line: AdjustLine
  value: number | null
  texts: Poe2Texts
}): React.JSX.Element {
  const { line, value, texts } = props
  const { t, n } = texts
  const own = line.value!
  const [before, sign, percent, after] = aroundNumber(line, texts)
  return (
    <li>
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
      {after} <small>{t('adsYours', { value: n(own, 2) })}</small>
    </li>
  )
}

function Ad(props: {
  ad: AdjustedAd
  lines: readonly AdjustLine[]
  texts: Poe2Texts
}): React.JSX.Element {
  const { ad, lines, texts } = props
  const { t, n } = texts
  const about = [
    ad.listedAt === null ? null : t('adsSince', { age: sayAge(ad.listedAt, texts) }),
    ad.itemLevel === null ? null : t('adsItemLevel', { level: n(ad.itemLevel) })
  ].filter(Boolean)
  return (
    <li>
      <p>
        <b>
          {n(ad.amount, 2)} {sayCurrency(ad.currency)}
        </b>
        <small>{about.join(' · ')}</small>
      </p>
      <ul>
        {lines
          .filter(({ key }) => Object.hasOwn(ad.has, key))
          .map((line) => (
            <Has key={line.key} line={line} value={ad.has[line.key] ?? null} texts={texts} />
          ))}
      </ul>
    </li>
  )
}

/** An ad is what somebody asks and not what the item is worth, so no number here is called its value. */
function sayAsked({ worth }: AdjustedFound, texts: Poe2Texts): string {
  const { value, known } = sayWorth(worth, texts)
  if (!known) {
    return `${value.charAt(0).toUpperCase()}${value.slice(1)}.`
  }
  return texts.t(worth.is === 'range' && worth.atLeast ? 'adsYoursFrom' : 'adsAsked', { value })
}

/** What the last search found: how many there are and the cheapest of them. Never who sells them. */
export function AdsForSale(props: {
  found: AdjustedFound
  /** Of the item, with its own numbers. */
  lines: readonly AdjustLine[]
  texts: Poe2Texts
  /** Another search is on its way: these are of the one before. */
  isPast: boolean
  onOpenSite: () => void
}): React.JSX.Element {
  const { found, lines, texts, isPast, onOpenSite } = props
  const { t, n } = texts
  useEachMinute()
  const { total, ads, tryWithout } = found
  const first = lines.find(({ key }) => key === tryWithout)
  return (
    <section className="ads-for-sale" aria-label={t('adsTitle')} aria-busy={isPast || undefined}>
      <header>
        <div role="status">
          <h4>
            {total === 0 ? t('adsNone') : t(total === 1 ? 'adsOne' : 'adsTotal', { n: n(total) })}
          </h4>
          {total === 0 ? (
            first ? (
              <p>{t('adsTryWithout', { name: nameOfLine(first, texts) })}</p>
            ) : null
          ) : (
            <p>{sayAsked(found, texts)}</p>
          )}
        </div>
        <Button symbol="openOutside" title={t('copiedSearchText')} onClick={onOpenSite}>
          {t('adsOpenSite')}
        </Button>
      </header>
      {ads.length > 0 ? (
        <>
          {total > ads.length ? <p>{t('adsCheapest', { n: n(ads.length) })}</p> : null}
          <ol>
            {ads.map((ad, at) => (
              <Ad key={at} ad={ad} lines={lines} texts={texts} />
            ))}
          </ol>
        </>
      ) : null}
    </section>
  )
}
