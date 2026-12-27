import { useEffect, useState } from 'react'
import { Gem } from 'lucide-react'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { Switch } from '@/components/ui/switch'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import { useText } from '../i18n/use-text'
import { readPicturesSetting, usePicturesSetting } from '../pictures/pictures-setting'
import { THINGS } from '../ready-to-play/things'
import { OptionRow, RowIcon } from './rows'

function PicturesRow(): React.JSX.Element {
  const { t } = useText()
  const on = usePicturesSetting((state) => state.on)
  const [failed, setFailed] = useState(false)
  useEffect(() => void readPicturesSetting().then((isRead) => setFailed(!isRead)), [])
  return (
    <OptionRow
      icon={<RowIcon icon={Gem} />}
      label={t(THINGS.pictures.name)}
      htmlFor="settings-pictures"
      text={
        <>
          {t('setPicturesText')}
          {failed ? (
            <span role="alert" className="mt-1 block text-destructive">
              {t('setPicturesFailed')}
            </span>
          ) : null}
        </>
      }
    >
      <Switch
        id="settings-pictures"
        checked={on ?? false}
        disabled={on === null}
        onCheckedChange={(next) => void THINGS.pictures.turn(next).then((done) => setFailed(!done))}
      />
    </OptionRow>
  )
}

/** Not there in a version of the app without the game's pictures. */
export function GamePicturesSetting(): React.JSX.Element | null {
  return POE2_APP_IDENTITY.gamePictures ? (
    <SettingsGroup>
      <PicturesRow />
    </SettingsGroup>
  ) : null
}
