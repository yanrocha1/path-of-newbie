import { ipcMain } from 'electron'
import {
  isStepId,
  MATCHED_NUMBERS,
  NOBODY,
  POE2_LEVELING_CHANNELS
} from '../../../shared/poe2/leveling'
import {
  ATTRIBUTE_NUMBERS,
  type MatchRequest,
  type SaidGame
} from '../../../shared/poe2/leveling/match-game'
import { isWeaponSet } from '../../../shared/poe2/live/said-rooms'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { assertAppRenderer, withoutPlaces } from '../build/build-ipc-guards'
import type { Poe2BuildStore } from '../build/build-store'
import { CompactTreeReader } from '../engine/compact-tree-reader'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import type { LiveDesk } from '../live/live-desk-type'
import type { matchGame } from '../live/match-game'
import { MOST_OF_ATTRIBUTE } from '../live/own-attributes'
import { loadPassivePoints, type PassivePoints } from '../live/passive-points'
import { playedReader } from '../live/played'
import { nameOf, ownerOf } from './campaign-answers'
import { guideGameReader } from './guide-game'
import { levelingDesk, type LevelingDesk } from './leveling-desk'
import { levelingFiles } from './leveling-files'
import { personKey, personOf } from './leveling-person'
import { matchedBonuses } from './matched-bonuses'

const LONGEST_NAME = 100
const LONGEST_CHARACTER = 200
/** More than any number of a character in the game. */
const MOST = 1_000_000

const isNumberOfGame = (raw: unknown): boolean =>
  raw === null || (Number.isInteger(raw) && Math.abs(Number(raw)) <= MOST)

function isSaidGame(raw: unknown): raw is SaidGame {
  const said: Readonly<Record<string, unknown>> = Object(raw)
  return (
    MATCHED_NUMBERS.every((number) => isNumberOfGame(said[number])) &&
    ATTRIBUTE_NUMBERS.every((number) => {
      const one = said[number]
      return isNumberOfGame(one) && Number(one) >= 0 && Number(one) <= MOST_OF_ATTRIBUTE
    })
  )
}

/** At most one answer for each thing that may be asked. */
const MOST_PICKS = 8
const LONGEST_PICK = 500
function isMatchRequest(raw: unknown): raw is MatchRequest {
  const { said, from, picks }: Readonly<Record<string, unknown>> = Object(raw)
  return (
    isSaidGame(said) &&
    isSaidGame(from) &&
    Array.isArray(picks) &&
    picks.length <= MOST_PICKS &&
    picks.every((pick) => typeof pick === 'string' && pick.length <= LONGEST_PICK)
  )
}

/** The leveling of the build on the screens. The window only names a step it was shown, an option of a
 *  bonus or one of two words: never a place, a reward or a text. */
