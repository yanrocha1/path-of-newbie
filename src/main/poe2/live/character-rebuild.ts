import {
  beginningWith,
  copyOf,
  fitOf,
  follow,
  isBegunAgain,
  mayStillBe,
  unknownFrom,
  vote,
  type Beginning,
  type LevelLine,
  type PointLine,
  type Thread
} from './character-thread'
import { RebuildState } from './rebuild-state'
import type { Aside } from './reached'
import type { GainLine } from './set-gains'
import { strangersBeside } from './stranger-beside'
import { caughtUp, onlyOne, pickAfter } from './told-characters'

export class Rebuild extends RebuildState {
  /** The person said who is played: from here on it is so, until the game tells of another. */
  pick(key: string): void {
    this.close()
    const picked = this.threads.get(key)
    if (!picked) {
      return
    }
    this.current = key
    this.viable = [copyOf(picked)]
    this.stretch = `${pickAfter(this.lastAt)}/${key}`
    this.loose = []
    this.reached = []
    this.isJustOpened = false
    this.isVouched = true
    this.isPicked = true
  }

  entered(at: string): void {
    this.giveAsides(true)
    this.book.opened()
    this.gains.opened(this.keys())
    this.lastAt = at
    const said = this.stretch === null ? this.saidAtOpening() : undefined
    this.close()
    // Played last by the word of the person, though the game told nothing of them.
    this.current = said !== undefined && this.threads.has(said) ? said : this.current
    this.isVouched = false
    this.loose = []
    this.opened = at
    this.isJustOpened = true
    this.isSaidOver = false
    this.reached = []
  }

  /** An area made, or a bonus of the campaign, of whoever is played. */
  aside(line: Aside): void {
    this.book.add(line)
    this.giveAsides()
  }

  /** Points the campaign gave them for the sets of weapons. */
  gain(line: GainLine): void {
    this.gains.add(line, this.keys())
    this.giveAsides()
  }

  told(): void {
    this.giveAsides()
  }

  private forget(who: string): void {
    this.begunAgain.add(who)
    this.people.delete(who)
    this.levels.delete(who)
    this.viable = this.viable.filter((thread) => this.ownerOf(thread) !== who)
    for (const [key, thread] of this.threads) {
      if (this.ownerOf(thread) === who) {
        this.threads.delete(key)
        this.book.forget(key)
        this.gains.forget(key)
        this.current = this.current === key ? null : this.current
      } else {
        thread.votes.delete(who)
      }
    }
  }

  level(line: LevelLine, at: string): void {
    this.lastAt = at
    if (this.friends.has(line.who)) {
      return
    }
    if (isBegunAgain(line, this.people.get(line.who), this.opened)) {
      this.forget(line.who)
    }
    const before = this.people.get(line.who)
    this.people.set(line.who, { ...line, at, first: before?.first ?? line.level })
    this.levels.set(line.who, [...(this.levels.get(line.who) ?? []), { at, level: line.level }])
    this.reached.push(line)
    const own = this.all().find((thread) => this.ownerOf(thread) === line.who)
    if (!own) {
      return
    }
    if (before && line.level > before.level + 1) {
      own.leap ??= { level: before.level, size: own.taken.size }
    }
    const among = this.viable.find(({ key }) => key === own.key)
    const isAsked = this.before !== null && own.key !== this.before.key
    if ((!among && this.isPicked) || (isAsked && !this.threads.has(own.key))) {
      // It may be a friend's: the next point tells, or the person.
      return
    }
    if (!among) {
      this.close()
      this.stretch = `${at}/${own.key}`
      this.isSaidOver ||= own.key !== this.saidAtOpening()
    }
    const shown = among ?? copyOf(own)
    this.viable = [shown]
    this.before = null
    this.isPicked = false
    this.isVouched = true
    this.isJustOpened = false
    if (!among) {
      this.changedTo(this.viable)
    }
    this.loose = []
  }

