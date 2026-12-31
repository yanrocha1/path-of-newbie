import { mayHaveAtlas } from '../../../shared/poe2/live/endgame-level'
import type { AtlasLine } from './atlas-lines'
import {
  doubtChange,
  latestOf,
  ownerOf,
  type Known,
  type LevelLine,
  type PointLine,
  type Thread
} from './character-thread'
import { enteredAt, type LevelAt } from './entered-at'
import type { PassivePoints } from './passive-points'
import { pointsFell } from './points-fell'
import { ReachedBook } from './reached'
import { GainsBook } from './set-gains'
import type { LiveAnswers, LiveDoubt, Rebuilt, RebuiltCharacter } from './rebuilt'
import {
  characterDoubt,
  characterOf,
  isFollowed,
  likelyOwner,
  onlyOne,
  ownerDoubt,
  peopleOf,
  pickAfter
} from './told-characters'

/** What is known so far of the characters, and what is told of them. How each line changes it is in
 *  `rebuild-characters`. */
export class RebuildState {
  protected readonly threads = new Map<string, Thread>()
  protected readonly people = new Map<string, Known>()
  /** Every level each of them reached. */
  protected readonly levels = new Map<string, LevelAt[]>()
  /** Names that began again: their first lines still have to be known, or the old one would return. */
  protected readonly begunAgain = new Set<string>()
  /** Lines that belong together: every character they could be of, each as it would be. */
  protected viable: Thread[] = []
  protected stretch: string | null = null
  /** Since the game was last opened. */
  protected opened: string | null = null
  /** Who reached a level since the last point: in a group, it may be of any of them. */
  protected reached: LevelLine[] = []
  protected current: string | null = null
  protected isDoubtful = false
  /** The game was opened and nothing told yet who came in. */
  protected isJustOpened = false
  /** Since then the game told of another than the one the person said they came in with. */
  protected isSaidOver = false
  /** Who was there when, right after that, a point of somebody else came. They stay, without that
   *  point, until the person says whether they changed or a level tells it. */
  protected before: Thread | null = null
  /** The points since the last level the person reached or the last opening. */
  protected loose: PointLine[] = []
  /** Since it was opened, the game or the person told who is played. */
  protected isVouched = true
  /** The person chose who is played, and the game told of nobody since. */
  protected isPicked = false
  /** Names the person was asked about, and those they said are not theirs. */
  protected readonly asked = new Set<string>()
  protected readonly friends = new Set<string>()
  protected lastAt = ''
  /** What the areas and the rewards tell, which changes nothing of whose the points are. */
  protected readonly book = new ReachedBook()
  protected readonly gains = new GainsBook()

  constructor(
    protected readonly points: PassivePoints,
    protected readonly answers: LiveAnswers
  ) {}

  protected ownerOf(thread: Thread): string | null {
    return this.answers.owners[thread.key] ?? ownerOf(thread)
  }

  protected all(): Thread[] {
    const now = new Map(this.threads)
    for (const thread of this.viable) {
      now.set(thread.key, thread)
    }
    return [...now.values()]
  }

  protected keys(): string[] {
    return this.all().map(({ key }) => key)
  }

  /** The one the person said they opened the game with, while nothing speaks against it. */
  protected saidAtOpening(): string | undefined {
    return this.isSaidOver ? undefined : this.answers.characters[this.opened ?? '']
  }

  protected said(): string | undefined {
    return this.answers.characters[this.stretch ?? ''] ?? this.saidAtOpening()
  }

  /** The likeliest of those the lines may be of. Which it is stays a doubt when nothing decides. */
  protected choose(): Thread | null {
    this.isDoubtful = this.before !== null
    if (this.before) {
      return this.before
    }
    const said = this.said()
    const chosen = this.viable.find(({ key }) => key === said)
    if (chosen || this.viable.length < 2) {
      return chosen ?? this.viable[0] ?? null
    }
    this.isDoubtful = true
    return this.viable.find(({ key }) => key === this.current) ?? latestOf(this.viable)
  }

  protected close(): void {
    const chosen = this.choose()
    if (this.before) {
      // Nobody said. The points go to the only one they fit, if that one is known.
      const others = this.viable.slice(1)
      const kept = others.map(({ key }) => this.threads.get(key))
      ;[this.before, ...others, ...kept].forEach((thread) => thread && (thread.isUnsure = true))
      const [other] = others
      if (others.length === 1 && (this.threads.has(other!.key) || this.ownerOf(other!) !== null)) {
        this.threads.set(other!.key, other!)
      }
    } else if (chosen) {
      if (this.isDoubtful) {
        chosen.isUnsure = true
        const kept = this.viable.map(({ key }) => this.threads.get(key))
        kept.forEach((thread) => thread && (thread.isUnsure = true))
      }
      this.threads.set(chosen.key, chosen)
      this.current = chosen.key
    }
    this.viable = []
    this.stretch = null
    this.isDoubtful = false
    this.before = null
    this.isPicked = false
  }

