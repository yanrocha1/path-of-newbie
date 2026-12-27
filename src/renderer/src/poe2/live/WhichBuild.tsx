import { useState } from 'react'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import type { PlayedBuild } from '../../../../shared/poe2/live'
import { ClassSymbol } from '../art/ClassSymbol'
import { startBring } from '../bring/bring-store'
import { keptName } from '../build/kept-words'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useText } from '../i18n/use-text'
import { answeredOnce } from './answered-once'
import { useLive } from './live-store'
import { optionWords } from './live-words'
import { linkCharacter, tellPlaying, usePlayed } from './played'

const LATER_KEY = 'poe2.unknown-build.later'

/** What settles which build is being played, one press each; nothing when it is known. */
export function PlayedChoices({ who }: { who: PlayedBuild }): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const kept = useKeptBuilds((all) => all.kept)
  const [failed, setFailed] = useState(false)
  const after = (done: Promise<boolean>): void => void done.then((isDone) => setFailed(!isDone))
  const choice = (build: Poe2KeptBuild, press: () => Promise<boolean>): React.JSX.Element => (
    <button key={build.id} type="button" className="secondary" onClick={() => after(press())}>
      {keptName(text, build)}
    </button>
  )
  const { is } = who
  return is === 'build' || is === 'said' || is === 'open' ? null : (
    <>
      {is === 'which-build' ? (
        <>
          {who.among.map((one) => choice(one, () => linkCharacter(who.character.id, one.id)))}
          <button
            type="button"
            className="secondary"
            onClick={() => after(linkCharacter(who.character.id, null))}
          >
            {t('playedNone')}
          </button>
        </>
      ) : is === 'which-character' && kept.length > 0 ? (
        kept.map((one) => choice(one, () => tellPlaying(one.id)))
      ) : (
        <button type="button" className="primary" onClick={() => startBring()}>
          {t('playedBring')}
        </button>
      )}
      {failed ? <p role="alert">{t('liveFailed')}</p> : null}
    </>
  )
}

/** The character in play has no build, or more than one may be theirs: asked once, never guessed. */
export function WhichBuild(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const who = usePlayed()
  const build = useBuild((all) => all.build)
  // Before the list of builds came there is nothing to say of it.
  const isRead = useKeptBuilds(({ kept }) => kept.length > 0) || build === null
  const isSure = useLive(
    ({ state }) => Boolean(state?.character) && !state?.isReading && !state?.isSupposed
  )
  const [later, setLater] = useState(() => answeredOnce(LATER_KEY).read())
  if (!isSure || !isRead || (who.is !== 'which-build' && who.is !== 'no-build')) {
    return null
  }
  const { character } = who
  if (later === character.id) {
    return null
  }
  const words = optionWords(text, { ...character, points: null }) || t('piecesOther')
  const isNone = who.is === 'no-build'
  const title = t(isNone ? 'playedNoBuild' : 'playedWhich', { character: words })
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <ClassSymbol character={character} size={32} />
        <div>
          <h2>{title}</h2>
          {isNone ? t('playedNoBuildText') : null}
        </div>
        <div className="campaign-answers">
          <PlayedChoices who={who} />
          {isNone ? (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                answeredOnce(LATER_KEY).keep(character.id)
                setLater(character.id)
              }}
            >
              {t('switchNo')}
            </button>
          ) : null}
        </div>
      </section>
    </div>
  )
}