export function registerPoe2Leveling(
  store: Poe2BuildStore,
  live: {
    readonly desk: Pick<LiveDesk, 'state' | 'who'>
    readonly onState: (listener: () => void) => void
    readonly bonusesMarked: () => void
    readonly matchGame: ReturnType<typeof matchGame>
  }
): LevelingDesk {
  const { pobRoot, treesDir } = getPobEngineResourcePaths()
  const trees = new CompactTreeReader(treesDir)
  const played = playedReader(store, live.desk.state)
  let loading: Promise<PassivePoints | null> | undefined
  const points = (): Promise<PassivePoints | null> =>
    (loading ??= loadPassivePoints(pobRoot).catch(() => {
      loading = undefined
      return null
    }))
  const person = async () =>
    (await played()).kept?.current ? personOf(live.desk.state(), await points()) : NOBODY
  const owner = async () =>
    ownerOf(await played(), await store.listKept(), personOf(live.desk.state(), null))
  const changed = (): void => sendToTrustedUIRenderer(POE2_LEVELING_CHANNELS.changed, null)
  const files = levelingFiles()
  const marked = (): void => {
    changed()
    live.bonusesMarked()
  }
  const bonuses = matchedBonuses({
    marks: files.marks,
    folderOf: (build) => store.shelf.folderOf(build),
    played,
    state: live.desk.state,
    builds: () => store.listKept()
  })
  const desk = levelingDesk({
    root: store.getUserDataDir(),
    place: async () => {
      const saved = await store.getSaved()
      return saved && store.shelf.placeOf(saved)
    },
    files,
    game: guideGameReader(pobRoot),
    tree: (version) => trees.read(version),
    person,
    owner,
    changed: marked
  })

  store.subscribe(changed)
  let lastPerson = ''
  const look = async (): Promise<void> => {
    const whose = await owner()
    const now = `${nameOf(whose)} ${whose.asked?.isOver ?? ''} ${personKey(await person())}`
    if (now !== lastPerson) {
      lastPerson = now
      await desk
        .nameMarks()
        .catch((error: NodeJS.ErrnoException) =>
          console.error('[poe2] the marks were not given to who plays', error.code ?? error.name)
        )
      if (await bonuses.carry()) {
        live.bonusesMarked()
      }
      changed()
    }
  }
  const lookNow = (): void =>
    void look().catch((error: NodeJS.ErrnoException) =>
      console.error('[poe2] who plays the leveling was not read', error.code)
    )
  live.onState(lookNow)
  store.subscribeKept(lookNow)

  const refused = (): never => {
    throw new Error('Blocked by Path of Newbie: invalid leveling request')
  }
  const handle = (channel: string, run: (...raw: readonly unknown[]) => Promise<unknown>): void => {
    ipcMain.handle(channel, (event, ...raw: unknown[]) => {
      assertAppRenderer(event.sender)
      return run(...raw)
    })
  }
  handle(POE2_LEVELING_CHANNELS.get, () => withoutPlaces(desk.get))
  handle(POE2_LEVELING_CHANNELS.mark, async (step, done) =>
    isStepId(step) && typeof done === 'boolean'
      ? withoutPlaces(() => desk.mark(step, done))
      : refused()
  )
  handle(POE2_LEVELING_CHANNELS.choose, async (step, option) =>
    isStepId(step) && (option === null || isStepId(option))
      ? withoutPlaces(() => desk.choose(step, option))
      : refused()
  )
  handle(POE2_LEVELING_CHANNELS.tookAll, async (all) =>
    all === null || typeof all === 'boolean' ? withoutPlaces(() => desk.tookAll(all)) : refused()
  )
  handle(POE2_LEVELING_CHANNELS.useOwn, async (own) =>
    typeof own === 'boolean' ? withoutPlaces(() => desk.useOwn(own)) : refused()
  )
  handle(POE2_LEVELING_CHANNELS.readCampaign, () => withoutPlaces(desk.said))
  handle(POE2_LEVELING_CHANNELS.sayCampaign, async (answer, whose) =>
    (answer === 'done' || answer === 'not-yet') &&
    (whose === null || (typeof whose === 'string' && whose.length <= LONGEST_NAME))
      ? withoutPlaces(() => desk.say(answer, whose))
      : refused()
  )
  handle(POE2_LEVELING_CHANNELS.matchGame, async (request, of, set) => {
    if (
      !isMatchRequest(request) ||
      typeof of !== 'string' ||
      of.length > LONGEST_CHARACTER ||
      !isWeaponSet(set)
    ) {
      return refused()
    }
    return withoutPlaces(async () => {
      const answer = await live.matchGame(request, await bonuses.said(), of, set)
      if (answer?.is !== 'matched') {
        return answer ?? false
      }
      const { found, ...told } = answer
      // One that did not fit is no longer a number they confirmed.
      if (found.fits.length + found.unfit.length > 0 && !(await bonuses.keep(found))) {
        return false
      }
      marked()
      return told
    })
  })
  handle(POE2_LEVELING_CHANNELS.tookRest, async (of) => {
    if (typeof of !== 'string' || of.length > LONGEST_CHARACTER) {
      return refused()
    }
    return withoutPlaces(async () => {
      const who = live.desk.who()
      if (who.is !== 'character' || who.key !== of || !(await bonuses.tookRest())) {
        return false
      }
      marked()
      return true
    })
  })
  return desk
}