  protected changedTo(next: readonly Thread[]): void {
    const before = this.threads.get(this.current ?? '')
    if (before) {
      doubtChange(before, next, this.loose, this.points)
    }
    this.loose = []
  }

  private whoOf(thread: Thread): string | null {
    return this.ownerOf(thread) ?? onlyOne(thread, this.people)
  }

  private characterOf(thread: Thread): RebuiltCharacter {
    const who = this.whoOf(thread)
    return characterOf(thread, who === null ? undefined : this.people.get(who), this.points)
  }

  private doubt(): LiveDoubt | null {
    if (this.isDoubtful && this.stretch !== null) {
      const those = this.before ? [this.before, ...this.viable.slice(1)] : this.viable
      return characterDoubt(
        this.stretch,
        this.before !== null,
        those.map((thread) => {
          const isNew = !this.threads.has(thread.key) && this.ownerOf(thread) === null
          const likely = isNew ? likelyOwner(thread, this.people) : undefined
          return likely ? characterOf(thread, likely, this.points) : this.characterOf(thread)
        })
      )
    }
    const current = this.threads.get(this.current ?? '')
    return current && this.ownerOf(current) === null ? ownerDoubt(current, this.people) : null
  }

  private ownerNow(key: string | null): Rebuilt['owner'] {
    const thread = this.threads.get(key ?? '')
    const sure = thread ? this.ownerOf(thread) : null
    const who = sure ?? (thread ? onlyOne(thread, this.people) : null)
    const known = who === null ? undefined : this.people.get(who)
    return known && !this.isDoubtful
      ? { who: known.who, levelAt: known.at, isSure: sure !== null }
      : null
  }

  /** Gives the areas and rewards that wait to the one played, once the game or the person told who. */
  protected giveAsides(isLast = false): void {
    if (this.before === null && this.stretch !== null && this.viable.length === 1) {
      this.giveTo(this.viable[0]!)
      return
    }
    const said = this.stretch === null ? this.saidAtOpening() : undefined
    const told = this.threads.get(said ?? '')
    if (told) {
      this.giveTo(told)
      return
    }
    if (isLast && this.viable.length === 0) {
      const able = [...this.threads.values()].filter((one) =>
        mayHaveAtlas(this.characterOf(one).level)
      )
      if (able.length === 1) {
        this.book.giveAtlas(able[0]!.key)
      }
    }
    // Nobody told, and there is only one it can be.
    const [only, ...others] = this.threads.values()
    if (isLast && only && others.length === 0 && this.viable.length === 0) {
      this.giveTo(only)
    }
  }

  /** `who`: of a level, which may be of a friend; without it, a point, which never is. */
  told(who?: string): void {
    const [only] = this.viable
    const isOwn = who === undefined || (only !== undefined && this.ownerOf(only) === who)
    if (only && isOwn && this.viable.length === 1 && this.before === null) {
      this.book.told(only.key)
    }
    this.giveAsides()
  }

  private giveTo(thread: Thread): void {
    this.book.give(thread.key, this.characterOf(thread).level)
    this.gains.give(thread.key)
  }

  result(atlas: readonly AtlasLine[] = []): Rebuilt {
    this.giveAsides(true)
    const chosen = this.choose()
    if (chosen) {
      this.threads.set(chosen.key, chosen)
      this.current = chosen.key
    }
    const said = this.stretch === null ? this.saidAtOpening() : undefined
    const current = said !== undefined && this.threads.has(said) ? said : this.current
    return {
      characters: [...this.threads.values()].map((thread) => {
        const levels = this.levels.get(this.whoOf(thread) ?? '') ?? []
        return {
          ...this.characterOf(thread),
          enteredAt: enteredAt(thread.moves, levels, this.points),
          fell: pointsFell(thread.moves, levels),
          isFollowed: isFollowed(levels)
        }
      }),
      current,
      owner: this.ownerNow(current),
      owners: new Map(
        [...this.threads.values()].flatMap((thread) => {
          const who = this.ownerOf(thread)
          return who === null ? [] : [[thread.key, who] as const]
        })
      ),
      now: this.stretch === null ? this.opened : pickAfter(this.lastAt),
      isToldNow: this.stretch !== null || said !== undefined || this.opened === null,
      opened: this.opened,
      doubt: this.doubt(),
      reached: this.book.all(),
      setsGiven: this.gains.all(),
      usefulAreas: this.book.useful,
      atlas: atlas.map((line) => ({ line, who: this.book.atlas.get(line) ?? null })),
      lostPlaces: this.book.lost,
      people: peopleOf(this.threads.values(), this.answers.owners, [
        ...this.begunAgain,
        ...this.asked
      ])
    }
  }
}