  private beginning(line: PointLine): Beginning | null {
    const known = new Set(this.all().map((thread) => this.ownerOf(thread)))
    const nobodyYet = [...this.people.values()].filter(({ who }) => !known.has(who))
    return beginningWith(line, nobodyYet, this.reached.at(-1) ?? null, this.points)
  }

  /** Nothing changes on its own: the person is asked, once for each time the game was opened. */
  private maybeChanged(was: Thread, others: readonly Thread[], isPartial = true): void {
    const same = { ...copyOf(was), isPartial }
    this.viable = [same, ...others]
    const said = this.said()
    const picked = this.threads.get(said ?? '')
    const chosen =
      this.viable.find(({ key }) => key === said) ??
      (picked && { ...copyOf(picked), isPartial: true })
    if (chosen) {
      this.viable = [chosen]
    } else {
      this.before = was
    }
  }

  /** Whether the point has to be asked about, because somebody never seen may have taken it. */
  private isOfStranger(line: PointLine, begun: Beginning | null): boolean {
    const was =
      this.viable.length > 0
        ? this.choose()
        : (this.threads.get(this.saidAtOpening() ?? '') ?? this.threads.get(this.current ?? ''))
    const isDoubtful = this.viable.length > 0 && this.isDoubtful
    if (!was || isDoubtful || begun?.isTold || (begun?.isLikely && !was.isPartial)) {
      return false
    }
    const known = new Set(this.all().map((thread) => this.ownerOf(thread)))
    const owner = this.ownerOf(was) ?? onlyOne(was, this.people)
    const { reached, isVouched } = this
    const beside = { owner, reached, known, isVouched }
    const strangers = strangersBeside(was, line, beside, this.points).map(({ who }) => who)
    if (strangers.length === 0) {
      return false
    }
    const isPartial = was.isPartial || fitOf(was, line, this.points) !== 'yes'
    this.close()
    this.stretch = `${line.at}/${line.point.id}`
    this.isSaidOver = true
    strangers.forEach((who) => this.asked.add(who))
    const others = [...this.threads.values()].filter(
      (thread) =>
        thread.key !== was.key &&
        fitOf(thread, line, this.points) === 'yes' &&
        (!thread.isPartial || strangers.some((who) => thread.votes.has(who)))
    )
    // Seen once already, with nobody else: asked about as that one, and not as one more.
    const isSeen = others.some(({ votes }) => votes.size === 1 && votes.has(strangers[0]!))
    const unknown = isSeen && strangers.length === 1 ? [] : [unknownFrom(line)]
    this.maybeChanged(was, [...others.map(copyOf), ...unknown], isPartial)
    if (!this.before && this.viable[0]!.key === was.key) {
      for (const who of strangers) {
        this.friends.add(who)
        this.people.delete(who)
      }
      this.reached = this.reached.filter(({ who }) => !this.friends.has(who))
    }
    this.isVouched = this.before === null
    return true
  }

  /** After the person chose by themselves, a point of another counts more than what they chose. */
  private isOverPick(line: PointLine): boolean {
    const [picked] = this.viable
    if (!this.isPicked || !picked) {
      return false
    }
    const fitting = [...this.threads.values()].filter(
      (thread) => thread.key !== picked.key && fitOf(thread, line, this.points) === 'yes'
    )
    const has = (who: string | null): boolean => this.reached.some((one) => one.who === who)
    const told = fitting.find((thread) => has(this.ownerOf(thread)))
    const fits = fitOf(picked, line, this.points) === 'yes'
    if (!told && fits && !(picked.isPartial && fitting.some(({ isPartial }) => !isPartial))) {
      this.isPicked = picked.isPartial
      return false
    }
    if (fitting.length === 0) {
      return false
    }
    this.close()
    if (told) {
      this.stretch = `${line.at}/${line.point.id}`
      this.viable = [copyOf(told)]
    } else {
      this.open(line)
    }
    this.changedTo(this.viable)
    return true
  }

