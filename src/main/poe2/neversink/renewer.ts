import {
  NO_NEVER_SINK,
  SIMPLE_BASE,
  type FilterTrouble,
  type NeverSinkAsked,
  type NeverSinkPress,
  type NeverSinkState
} from '../../../shared/poe2/session-help'
import type { BaseList } from '../session-help/base-list'
import type { FilterFolder } from '../session-help/filter-folder'
import { digestOf } from '../to-game/game-file'
import { aboutNeverSink, type AboutNeverSink, type Now } from './about'
import { whatCarries, type Carrying, type NeverSinkWish, type Renewed } from './carrying'
import { nowOf } from './now-under'
import { withOwnBlocks } from './own-blocks'
import type { Switching, Under } from './shelf'
import { idOfLevel, isLevel, type NeverSinkSource } from './source'
import { isLater } from './versions'

/** What the person does with the versions of NeverSink's filter. Nothing changes without a press of
 *  theirs, or their own words to the AI. */
export function neverSinkRenewer(of: {
  readonly source: NeverSinkSource
  /** With the levels kept here among the bases. */
  readonly files: FilterFolder
  readonly bases: () => Promise<BaseList>
  readonly isOn: () => boolean
  readonly base: () => string
  /** Changes what is under the app's filter for good, with the step of every character. */
  readonly move: (from: string, to: string) => Promise<void>
  readonly write: () => Promise<FilterTrouble | null>
  readonly tellReload: () => Promise<void>
  /** One change of the filter at a time. */
  readonly inLine: <T>(work: () => Promise<T>) => Promise<T>
  readonly tell: () => void
}) {
  const { source, files, inLine, tell } = of
  let now: Now | null = null
  let isGetting = false
  let notGotten = false
  let asked: (NeverSinkAsked & { readonly id?: string }) | null = null

  /** Looks at what is under the app's filter now. */
  async function refresh(): Promise<void> {
    const base = of.base()
    const name =
      (await files.look())?.bases.find(({ id }) => id === base)?.name ?? (isLevel(base) ? base : '')
    const { version } = source.memory()
    const text = base === SIMPLE_BASE ? null : await files.read(base)
    if (now && now.under.base === base && now.text === text) {
      return
    }
    now = await nowOf({
      base,
      name,
      text,
      version: source.isHere() ? version : null,
      bases: of.bases
    })
  }

  function offer(): string | null {
    const { newest } = source.memory()
    const using = now?.under.version ?? null
    return of.isOn() && now && newest && (using === null || isLater(newest, using)) ? newest : null
  }

  async function get(version: string): Promise<boolean> {
    if (await source.has(version)) {
      return true
    }
    isGetting = true
    notGotten = false
    tell()
    const isHere = await source.get(version)
    isGetting = false
    notGotten = !isHere
    tell()
    return isHere
  }

  const isUnder = ({ base, version }: Under): boolean =>
    now?.under.base === base && now.under.version === version

  /** All of it or nothing: what does not work leaves what there was. `id`: the AI does it at once. */
  async function switchTo(next: Under, how: Switching): Promise<Renewed['is']> {
    await refresh()
    const was = now!.under
    const before = source.memory()
    const file = await files.readOurs()
    const { id = null, made = null, undoes } = how
    await source.remember({
      ...(next.version && isLevel(next.base) ? { version: next.version } : {}),
      before: how.isBack ? null : was,
      byAi: undoes
        ? { ...undoes, isUndone: true }
        : id === null
          ? null
          : { id, isUndone: false, was, now: next, made },
      told: before.newest
    })
    await of.move(was.base, next.base)
    let trouble = await of.write()
    const whole = how.isBack && trouble === 'base-gone' ? await source.readBefore() : null
    if (whole !== null && !['taken', 'no-folder'].includes(await files.write(whole))) {
      // What was under it is gone, but the app's file of then was kept whole.
      await of.tellReload()
      trouble = null
    }
    if (trouble) {
      // Only what this changed: the question of the day may have come meanwhile.
      const { version, before: way, byAi, told } = before
      await source.remember({ version, before: way, byAi, told })
      await of.move(next.base, was.base)
      return trouble
    }
    if (how.isBack) {
      await source.dropBefore()
    } else if (file !== null) {
      await source.keepBefore(file)
    }
    await source.tidy()
    await refresh()
    return 'done'
  }

  async function takeNewest(id: string | null = null): Promise<Renewed> {
    const version = offer()
    if (!version) {
      return { is: 'nothing' }
    }
    if (!(await get(version))) {
      return { is: 'not-gotten' }
    }
    return inLine(async () => {
      await refresh()
      const { place, under } = now!
      // Another press may have taken it while it came: taken again, the way back would be itself.
      if (!offer() || under.version === version) {
        return { is: 'nothing' }
      }
      return {
        is: await switchTo({ base: idOfLevel(place), version, label: '' }, { isBack: false, id }),
        what: { to: 'newest', version }
      } as Renewed
    })
  }

  const back = (id: string | null = null): Promise<Renewed> =>
    inLine(async () => {
      const { before } = source.memory()
      return {
        is: before && of.isOn() ? await switchTo(before, { isBack: true, id }) : 'nothing',
        what: before && { to: 'back', before: before.label || before.base }
      } as Renewed
    })

  const carrying = (from: string | null): Promise<Carrying | Renewed> =>
    whatCarries({ source, files, bases: of.bases, base: of.base, get }, from)

  async function carry(
    { id, name, version, place, own }: Carrying,
    byAi: string | null = null
  ): Promise<Renewed> {
    const newer = await source.text(version, place)
    if (newer === null) {
      return { is: 'not-gotten' }
    }
    return inLine(async () => {
      const text = withOwnBlocks(newer, own)
      const file = await files.writeNew(`${name} (NeverSink ${version})`, text)
      if (file === 'no-folder' || file === 'taken') {
        return { is: file }
      }
      const made = { file, digest: digestOf(text) }
      // The app's own goes on top of the new one only if it was on top of the old one.
      if (of.isOn() && of.base() === id) {
        const label = file.replace(/\.filter$/i, '')
        const is = await switchTo({ base: file, version, label }, { isBack: false, id: byAi, made })
        if (is !== 'done') {
          await files.removeNew(file, made.digest)
          return { is } as Renewed
        }
      } else if (byAi !== null) {
        await refresh()
        const { under } = now!
        await source.remember({
          byAi: { id: byAi, isUndone: false, was: under, now: under, made }
        })
      }
      return {
        is: 'done',
        what: { to: 'carry', version, from: name, blocks: own.sure.length },
        carried: { sure: own.sure.length, left: own.left },
        file
      }
    })
  }

  /** The Undo of what the AI did at once. False when it could not go back whole. */
  const undo = (id: string): Promise<boolean> =>
    inLine(async () => {
      await refresh()
      const { byAi } = source.memory()
      if (!of.isOn() || byAi?.id !== id || byAi.isUndone || !isUnder(byAi.now)) {
        return false
      }
      const { was, now: next, made } = byAi
      if (was.base === next.base && was.version === next.version) {
        const isGone = made !== null && (await files.removeNew(made.file, made.digest))
        await source.remember(isGone ? { byAi: { ...byAi, isUndone: true } } : {})
        return isGone
      }
      // With what it undid as the way back, when that was itself a way back.
      const isBack = source.memory().before !== null
      if ((await switchTo(was, { isBack, undoes: byAi })) !== 'done') {
        return false
      }
      // One the person changed, or that the game is on, is theirs by now.
      if (made) {
        await files.removeNew(made.file, made.digest)
      }
      return true
    })

  /** With an `id` it is done at once; without, the person is asked. */
  async function ask(wish: NeverSinkWish, id: string | null): Promise<Renewed> {
    if (!of.isOn()) {
      return { is: 'nothing' }
    }
    const wait = (what: NonNullable<typeof asked>): void => {
      asked = what
      tell()
    }
    if (wish.to === 'carry') {
      const what = await carrying(wish.from)
      if ('is' in what) {
        return what
      }
      if (id !== null) {
        asked = null
        return carry(what, id)
      }
      const { sure, left } = what.own
      wait({ to: 'carry', version: what.version, from: what.name, blocks: sure.length })
      return { is: 'waiting', carried: { sure: sure.length, left } }
    }
    await inLine(refresh)
    const version = offer()
    const { before } = source.memory()
    if (wish.to === 'newest' ? !version : !before) {
      return { is: 'nothing' }
    }
    if (id !== null) {
      asked = null
      return wish.to === 'newest' ? takeNewest(id) : back(id)
    }
    wait(
      wish.to === 'newest'
        ? { to: 'newest', version: version! }
        : { to: 'back', before: before!.label }
    )
    return { is: 'waiting' }
  }

  async function answer(what: NeverSinkAsked): Promise<Renewed> {
    if (what.to === 'carry') {
      const again = await carrying(what.from)
      return 'is' in again ? again : carry(again)
    }
    return what.to === 'newest' ? takeNewest() : back()
  }

  return {
    refresh,
    state(): NeverSinkState {
      const { told, before, byAi } = source.memory()
      const version = offer()
      if (!of.isOn() || !now) {
        return NO_NEVER_SINK
      }
      const { base } = now.under
      return {
        using: now.under.version,
        offer: version,
        isNews: version !== null && told !== version && (now.isTheirs || base === SIMPLE_BASE),
        isGetting,
        notGotten,
        before: before && (before.label || before.base),
        hasOwnBlocks: now.hasOwnBlocks,
        asked,
        byAi:
          byAi && (byAi.isUndone || isUnder(byAi.now))
            ? { id: byAi.id, isUndone: byAi.isUndone }
            : null
      }
    },
    async press(what: NeverSinkPress): Promise<void> {
      if (typeof what === 'object') {
        if (!(await undo(what.undo))) {
          throw new Error('the change of the AI did not go back')
        }
        return
      }
      const waiting = asked
      asked = null
      if (what === 'later') {
        asked = waiting
        await source.remember({ told: source.memory().newest })
        return
      }
      const done = what === 'use' ? await takeNewest() : what === 'back' ? await back() : null
      const answered = what === 'yes' && waiting ? await answer(waiting) : null
      const { is } = done ?? answered ?? { is: 'done' as const }
      // What the filter itself has to tell, it tells: see `trouble`.
      notGotten = ['not-gotten', 'base-gone', 'no-such-filter'].includes(is)
    },
    ask,
    askIfDue: async (): Promise<void> => {
      if (of.isOn()) {
        await source.askIfDue()
      }
    },
    /** For the AI: how it is, and what went up or down. */
    async about(): Promise<AboutNeverSink> {
      await inLine(refresh)
      return aboutNeverSink({ source, files, bases: of.bases, get, now: now!, offer: offer() })
    }
  }
}
export type NeverSinkRenewer = ReturnType<typeof neverSinkRenewer>
