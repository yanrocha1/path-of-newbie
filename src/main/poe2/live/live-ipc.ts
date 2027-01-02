import { ipcMain } from 'electron'
import { POE2_LIVE_CHANNELS, type OwnPieces, type WornPiece } from '../../../shared/poe2/live'
import type { PiecesChange } from '../../../shared/poe2/live/character-shots'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import type { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { plannerGameDataReader } from '../build/planner-game-data'
import { appPersonFolders } from '../game-files/app-person-folders'
import { atlasIdsOnce } from '../atlas/bundled-atlas'
import { betweenCharacters } from './between-characters'
import { isGameOpen } from './game-open'
import { registerChooseFolder } from './choose-folder-ipc'
import { tellLiveFrom } from './live-ahead'
import { gemLevelsOf } from './level-seen'
import { registerAhead } from './ahead-ipc'
import { lookAhead } from './look-ahead'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import type { LiveEngine } from './live-engine'
import { onlyApp, quietly } from './live-ipc-guards'
import { findLogIn, mayReadLog } from './log-places'
import { lastNumbersBook } from './last-numbers'
import { liveTelling, mayTellAi } from './live-telling'
import { personForAi } from './person-for-ai'
import type { PersonNow } from '../build-tools/choose-build'
import type { LiveForCopied } from './live-for-copied'
import { listForCopied } from './list-for-copied'
import { liveForSession, type LiveForSession } from './live-for-session'
import { judgeForPlayed } from './judge-copied'
import { otherBuilds } from './other-builds'
import { ownCopied } from './own-copied'
import { pointToTake } from './point-to-take'
import type { PersonToImprove } from '../improve/improve-engine'
import { ownWishes } from './own-wishes'
import { onceQuiet, readyForCopied } from './ready-for-copied'
import { soonKnown } from '../copied-item/soon-known'
import { registerPersonSays } from './person-says-ipc'
import { registerDeskChoices } from './desk-choices-ipc'
import { ownAttributes } from './own-attributes'
import { ownNumbers } from './own-numbers'
import { withJewelHands } from './jewel-hands'
import { ownPieces } from './own-pieces'
import { matchGame } from './match-game'
import { missedBuild, playedKey, playedReader } from './played'
import { tellUsedBuild } from './tell-used-build'
import { registerNumbers } from './numbers-ipc'
import { personNow } from './person-now'
import { characterShots, forgetPerson } from './character-shots'
import { wearCopied } from './wear-copied'
import { personAlong } from '../use-build/goes-along'
import { registerPiecesHandlers } from './pieces-ipc'
import type { Righted } from './worn-places'
import { levelingFiles } from '../leveling/leveling-files'
import { bonusesWatch, rewardsKnown } from './rewards-known'
import { LIVE_TREE_VERSION, loadPassivePoints } from './passive-points'

const failed =
  (what: string) =>
  (error: NodeJS.ErrnoException): void =>
    console.error(`[poe2] ${what}`, error.code)

/** The game's log is found, opened and understood here. The screens hear only of the level and the
 *  points. The AI is told of those with the person's messages, while they let it know; its tools and
 *  the reports have no way to them, and nobody has one to the log. */
export function registerPoe2Live(
  store: Pick<
    Poe2BuildStore,
    | 'subscribe'
    | 'subscribeKept'
    | 'subscribeUsed'
    | 'getCurrent'
    | 'getSaved'
    | 'listKept'
    | 'openKept'
    | 'getUserDataDir'
  > & { readonly shelf: Pick<Poe2BuildStore['shelf'], 'folderOf'> },
  service: LiveEngine,
  /** Brings the app's window to the front: what the person has to answer is there. */
  showApp: () => void = () => {}
): {
  readonly desk: LiveDesk
  readonly copied: LiveForCopied
  readonly wishes: ReturnType<typeof ownWishes>
  /** Whom to find improvements for: null while the build on the screens is not the one they play. */
  readonly improving: () => Promise<PersonToImprove | null>
  /** For the AI's tools, only while the person lets it know. */
  readonly person: () => Promise<PersonNow>
  readonly session: LiveForSession
  /** How the last pieces changed the person, under the same leave. */
  readonly change: () => Promise<PiecesChange | null>
  readonly worn: () => Promise<readonly WornPiece[]>
  readonly onPieces: (listener: () => void) => void
  /** What a newer version of a build takes from the older one. */
  readonly along: ReturnType<typeof personAlong>
  /** Another character, level or point, or something of the game was read. */
  readonly onState: (listener: () => void) => void
  /** They may have marked other bonuses of the campaign than those counted so far. */
  readonly bonusesMarked: () => void
  readonly matchGame: ReturnType<typeof matchGame>
  /** The person had what the app knows of them erased; false when something stayed. */
  readonly forget: () => Promise<boolean>
} {
  const { onlyInside } = appPersonFolders()
  const gameData = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)
  const folder = store.getUserDataDir()
  const onState = new Set<() => void>()
  const desk = createLiveDesk({
    folder,
    mayRead: (log) => mayReadLog(log, onlyInside),
    findLog: () => findLogIn(onlyInside),
    // A test launch must not notice the real game.
    ...(onlyInside === undefined && { isGameOpen }),
    loadPoints: () => loadPassivePoints(getPobEngineResourcePaths().pobRoot),
    loadAtlas: atlasIdsOnce(folder),
    loadGems: async () => gemLevelsOf(await gameData()),
    changed: (state, isClick) => {
      sendToTrustedUIRenderer(POE2_LIVE_CHANNELS.changed, state)
      whoChanged().catch(failed('the worn pieces were not read'))
      followPlayed()
      onState.forEach((listener) => listener())
      // Before their numbers, which can wait: with a level or a point more it is another person.
      ;(isClick ? makeReadySoon : makeReady)()
    }
  })
  const between = betweenCharacters(desk)
  const kept = ownPieces(folder, desk.who, between.strayed)
  const { pieces, counted, noted } = withJewelHands(desk, kept, () => told())
  const ready = desk.start()
  ready.catch(failed('the game log did not start'))
  /** Grows with each build: the same stage of another one has other numbers. */
  let buildId = 0
  const misses = missedBuild(followPlayed)
  const played = playedReader(store, desk.state, misses.missed)
  const onPlayed = new Set<(character: string | null) => void>()
  let lastFollowed: string | null = null
  let follows = 0
  const whoNow = (): string | null => {
    const who = desk.who()
    return who.is === 'character' ? who.key : null
  }
  /** What the log does not tell of a character is supposed from its own build. */
  async function readPlayed(): Promise<void> {
    const mine = (follows += 1)
    const now = await played()
    const build = now.saved?.build ?? (await store.getCurrent())
    if (mine !== follows) {
      return
    }
    const key = playedKey(now)
    // What was said without the build is said again, as for another one.
    const isBack = misses.isBack(now, key === lastFollowed)
    const isOther = isBack || (lastFollowed !== null && key !== lastFollowed)
    lastFollowed = key
    // Only the build the character is known to have says what a level changes.
    const { who, saved } = now
    desk.buildChanged(
      build,
      who.is === 'build' || who.is === 'no-build'
        ? { of: who.character.id, build: saved?.build ?? null }
        : null
    )
    if (who.is === 'build' && whoNow() === who.character.id) {
      if (await pieces.adopt(who.character.id, who.build.id)) {
        await told()
      }
    }
    if (isOther) {
      onPlayed.forEach((listener) => listener(whoNow()))
    }
    shots.look()
    session.changed()
  }
  function followPlayed(): void {
    readPlayed().catch(failed('the build being played was not read'))
  }
  followPlayed()
  store.subscribe(() => {
    buildId += 1
    followPlayed()
  })
  store.subscribeKept(followPlayed)
  const used = tellUsedBuild(store, desk)

  registerDeskChoices({
    desk,
    ready,
    forgetSeen: () => Promise.all([shots.forget(), session.forget(), attributes.forget()])
  })
  registerChooseFolder(desk, used.useLog)

  registerPersonSays(desk, store, (character) =>
    onPlayed.forEach((listener) => listener(character))
  )

  const last = lastNumbersBook(folder)
  const attributes = ownAttributes(folder)
  const { marks } = levelingFiles()
  const rewardsOf = rewardsKnown(desk.state, (build) => marks.read(store.shelf.folderOf(build)))
  const known = { desk, played, rewardsOf }
  const person = personNow({
    ...known,
    pieces: counted.texts,
    buildId: () => buildId,
    measure: ownNumbers(service, gameData),
    // Its own turn: asked with the other, each would let go of the one before.
    measureWith: ownNumbers(service, gameData),
    measured: () => makeReady(),
    last,
    attributes
  })
  const { numbers, ownOf } = person
  const shots = characterShots({ folder, desk, played, pieces: counted.texts, numbers, last })
  shots.forgetWhenOff(ready)
  registerNumbers({ ready, ...person })
  tellLiveFrom(
    liveTelling({
      state: desk.state,
      look: () => desk.look(true),
      tree: () => service.getTreeData(LIVE_TREE_VERSION),
      played,
      pieces: counted.texts,
      who: desk.who,
      // The person waits for the answer.
      numbers: () => {
        service.hurryAside()
        return numbers()
      }
    })
  )
  const session = liveForSession({ desk, service, store, played, own: ownOf, build: () => buildId })
  const forget = async (): Promise<boolean> =>
    (await Promise.all([forgetPerson(desk, shots)(), session.forget(), attributes.forget()])).every(
      Boolean
    )
  const makeReady = readyForCopied(service, async () => ownOf(await played()))
  const makeReadySoon = onceQuiet(makeReady)
  const judge = judgeForPlayed({ desk, played, measure: ownCopied(service), own: ownOf })
  const wishes = ownWishes(service, async () => {
    const now = await played()
    return now.kept?.current ? ownOf(now) : null
  })
  registerAhead({
    ahead: lookAhead(service),
    measured: makeReady,
    hurry: service.hurryAside,
    asked: async () => {
      const now = await played()
      const own = now.kept?.current ? await ownOf(now) : null
      return own && now.kept && now.saved
        ? { build: now.saved.build, name: `${now.kept.id}/${buildId}`, own }
        : null
    }
  })
  const onPieces = new Set<Parameters<LiveForCopied['onPieces']>[0]>()
  let lastTold: string | null = null
  const told = async (...righted: readonly Righted[]): Promise<OwnPieces> => {
    const state = await pieces.state()
    lastTold = JSON.stringify(state)
    const texts = (await counted.texts()).map(({ text }) => text)
    onPieces.forEach((listener) => listener(texts, ...righted))
    makeReady()
    shots.look()
    session.changed()
    sendToTrustedUIRenderer(POE2_LIVE_CHANNELS.piecesChanged, state)
    return state
  }
  /** Another character has other pieces: the screens and the copied item go by those at once. */
  async function whoChanged(): Promise<void> {
    between.look()
    if (JSON.stringify(await pieces.state()) !== lastTold) {
      await told()
    }
  }
  ipcMain.handle(POE2_LIVE_CHANNELS.getPieces, async (event) => {
    onlyApp(event)
    await ready
    const state = await quietly(pieces.state())
    lastTold ??= JSON.stringify(state)
    return state
  })
  registerPiecesHandlers({ desk, pieces, told, showApp })
  return {
    desk,
    wishes,
    improving: async () => {
      const now = await played()
      const own = now.kept?.current ? await ownOf(now) : null
      return (
        own && {
          character: 'character' in now.who ? now.who.character.id : null,
          own,
          bare: (await pieces.state()).bare ?? [],
          point: pointToTake(desk.state(), now, await service.getTreeData(LIVE_TREE_VERSION))
        }
      )
    },
    person: personForAi({ ...known, pieces: counted.texts }),
    change: async () => (mayTellAi(desk.state()) ? shots.change() : null),
    worn: counted.texts,
    onPieces: (listener) => void onPieces.add(listener),
    along: personAlong(played, pieces),
    onState: (listener) => void onState.add(listener),
    matchGame: matchGame({ ...known, person }),
    bonusesMarked: bonusesWatch({ rewardsOf, played, told }),
    forget,
    session: session.live,
    copied: {
      judge,
      wear: wearCopied({ desk, pieces, whoNow, told, played }),
      onPieces: (listener) => void onPieces.add(listener),
      onPlayed: (listener) => void onPlayed.add(listener),
      soon: async (text, head) => soonKnown(text, head, await counted.texts(), counted.sockets()),
      makeReady,
      others: otherBuilds({ ...known, store, service, pieces: counted, measured: makeReady }),
      buildNow: async () => (await played()).saved?.build ?? null,
      isFollowing: () => desk.state().on,
      noted,
      isTest: onlyInside !== undefined,
      list: listForCopied({ desk, service, played, own: ownOf }, [onState, onPieces, onPlayed])
    }
  }
}
