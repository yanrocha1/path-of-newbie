import { useState } from 'react'
import { PanelTop } from 'lucide-react'
import { LEAST_OPACITY } from '../../../../shared/poe2/windows/panel'
import { PHOTO_OF_GAME } from '../../../../shared/poe2/windows/shortcut'
import type { Poe2WindowsChange } from '../../../../shared/poe2/windows/windows-state'
import { useText, type TextKey } from '../i18n/use-text'
import { Button } from '../system/Button'
import { SettingRow } from '../system/Settings'
import { Slide } from '../system/Slide'
import { isShortcutOfApp } from '../windows/shortcut-of-app'
import { ShortcutField } from '../windows/ShortcutField'
import { changeWindows, useWindows } from '../windows/windows-store'

/** The one window over the game, that only its shortcut opens: all about it is in one line. */
export function PanelSetting(): React.JSX.Element | null {
  const { t } = useText()
  const state = useWindows((store) => store.state)
  const [problem, setProblem] = useState<{ text: TextKey; keys?: string } | null>(null)
  const [failed, setFailed] = useState(false)
  if (!state) {
    return null
  }
  const { panel, whole, panelKeyTaken } = state
  const change = (next: Poe2WindowsChange): void =>
    void changeWindows(next).then((changed) => setFailed(!changed))
  const said = problem ?? (panelKeyTaken ? { text: 'panelShortcutTaken' as const } : null)
  return (
    <SettingRow
      symbol={PanelTop}
      name={t('panelOn')}
      text={
        <>
          {t('panelOnText', { keys: panel.shortcut })}
          <span>{t('winNeedsWindowed')}</span>
        </>
      }
      problem={
        failed
          ? t('winFailed')
          : said && panel.on
            ? t(said.text, { keys: said.keys ?? panel.shortcut })
            : null
      }
      id="settings-panel"
      on={panel.on}
      onChange={(on) => change({ name: 'panel', value: on })}
      below={
        panel.on ? (
          <div className="panel-setting">
            <div role="group" aria-label={t('panelShortcut')}>
              <p>
                <b>{t('panelShortcut')}</b>
                <small>{t('panelShortcutText', { keys: panel.shortcut })}</small>
                {panel.shortcut === PHOTO_OF_GAME ? (
                  <small>{t('panelShortcutIsPhoto', { keys: PHOTO_OF_GAME })}</small>
                ) : null}
              </p>
              <ShortcutField
                of="panelShortcut"
                shortcut={panel.shortcut}
                usedBy={(keys) =>
                  keys === whole.shortcut
                    ? 'winShortcutOfWhole'
                    : isShortcutOfApp(keys)
                      ? 'winShortcutOfApp'
                      : null
                }
                onProblem={(text, keys) => setProblem(text && { text, ...(keys && { keys }) })}
              />
            </div>
            <div>
              <p>
                <b>{t('winOpacity')}</b>
              </p>
              <Slide
                label={t('winOpacity')}
                least={0}
                most={100 - LEAST_OPACITY}
                step={5}
                value={100 - panel.opacity}
                said={`${100 - panel.opacity}%`}
                onChange={(value) => change({ name: 'panelOpacity', value: 100 - value })}
              />
            </div>
            <div>
              <p>
                <b>{t('panelPlace')}</b>
                <small>{t('panelPlaceText')}</small>
              </p>
              <Button onClick={() => change({ name: 'panelPlace', value: true })}>
                {t('winPlaceReset')}
              </Button>
            </div>
          </div>
        ) : null
      }
    />
  )
}
