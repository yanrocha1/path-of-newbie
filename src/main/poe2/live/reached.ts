import { CAMPAIGN } from '../../../shared/poe2/leveling/campaign-table'
import type { LevelingActId } from '../../../shared/poe2/leveling/leveling-types'
import { areaOf, type AreaLine } from './area-lines'
import type { AtlasLine } from './atlas-lines'
import type { CampaignSign } from './campaign-signs'

/** How far a character got, by the areas and the rewards the game wrote down. */
export type Reached = {
  readonly act: LevelingActId | null
  /** The highest level of an area of theirs that is no town. */
  readonly area: number | null
  /** Of the last area since the game was opened. */
  readonly actNow: LevelingActId | null
  /** By the game's own ids. */
  readonly rewards: readonly string[]
  /** What says which points and trials are theirs, in order. */
  readonly signs: readonly CampaignSign[]
}

type RewardLine = { readonly reward: string; readonly taken: boolean }
export type Aside = AreaLine | RewardLine | AtlasLine | CampaignSign

const NOWHERE: Reached = { act: null, area: null, actNow: null, rewards: [], signs: [] }
/** Nobody is in an area this far above them: it is of another character. */
const TOO_FAR = 12

/** Whether one of this level may be in the endgame, and so in the Atlas. */
export const mayHaveAtlas = (level: number | null): boolean =>
  level === null || level + TOO_FAR >= (CAMPAIGN.acts.at(-1)?.from ?? 0)

/** The act of the place a line is of; null when it says none. */
const actIn = (line: AreaLine | CampaignSign): AreaLine | null =>
  'act' in line ? line : line.area ? areaOf(line.area, 0, line.at) : null

/** The lines that say nothing of whose they are wait here until one that does comes. */
export class ReachedBook {
  private waiting: Aside[] = []
  private readonly of = new Map<string, Reached>()
  /** The lines that took somebody further: the rest need not be kept. */
  readonly useful = new Set<AreaLine>()
  /** Who took each point of the Atlas, or gave it back. */
  readonly atlas = new Map<AtlasLine, string>()
  /** Given to whoever was played, and nothing of theirs came since: the menu of the game changes the
   *  character without a word. */
  private unsure: { readonly who: string; readonly sign: CampaignSign }[] = []
  /** Places somebody went to, and nobody can say who. */
  readonly lost = new Set<string>()

  add(line: Aside): void {
    this.waiting.push(line)
  }

  /** They are of this one, but for those far above their level: the game does not write that another
   *  one is played now, and they wait for who can be there. */
  give(who: string, level: number | null): void {
    const far = new Set<Aside>()
    let isAway = false
    for (const line of this.waiting) {
      if ('kind' in line) {
        if (!mayHaveAtlas(level)) {
          far.add(line)
        }
        continue
      }
      if ('reward' in line) {
        continue
      }
      const place = actIn(line)
      if (place) {
        const from = CAMPAIGN.acts[place.act - 1]?.from ?? 0
        const own = 'is' in line ? from : (place.level ?? from)
        isAway = level !== null && own > level + TOO_FAR
      }
      // What came in a place that says nothing is of whoever was in the one before.
      if (isAway) {
        far.add(line)
      }
    }
    const theirs = this.waiting.filter((line) => !far.has(line))
    let now = this.of.get(who) ?? NOWHERE
    for (const line of theirs) {
      if ('kind' in line) {
        this.atlas.set(line, who)
      } else if ('reward' in line) {
        const others = now.rewards.filter((one) => one !== line.reward)
        now = { ...now, rewards: line.taken ? [...others, line.reward] : others }
      } else if ('is' in line) {
        now = { ...now, signs: [...now.signs, line] }
        this.unsure.push({ who, sign: line })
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
    if (theirs.some((line) => !('kind' in line))) {
      this.of.set(who, now)
    }
    this.waiting = this.waiting.filter((line) => far.has(line))
  }

  /** The game told of this one: what another was given since is of nobody. */
  told(who: string): void {
    for (const { who: other, sign } of this.unsure) {
      const now = this.of.get(other)
      if (other !== who && now) {
        this.of.set(other, { ...now, signs: now.signs.filter((one) => one !== sign) })
        this.lose(sign)
      }
    }
    this.unsure = []
  }

  /** What is of the account only counts for who is there at that moment. */
  passed(): void {
    this.waiting = this.waiting.filter(
      (line) => !('is' in line) || line.is === 'place' || line.is === 'points'
    )
  }

  private lose(line: Aside): void {
    if ('is' in line && line.is === 'place' && line.area) {
      this.lost.add(line.area)
    }
  }

  /** The only one of all who can have an Atlas. */
  giveAtlas(who: string): void {
    this.waiting = this.waiting.filter((line) => !('kind' in line && this.atlas.set(line, who)))
  }

  /** The game was opened again: nobody is anywhere yet, and nobody will say whose those were. */
  opened(): void {
    this.waiting.forEach((line) => this.lose(line))
    this.waiting = []
    for (const [who, one] of this.of) {
      this.of.set(who, { ...one, actNow: null })
    }
  }

  forget(who: string): void {
    this.of.delete(who)
    this.atlas.forEach((one, line) => one === who && this.atlas.delete(line))
  }

  all(): ReadonlyMap<string, Reached> {
    return this.of
  }
}
