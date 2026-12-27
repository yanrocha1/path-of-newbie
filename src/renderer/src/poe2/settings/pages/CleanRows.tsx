import { useId } from 'react'
import { Brush, Eye, ListFilter, Sparkle, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/class-names'
import {
  FILTER_STEPS,
  type CleaningChange,
  type FilterCleaning
} from '../../../../../shared/poe2/session-help'
import { useText } from '../../i18n/use-text'
import { kindName, stepName, whatGoes } from '../../session-help/clean-words'
import { OptionRow, RowIcon } from '../rows'

type Rows = {
  readonly now: FilterCleaning
  readonly change: (change: CleaningChange) => void
}

function HowMuch({ now: { step }, change }: Rows): React.JSX.Element {
  const text = useText()
  const { t } = text
  const group = useId()
  return (
    <OptionRow
      icon={<RowIcon icon={ListFilter} />}
      label={t('cleanHowMuch')}
      labelId={`${group}-name`}
      text={
        <span role="status">
          {step === null ? (
            t('cleanNobody')
          ) : (
            <>
              <b className="font-medium text-foreground">{stepName(text, step)}</b>
              <span className="block">{whatGoes(text, step)}</span>
            </>
          )}
        </span>
      }
      below
    >
      <div className="flex flex-col gap-3 pl-11.5">
        <div
          role="radiogroup"
          aria-labelledby={`${group}-name`}
          className="grid grid-cols-6 gap-2 aria-disabled:opacity-50"
          aria-disabled={step === null}
        >
          {FILTER_STEPS.map((one) => (
            <label
              key={one}
              title={stepName(text, one)}
              className={cn(
                'group flex h-8 items-center rounded-md has-focus-visible:ring-2 has-focus-visible:ring-ring',
                step === null ? null : 'cursor-pointer'
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={group}
                aria-label={`${stepName(text, one)}. ${whatGoes(text, one)}`}
                checked={step === one}
                disabled={step === null}
                onChange={() => change({ step: one })}
              />
              <span
                className={cn(
                  'h-2 w-full rounded-full transition-colors',
                  step !== null && one <= step
                    ? 'bg-primary'
                    : 'bg-foreground/15 group-hover:bg-foreground/30',
                  one === step && 'h-3.5'
                )}
              />
            </label>
          ))}
        </div>
        <div className="flex justify-between gap-4 -mt-2 text-settings-detail text-muted-foreground">
          <span>{t('cleanMost')}</span>
          <span>{t('cleanLeast')}</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={!step}
          onClick={() => change({ tooMuch: true })}
        >
          {t('cleanTooMuch')}
        </Button>
      </div>
    </OptionRow>
  )
}

function NeverHide({ now: { keep }, change }: Rows): React.JSX.Element {
  const text = useText()
  const { t } = text
  return (
    <OptionRow icon={<RowIcon icon={Eye} />} label={t('cleanKeep')} text={t('cleanKeepText')} below>
      <ul className="flex flex-wrap gap-2 pl-11.5">
        {keep.map((kind) => (
          <li key={kind}>
            <Button
              variant="outline"
              size="sm"
              aria-label={t('cleanKeepOff', { kind: kindName(text, kind) })}
              onClick={() => change({ mayHide: kind })}
            >
              {kindName(text, kind)}
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </OptionRow>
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
      <OptionRow
        icon={<RowIcon icon={Brush} />}
        label={t('cleanSuggest')}
        htmlFor="settings-filter-suggest"
        text={t('cleanSuggestText')}
      >
        <Switch
          id="settings-filter-suggest"
          checked={now.suggests}
          onCheckedChange={(suggests) => change({ suggests })}
        />
      </OptionRow>
      {now.suggests ? (
        <OptionRow
          icon={<RowIcon icon={Sparkle} />}
          label={t('cleanByItself')}
          htmlFor="settings-filter-by-itself"
          text={t('cleanByItselfText')}
        >
          <Switch
            id="settings-filter-by-itself"
            checked={now.byItself}
            onCheckedChange={(byItself) => change({ byItself })}
          />
        </OptionRow>
      ) : null}
    </>
  )
}
