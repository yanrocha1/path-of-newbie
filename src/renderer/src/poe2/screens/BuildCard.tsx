import { useRef, useState, type CSSProperties } from 'react'
import { Link2, Pencil, Split, Trash2, TrendingUp } from 'lucide-react'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import type { LiveOption, PlayedBuild } from '../../../../shared/poe2/live'
import { TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import { artFor, artUrl } from '../art/class-art'
import { switchToBuild, useBuild } from '../build/current-build'
import { momentOf, useKeptBuilds } from '../build/kept-builds'
import { keptName, originText, usedText } from '../build/kept-words'
import { levelText } from '../build/level-text'
import { charactersOf, pointsOfCharacter } from '../build/seen-characters'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { optionWords } from '../live/live-words'
import { useMoveOnChange } from '../motion/use-motion'
import { ANOTHER } from '../motion/use-opens'
import { passivesOf } from '../playing/count-points'
import { useLive as useMarks } from '../playing/live-character'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useTreeData } from '../tree/use-tree-data'
import { LinkBuild, RemoveBuild, RenameBuild } from './BuildCardEdit'

type Facts = {
  readonly character: LiveOption | null
  readonly level: number | null
  /** Null when neither the game nor the person said it. */
  readonly points: number | null
}

/** What is known of whoever plays it; without the game, what the person marked. */
function useFacts(build: Poe2KeptBuild): Facts {
  const kept = useKeptBuilds((all) => all.kept)
  const state = useLive((all) => all.state)
  const marked = useMarks(({ byHand }) => byHand[momentOf(build)]) ?? null
  const taken = marked?.taken ?? null
  const tree = useTreeData(taken ? TREE_NOW : null)
  const [character] = charactersOf(build, kept, state)
  return {
    character: character ?? null,
    level: character?.level ?? marked?.level ?? build.level,
    points: character
      ? pointsOfCharacter(character, state)
      : taken && tree
        ? passivesOf(tree, taken).length
        : null
  }
}

function Art({ build }: { build: Poe2KeptBuild }): React.JSX.Element | null {
  const isOff = usePoe2Preferences(({ art }) => art === 'off')
  // Each card has its own class, also when the person chose one painting for the screens.
  const id = artFor(isOff ? 'off' : 'class', build)
  const url = id && artUrl(id)
  return url ? (
    <i className="build-art" style={{ '--art': `url("${url}")` } as CSSProperties} aria-hidden />
  ) : null
}

type Doing = 'rename' | 'link' | 'remove'

/** One build of the person's: whose it is, how far they are, and pressing it changes to it. */
export function BuildCard(props: {
  build: Poe2KeptBuild
  isShown: boolean
  played: PlayedBuild
  /** Shows how its character was and is; null while nothing was kept of them. */
  onBefore: (() => void) | null
  onPaths: () => void
}): React.JSX.Element {
  const { build, isShown, played, onBefore, onPaths } = props
  const text = useText()
  const { t } = text
  const [doing, setDoing] = useState<Doing | null>(null)
  const card = useRef<HTMLLIElement>(null)
  // The one just opened takes the large place, and the one before it goes to a small one.
  useMoveOnChange(card, String(isShown), ANOTHER, { duration: 280 })
  const isReading = useBuild((state) => state.reading)
  const { character, level, points } = useFacts(build)
  const name = keptName(text, build)
  const isPlayed = 'build' in played && played.build.id === build.id
  const done = (): void => setDoing(null)
  const tools = [
    ['rename', 'buildsRename', Pencil],
    ['link', 'buildsLink', Link2],
    ['remove', 'removeKept', Trash2]
  ] as const
  const Title = isShown ? 'h2' : 'h3'
  return (
    <li
      ref={card}
      className="build-card"
      data-current={isShown || undefined}
      data-doing={doing ?? undefined}
    >
      <Art build={build} />
      {isShown || doing ? null : (
        <button
          type="button"
          className="build-open"
          aria-label={t('buildsOpenThis', { build: name })}
          disabled={isReading}
          onClick={() => void switchToBuild(build.id)}
        />
      )}
      <p className="build-marks">
        {isShown ? <span className="is-open">{t('setInUse')}</span> : null}
        {isPlayed ? <span className="is-played">{t('buildsPlaying')}</span> : null}
      </p>
      <Title title={name}>{name}</Title>
      <p className="build-class">
        {[build.ascendancy ?? build.className, levelText(text, level)].join(' · ')}
      </p>
      {doing === 'rename' ? (
        <RenameBuild build={build} name={name} onDone={done} />
      ) : doing === 'link' ? (
        <LinkBuild build={build} isPlayed={isPlayed} onDone={done} />
      ) : doing === 'remove' ? (
        <RemoveBuild build={build} onDone={done} />
      ) : (
        <>
          <dl>
            <div>
              <dt>{t('buildsPoints')}</dt>
              <dd>{points === null ? t('notInformed') : points}</dd>
            </div>
            <div>
              <dt>{t('buildsUsed')}</dt>
              <dd>{usedText(text, build.usedAt)}</dd>
            </div>
            <div>
              <dt>{t('buildsFrom')}</dt>
              <dd title={originText(text, build)}>{originText(text, build)}</dd>
            </div>
            <div>
              <dt>{t('buildsCharacter')}</dt>
              <dd className="build-character">
                {character
                  ? optionWords(text, { ...character, points: null }) || t('piecesOther')
                  : t('buildsNoCharacter')}
              </dd>
            </div>
          </dl>
          <div className="build-tools">
            {onBefore ? (
              <button
                type="button"
                className="action"
                aria-label={`${t('shots')}: ${name}`}
                title={t('shots')}
                onClick={onBefore}
              >
                <TrendingUp size={16} aria-hidden />
                {isShown ? <span>{t('shots')}</span> : null}
              </button>
            ) : null}
            <button
              type="button"
              className="action"
              aria-label={`${t('paths')}: ${name}`}
              title={t('paths')}
              onClick={onPaths}
            >
              <Split size={16} aria-hidden />
              {isShown ? <span>{t('paths')}</span> : null}
            </button>
            {tools.map(([what, label, Drawing]) => (
              <button
                key={what}
                type="button"
                className="action"
                aria-label={`${t(label)}: ${name}`}
                title={t(label)}
                onClick={() => setDoing(what)}
              >
                <Drawing size={16} aria-hidden />
                {isShown ? <span>{t(label)}</span> : null}
              </button>
            ))}
          </div>
        </>
      )}
    </li>
  )
}
