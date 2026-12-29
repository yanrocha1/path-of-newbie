import { useId } from 'react'
import { Brush, Eye, ListFilter, Sparkle } from 'lucide-react'
import {
  FILTER_STEPS,
  type CleaningChange,
  type FilterCleaning
} from '../../../../../shared/poe2/session-help'
import { useText } from '../../i18n/use-text'
import { kindName, stepName, whatGoes } from '../../session-help/clean-words'
import { Button } from '../../system/Button'
import { SettingRow } from '../../system/Settings'

type Rows = {
  readonly now: FilterCleaning
  readonly change: (change: CleaningChange) => void
}

function HowMuch({ now: { step }, change }: Rows): React.JSX.Element {
  const text = useText()
  const { t } = text
  const group = useId()
  return (
    <SettingRow
      symbol={ListFilter}
      name={t('cleanHowMuch')}
      text={
        <span role="status">
          {step === null ? (
            t('cleanNobody')
          ) : (
            <>
              <span data-said="">{stepName(text, step)}</span> {whatGoes(text, step)}
            </>
          )}
        </span>
      }
      below={
        <>
          <div
            role="radiogroup"
            aria-label={t('cleanHowMuch')}
            className="filter-steps"
            aria-disabled={step === null}
          >
            {FILTER_STEPS.map((one) => (
              <label key={one} title={stepName(text, one)} data-in={step !== null && one <= step}>
                <input
                  type="radio"
                  name={group}
                  aria-label={`${stepName(text, one)}. ${whatGoes(text, one)}`}
                  checked={step === one}
                  disabled={step === null}
                  onChange={() => change({ step: one })}
                />
              </label>
            ))}
          </div>
          <p className="filter-ends">
            <span>{t('cleanMost')}</span>
            <span>{t('cleanLeast')}</span>
          </p>
          <div className="settings-starters">
            <Button disabled={!step} onClick={() => change({ tooMuch: true })}>
              {t('cleanTooMuch')}
            </Button>
          </div>
        </>
      }
    />
  )
}

function NeverHide({ now: { keep }, change }: Rows): React.JSX.Element {
  const text = useText()
  const { t } = text
  return (
    <SettingRow
      symbol={Eye}
      name={t('cleanKeep')}
      text={t('cleanKeepText')}
      below={
        <ul className="settings-starters">
          {keep.map((kind) => (
            <li key={kind}>
              <Button
                symbol="close"
                aria-label={t('cleanKeepOff', { kind: kindName(text, kind) })}
                onClick={() => change({ mayHide: kind })}
              >
                {kindName(text, kind)}
              </Button>
            </li>
          ))}
        </ul>
      }
    />
  )
}

/** How much the filter hides, what it never hides, and who decides when. */
export function CleanRows(rows: Rows): React.JSX.Element {
  const { t } = useText()
  const { now, change } = rows
  return (
    <>
      <HowMuch {...rows} />
      {now.keep.length > 0 ? <NeverHide {...rows} /> : null}
      <SettingRow
        symbol={Brush}
        name={t('cleanSuggest')}
        text={t('cleanSuggestText')}
        id="settings-filter-suggest"
        on={now.suggests}
        onChange={(suggests) => change({ suggests })}
      />
      {now.suggests ? (
        <SettingRow
          symbol={Sparkle}
          name={t('cleanByItself')}
          text={t('cleanByItselfText')}
          id="settings-filter-by-itself"
          on={now.byItself}
          onChange={(byItself) => change({ byItself })}
        />
      ) : null}
    </>
  )
}
