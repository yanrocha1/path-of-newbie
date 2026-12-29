import { useState } from 'react'
import { Funnel, Gamepad2, Layers, Sparkles } from 'lucide-react'
import { SIMPLE_BASE } from '../../../../../shared/poe2/session-help'
import { useText } from '../../i18n/use-text'
import { madeText, NAMED, troubleText } from '../../session-help/help-words'
import { askHelp, useSessionHelp } from '../../session-help/session-help-store'
import { THINGS } from '../../ready-to-play/things'
import { CleanRows } from './CleanRows'
import { NeverSinkRow } from './NeverSinkRow'
import { Pick } from '../../system/Pick'
import { SettingGroup, SettingRow } from '../../system/Settings'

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
    <SettingGroup>
      <SettingRow
        symbol={Funnel}
        name={t(THINGS.filter.name)}
        text={
          <>
            {t('filterOnText')}
            {on ? <span>{t('filterOffHint')}</span> : null}
            {failed || filter?.trouble ? (
              <span role="alert" data-problem="">
                {filter?.trouble ? troubleText(text, filter.trouble) : t('sessionHelpFailed')}
              </span>
            ) : null}
          </>
        }
        id="settings-filter"
        on={on}
        disabled={!filter}
        onChange={(next) => void THINGS.filter.turn(next).then((done) => setFailed(!done))}
      />
      {filter && on ? (
        <>
          <SettingRow
            symbol={Layers}
            name={t('filterBase')}
            text={t(filter.base === SIMPLE_BASE ? 'filterSimpleText' : 'filterBaseText')}
          >
            <Pick
              label={t('filterBase')}
              value={filter.base}
              onChange={(base) => ask((api) => api.setBase(base))}
              options={[
                { value: SIMPLE_BASE, name: t('filterSimple') },
                ...filter.bases.map(({ id, name }) => ({ value: id, name }))
              ]}
            />
          </SettingRow>
          <NeverSinkRow
            now={filter.neverSink}
            press={(what) => ask((api) => api.neverSink(what))}
          />
          <CleanRows now={filter.cleaning} change={(what) => ask((api) => api.clean(what))} />
          {now ? (
            <SettingRow
              symbol={Sparkles}
              name={t('filterNow')}
              text={<span role="status">{now}</span>}
            />
          ) : null}
          <SettingRow
            symbol={Gamepad2}
            name={t('filterHow')}
            text={HOW.map((step) => (
              <span key={step}>{t(step, NAMED)}</span>
            ))}
          />
        </>
      ) : null}
    </SettingGroup>
  )
}
