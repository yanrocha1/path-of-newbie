import type { LiveState } from '../../../shared/poe2/live'
import { LastMaps } from './last-maps'
import type { LiveMemory } from './live-memory'
import { isoOf } from './log-events'
import type { LogWatch } from './log-watch'
import type { readNewEvents } from './new-events'
import { OwnDeath } from './own-death'
import { PlayClock } from './play-clock'
import type { Rebuilt } from './rebuilt'

type Read = NonNullable<Awaited<ReturnType<typeof readNewEvents>>>

/** What the person's own window hears of how they play now: that the character died, for how long they
 *  play, and the last maps. Only the maps go to the AI too, and nothing here may stop the following of the game. */
export class PlaySession {
  private readonly death = new OwnDeath()
  private readonly clock: PlayClock
  private readonly maps: LastMaps
  private launched: string | null = null

  constructor(folder: string) {
    this.clock = new PlayClock(folder)
    this.maps = new LastMaps(folder)
  }

  hear(read: Read, rebuilt: Rebuilt | null): void {
    this.clock.hear(read.heard)
    this.maps.hear(read.notes, read.deaths)
    this.launched = read.notes.findLast(({ is }) => is === 'launched')?.at ?? this.launched
    if (rebuilt) {
      this.death.hear(read.deaths, rebuilt)
    }
  }

  launchedAt(): number | null {
    return Date.parse(isoOf(this.launched ?? '') ?? '') || null
  }

  async look(watch: LogWatch, memory: LiveMemory | null, rebuilt: Rebuilt | null): Promise<void> {
    if (memory) {
      await this.clock.look(await watch.playing(memory.log), rebuilt)
      await this.maps.look(rebuilt)
    }
  }

  part(rebuilt: Rebuilt | null): Pick<LiveState, 'death' | 'playTime' | 'maps'> {
    return { ...this.death.part(rebuilt), ...this.clock.part(rebuilt), ...this.maps.part(rebuilt) }
  }

  /** The person had it erased, and goes on being followed from now. */
  async forget(): Promise<boolean> {
    this.death.forget()
    const done = await Promise.all([this.clock.forget(), this.maps.forget()])
    return done.every(Boolean)
  }

  /** Not followed any more. */
  async erase(): Promise<void> {
    this.death.forget()
    await this.clock.erase()
    await this.maps.erase()
  }
}
