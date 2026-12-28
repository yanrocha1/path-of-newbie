import { EyeOff, Flame, Gamepad2, Languages, MonitorSmartphone, Timer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { CampaignSetting } from '../../atlas/CampaignSetting'
import { useShownCharacter } from '../../build/shown-character'
import { useMissingGameTexts } from '../../game-tip/use-game-words'
import { useText } from '../../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { openReadyScreen } from '../../ready-to-play/ready-screen'
import { useShellPlace } from '../../shell/shell-place'
import { CopiedItemSetting } from '../CopiedItemSetting'
import { OverGameSetting } from '../OverGameSetting'
import { TradeSiteSetting } from '../TradeSiteSetting'
import { OptionRow, RowIcon } from '../rows'
import { closeSettings } from '../settings-place'

export function GeneralPage(): React.JSX.Element {
  const { t } = useText()
  const { language, gameLanguage, spoilers, lastMap } = usePoe2Preferences()
  const isMissing = useMissingGameTexts()
  const character = useShownCharacter()
  return (
    <>
      <SettingsGroup>
        <OptionRow icon={<RowIcon icon={Flame} />} label={t('readyOpen')} text={t('readyOpenText')}>
          <Button variant="outline-strong" size="sm" onClick={openReadyScreen}>
            {t('setOpen')}
          </Button>
        </OptionRow>
      </SettingsGroup>
      <SettingsGroup title={t('setInApp')}>
        <OptionRow
          icon={<RowIcon icon={Languages} />}
          label={t('prefLanguage')}
          text={t('setLanguageText')}
        >
          <Select
            value={language}
            onValueChange={(value) => updatePreferences({ language: value === 'en' ? 'en' : 'pt' })}
          >
            <SelectTrigger size="sm" className="w-48" aria-label={t('prefLanguage')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectItem value="pt">Português (Brasil)</SelectItem>
              <SelectItem value="en">English</SelectItem>
            </SelectContent>
          </Select>
        </OptionRow>
        <OptionRow
          icon={<RowIcon icon={Gamepad2} />}
          label={t('gameLanguage')}
          text={t(isMissing ? 'gameLanguageMissing' : 'setGameLanguageText')}
        >
          <Select
            value={gameLanguage}
            onValueChange={(value) =>
              updatePreferences({ gameLanguage: value === 'pt' ? 'pt' : 'en' })
            }
          >
            <SelectTrigger size="sm" className="w-48" aria-label={t('gameLanguage')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectItem value="pt">Português do Brasil</SelectItem>
              <SelectItem value="en">English</SelectItem>
            </SelectContent>
          </Select>
        </OptionRow>
        <OptionRow
          icon={<RowIcon icon={MonitorSmartphone} />}
          label={t('secondScreen')}
          text={t(character ? 'setSecondText' : 'setSecondNeeds')}
        >
          <Button
            variant="outline-strong"
            size="sm"
            disabled={!character}
            onClick={() => {
              closeSettings()
              useShellPlace.setState({ view: 'second', chatting: false })
            }}
          >
            {t('setOpen')}
          </Button>
        </OptionRow>
      </SettingsGroup>
      <SettingsGroup title={t('setInGame')}>
        <OptionRow
          icon={<RowIcon icon={EyeOff} />}
          label={t('setHideSpoilers')}
          htmlFor="settings-spoilers"
          text={t('setHideSpoilersText')}
        >
          <Switch
            id="settings-spoilers"
            checked={!spoilers}
            onCheckedChange={(hide) => updatePreferences({ spoilers: !hide })}
          />
        </OptionRow>
        <CampaignSetting />
        <OptionRow
          icon={<RowIcon icon={Timer} />}
          label={t('setLastMap')}
          htmlFor="settings-last-map"
          text={t('setLastMapText')}
        >
          <Switch
            id="settings-last-map"
            checked={lastMap}
            onCheckedChange={(next) => updatePreferences({ lastMap: next })}
          />
        </OptionRow>
      </SettingsGroup>
      <SettingsGroup title={t('copiedTitle')}>
        <CopiedItemSetting />
        <OverGameSetting />
        <TradeSiteSetting />
      </SettingsGroup>
    </>
  )
}
