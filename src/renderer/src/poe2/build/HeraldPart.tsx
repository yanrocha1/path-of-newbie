import { useId, useState } from 'react'
import {
  PACE_LIMITS,
  paceNumber,
  type HeraldEstimate,
  type HeraldPace
} from '../../../../shared/poe2/engine'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { measureWithNewPace } from '../live/own-numbers-store'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
import { useBuild } from './current-build'
import { sayEstimate } from './number-facts-words'

const MOST_LETTERS = 6
const FIELDS = [
  ['cycle', 'heraldCycle'],
  ['hits', 'heraldHitsField']
] as const
type Written = Readonly<Record<(typeof FIELDS)[number][0], string>>

/** As many decimals as the person would write, with the comma or the point of their language. */
const writtenOf = (value: number | null, language: string): string =>
  value === null
    ? ''
    : value.toLocaleString(language, { maximumFractionDigits: 2, useGrouping: false })
const numberIn = (written: string): number => Number(written.replace(',', '.') || Number.NaN)

function PaceForm(props: { herald: HeraldEstimate; onDone: () => void }): React.JSX.Element {
  const { herald, onDone } = props
  const { t, n } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const words = useGameWords()
  const importedAt = useBuild((state) => state.build?.source.importedAt)
  const { usualCycle, usualHits } = herald
  const usual: Written = {
    cycle: writtenOf(usualCycle, language),
    hits: writtenOf(usualHits, language)
  }
  const [written, setWritten] = useState<Written>({
    cycle: writtenOf(herald.cycle, language),
    hits: writtenOf(herald.hits, language)
  })
  const [state, setState] = useState<'open' | 'waiting' | 'failed'>('open')
  // The app's own may be outside of what a person can say: whoever hits very slowly.
  const isWrong = (id: keyof Written): boolean =>
    (written[id] !== usual[id] || written[id] === '') &&
    paceNumber(id, numberIn(written[id])) === null
  const isOwn = herald.cycle !== usualCycle || herald.hits !== usualHits
  const keep = async (pace: HeraldPace | null): Promise<void> => {
    if (!importedAt) {
      return
    }
    setState('waiting')
    try {
      await window.api.poe2Build.keepPace(importedAt, pace)
      measureWithNewPace()
      onDone()
    } catch (error) {
      console.error('[poe2] the pace was not kept', error)
      setState('failed')
    }
  }
  // What was left as the app had it goes on being the app's, also when the build changes.
  const said = (id: keyof Written): number | null =>
    written[id] === usual[id] ? null : paceNumber(id, numberIn(written[id]))
  const use = (): void => {
    const pace = { skill: herald.source, cycle: said('cycle'), hits: said('hits') }
    void keep(pace.cycle === null && pace.hits === null ? null : pace)
  }
  return (
    <>
      {herald.isShown ? null : <p>{t('heraldBesideWhy')}</p>}
      {sayEstimate(herald, { t, n }, words).map((line) => (
        <p key={line}>{line}</p>
      ))}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (state !== 'waiting' && !FIELDS.some(([id]) => isWrong(id))) {
            use()
          }
        }}
      >
        {usualCycle !== null && usualHits !== null && herald.full !== null ? (
          <p>{t('heraldStart', { hits: usual.hits, cycle: usual.cycle, full: n(herald.full) })}</p>
        ) : null}
        {FIELDS.map(([id, label]) => (
          <Field
            key={id}
            label={t(label)}
            inputMode="decimal"
            autoComplete="off"
            maxLength={MOST_LETTERS}
            value={written[id]}
            problem={
              isWrong(id)
                ? t('heraldBetween', { min: n(PACE_LIMITS[id].min, 1), max: PACE_LIMITS[id].max })
                : undefined
            }
            onChange={({ target }) => setWritten({ ...written, [id]: target.value })}
          />
        ))}
        <Button
          type="submit"
          disabled={FIELDS.some(([id]) => isWrong(id))}
          waiting={state === 'waiting'}
        >
          {t('heraldUse')}
        </Button>
        {isOwn ? (
          <Button kind="word" disabled={state === 'waiting'} onClick={() => void keep(null)}>
            {t('heraldReset')}
          </Button>
        ) : null}
        {state === 'failed' ? <p role="alert">{t('heraldFailed')}</p> : null}
      </form>
    </>
  )
}

/** How the damage of an explosion was estimated, and where to say how one really plays. */
export function HeraldPart({ herald }: { herald: HeraldEstimate }): React.JSX.Element {
  const { t, n } = useText()
  const words = useGameWords()
  const [open, setOpen] = useState(false)
  const form = useId()
  const { cycle, hits, damagePerSecond } = herald
  return (
    <section className="bd-further own-attributes bd-herald">
      <button
        type="button"
        className="numbers-more"
        aria-expanded={open}
        aria-controls={open ? form : undefined}
        onClick={() => setOpen(!open)}
      >
        {herald.isShown || damagePerSecond === null
          ? t('heraldLine', {
              skill: words.name('gems', herald.name),
              cycle: cycle === null ? '?' : n(cycle, 1),
              hits: hits === null ? '?' : n(hits, 2)
            })
          : t('heraldBeside', {
              skill: words.name('gems', herald.name),
              damage: n(Math.round(damagePerSecond))
            })}
        <Icon name="arrow" size={15} inherit />
      </button>
      {open ? (
        <div id={form}>
          <PaceForm key={`${cycle}/${hits}`} herald={herald} onDone={() => setOpen(false)} />
        </div>
      ) : null}
    </section>
  )
}
