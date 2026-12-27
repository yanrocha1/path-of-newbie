import { Shirt, UserRound } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { SettingsNavigationRow } from '@/components/settings/form-controls/SettingsNavigationRow'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { NAME_LIMIT } from '../../../../../shared/poe2/player'
import { useShownCharacter } from '../../build/shown-character'
import { useText } from '../../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { useCharacterLine } from '../character-line'
import { OptionRow, RowIcon } from '../rows'
import { openSettings } from '../settings-place'

export function ProfilePage(): React.JSX.Element {
  const { t } = useText()
  const nickname = usePoe2Preferences((state) => state.nickname)
  const character = useShownCharacter()
  const line = useCharacterLine()
  return (
    <>
      <SettingsGroup title={t('setYou')}>
        <OptionRow
          icon={<RowIcon icon={UserRound} />}
          label={t('nickname')}
          htmlFor="settings-nickname"
          text={t('nicknameText')}
        >
          <Input
            id="settings-nickname"
            className="h-8 w-56 select-text"
            maxLength={NAME_LIMIT}
            placeholder={t('nicknameExample')}
            value={nickname}
            onChange={(event) => updatePreferences({ nickname: event.target.value })}
          />
        </OptionRow>
      </SettingsGroup>
      <SettingsGroup title={t('myCharacters')}>
        <SettingsNavigationRow
          icon={<Shirt className="size-4 text-primary" aria-hidden />}
          title={character?.name ?? t('withoutCharacter')}
          description={character ? line : t('bringBuildShort')}
          value={t(character ? 'setInUse' : 'setBring')}
          onClick={() => openSettings('character')}
        />
      </SettingsGroup>
      <p className="-mt-3 text-settings-detail text-muted-foreground">{t('profileNote')}</p>
    </>
  )
}
