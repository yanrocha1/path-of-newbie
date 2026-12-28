import type { Poe2Build } from '../../../shared/poe2/build'
import { LIVE_OFF, type LiveState, type LiveTrouble } from '../../../shared/poe2/live'
import type { AtlasIds } from './atlas-lines'
import { levelFollower } from './level-follower'
import type { LiveDesk } from './live-desk-type'
import type { Outside } from './live-outside'
import { forgetMarks, saveMemory, turnOff, type LiveMemory } from './live-memory'
import { onceFree, openMemory, openOrTurnOn } from './open-memory'
import { stampOf } from './log-overlap'
import { missedByAi } from './missed-by-ai'
import { afterReading, toKeep } from './memory-to-keep'
import { lookAgain } from './look-again'
import { LogWatch } from './log-watch'
import { answerTo, withAnswer, type PersonAnswer } from './person-answer'
import { stateOf, type Picked } from './state-of-desk'
import { isToKeep, readNewEvents } from './new-events'
import { OddLines } from './odd-lines'
import { oneAtATime } from './one-at-a-time'
import { withMarks } from './marked-points'
import { marksDesk } from './marks-desk'
import type { PassivePoints } from './passive-points'
import { PlaySession } from './play-session'
import { rebuildCharacters } from './rebuild-characters'
import type { Rebuilt, RebuiltCharacter } from './rebuilt'
import { sayBuild } from './said-build'
import { settled } from './said-count'
import { optionsOf, ownOf, switchOf, toldPoints, vouchedAt, whoPlays } from './shown-character'

/** The game may be writing or changing the file at that very moment. */
const FAILURES_TO_TELL = 3

