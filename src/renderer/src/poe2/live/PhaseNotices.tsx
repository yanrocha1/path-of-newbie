import { useMemo, useState } from 'react'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { reachOfSource } from '../../../../shared/poe2/build/build-parts'
import type { LevelingPlan } from '../../../../shared/poe2/leveling'
import { begunPhaseChange, nextPhaseChange } from '../../../../shared/poe2/live/phase-change'
import { moreParts } from '../bring/kept-parts'
import { useBring } from '../bring/bring-state'
import { useGameWords } from '../game-tip/use-game-words'
import { useText, type TextKey } from '../i18n/use-text'
import { useLeveling } from '../leveling/leveling-store'
import { liveCharacter, useLive } from '../playing/live-character'
import { ownerOf } from '../playing/live-owner'
import { Icon } from '../shell/Icon'
import { useAhead } from './ahead-store'
import { aheadWords } from './ahead-words'
import { answeredOnce } from './answered-once'
import { useIsOther, useShownBuild } from './played'

/** How many levels before it the person hears of what comes. */
const LEVELS_BEFORE = 2
/** And how many after it that is still news, for who did not play at the very level. */
const LEVELS_AFTER = 2
const MOST_NAMES = 4
const MOST_KEPT = 60

/** Every notice already read, of every build: another build in between does not bring one back. */
const read = answeredOnce('poe2.phases.read')
const readOnes = (): readonly string[] => (read.read() ?? '').split('\n').filter(Boolean)

function useReadOnce(key: string | null): { isNew: boolean; close: () => void } {
  const [closed, setClosed] = useState(readOnes)
  return {
    isNew: key !== null && !closed.includes(key),
    close: () => {
      const all = [...readOnes(), ...(key ? [key] : [])].slice(-MOST_KEPT)
      read.keep(all.join('\n'))
      setClosed(all)
    }
  }
}

/** The build on the screens and the level of who plays it; null while nobody told one. */
function usePlayedLevel() {
  const build = useShownBuild()
  const isOther = useIsOther()
  const game = useLive((state) => state.game)
  const byHand = useLive((state) => (build ? state.byHand[ownerOf(build)] : undefined))
  if (!build || isOther || game?.elsewhere) {
    return null
  }
  const live = liveCharacter({ game, byHand }, null)
  // As in the Leveling: what a file says of somebody is of another day.
  const taken = live.source === 'build-file' ? null : live.taken
  return live.level ? { build, level: live.level, taken } : null
}

/** The build ends before the game does, and the person is almost there. */
export function EndOfParts(): React.JSX.Element | null {
  const { t } = useText()
  const played = usePlayedLevel()
  // The conversation is already on it.
  const isBringing = useBring(({ open }) => open)
  const reach = played && reachOfSource(played.build.source)
  const isNear = Boolean(played && reach && played.level >= reach.level - LEVELS_BEFORE)
  const { isNew, close } = useReadOnce(
    isNear && played && reach ? `end|${ownerOf(played.build)}|${reach.level}` : null
  )
  if (!isNew || !reach || isBringing) {
    return null
  }
  const title = t(reach.isSure ? 'partsEndNear' : 'partsEndNearAbout', { n: reach.level })
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="build" size={32} />
        <div>
          <h2>{title}</h2>
          {t('partsEndText')}
        </div>
        <div className="campaign-answers">
          <button
            type="button"
            className="primary"
            onClick={() => {
              close()
              moreParts()
            }}
          >
            {t('partsRest')}
          </button>
          <button type="button" className="secondary" onClick={close}>
            {t('partsNotNow')}
          </button>
        </div>
      </section>
    </div>
  )
}

/** The phase of the guide that begins soon, for who can still get ready, or else the one that just
 *  began, when its points are due. */
function phaseChangeAt(
  build: Poe2Build,
  level: number,
  taken: readonly number[] | null,
  plan: LevelingPlan | null
) {
  const next = nextPhaseChange(build, level, taken, plan)
  if (next && level >= next.part.level - LEVELS_BEFORE) {
    return { change: next, isBegun: false }
  }
  const begun = begunPhaseChange(build, level, taken, plan)
  return begun && level <= begun.part.level + LEVELS_AFTER ? { change: begun, isBegun: true } : null
}

/** What changes with another phase of the guide, before it and when it begins. */
export function PhaseComing(): React.JSX.Element | null {
  const texts = useText()
  const { t } = texts
  const words = useGameWords()
  const played = usePlayedLevel()
  const { ahead } = useAhead()
  const build = played?.build ?? null
  const level = played?.level ?? 0
  const taken = played?.taken ?? null
  const plan = useLeveling((state) => state.plan)
  const news = useMemo(
    () => (build ? phaseChangeAt(build, level, taken, plan) : null),
    [build, level, taken, plan]
  )
  const { change = null, isBegun = false } = news ?? {}
  const { isNew, close } = useReadOnce(
    change && build
      ? `${isBegun ? 'now' : 'next'}|${ownerOf(build)}|${change.part.id}|${change.part.level}`
      : null
  )
  if (!isNew || !change) {
    return null
  }
  const list = (names: readonly string[], kind: 'gems' | 'pieces'): string => {
    const shown = names
      .slice(0, MOST_NAMES)
      .map((name) => (kind === 'gems' ? words.name('gems', name) : name))
    const more = names.length - shown.length
    return shown.join(', ') + (more > 0 ? ` ${t('partsAndMore', { n: more })}` : '')
  }
  const counts = (...all: readonly (readonly [TextKey, number])[]): string =>
    all.flatMap(([key, n]) => (n > 0 ? t(key, { n }) : [])).join(', ')
  const lack = ahead?.next
  const isOfIt = lack && lack.level >= level && lack.level <= change.part.level
  const gem = (name: string): string => words.name('gems', name)
  const rows: readonly (readonly [TextKey, string])[] = [
    ['partsPoints', counts(['partsPointsBack', change.back], ['partsPointsNew', change.taken])],
    ['partsPointsWhere', isBegun && change.back > 0 ? t('partsBackWhere') : ''],
    [
      'partsPointsChange',
      counts(
        ['partsToWeapons', change.toWeapons],
        ['partsToEveryWeapon', change.toEveryWeapon],
        ['partsToAttribute', change.attributes]
      )
    ],
    ['partsGemsIn', list(change.gemsIn, 'gems')],
    ['partsGemsOut', list(change.gemsOut, 'gems')],
    ['partsPiecesIn', list(change.piecesIn, 'pieces')],
    ['partsPiecesOut', list(change.piecesOut, 'pieces')],
    [
      'partsNeeds',
      isOfIt ? aheadWords(texts, { gem, lines: words.lines }, lack, null, null).line : ''
    ]
  ]
  const title = isBegun ? t('partsBegan') : t('partsComing', { n: change.part.level })
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="build" size={32} />
        <div>
          <h2>{title}</h2>
          <b className="phase-named">{change.part.name}</b>
          <dl className="phase-change">
            {rows
              .filter(([, said]) => said)
              .map(([key, said]) => (
                <div key={key}>
                  <dt>{t(key)}</dt>
                  <dd>{said}</dd>
                </div>
              ))}
          </dl>
        </div>
        <div className="campaign-answers">
          <button type="button" className="primary" onClick={close}>
            {t('partsGotIt')}
          </button>
        </div>
      </section>
    </div>
  )
}
