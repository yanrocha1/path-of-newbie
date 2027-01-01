import { BookOpenText, EyeOff, Flame, Gamepad2, Languages, Timer } from 'lucide-react'
import { CampaignSetting } from '../../atlas/CampaignSetting'
import { useMissingGameTexts } from '../../game-tip/use-game-words'
import { useText } from '../../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { openReadyScreen } from '../../ready-to-play/ready-screen'
import { SecondScreenRow, WindowsPanel } from '../../windows/WindowsPanel'
import { CopiedItemSetting } from '../CopiedItemSetting'
import { OverGameSetting } from '../OverGameSetting'
import { WholeSetting } from '../WholeSetting'
import { PanelSetting } from '../PanelSetting'
import { TradeSiteSetting } from '../TradeSiteSetting'
import { Button } from '../../system/Button'
import { Pick } from '../../system/Pick'
import { SettingGroup, SettingRow } from '../../system/Settings'

export function GeneralPage(): React.JSX.Element {
  const { t } = useText()
  const { language, gameLanguage, gameTexts, spoilers, lastMap } = usePoe2Preferences()
  const isMissing = useMissingGameTexts()
  return (
    <>
      <SettingGroup>
        <SettingRow symbol={Flame} name={t('readyOpen')} text={t('readyOpenText')}>
          <Button onClick={openReadyScreen}>{t('setOpen')}</Button>
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t('setInApp')}>
        <SettingRow symbol={Languages} name={t('prefLanguage')} text={t('setLanguageText')}>
          <Pick
            label={t('prefLanguage')}
            value={language}
            onChange={(value) => updatePreferences({ language: value === 'en' ? 'en' : 'pt' })}
            options={[
              { value: 'pt', name: 'Português (Brasil)' },
              { value: 'en', name: 'English' }
            ]}
          />
        </SettingRow>
        <SettingRow
          symbol={Gamepad2}
          name={t('gameLanguage')}
          text={t(isMissing ? 'gameLanguageMissing' : 'setGameLanguageText')}
        >
          <Pick
            label={t('gameLanguage')}
            value={gameLanguage}
            onChange={(value) => updatePreferences({ gameLanguage: value === 'pt' ? 'pt' : 'en' })}
            options={[
              { value: 'pt', name: 'Português do Brasil' },
              { value: 'en', name: 'English' }
            ]}
          />
        </SettingRow>
        <SettingRow symbol={BookOpenText} name={t('gameTexts')} text={t('gameTextsText')}>
          <Pick
            label={t('gameTexts')}
            value={gameTexts}
            onChange={(value) =>
              updatePreferences({ gameTexts: value === 'game' ? 'game' : 'app' })
            }
            options={[
              { value: 'app', name: t('gameTextsApp') },
              { value: 'game', name: t('gameTextsGame') }
            ]}
          />
        </SettingRow>
        <SecondScreenRow />
      </SettingGroup>
      <SettingGroup title={t('setInGame')}>
        <SettingRow
          symbol={EyeOff}
          name={t('setHideSpoilers')}
          text={t('setHideSpoilersText')}
          id="settings-spoilers"
          on={!spoilers}
          onChange={(hide) => updatePreferences({ spoilers: !hide })}
        />
        <CampaignSetting />
        <SettingRow
          symbol={Timer}
          name={t('setLastMap')}
          text={t('setLastMapText')}
          id="settings-last-map"
          on={lastMap}
          onChange={(next) => updatePreferences({ lastMap: next })}
        />
      </SettingGroup>
      <WindowsPanel />
      <SettingGroup title={t('copiedTitle')}>
        <CopiedItemSetting />
        <WholeSetting />
        <OverGameSetting />
        <PanelSetting />
        <TradeSiteSetting />
      </SettingGroup>
    </>
  )
}
