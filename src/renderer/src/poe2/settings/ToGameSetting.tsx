import { useEffect, useState } from 'react'
import { Gamepad2 } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { useText } from '../i18n/use-text'
import { chooseToGame, lookAgain } from '../to-game/to-game-store'
import { OptionRow, RowIcon } from './rows'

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
    <SettingsGroup title={t('setToGameTitle')}>
      <OptionRow
        icon={<RowIcon icon={Gamepad2} />}
        label={t('setToGame')}
        htmlFor="settings-to-game"
        text={
          <>
            {t('setToGameText')}
            {failed ? (
              <span role="alert" className="mt-1 block text-destructive">
                {t('setToGameFailed')}
              </span>
            ) : null}
          </>
        }
      >
        <Switch
          id="settings-to-game"
          checked={follows ?? true}
          disabled={follows === null}
          onCheckedChange={(on) => void turn(on)}
        />
      </OptionRow>
    </SettingsGroup>
  )
}
