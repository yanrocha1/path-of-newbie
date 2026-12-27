import { lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { lstat, mkdir, readdir, rename, rm, statfs, unlink } from 'node:fs/promises'
import path from 'node:path'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import type { ReleaseToGet, UpdateProblem } from '../../../shared/poe2/app-version'
import { UpdateStopped } from './installer-fetch'

const FOLDER = 'poe2-update'
/** Why the installer did not open, said by the app that closed to the one that opens next. */
const LEFT_NOTE = 'not-opened.txt'
/** What stays free on the disk: Windows and the installer need room too. */
const ROOM_LEFT = 1024 ** 3

/** The one folder of downloaded installers. It holds at most the one of the version told. */
export function createInstallerShelf(dataFolder: () => string) {
  const folder = (): string => path.join(dataFolder(), FOLDER)
  /** Another file published as the same version is another file here. */
  const pathOf = ({ version, file }: ReleaseToGet): string =>
    path.join(
      folder(),
      `${POE2_APP_IDENTITY.executableName}-${version}-${file.sha256.slice(0, 12)}.exe`
    )
  const partOf = (release: ReleaseToGet): string => `${pathOf(release)}.part`
  /** A link (on Windows a junction too) leads to a folder of the person's: nothing there is ours to read,
   *  write nor delete. */
  const isOurs = (): boolean =>
    lstatSync(folder(), { throwIfNoEntry: false })?.isDirectory() === true
  const drop = async (file: string): Promise<void> => {
    if (isOurs()) {
      await rm(file, { recursive: true, force: true })
    }
  }
  /** Takes away only the link, never what it leads to. */
  async function dropLink(): Promise<void> {
    if ((await lstat(folder()).catch(() => null))?.isSymbolicLink()) {
      await unlink(folder())
    }
  }

  return {
    pathOf,
    partOf,
    /** It only gets this name after it was seen to be the published file. */
    async has(release: ReleaseToGet): Promise<boolean> {
      const found = await lstat(pathOf(release)).catch(() => null)
      return isOurs() && found?.isFile() === true && found.size === release.file.size
    },
    async makeRoom({ file }: ReleaseToGet): Promise<void> {
      try {
        await dropLink()
        await mkdir(folder(), { recursive: true })
        const { bavail, bsize } = await statfs(folder())
        if (bavail * bsize < file.size + ROOM_LEFT) {
          throw new Error('the disk is almost full')
        }
      } catch (error) {
        throw new UpdateStopped('disk', error)
      }
    },
    async keep(release: ReleaseToGet): Promise<void> {
      try {
        await rename(partOf(release), pathOf(release))
      } catch (error) {
        throw new UpdateStopped('disk', error)
      }
    },
    dropPart: (release: ReleaseToGet): Promise<void> => drop(partOf(release)),
    drop: (release: ReleaseToGet): Promise<void> => drop(pathOf(release)),
    /** Takes away every other file. False when one is still held: an installer just finishing is. */
    async keepOnly(release: ReleaseToGet | null): Promise<boolean> {
      if (!isOurs()) {
        return dropLink().then(
          () => true,
          () => false
        )
      }
      const kept = release && path.basename(pathOf(release))
      const names = await readdir(folder()).catch(() => [])
      const dropped = await Promise.all(
        names
          .filter((name) => name !== kept && name !== LEFT_NOTE)
          .map((name) =>
            drop(path.join(folder(), name)).then(
              () => true,
              () => false
            )
          )
      )
      return !dropped.includes(false)
    },
    /** At once, because the app is already closing. */
    leaveNote(why: UpdateProblem): void {
      if (isOurs()) {
        writeFileSync(path.join(folder(), LEFT_NOTE), why)
      }
    },
    takeNote(): UpdateProblem | null {
      const file = path.join(folder(), LEFT_NOTE)
      if (!isOurs()) {
        return null
      }
      try {
        const why = readFileSync(file, 'utf8')
        rmSync(file, { force: true })
        return why === 'wrong' ? 'wrong' : 'notOpened'
      } catch {
        return null
      }
    }
  }
}

export type InstallerShelf = ReturnType<typeof createInstallerShelf>
