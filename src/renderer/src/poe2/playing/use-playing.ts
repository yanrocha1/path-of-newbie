import { useMemo } from 'react'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { PlayingGem, PlayingView } from '../../../../shared/poe2/windows/playing'
import type { PlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import { stageKey } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { showGearOf, showWeaponSet } from '../build/gear-view'
import { phaseName } from '../build/PhaseStrip'
import { gemNotes, usePlannerPlan } from '../build/author-notes'
import { useUnsaid } from '../build/unsaid'
import { useShownCharacter } from '../build/shown-character'
import { useShownGems } from '../build/shown-pieces'
import { useCheckNotices } from '../check-up/use-check-notices'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useLastCopied } from '../copied-item/last-copied'
import { useGameTextsLanguage } from '../preferences/game-texts-language'
import { useGameWords } from '../game-tip/use-game-words'
import { useTipWriter } from '../game-tip/use-tip-view'
import { useText } from '../i18n/use-text'
import { askWhereToGet } from '../live/ahead-store'
import { useComing } from '../live/use-coming'
import { correctPoints, markLevelDone, useLive as useLog } from '../live/live-store'
import { useNotFollowing } from '../live/played'
import { useOwnMeasuring } from '../live/own-numbers-store'
import { actOnJewels, useJewelsView } from '../live/own-jewels-view'
import { useOwnPieces } from '../live/own-pieces-store'
import { useMatchGame } from '../live/MatchGame'
import { usePieceCheck } from '../live/PieceCheck'
import { usePiecesOwner } from '../live/WhosePieces'
import { showPanel } from '../shell/shell-place'
import { actOnCopied } from './act-on-copied'
import { useFollowOffer } from './follow-offer'
import { openPlace } from './open-place'
import { backToTheFile, tellByHand } from './told-by-hand'
import { levelLines } from './level-lines'
import {
  clickPoint,
  forgetClicked,
  sayRoomOf,
  takePoint,
  undoClick,
  useLastClicked
} from './click-point'
import { forgetRoomsByHand, markByHand, useLive } from './live-character'
import { exampleSkill, mainSkill, skillChange } from './main-skill'
import { nextShown } from './next-set'
import { showStage, usePath } from './path-of-build'
import { usePlayingGear } from './shown-gear'
import { numbersPart } from './shown-panel'
import { actOnStep, useWithRoad } from './step-in-playing'
import { treeOfPath } from './tree-of-path'

/** The lacks strip is short: the rest is one click away. */
const MOST_LACKS = 3

