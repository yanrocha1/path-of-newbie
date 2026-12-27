import { CAMPAIGN } from '../../../shared/poe2/leveling/campaign-table'
import type { LevelingActId } from '../../../shared/poe2/leveling/leveling-types'
import type { AreaLine } from './area-lines'

/** How far a character got, by the areas and the rewards the game wrote down. */
export type Reached = {
  readonly act: LevelingActId | null
  /** The highest level of an area of theirs that is no town. */
  readonly area: number | null
  /** Of the last area since the game was opened. */
  readonly actNow: LevelingActId | null
  /** By the game's own ids. */
  readonly rewards: readonly string[]
}

type RewardLine = { readonly reward: string; readonly taken: boolean }
export type Aside = AreaLine | RewardLine

const NOWHERE: Reached = { act: null, area: null, actNow: null, rewards: [] }
/** Nobody is in an area this far above them: it is of another character. */
const TOO_FAR = 12

/** The lines that say nothing of whose they are wait here until one that does comes. */
export class ReachedBook {
  private waiting: Aside[] = []
  private readonly of = new Map<string, Reached>()
  /** The lines that took somebody further: the rest need not be kept. */
  readonly useful = new Set<AreaLine>()

  add(line: Aside): void {
    this.waiting.push(line)
  }

  /** They are of this one, but for those far above their level: the game does not write that another
   *  one is played now, and they wait for who can be there. */
  give(who: string, level: number | null): void {
    const isFar = (line: Aside): boolean =>
      'act' in line &&
      level !== null &&
      (line.level ?? CAMPAIGN.acts[line.act - 1]?.from ?? 0) > level + TOO_FAR
    const theirs = this.waiting.filter((line) => !isFar(line))
    let now = this.of.get(who) ?? NOWHERE
    for (const line of theirs) {
      if ('reward' in line) {
        const others = now.rewards.filter((one) => one !== line.reward)
        now = { ...now, rewards: line.taken ? [...others, line.reward] : others }
      } else {
        const isFurther = line.act > (now.act ?? 0) || (line.level ?? 0) > (now.area ?? 0)
        if (isFurther) {
          this.useful.add(line)
        }
        now = {
          ...now,
          act: (now.act ?? 0) > line.act ? now.act : line.act,
          area: line.level === null ? now.area : Math.max(now.area ?? 0, line.level),
          actNow: line.act
        }
      }
    }
    if (theirs.length > 0) {
      this.of.set(who, now)
    }
    this.waiting = this.waiting.filter(isFar)
  }

  /** The game was opened again: nobody is anywhere yet, and nobody will say whose those were. */
  opened(): void {
    this.waiting = []
    for (const [who, one] of this.of) {
      this.of.set(who, { ...one, actNow: null })
    }
  }

  forget(who: string): void {
    this.of.delete(who)
  }

  all(): ReadonlyMap<string, Reached> {
    return this.of
  }
}
