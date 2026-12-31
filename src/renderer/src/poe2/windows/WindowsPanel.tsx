import { useState } from 'react'
import {
  Contrast,
  Keyboard,
  MonitorSmartphone,
  MousePointerClick,
  PictureInPicture2
} from 'lucide-react'
import {
  LEAST_OPACITY,
  type Poe2WindowsChange
} from '../../../../shared/poe2/windows/windows-state'
import { useText, type TextKey } from '../i18n/use-text'
import { ShortcutField } from './ShortcutField'
import { changeWindows, useWindows } from './windows-store'
import { Button } from '../system/Button'
import { Slide } from '../system/Slide'
import { SettingGroup, SettingNote, SettingRow } from '../system/Settings'

/** Opens the second screen, or closes it. */
export function SecondScreenRow(): React.JSX.Element | null {
  const { t } = useText()
  const isOpen = useWindows(({ state }) => state?.secondOpen)
  const [failed, setFailed] = useState(false)
  return isOpen === undefined ? null : (
    <SettingRow
      symbol={MonitorSmartphone}
      name={t('secondScreen')}
      text={t('winSecondText')}
      problem={failed ? t('winFailed') : null}
    >
      <Button
        onClick={() =>
          void changeWindows({ name: 'second', value: !isOpen }).then((done) => setFailed(!done))
        }
      >
        {t(isOpen ? 'winSecondClose' : 'setOpen')}
      </Button>
    </SettingRow>
  )
}

/** The small window over the game and how it behaves. */
export function WindowsPanel(): React.JSX.Element | null {
  const { t } = useText()
  const state = useWindows((store) => store.state)
  const [problem, setProblem] = useState<TextKey | null>(null)
  /** The keys the problem is with, when they are not the saved ones. */
  const [pressed, setPressed] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  if (!state) {
    return null
  }
  const { mini, miniShown, panel, whole, shortcutTaken } = state
  const change = (next: Poe2WindowsChange): void =>
    void changeWindows(next).then((changed) => setFailed(!changed))
  const shortcutProblem = problem ?? (shortcutTaken ? 'winShortcutTaken' : null)
  return (
    <>
      <SettingGroup title={t('winMini')}>
        <SettingRow
          symbol={PictureInPicture2}
          name={t('winMiniOn')}
          text={
            <>
              {t('winMiniText')}
              <span>{t('winNeedsWindowed')}</span>
              <span>{t('winHonest')}</span>
            </>
          }
          id="windows-mini"
          on={mini.on}
          onChange={(on) => change({ name: 'mini', value: on })}
        />
        {mini.on ? (
          <>
            <SettingRow
              symbol={Keyboard}
              name={t('winShortcut')}
              text={shortcutProblem ? null : t('winShortcutText')}
              problem={
                shortcutProblem ? t(shortcutProblem, { keys: pressed ?? mini.shortcut }) : null
              }
            >
              <ShortcutField
                of="shortcut"
                shortcut={mini.shortcut}
                usedBy={(keys) =>
                  panel.on && keys === panel.shortcut
                    ? 'winShortcutOfPanel'
                    : keys === whole.shortcut
                      ? 'winShortcutOfWhole'
                      : null
                }
                onProblem={(what, keys) => {
                  setProblem(what)
                  setPressed(keys ?? null)
                }}
              />
            </SettingRow>
            <SettingRow symbol={Contrast} name={t('winOpacity')} text={t('winOpacityText')}>
              <Slide
                label={t('winOpacity')}
                least={0}
                most={100 - LEAST_OPACITY}
                step={5}
                value={100 - mini.opacity}
                said={`${100 - mini.opacity}%`}
                onChange={(value) => change({ name: 'opacity', value: 100 - value })}
              />
            </SettingRow>
            <SettingRow
              symbol={MousePointerClick}
              name={t('winClicksPass')}
              text={t(shortcutTaken ? 'winPassNeedsShortcut' : 'winClicksPassText')}
              id="windows-pass"
              on={mini.clicksPass && !shortcutTaken}
              disabled={shortcutTaken}
              onChange={(pass) => change({ name: 'clicksPass', value: pass })}
            />
            <SettingNote>
              <div className="po-setting-end">
                <Button onClick={() => change({ name: 'miniPlace', value: true })}>
                  {t('winPlaceReset')}
                </Button>
                <Button onClick={() => change({ name: 'miniShown', value: !miniShown })}>
                  {t(miniShown ? 'winHideNow' : 'winShowNow')}
                </Button>
              </div>
            </SettingNote>
          </>
        ) : null}
      </SettingGroup>
      {failed ? (
        <p role="alert" className="settings-foot" data-problem="">
          {t('winFailed')}
        </p>
      ) : null}
    </>
  )
}
