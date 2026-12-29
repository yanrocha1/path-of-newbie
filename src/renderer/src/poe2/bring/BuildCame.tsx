import { useMemo } from 'react'
import {
  buildPieces,
  gemsIn,
  markedPoints,
  savedSelection,
  treeIn
} from '../../../../shared/poe2/build/build-view'
import { phasesOf } from '../../../../shared/poe2/build/phases'
import { ClassSymbol } from '../art/ClassSymbol'
import { useBuild } from '../build/current-build'
import { useShownCharacter } from '../build/shown-character'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { GuidePhases } from './GuidePhases'

type Fact = { key: TextKey; one?: TextKey; n: number }

/** What came, from the build itself: what the file has, and what it does not. */
export function BuildCame(): React.JSX.Element | null {
  const { t } = useText()
  const build = useBuild((state) => state.build)
  const character = useShownCharacter()
  // Later the build's own screen says it, in the empty place.
  const firstRun = usePoe2Preferences((state) => !state.setupDone)
  const read = useMemo(() => {
    if (!build) {
      return null
    }
    const saved = savedSelection(build)
    const tree = treeIn(build, saved.treeIndex)
    return {
      points: tree ? markedPoints(tree) : 0,
      gems: gemsIn(build, saved.skillSetId).length,
      items: buildPieces(build).items.length,
      phases: phasesOf(build).length,
      unknown: build.source.kind === 'planner' ? build.source.plan.unknown : null
    }
  }, [build])
  if (!build || !read || !character) {
    return null
  }
  const facts: readonly Fact[] = [
    { key: 'bringFactPoints', one: 'bringFactPoint', n: read.points },
    { key: 'bringFactGems', one: 'bringFactGem', n: read.gems },
    { key: 'bringFactItems', one: 'bringFactItem', n: read.items },
    // One stage is the whole build: nothing to tell.
    { key: 'bringFactPhases', n: read.phases > 1 ? read.phases : 0 }
  ]
  const who = [character.ascendancy, character.className].filter(Boolean).join(' \u00b7 ')
  const { unknown } = read
  const notRead = unknown
    ? [
        unknown.points > 0 ? t('plannerUnknownPoints', { n: unknown.points }) : null,
        unknown.gems > 0 ? t('plannerUnknownGems', { n: unknown.gems }) : null,
        unknown.items > 0 ? t('plannerUnknownItems', { n: unknown.items }) : null
      ]
        .filter(Boolean)
        .join(', ')
    : ''
  return (
    <>
      <h2>{t('bringArrived')}</h2>
      <div className="bring-came">
        <ClassSymbol character={character} size={34} />
        <span>
          <b>{character.name}</b>
          <small>{who}</small>
        </span>
        <ul>
          {facts
            .filter(({ n }) => n > 0)
            .map(({ key, one, n }) => (
              <li key={key}>{t(n === 1 && one ? one : key, { n })}</li>
            ))}
        </ul>
        <GuidePhases build={build} />
      </div>
      {read.points === 0 ? <p>{t('bringNoPoints')}</p> : null}
      {read.gems === 0 ? <p>{t('bringNoGems')}</p> : null}
      {firstRun && character.withoutItems ? <p>{t('bringNoItems')}</p> : null}
      {notRead ? <p>{t('plannerUnknown', { what: notRead })}</p> : null}
    </>
  )
}
