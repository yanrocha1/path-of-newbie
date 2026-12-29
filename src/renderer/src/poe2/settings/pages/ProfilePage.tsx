import { Shirt, UserRound } from 'lucide-react'
import { NAME_LIMIT } from '../../../../../shared/poe2/player'
import { useShownCharacter } from '../../build/shown-character'
import { useText } from '../../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { useCharacterLine } from '../character-line'
import { openSettings } from '../settings-place'
import { Field } from '../../system/Field'
import { SettingGroup, SettingOpen, SettingRow } from '../../system/Settings'

export function ProfilePage(): React.JSX.Element {
  const { t } = useText()
  const nickname = usePoe2Preferences((state) => state.nickname)
  const character = useShownCharacter()
  const line = useCharacterLine()
  return (
    <>
      <SettingGroup title={t('setYou')}>
        <SettingRow symbol={UserRound} name={t('nickname')} text={t('nicknameText')}>
          <Field
            label={t('nickname')}
            labelHidden
            maxLength={NAME_LIMIT}
            placeholder={t('nicknameExample')}
            value={nickname}
            onChange={(event) => updatePreferences({ nickname: event.target.value })}
          />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t('myCharacters')}>
        <SettingOpen
          symbol={Shirt}
          name={character?.name ?? t('withoutCharacter')}
          text={character ? line : t('bringBuildShort')}
          end={t(character ? 'setInUse' : 'setBring')}
          onOpen={() => openSettings('character')}
        />
      </SettingGroup>
      <p className="settings-foot">{t('profileNote')}</p>
    </>
  )
}
