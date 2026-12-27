import { useState } from 'react'
import { Funnel, Gamepad2, Layers, Sparkles } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { SIMPLE_BASE } from '../../../../../shared/poe2/session-help'
import { useText } from '../../i18n/use-text'
import { madeText, NAMED, troubleText } from '../../session-help/help-words'
import { askHelp, useSessionHelp } from '../../session-help/session-help-store'
import { THINGS } from '../../ready-to-play/things'
import { OptionRow, RowIcon } from '../rows'
import { CleanRows } from './CleanRows'
import { NeverSinkRow } from './NeverSinkRow'

const HOW = ['filterHowOpen', 'filterHowPick', 'filterHowReload'] as const

export function FilterPage(): React.JSX.Element {
  const text = useText()
  const { t } = text
  const filter = useSessionHelp(({ state }) => state?.filter)
  const [failed, setFailed] = useState(false)
  const ask = (what: Parameters<typeof askHelp>[0]): void =>
    void askHelp(what).then((done) => setFailed(!done))
  const on = filter?.on ?? false
  const now = filter && on ? madeText(text, filter) : null
  return (
    <SettingsGroup>
      <OptionRow
        icon={<RowIcon icon={Funnel} />}
        label={t(THINGS.filter.name)}
        htmlFor="settings-filter"
        text={
          <>
            {t('filterOnText')}
            {on ? <span className="mt-1 block">{t('filterOffHint')}</span> : null}
            {failed || filter?.trouble ? (
              <span role="alert" className="mt-1 block text-destructive">
                {filter?.trouble ? troubleText(text, filter.trouble) : t('sessionHelpFailed')}
              </span>
            ) : null}
          </>
        }
      >
        <Switch
          id="settings-filter"
          checked={on}
          disabled={!filter}
          onCheckedChange={(next) => void THINGS.filter.turn(next).then((done) => setFailed(!done))}
        />
      </OptionRow>
      {filter && on ? (
        <>
          <OptionRow
            icon={<RowIcon icon={Layers} />}
            label={t('filterBase')}
            text={t(filter.base === SIMPLE_BASE ? 'filterSimpleText' : 'filterBaseText')}
          >
            <Select value={filter.base} onValueChange={(base) => ask((api) => api.setBase(base))}>
              <SelectTrigger
                size="sm"
                // The end of the name tells one NeverSink from another.
                className="max-w-full min-w-56"
                aria-label={t('filterBase')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" align="end">
                <SelectItem value={SIMPLE_BASE}>{t('filterSimple')}</SelectItem>
                {filter.bases.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </OptionRow>
          <NeverSinkRow
            now={filter.neverSink}
            press={(what) => ask((api) => api.neverSink(what))}
          />
          <CleanRows now={filter.cleaning} change={(what) => ask((api) => api.clean(what))} />
          {now ? (
            <OptionRow
              icon={<RowIcon icon={Sparkles} />}
              label={t('filterNow')}
              text={<span role="status">{now}</span>}
            />
          ) : null}
          <OptionRow
            icon={<RowIcon icon={Gamepad2} />}
            label={t('filterHow')}
            text={HOW.map((step) => (
              <span key={step} className="block">
                {t(step, NAMED)}
              </span>
            ))}
          />
        </>
      ) : null}
    </SettingsGroup>
  )
}
