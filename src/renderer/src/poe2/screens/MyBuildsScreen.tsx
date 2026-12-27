import { useState } from 'react'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import type { CharacterShot } from '../../../../shared/poe2/live'
import { startBring } from '../bring/bring-store'
import { JoinApart } from '../bring/JoinApart'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { charactersOf } from '../build/seen-characters'
import { focusQuestion } from '../chat/focus-question'
import { useText } from '../i18n/use-text'
import { useCharacterShots } from '../live/character-shots'
import { useLive } from '../live/live-store'
import { BuildPaths } from '../paths/BuildPaths'
import { usePlayed } from '../live/played'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { BeforeAfter } from './BeforeAfter'
import { BuildCard } from './BuildCard'
import '../styles/poe2-my-builds.css'

/** All the person's builds: the one on the screens larger, and pressing another changes to it. */
export function MyBuildsScreen(): React.JSX.Element {
  const { t } = useText()
  const kept = useKeptBuilds((state) => state.kept)
  const error = useBuild((state) => state.error)
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const played = usePlayed()
  const live = useLive(({ state }) => state)
  const shots = useCharacterShots()
  const [before, setBefore] = useState<string | null>(null)
  const [paths, setPaths] = useState<string | null>(null)
  const shotsOf = (build: Poe2KeptBuild): readonly CharacterShot[] => {
    const [character] = charactersOf(build, kept, live)
    return shots.find((one) => one.character === character?.id)?.shots ?? []
  }
  const seen = kept.find(({ id }) => id === before)
  if (seen && shotsOf(seen).length > 0) {
    return <BeforeAfter build={seen} shots={shotsOf(seen)} onBack={() => setBefore(null)} />
  }
  const walked = kept.find(({ id }) => id === paths)
  if (walked) {
    return <BuildPaths build={walked} onBack={() => setPaths(null)} />
  }
  return (
    <div className="screen my-builds">
      <header className="screen-title row">
        <div>
          <h1>{t('myBuilds')}</h1>
        </div>
        {kept.length > 0 ? (
          <button type="button" className="secondary" onClick={() => startBring()}>
            <Icon name="new" size={16} inherit />
            {t('bringOneMore')}
          </button>
        ) : null}
      </header>
      <JoinApart />
      {error ? <p role="alert">{t('switchFailed')}</p> : null}
      {kept.length > 0 ? (
        <ul>
          {kept.map((build) => (
            <BuildCard
              key={build.id}
              build={build}
              isShown={isBuild && build.current}
              played={played}
              onBefore={shotsOf(build).length > 0 ? () => setBefore(build.id) : null}
              onPaths={() => setPaths(build.id)}
            />
          ))}
        </ul>
      ) : (
        <>
          <p className="muted">{t('noKeptBuilds')}</p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              startBring()
              focusQuestion()
            }}
          >
            {t('pasteGuide')}
            <Icon name="arrow" inherit />
          </button>
        </>
      )}
    </div>
  )
}
