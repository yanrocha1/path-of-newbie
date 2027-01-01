import { useState } from 'react'
import { Keyboard, Move, PanelTop } from 'lucide-react'
import { readCorner, type PanelCorner } from '../../../../shared/poe2/windows/panel'
import type { Poe2WindowsChange } from '../../../../shared/poe2/windows/windows-state'
import { useText, type TextKey } from '../i18n/use-text'
import { Pick } from '../system/Pick'
import { SettingRow } from '../system/Settings'
import { isShortcutOfApp } from '../windows/shortcut-of-app'
import { ShortcutField } from '../windows/ShortcutField'
import { changeWindows, useWindows } from '../windows/windows-store'

const CORNERS: Record<PanelCorner, TextKey> = {
  'left-top': 'panelLeftTop',
  'left-bottom': 'panelLeftBottom',
  'right-top': 'panelRightTop',
  'right-bottom': 'panelRightBottom'
}

/** The game's own key for a screenshot, which the panel would take from it. */
export const PHOTO_OF_GAME = 'F8'

/** The panel over the game, that only its shortcut opens. */
export function PanelSetting(): React.JSX.Element | null {
  const { t } = useText()
  const state = useWindows((store) => store.state)
  const [problem, setProblem] = useState<{ text: TextKey; keys?: string } | null>(null)
  const [failed, setFailed] = useState(false)
  if (!state) {
    return null
  }
  const { mini, panel, whole, panelKeyOf } = state
  const change = (next: Poe2WindowsChange): void =>
    void changeWindows(next).then((changed) => setFailed(!changed))
  const said =
    problem ??
    (panelKeyOf && { text: panelKeyOf === 'mini' ? 'winShortcutOfMini' : 'winShortcutTaken' })
  return (
    <>
      <SettingRow
        symbol={PanelTop}
        name={t('panelOn')}
        text={t('panelOnText', { keys: panel.shortcut })}
        problem={failed ? t('winFailed') : null}
        id="settings-panel"
        on={panel.on}
        onChange={(on) => change({ name: 'panel', value: on })}
      />
      {panel.on ? (
        <>
          <SettingRow
            symbol={Keyboard}
            name={t('panelShortcut')}
            text={said ? null : t('panelShortcutText', { keys: panel.shortcut })}
            problem={said ? t(said.text, { keys: said.keys ?? panel.shortcut }) : null}
          >
            <ShortcutField
              of="panelShortcut"
              shortcut={panel.shortcut}
              usedBy={(keys) =>
                mini.on && keys === mini.shortcut
                  ? 'winShortcutOfMini'
                  : keys === whole.shortcut
                    ? 'winShortcutOfWhole'
                    : keys === PHOTO_OF_GAME
                      ? 'panelShortcutPhoto'
                      : isShortcutOfApp(keys)
                        ? 'winShortcutOfApp'
                        : null
              }
              onProblem={(text, keys) => setProblem(text && { text, ...(keys && { keys }) })}
            />
          </SettingRow>
          <SettingRow symbol={Move} name={t('panelWhere')} text={t('panelWhereText')}>
            <Pick
              label={t('panelWhere')}
              value={panel.corner}
              onChange={(value) => {
                const corner = readCorner(value)
                if (corner) {
                  change({ name: 'panelCorner', value: corner })
                }
              }}
              options={Object.entries(CORNERS).map(([value, name]) => ({ value, name: t(name) }))}
            />
          </SettingRow>
        </>
      ) : null}
    </>
  )
}
