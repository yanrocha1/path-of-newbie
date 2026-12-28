import { useEffect, useState } from 'react'
import { Gem } from 'lucide-react'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import { useText } from '../i18n/use-text'
import { readPicturesSetting, usePicturesSetting } from '../pictures/pictures-setting'
import { THINGS } from '../ready-to-play/things'
import { SettingGroup, SettingRow } from '../system/Settings'

function PicturesRow(): React.JSX.Element {
  const { t } = useText()
  const on = usePicturesSetting((state) => state.on)
  const [failed, setFailed] = useState(false)
  useEffect(() => void readPicturesSetting().then((isRead) => setFailed(!isRead)), [])
  return (
    <SettingRow
      symbol={Gem}
      name={t(THINGS.pictures.name)}
      text={
        <>
          {t('setPicturesText')}
          {failed ? (
            <span role="alert" data-problem="">
              {t('setPicturesFailed')}
            </span>
          ) : null}
        </>
      }
      id="settings-pictures"
      on={on ?? false}
      disabled={on === null}
      onChange={(next) => void THINGS.pictures.turn(next).then((done) => setFailed(!done))}
    />
  )
}

/** Not there in a version of the app without the game's pictures. */
export function GamePicturesSetting(): React.JSX.Element | null {
  return POE2_APP_IDENTITY.gamePictures ? (
    <SettingGroup>
      <PicturesRow />
    </SettingGroup>
  ) : null
}
