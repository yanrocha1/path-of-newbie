import { useState } from 'react'
import {
  Contrast,
  Keyboard,
  MonitorSmartphone,
  MousePointerClick,
  PictureInPicture2
} from 'lucide-react'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import {
  LEAST_OPACITY,
  type Poe2WindowsChange
} from '../../../../shared/poe2/windows/windows-state'
import { useText, type TextKey } from '../i18n/use-text'
import { OptionRow, RowIcon } from '../settings/rows'
import { ShortcutField } from './ShortcutField'
import { changeWindows, useWindows } from './windows-store'
import '../styles/poe2-windows-panel.css'

/** The two windows and how each behaves. It stands alone, so a settings page may show it too. */
export function WindowsPanel(): React.JSX.Element | null {
  const { t } = useText()
  const state = useWindows((store) => store.state)
  const [problem, setProblem] = useState<TextKey | null>(null)
  const [failed, setFailed] = useState(false)
  if (!state) {
    return null
  }
  const { mini, miniShown, secondOpen, shortcutTaken } = state
  const change = (next: Poe2WindowsChange): void =>
    void changeWindows(next).then((changed) => setFailed(!changed))
  const shortcutProblem = problem ?? (shortcutTaken ? 'winShortcutTaken' : null)
  return (
    <>
      <SettingsGroup title={t('secondScreen')}>
        <OptionRow
          icon={<RowIcon icon={MonitorSmartphone} />}
          label={t('winSecond')}
          text={t('winSecondText')}
        >
          <Button
            variant="outline-strong"
            size="sm"
            onClick={() => change({ name: 'second', value: !secondOpen })}
          >
            {t(secondOpen ? 'winSecondClose' : 'setOpen')}
          </Button>
        </OptionRow>
      </SettingsGroup>
      <SettingsGroup title={t('winMini')}>
        <OptionRow
          icon={<RowIcon icon={PictureInPicture2} />}
          label={t('winMiniOn')}
          htmlFor="windows-mini"
          text={
            <>
              {t('winMiniText')}
              <span className="windows-needs">{t('winNeedsWindowed')}</span>
              {t('winHonest')}
            </>
          }
        >
          <Switch
            id="windows-mini"
            checked={mini.on}
            onCheckedChange={(on) => change({ name: 'mini', value: on })}
          />
        </OptionRow>
        {mini.on ? (
          <>
            <OptionRow
              icon={<RowIcon icon={Keyboard} />}
              label={t('winShortcut')}
              text={
                shortcutProblem ? (
                  <span role="alert" className="text-destructive">
                    {t(shortcutProblem, { keys: mini.shortcut })}
                  </span>
                ) : (
                  t('winShortcutText')
                )
              }
            >
              <ShortcutField shortcut={mini.shortcut} onProblem={setProblem} />
            </OptionRow>
            <OptionRow
              icon={<RowIcon icon={Contrast} />}
              label={t('winOpacity')}
              text={t('winOpacityText')}
            >
              <Slider
                className="w-40"
                min={0}
                max={100 - LEAST_OPACITY}
                step={5}
                value={[100 - mini.opacity]}
                thumbLabels={[t('winOpacity')]}
                onValueChange={([value = 0]) => change({ name: 'opacity', value: 100 - value })}
              />
              <span className="w-9 text-right text-xs text-muted-foreground">
                {100 - mini.opacity}%
              </span>
            </OptionRow>
            <OptionRow
              icon={<RowIcon icon={MousePointerClick} />}
              label={t('winClicksPass')}
              htmlFor="windows-pass"
              text={t(shortcutTaken ? 'winPassNeedsShortcut' : 'winClicksPassText')}
            >
              <Switch
                id="windows-pass"
                checked={mini.clicksPass && !shortcutTaken}
                disabled={shortcutTaken}
                onCheckedChange={(pass) => change({ name: 'clicksPass', value: pass })}
              />
            </OptionRow>
            <div className="flex flex-wrap justify-end gap-2 py-3">
              <Button
                variant="outline-strong"
                size="sm"
                onClick={() => change({ name: 'miniPlace', value: true })}
              >
                {t('winPlaceReset')}
              </Button>
              <Button
                variant="outline-strong"
                size="sm"
                onClick={() => change({ name: 'miniShown', value: !miniShown })}
              >
                {t(miniShown ? 'winHideNow' : 'winShowNow')}
              </Button>
            </div>
          </>
        ) : null}
      </SettingsGroup>
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {t('winFailed')}
        </p>
      ) : null}
    </>
  )
}

/** The same panel in the app's own dialog. */
export function WindowsDialogBody(): React.JSX.Element {
  return (
    <div className="poe2-native settings-body windows-panel">
      <WindowsPanel />
    </div>
  )
}