  private open(line: PointLine): void {
    this.stretch = `${line.at}/${line.point.id}`
    const fit = [...this.threads.values()].map((thread) => ({
      thread,
      fit: fitOf(thread, line, this.points)
    }))
    const those = (wanted: 'yes' | 'odd'): Thread[] =>
      fit.filter((one) => one.fit === wanted).map(({ thread }) => copyOf(thread))
    const good = those('yes')
    // Anything goes with those told in part, so it may be of somebody never seen as well.
    const orUnknown = good.every(({ isPartial }) => isPartial) ? [...good, unknownFrom(line)] : good
    const begun = this.beginning(line)
    const came = this.threads.get(this.saidAtOpening() ?? '')
    const was = this.isJustOpened ? (came ?? this.threads.get(this.current ?? '')) : undefined
    // A point that does not go with the one they said is a doubt again, never put on that one.
    this.isSaidOver ||= !good.some(({ key }) => key === came?.key)
    if (was && !begun?.isTold && !good.some(({ key }) => key === was.key)) {
      this.maybeChanged(was, good.length > 0 ? orUnknown : [begun?.thread ?? unknownFrom(line)])
      return
    }
    if (begun && (good.length === 0 || begun.isTold)) {
      const others = good.filter((thread) => !thread.isPartial && this.ownerOf(thread) === null)
      this.viable = [begun.thread, ...others]
    } else if (good.length > 0) {
      this.viable = good.length > 1 ? orUnknown : good
    } else {
      const odd = those('odd')
      this.viable = odd.length > 0 ? odd : [unknownFrom(line)]
      // Lines are missing in between.
      for (const thread of odd) {
        thread.isPartial = true
      }
    }
  }

  point(line: PointLine): void {
    this.lastAt = line.at
    const fits = this.viable.map((thread) => ({ thread, fit: fitOf(thread, line, this.points) }))
    const good = fits.filter(({ fit }) => fit === 'yes')
    const odd = fits.filter(({ fit }) => fit === 'odd')
    const begun = this.beginning(line)
    const isAnother =
      begun?.isTold === true &&
      good.every(({ thread }) => thread.isPartial) &&
      !this.viable.some(({ key }) => key === begun.thread.key)
    if (this.before || this.isOverPick(line) || this.isOfStranger(line, begun)) {
      // Whose they are is being asked, or was just told.
    } else if (good.length > 0 && !isAnother) {
      this.viable = good.map(({ thread }) => thread)
    } else {
      const fitsAnother = [...this.threads.values()].some(
        (thread) =>
          !this.viable.some(({ key }) => key === thread.key) &&
          !thread.isPartial &&
          fitOf(thread, line, this.points) === 'yes'
      )
      const isOfAnother = begun?.isLikely === true || fitsAnother
      const still = this.viable.filter((thread) => mayStillBe(thread, line, this.points))
      if (odd.length > 0 && !begun && !fitsAnother) {
        this.viable = odd.map(({ thread }) => thread)
      } else if (still.length > 0 && !isOfAnother) {
        this.viable = still
      } else {
        this.close()
        this.open(line)
        this.changedTo(this.viable)
      }
    }
    this.loose.push(line)
    const isOpen = this.before !== null || this.viable.length > 1
    for (const thread of this.viable) {
      // While it is not known whose they are, nobody new becomes the owner of one there was.
      const isKept = isOpen && this.threads.has(thread.key)
      const reached = this.reached.filter(({ who }) => !isKept || thread.votes.has(who))
      vote(thread, this.ownerOf(thread), line.taken ? reached : [], this.points)
      follow(thread, line, this.points)
      caughtUp(thread, this.people.get(this.ownerOf(thread) ?? ''))
    }
    // Heard of only now, or a point that goes with nobody else's.
    this.isVouched ||=
      !this.before && this.viable.every((one) => !one.isPartial || !this.threads.has(one.key))
    this.isJustOpened = false
    this.reached = line.taken ? [] : this.reached
  }
}
