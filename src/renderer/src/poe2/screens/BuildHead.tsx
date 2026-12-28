import { usePhases } from '../build/PhaseStrip'
import { useShownCharacter } from '../build/shown-character'
import { openCheckList } from '../check-up/check-list'
import { useCheckNotices } from '../check-up/use-check-notices'
import { usePlannerPlan } from '../build/author-notes'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { useIsOther } from '../live/played'
import { ComparePaths } from '../paths/ComparePaths'
import { PathMark } from '../paths/PathMark'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Titled } from '../system/Titled'
import { ToGameButton } from '../to-game/ToGameButton'
import type { ScreenProps } from './screen-parts'

/** A name longer than this takes smaller letters, to keep to two lines. */
const LONG_NAME = 22

const goTo = (place: string): void =>
  void requestAnimationFrame(() =>
    document
      .querySelector(`.build ${place}`)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  )

/** What is under the first screen: said here, since nothing else tells that it is there. */
function WayDown(): React.JSX.Element {
  const { t } = useText()
  const { phases } = usePhases()
  const notices = useCheckNotices()
  const isPlanner = usePlannerPlan() !== null
  return (
    <>
      {phases.length > 1 ? (
        <button type="button" onClick={() => goTo('.phases')}>
          {t('buildPhases', { n: phases.length })}
        </button>
      ) : null}
      {!isPlanner && notices && notices.length > 0 ? (
        <button
          type="button"
          onClick={() => {
            openCheckList(true)
            goTo('.check-up')
          }}
        >
          {t('missingTitle')}: {notices.length}
        </button>
      ) : null}
    </>
  )
}

export function BuildHead({ onSetup }: ScreenProps): React.JSX.Element | null {
  const { t } = useText()
  const character = useShownCharacter()
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const isFollowed = useLive(({ state }) => state?.on === true && state.character !== null)
  const isOther = useIsOther()
  if (!character) {
    return null
  }
  return (
    <header className="bd-head">
      <p>
        {character.example
          ? t('example')
          : t(isFollowed && !isOther ? 'buildWithGame' : 'buildYours')}
      </p>
      <h1 data-long={character.name.length > LONG_NAME || undefined}>
        <Titled>{character.name}</Titled>
      </h1>
      <nav>
        <button type="button" onClick={() => onSetup('character')}>
          {t(isBuild ? 'buildChange' : 'importCharacter')}
        </button>
        <WayDown />
        <ToGameButton />
        <PathMark />
        <ComparePaths />
      </nav>
    </header>
  )
}
