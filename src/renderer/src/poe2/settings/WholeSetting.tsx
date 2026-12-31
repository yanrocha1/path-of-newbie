import { useState } from 'react'
import { Keyboard, Search } from 'lucide-react'
import type { Poe2WindowsChange } from '../../../../shared/poe2/windows/windows-state'
import { useText, type TextKey } from '../i18n/use-text'
import { Choice } from '../system/Choice'
import { SettingRow } from '../system/Settings'
import { isShortcutOfApp } from '../windows/shortcut-of-app'
import { ShortcutField } from '../windows/ShortcutField'
import { changeWindows, useWindows } from '../windows/windows-store'
import { PHOTO_OF_GAME } from './PanelSetting'

const TAKEN = {
  mini: 'winShortcutOfMini',
  panel: 'winShortcutOfPanel',
  other: 'winShortcutTaken'
} as const satisfies Record<string, TextKey>

/** What a copy opens in the game, and the keys that open the whole search of the last one. */
export function WholeSetting(): React.JSX.Element | null {
  const { t } = useText()
  const state = useWindows((store) => store.state)
  const [problem, setProblem] = useState<{ text: TextKey; keys?: string } | null>(null)
  const [failed, setFailed] = useState(false)
  if (!state) {
    return null
  }
  const { mini, panel, whole, wholeKeyOf } = state
  const change = (next: Poe2WindowsChange): void =>
    void changeWindows(next).then((changed) => setFailed(!changed))
  const said = problem ?? (wholeKeyOf && { text: TAKEN[wholeKeyOf] })
  return (
    <>
      <SettingRow
        symbol={Search}
        name={t('wholeOpens')}
        text={t('wholeOpensText')}
        problem={failed ? t('winFailed') : null}
      >
        <Choice
          label={t('wholeOpens')}
          value={whole.opens}
          onChange={(value) => change({ name: 'copyOpens', value })}
          options={[
            { value: 'card', name: t('wholeCard') },
            { value: 'whole', name: t('wholeWhole') }
          ]}
        />
      </SettingRow>
      <SettingRow
        symbol={Keyboard}
        name={t('wholeShortcut')}
        text={said ? null : t('wholeShortcutText')}
        problem={said ? t(said.text, { keys: said.keys ?? whole.shortcut }) : null}
      >
        <ShortcutField
          of="wholeShortcut"
          shortcut={whole.shortcut}
          usedBy={(keys) =>
            mini.on && keys === mini.shortcut
              ? 'winShortcutOfMini'
              : panel.on && keys === panel.shortcut
                ? 'winShortcutOfPanel'
                : keys === PHOTO_OF_GAME
                  ? 'panelShortcutPhoto'
                  : isShortcutOfApp(keys)
                    ? 'winShortcutOfApp'
                    : null
          }
          onProblem={(text, keys) => setProblem(text && { text, ...(keys && { keys }) })}
        />
      </SettingRow>
    </>
  )
}
