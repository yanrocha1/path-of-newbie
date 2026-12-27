import { lstat, realpath } from 'node:fs/promises'
import path from 'node:path'
import type { FollowTrouble } from '../../../shared/poe2/followed-build'
import { isOnThisPc, readBuildFile } from './pob-file'

/** Changes whenever the file is saved, by whatever way: a program can give a file back the time it
 *  had, but not the time Windows itself notes of the last change. */
async function stampOf(place: string): Promise<string | Exclude<FollowTrouble, 'damaged'>> {
  if (!isOnThisPc(place)) {
    return 'unreadable'
  }
  try {
    const { mtimeNs, ctimeNs, size, ino } = await lstat(place, { bigint: true })
    return `${mtimeNs}/${ctimeNs}/${size}/${ino}`
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException
    return code === 'ENOENT' || code === 'ENOTDIR' ? 'gone' : 'unreadable'
  }
}

export const isStamp = (seen: string): boolean => seen.includes('/')

/** Gives up on a disk that does not answer, as OneDrive without a network. */
export class PatientReader {
  /** Still waiting for the disk after we gave up: asking again would only wait behind it. */
  private readonly stuck = new Set<string>()

  constructor(private readonly patience: { readonly look: number; readonly read: number }) {}

  stamp(place: string): ReturnType<typeof stampOf> {
    return this.ask(`look ${place}`, this.patience.look, () => stampOf(place)).catch(
      () => 'unreadable' as const
    )
  }

  async read(place: string): Promise<string> {
    return (await this.ask(`read ${place}`, this.patience.read, () => readBuildFile(place))).text
  }

  /** Whether a link, or another PC, is on the way to it. */
  async isElsewhere(place: string): Promise<boolean> {
    if (!isOnThisPc(place)) {
      return true
    }
    // A disk that does not answer says nothing of links, and each reading asks again.
    const real = await this.ask(`real ${place}`, this.patience.look, () =>
      realpath(place).catch(() => null)
    ).catch(() => place)
    return real?.toLowerCase() !== path.normalize(place).toLowerCase()
  }

  private async ask<T>(what: string, patience: number, work: () => Promise<T>): Promise<T> {
    if (this.stuck.has(what)) {
      throw new Error('the disk has not answered the last time yet')
    }
    const working = work()
    let timer: ReturnType<typeof setTimeout> | undefined
    const tooLong = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const done = (): void => void this.stuck.delete(what)
        this.stuck.add(what)
        void working.then(done, done)
        reject(new Error('the disk took too long to answer'))
      }, patience)
    })
    try {
      return await Promise.race([working, tooLong])
    } finally {
      clearTimeout(timer)
    }
  }
}
