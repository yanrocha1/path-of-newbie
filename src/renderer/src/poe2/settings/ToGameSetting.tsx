import { useEffect, useState } from 'react'
import { Gamepad2 } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { chooseToGame, lookAgain } from '../to-game/to-game-store'
import { SettingGroup, SettingRow } from '../system/Settings'

/** On until the person turns it off: it only counts for a file they took to the game themselves. */
export function ToGameSetting(): React.JSX.Element {
  const { t } = useText()
  const [follows, setFollows] = useState<boolean | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    window.api.poe2ToGame.choices().then(
      (choices) => setFollows(choices.follows),
      (error: unknown) => console.error('[poe2] the choice about the game was not read', error)
    )
  }, [])
  const turn = async (on: boolean): Promise<void> => {
    const now = await chooseToGame(on ? 'follow' : 'no-follow')
    setFailed(now === null)
    if (now) {
      setFollows(now.follows)
      await lookAgain()
    }
  }
  return (
    <SettingGroup title={t('setToGameTitle')}>
      <SettingRow
        symbol={Gamepad2}
        name={t('setToGame')}
        text={
          <>
            {t('setToGameText')}
            {failed ? (
              <span role="alert" data-problem="">
                {t('setToGameFailed')}
              </span>
            ) : null}
          </>
        }
        id="settings-to-game"
        on={follows ?? true}
        disabled={follows === null}
        onChange={(on) => void turn(on)}
      />
    </SettingGroup>
  )
}