/** Follows the game's log while the person wants it, and tells who they are playing. */
export function createLiveDesk(outside: Outside): LiveDesk {
  let memory: LiveMemory | null = null
  let points: PassivePoints | null = null
  let atlas: AtlasIds | null = null
  /** What the log alone tells, and the same with what the person marked. */
  let read: Rebuilt | null = null
  let rebuilt: Rebuilt | null = null
  let build: Poe2Build | null = null
  const levels = levelFollower()
  let trouble: LiveTrouble | null = null
  let isReading = false
  /** False from the moment the person turns it off, even in the middle of a long reading. */
  let isWanted = true
  let switched: LiveState['switched']
  let picked: Picked | null = null
  let failures = 0
  const watch = new LogWatch({
    mayRead: outside.mayRead,
    findLog: outside.findLog,
    isGameOpen: async () => outside.isGameOpen?.(memory?.log ?? null) ?? null,
    now: outside.now ?? (() => performance.now())
  })
  const odd = new OddLines()
  const session = new PlaySession(outside.folder)
  let told = JSON.stringify(LIVE_OFF)

  /** A choice of the person waits for the reading, and the other way round. */
  const inTurn = oneAtATime()

  const shown = (): RebuiltCharacter | undefined =>
    rebuilt?.characters.find(({ key }) => key === rebuilt?.current)

  /** What the last levels changed is kept until the person did it, also with the app closed. */
  async function followLevels(kept: LiveMemory, known: PassivePoints): Promise<void> {
    const next = rebuilt ? levels.follow(kept, rebuilt, known) : kept
    if (next !== memory) {
      memory = next
      await saveMemory(outside.folder, next)
    }
  }

  const missed = missedByAi(() => tell())
  const state = (): LiveState => ({
    ...stateOf(
      { memory, rebuilt, points, atlas, build, isReading, trouble, switched, picked },
      levels
    ),
    ...(memory && !isReading && session.part(rebuilt)),
    ...missed.part(memory)
  })

  function tell(isClick = false): void {
    const now = state()
    const text = JSON.stringify(now)
    if (text !== told) {
      told = text
      outside.changed(now, isClick)
    }
  }

  function rebuild(kept: LiveMemory, known: PassivePoints): Rebuilt {
    read = rebuildCharacters(kept.events, known, kept.answers, kept.areas, kept.atlas?.lines)
    rebuilt = withMarks(read, kept.marks, known)
    return read
  }

  async function keep(next: LiveMemory, known: PassivePoints): Promise<void> {
    memory = toKeep(next, rebuild(next, known))
    await saveMemory(outside.folder, memory)
  }

  async function goOnWith(
    from: LiveMemory,
    known: PassivePoints,
    answer: PersonAnswer
  ): Promise<void> {
    picked = { opened: rebuilt?.opened ?? null, key: answer.key, isSupposed: false }
    await keep(withAnswer(from, answer), known)
  }

  /** Everything written since the last time. */
  async function readOn(kept: LiveMemory, log: string, known: PassivePoints): Promise<boolean> {
    const read = await readNewEvents(kept, log, known, atlas, () => isWanted)
    if (!read) {
      return false
    }
    odd.hear(read.heard, known, kept.events)
    const before = shown()?.key
    const next = afterReading(kept, log, read, atlas)
    if (isToKeep(read, kept, log) || next.atlas !== kept.atlas) {
      await keep(next, known)
      switched = switchOf(before, rebuilt) ?? switched
    } else {
      memory = next
    }
    session.hear(read, rebuilt)
    return true
  }

  const { forget: forgetClick, ...marks } = marksDesk({
    inTurn,
    now: () =>
      memory && points ? { memory, points, build, read: read ?? rebuild(memory, points) } : null,
    // The log is the same, so nothing is read again: the screens hear of it before it is written.
    keep: async (next, now) => {
      rebuilt = withMarks(now.read, next.marks, now.points)
      memory = levels.follow(next, rebuilt, now.points)
      tell(true)
      await saveMemory(outside.folder, memory)
    }
  })

  const changeLevels = (step: (kept: LiveMemory, now: Rebuilt) => LiveMemory): Promise<void> =>
    inTurn(async () => {
      if (memory && points && rebuilt) {
        await followLevels(step(memory, rebuilt), points)
        tell()
      }
    })

  async function look(isAsked: boolean): Promise<void> {
    if (!memory) {
      return
    }
    // What was read before is there at once, even if the game no longer is.
    points ??= await outside.loadPoints()
    if (!rebuilt) {
      rebuild(memory, points)
    }
    const log = await watch.logFrom(memory.log)
    atlas ??= log || memory.atlas ? ((await outside.loadAtlas?.()) ?? null) : null
    if (!log) {
      // With the game closed there is nothing to miss, and nothing for the person to do.
      const isMissed = trouble === 'wrong-folder' || (await watch.shouldBeThere())
      trouble = isMissed ? (trouble === 'wrong-folder' ? trouble : 'no-game') : null
      return
    }
    const news = await watch.news(log, isAsked)
    if (news && (await readOn(memory, log, points))) {
      news.wasRead()
    }
    const counts = memory.counts && settled(memory.counts, shown(), stampOf(new Date()))
    if (counts) {
      await keep({ ...memory, counts }, points)
    }
    if (build && outside.loadGems) {
      levels.readGems(outside.loadGems, () => changeLevels((kept) => kept))
    }
    await followLevels(memory, points)
    trouble = odd.any ? 'odd-words' : (await watch.isSilent()) ? 'silent' : null
  }

  async function lookAndTell(isAsked = false): Promise<void> {
    try {
      await look(isAsked)
      failures = 0
    } catch (error) {
      failures += 1
      if (failures === FAILURES_TO_TELL) {
        // The message of the error would have the path in it, and the person's name in the path.
        console.error('[poe2] the game log was not read', (error as NodeJS.ErrnoException).code)
        trouble = 'unreadable'
      }
    }
    isReading = false
    tell()
    // After it: the pieces and the numbers do not wait for the clock.
    await session.look(watch, memory, rebuilt)
    tell()
  }

  /** Who answers this was told of the rest too. */
  async function wasTold(answer: { readonly ai: boolean }): Promise<void> {
    if (memory) {
      const { untold: _, ...rest } = memory
      const next = { ...rest, ...answer }
      await saveMemory(outside.folder, next)
      memory = next
      tell()
    }
  }

  const again = lookAgain(
    () => inTurn(() => lookAndTell()),
    () => memory !== null
  )

  function begin(isChosen = false): void {
    isReading = true
    watch.begin(isChosen)
    tell()
    void inTurn(() => lookAndTell())
    again.later()
  }

  /** False while another program holds what was kept. */
  async function open(): Promise<boolean> {
    const opened = memory || !isWanted ? null : await openMemory(outside.folder)
    if (opened === 'off') {
      await session.erase()
    } else if (opened && opened !== 'held') {
      memory = opened
      begin()
    }
    return opened !== 'held'
  }

  const start = (): Promise<void> => onceFree(() => inTurn(open))

  return {
    state,
    start,
    look: (isAsked) => inTurn(() => lookAndTell(isAsked)),
    setOn: (on) => {
      isWanted = on
      return inTurn(async () => {
        if (on && !memory) {
          const opened = await openOrTurnOn(outside.folder)
          if (opened === 'held') {
            // Nothing new goes over what is there: it opens by itself once it is free.
            void start()
            return
          }
          memory = opened
          begin()
        }
        if (on && memory?.untold) {
          await wasTold({ ai: true })
        } else if (!on) {
          again.stop()
          memory = null
          read = null
          rebuilt = null
          forgetClick()
          switched = undefined
          picked = null
          trouble = null
          odd.forget()
          isReading = false
          tell()
          await turnOff(outside.folder)
          await session.erase()
        }
      })
    },
    setAi: (ai) => inTurn(() => wasTold({ ai })),
    aiMissed: missed.miss,
    useLog: (log) =>
      inTurn(async () => {
        if (!memory) {
          return
        }
        if (log && outside.mayRead(log)) {
          memory = { ...memory, log, place: log === memory.log ? memory.place : null }
          begin(true)
        } else {
          trouble = 'wrong-folder'
          tell()
        }
      }),
    answer: ({ question, option }) =>
      inTurn(async () => {
        const chosen = answerTo(rebuilt, question, option)
        if (!memory || !points || !chosen) {
          return
        }
        switched = undefined
        await goOnWith({ ...memory, said: undefined }, points, chosen)
        tell()
      }),
    ...marks,
    playing: (build, kept, by) =>
      inTurn(async () => {
        if (!memory || !points || !rebuilt) {
          return
        }
        switched = undefined
        const about = sayBuild(build, kept, optionsOf(rebuilt), rebuilt, by)
        picked = about.picked ?? picked
        const next = { ...memory, said: about.said }
        await keep(about.pick ? withAnswer(next, about.pick) : next, points)
        tell()
      }),
    forgetSession: () =>
      inTurn(async () => {
        forgetClick()
        memory = memory && (await forgetMarks(outside.folder, memory))
        rebuilt = read
        const isForgotten = memory === null || (await session.forget())
        tell()
        return isForgotten
      }),
    levelDone: (did) => changeLevels((kept, now) => levels.done(kept, now, did) ?? kept),
    own: () => ownOf(state(), points),
    pointsOf: (character) => points && toldPoints(rebuilt, points, character),
    vouchedAt: (character) => vouchedAt(rebuilt, character),
    who: () => whoPlays(state(), rebuilt?.doubt?.about === 'characters'),
    buildChanged: (next, played) => {
      build = next
      levels.buildChanged(played === undefined ? next : played?.build, played?.of)
      tell()
    }
  }
}
