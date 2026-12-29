import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { useLive } from '../playing/live-character'
import { useShellPlace } from '../shell/shell-place'
import { Button } from '../system/Button'
import { SettingGroup, SettingRow } from '../system/Settings'
import { waitingTalk } from './bring-flow'
import { saidNow } from './said-now'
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
  const isHere = useShellPlace((state) => state.bringing)
  // What the level asked waits for.
  useBuild((state) => state.build)
  const reading = useBuild((state) => state.reading)
  useLive((state) => state.game)
  const talk = useBring(waitingTalk)
  if (isHere || !talk) {
    return null
  }
  const { wait, tray, draft, groups, choices, page, unseen, lines } = talk
  const n = draft.length || groups.flat().length || tray.length
  const said = unseen ? saidNow(lines)[0] : null
  const text = said
    ? t(said.key, said.params)
    : unseen && reading
      ? t('readingBuild')
      : wait === 'level'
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
