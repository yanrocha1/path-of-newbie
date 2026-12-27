import { ArrowDownToLine, Settings, UserRound } from 'lucide-react'
import { useVersion } from '../app-version/version-store'
import { ClassSymbol } from '../art/ClassSymbol'
import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useCharacterLine } from '../settings/character-line'
import { BugButton } from '../report/BugButton'
import { openSettings } from '../settings/settings-place'
import '../styles/poe2-profile.css'

/** Its notice waits for its turn after the others; this stays until the person updates. */
function NewVersionSign(): React.JSX.Element | null {
  const { t } = useText()
  const offer = useVersion(({ state }) => (state?.on ? state.offer : null))
  return offer ? (
    <button
      type="button"
      className="item new-version"
      title={t('versionOut', { version: offer.version })}
      onClick={() => openSettings('about')}
    >
      <ArrowDownToLine size={16} aria-hidden />
      {t('versionNew')}
    </button>
  ) : null
}

/** Always at the foot of the left side: who is playing, and the way to the settings. */
export function ProfileBar(): React.JSX.Element {
  const { t } = useText()
  const nickname = usePoe2Preferences((state) => state.nickname).trim()
  const character = useShownCharacter()
  const line = useCharacterLine({ onlyKnown: true })
  return (
    <footer className="profile-bar">
      <button
        type="button"
        className="item profile"
        title={t('setProfile')}
        onClick={() => openSettings('profile')}
      >
        <span className="initial" aria-hidden="true">
          {nickname ? [...nickname][0]?.toUpperCase() : <UserRound size={18} />}
        </span>
        <span>
          <b>{nickname || t('setProfile')}</b>
          <small>
            {character ? <ClassSymbol character={character} size={16} /> : null}
            {line}
          </small>
        </span>
      </button>
      <NewVersionSign />
      <BugButton />
      <button
        type="button"
        className="item square"
        aria-label={t('settings')}
        title={t('settings')}
        onClick={() => openSettings()}
      >
        <Settings size={19} aria-hidden />
      </button>
    </footer>
  )
}