/** What the panel shows, and what its buttons do. Used by the tab and by what feeds the windows. */
export function usePlaying(): {
  view: PlayingView | null
  act: (act: PlayingAct) => void
} {
  const texts = useText()
  const words = useGameWords()
  const textsIn = useGameTextsLanguage()
  const write = useTipWriter()
  const path = usePath()
  const clicked = useLastClicked(path)
  const notices = useCheckNotices()
  const selection = useBuild((state) => state.selection)
  const looksElsewhere =
    path?.stage && selection && stageKey('', path.stage.selection) !== stageKey('', selection)
  // The check-up is of the stage on the screen, and the board of the one the person is in.
  const gear = usePlayingGear(looksElsewhere ? null : notices, path?.stage?.selection ?? null)
  const gems = useShownGems()
  const game = useLive((state) => state.game)
  const isTold = (game?.level ?? game?.taken ?? null) !== null
  const copiedOn = useCopiedItem(({ state }) => state?.on === true && !state.broken)
  const copied = useLastCopied((state) => state.card)
  const worn = useOwnPieces((state) => state.worn)
  const weaponSet = gear.board?.weaponSet ?? undefined
  const character = useShownCharacter(weaponSet)
  const own = useOwnMeasuring(true, weaponSet)
  const coming = useComing(texts, words, path?.phases ?? null)
  const wearer = usePiecesOwner()
  const checkPieces = usePieceCheck()
  const matchGame = useMatchGame(weaponSet)
  // The game is followed then: the title already says what is left for it to tell the level.
  const unsaid = useUnsaid({ level: path?.begins !== true })
  const plan = usePlannerPlan()
  const jewels = useJewelsView()
  const ofLevel = useLog(({ state }) => state?.levelNews ?? null)
  const notFollowing = useNotFollowing(texts, path?.build ?? null)
  const canTurnOn = useFollowOffer((state) => state.turnOn !== null)
  const alone = useMemo((): PlayingView | null => {
    if (!character) {
      return null
    }
    const { t } = texts
    const stage = path?.stage ?? null
    const later = path && stage ? path.phases[path.phases.indexOf(stage) + 1] : undefined
    const stageNow = stage?.selection ?? (path && savedSelection(path.build))
    const doubt = path && notFollowing
    const tree = path && treeOfPath(texts, path, plan, doubt)
    const nextNode = tree?.ahead[0] !== undefined && path?.data?.nodes[String(tree.ahead[0])]
    const skill =
      path && stageNow
        ? mainSkill(path.build, stageNow.skillSetId)
        : character.example
          ? exampleSkill(gems[0])
          : null
    const inGame = (name: string): string => words.name('gems', name)
    const gem = (
      english: string,
      about?: { level?: number | null; supports?: readonly string[]; skill?: string }
    ): PlayingGem => ({
      name: inGame(english),
      english,
      tip: write({
        kind: 'gem',
        name: english,
        level: about?.level,
        supports: about?.supports,
        author: gemNotes(plan, { about: english, skill: about?.skill }, stage, t)
      })
    })
    const change =
      path && stageNow && later ? skillChange(path.build, stageNow, later.selection) : null
    const shownPhase = path?.phases.find(
      (phase) => selection && stageKey('', phase.selection) === stageKey('', selection)
    )
    const next = nextNode && tree ? nextShown(path, nextNode, texts, words) : null
    const levelNews =
      path && game && !game.elsewhere && ofLevel
        ? levelLines(texts, ofLevel, path.phases, next?.name ?? null, inGame)
        : null
    return {
      ...(levelNews && { levelNews }),
      gameLanguage: words.language,
      gameTexts: textsIn,
      example: character.example,
      name: character.name,
      who: character.ascendancy ?? character.className,
      level: path ? path.live.level : character.level,
      following: isTold,
      canFollow: canTurnOn && !isTold && !character.example,
      canUndo: path?.canUndo ?? false,
      byHand:
        path?.live.source === 'by-hand' ||
        path?.live.said !== undefined ||
        path?.live.rooms !== undefined ||
        game?.marked !== undefined,
      ...(clicked && { clicked: { n: clicked.n, taken: clicked.taken } }),
      stage: stage && phaseName(texts, stage),
      milestone:
        change && later
          ? {
              stage: phaseName(texts, later),
              level: later.level,
              comesIn: change.comesIn.map(inGame),
              goesOut: change.goesOut.map(inGame)
            }
          : null,
      tree,
      next,
      skill: skill && {
        ...gem(skill.name, { level: skill.level, supports: skill.supports }),
        level: skill.level,
        supports: skill.supports.map((name) => gem(name, { skill: skill.name }))
      },
      // The numbers are of whoever the pieces above them are.
      ...numbersPart(
        texts,
        words,
        gear.board?.whose === 'goal' && gear.board.hasOwn ? null : path && own,
        character,
        notices,
        unsaid,
        coming.spirit !== undefined,
        weaponSet
      ),
      ...coming,
      otherStage: looksElsewhere
        ? shownPhase
          ? phaseName(texts, shownPhase)
          : t('playOtherStage')
        : null,
      ...gear,
      ...(unsaid && { unsaid }),
      lacks:
        notices &&
        notices
          .slice(0, MOST_LACKS)
          .map(({ key, basis, icon, title }) => ({ key, basis, icon, title })),
      copied: copied
        ? { id: copied.id, worn: worn?.card === copied.id ? worn.slot : null }
        : copiedOn || character.example
          ? 'none'
          : 'off',
      jewels,
      wearer
    }
  }, [
    character,
    texts,
    words,
    write,
    path,
    clicked,
    game,
    ofLevel,
    notFollowing,
    isTold,
    gems,
    selection,
    notices,
    gear,
    looksElsewhere,
    copied,
    copiedOn,
    worn,
    wearer,
    coming,
    own,
    canTurnOn,
    unsaid,
    plan,
    jewels,
    weaponSet
  ])

  const view = useWithRoad(alone)

  const act = (asked: PlayingAct): void => {
    if (asked.name === 'playing-step-done' || asked.name === 'playing-step-where') {
      return actOnStep(asked)
    }
    if (actOnJewels(asked) || actOnCopied(asked, texts)) {
      return
    }
    if (asked.name === 'playing-open') {
      if (asked.place !== 'pieces' && asked.place !== 'match-game') {
        return openPlace(asked.place)
      }
      showPanel()
      return asked.place === 'pieces' ? checkPieces() : matchGame?.()
    }
    if (asked.name === 'playing-gear') {
      return showGearOf(asked.whose)
    }
    if (asked.name === 'playing-weapons') {
      return showWeaponSet(asked.set)
    }
    if (asked.name === 'playing-where') {
      void askWhereToGet()
      return
    }
    if (asked.name === 'playing-level-done') {
      const { name: _, ...done } = asked
      void markLevelDone(done)
      return
    }
    if (!path) {
      return
    }
    const { owner, stage } = path
    switch (asked.name) {
      case 'playing-take':
        takePoint(path, asked.id)
        break
      case 'playing-drop':
        clickPoint(path, asked.id, false)
        break
      case 'playing-count': {
        forgetClicked()
        if (game) {
          void correctPoints(asked.value)
          break
        }
        const taken = path.pointsFor(asked.value)
        if (taken) {
          markByHand(owner, { taken })
          tellByHand(path)
        }
        break
      }
      case 'playing-room':
        sayRoomOf(path, asked.set, asked.open)
        break
      case 'playing-undo':
        undoClick(path)
        break
      case 'playing-forget':
        forgetClicked()
        if (game?.said !== undefined || game?.marked || game?.rooms) {
          void correctPoints(null)
        }
        if (useLive.getState().byHand[owner]) {
          markByHand(owner, { level: null, taken: null })
          tellByHand(path)
        }
        forgetRoomsByHand(owner)
        backToTheFile(owner, path.build)
        break
      case 'playing-stage':
        showStage(stage?.selection ?? savedSelection(path.build))
        break
    }
  }
  return { view, act }
}
