import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { useLive } from '../playing/live-character'
import { useShellPlace } from '../shell/shell-place'
import { Button } from '../system/Button'
import { SettingGroup, SettingRow } from '../system/Settings'
import { isWaiting } from './bring-flow'
import { useBring } from './bring-state'
import { startBring } from './bring-store'
import '../styles/poe2-bring.css'

/** Where there is no build yet: the one being brought was left in the middle, and is a press away. */
export function BringWaiting({
  kind = 'plain'
}: {
  kind?: 'main' | 'plain'
}): React.JSX.Element | null {
  const { t } = useText()
  const talk = useBring()
  const isHere = useShellPlace((state) => state.bringing)
  // What the level asked waits for.
  useBuild((state) => state.build)
  useLive((state) => state.game)
  if (isHere || !isWaiting(talk)) {
    return null
  }
  const { wait, tray, draft, groups, choices, page } = talk
  const n = draft.length || groups.flat().length || tray.length
  const text =
    wait === 'level'
      ? t('bringLevel')
      : wait === 'choose'
        ? t('bringPageMany', { n: choices.length })
        : n > 0
          ? t(n === 1 ? 'partsArrivedOne' : 'partsArrived', { n })
          : page?.replace(/^https:\/\/(?:www\.)?/, '')
  return (
    <div className="bring-waiting">
      <SettingGroup>
        <SettingRow symbol="build" name={t('bringBegun')} text={text}>
          <Button kind={kind} onClick={startBring}>
            {t('next')}
          </Button>
        </SettingRow>
      </SettingGroup>
    </div>
  )
}
