import {
  isPoe2BuildError,
  LAST_LEVEL,
  MOST_KEPT_BUILDS,
  MOST_PARTS,
  Poe2BuildError,
  type ChosenPart,
  type JoinRequest,
  type KeptFiles,
  type LeftOut,
  type Poe2Build,
  type Poe2KeptPart
} from '../../../shared/poe2/build'
import type { SwapHistory } from '../swap/swap-history'
import type { BroughtBuilds } from './brought-builds'
import type { SavedBuild } from './build-files'
import type { Poe2BuildStore } from './build-store'
import { buildsInZip, isZipFile } from './build-zip'
import { madeOfText } from './attributes-again'
import {
  aloneAs,
  factsOfText,
  oneLine,
  partFilesIn,
  type PartFile,
  type PartText
} from './part-files'
import { folderOfBuild } from './kept-list'
import type { PlannerGameData } from './planner-game-data'
import { plannerTextOf } from './planner-recover'
import { isPlannerFile } from './pob-file'

type Parts = {
  readonly store: Poe2BuildStore
  readonly brought: BroughtBuilds
  readonly history: Pick<SwapHistory, 'behind'>
  readonly game: () => Promise<PlannerGameData>
}

const isId = (value: unknown): value is string => typeof value === 'string' && value.length <= 80

/** Undefined for what the window could not have meant. */
export function joinRequestIn(raw: unknown): JoinRequest | undefined {
  const { into, parts, drop, withoutSwaps }: Partial<Record<keyof JoinRequest, unknown>> =
    raw && typeof raw === 'object' ? raw : {}
  const isPart = (value: unknown): value is ChosenPart => {
    const { id, level, used }: Partial<Record<keyof ChosenPart, unknown>> =
      value && typeof value === 'object' ? value : {}
    return (
      isId(id) &&
      Number.isInteger(level) &&
      Number(level) >= 1 &&
      Number(level) <= LAST_LEVEL &&
      typeof used === 'boolean'
    )
  }
  return (into === null || isId(into)) &&
    Array.isArray(parts) &&
    parts.length > 0 &&
    parts.length <= MOST_PARTS &&
    parts.every(isPart) &&
    new Set(parts.map(({ id }) => id)).size === parts.length &&
    Array.isArray(drop) &&
    drop.length <= MOST_KEPT_BUILDS &&
    drop.every(isId) &&
    typeof withoutSwaps === 'boolean'
    ? { into, parts, drop, withoutSwaps }
    : undefined
}

/** Puts the files of a guide together, and takes a build apart in the files it was made of. */
export class PartsDesk {
  constructor(private readonly deps: Parts) {}

  /** Files the person dropped or picked, beside those that came by a site's button. */
  async keep(
    files: readonly {
      readonly fileName: string
      readonly bytes: Uint8Array
      readonly made?: number
    }[]
  ): Promise<KeptFiles> {
    const ids = new Map<string, string>()
    const out: LeftOut[] = []
    const leave = (fileName: string, error: unknown): void => {
      if (!isPoe2BuildError(error)) {
        throw error
      }
      out.push({
        name: oneLine(fileName),
        why: error.code === 'too-large' ? 'too-large' : 'broken'
      })
    }
    const texts = new Set<string>()
    for (const { fileName, bytes, made } of files) {
      if (!isZipFile(fileName) && !isPlannerFile(fileName)) {
        out.push({ name: oneLine(fileName), why: 'not-build' })
        continue
      }
      try {
        const inside = isZipFile(fileName)
          ? buildsInZip(bytes)
          : { files: [{ fileName, text: Buffer.from(bytes).toString('utf8') }], left: 0 }
        if (inside.left > 0) {
          out.push({ name: oneLine(fileName), why: 'zip' })
        }
        for (const one of inside.files) {
          if (texts.has(one.text)) {
            out.push({ name: oneLine(one.fileName), why: 'again' })
            continue
          }
          try {
            const id = await this.deps.brought.add({
              ...one,
              site: '',
              guide: '',
              ...(made !== undefined && { made })
            })
            ids.set(id, one.fileName)
            texts.add(one.text)
          } catch (error) {
            leave(one.fileName, error)
          }
        }
      } catch (error) {
        leave(fileName, error)
      }
    }
    // The same file twice is one, and the oldest leave when there are too many.
    const still = new Set((await this.deps.brought.list()).map(({ id }) => id))
    for (const [id, fileName] of ids) {
      if (!still.has(id)) {
        ids.delete(id)
        out.push({ name: oneLine(fileName), why: 'many' })
      }
    }
    return { ids: [...ids.keys()], out }
  }

  /** The files a kept build was made of. One saved before they were kept has its own again: the file
   *  that came by the site's button if it is still here, else what the build itself tells. */
  private async filesOf(id: string): Promise<readonly PartFile[]> {
    const saved = await this.originalOf(id)
    if (!saved || saved.build.source.kind !== 'planner') {
      return []
    }
    if (saved.files) {
      return saved.files
    }
    const game = await this.deps.game()
    const { fileName } = saved.build.source
    const came = (await this.deps.brought.texts()).find(
      ({ text }) => saved.xml !== null && madeOfText(text, game)(saved.xml)
    )
    const text = came?.text ?? plannerTextOf(saved.build, game)
    return text
      ? [aloneAs({ id: `kept-${id}`, fileName, guide: came?.guide ?? '', text }, game)]
      : []
  }

  /** The phases are of the build of the guide, whichever path of it is in use. */
  private async originalOf(id: string): Promise<SavedBuild | null> {
    const { store } = this.deps
    return (await store.inTurn(() => store.paths.roots(id)))?.original ?? null
  }

  private async swapsIn(id: string): Promise<number> {
    const { store, history } = this.deps
    const swaps = (await store.inTurn(() => store.paths.roots(id)))?.swaps
    return swaps?.xml == null
      ? 0
      : (await history.behind(swaps.xml, folderOfBuild(store.getUserDataDir(), id))).length
  }

  async partsOf(id: string): Promise<readonly Poe2KeptPart[]> {
    const files = await this.filesOf(id)
    const game = await this.deps.game()
    const inOrder = files.toSorted((a, b) => a.level - b.level)
    return inOrder.map((file) => ({
      ...factsOfText(file, game),
      level: file.level,
      by: file.by,
      used: file.used
    }))
  }

  /** The number of accepted swaps that would be lost, while the person did not say yes to it. */
  async join({
    into,
    parts,
    drop,
    withoutSwaps
  }: JoinRequest): Promise<{ readonly build: Poe2Build } | { readonly swaps: number }> {
    const { store, brought } = this.deps
    const inside = [...new Set([...(into === null ? [] : [into]), ...drop])]
    const leaving: string[] = []
    const there = new Map<string, PartText>()
    let swaps = 0
    for (const id of inside) {
      const saved = await this.originalOf(id)
      if (saved?.build.source.kind !== 'planner') {
        throw new Poe2BuildError('bad-file', 'only builds of the planner have phases')
      }
      // In the build that stays, the swaps go on as a path. One with paths of the person's stays too:
      // nothing else has them.
      if (id !== into && !(await store.inTurn(() => store.paths.hasKept(id)))) {
        swaps += await this.swapsIn(id)
        leaving.push(id)
      }
      const files = await this.filesOf(id)
      if (files.length === 0) {
        // What it was would be lost: nobody can make its own file again.
        throw new Poe2BuildError('bad-file', 'the phases of a kept build are not known')
      }
      files.forEach((file) => there.set(file.id, file))
    }
    if (swaps > 0 && !withoutSwaps) {
      return { swaps }
    }
    let site = ''
    const chosen: PartFile[] = []
    for (const { id, level, by, used } of parts) {
      const kept = there.get(id)
      const came = kept ? null : await brought.read(id)
      site ||= came?.site ?? ''
      const { fileName, guide, text, made } = (kept ?? came)!
      const file: PartFile = { id, fileName, guide, text, level, by, used }
      chosen.push(made === undefined ? file : { ...file, made })
    }
    if (!partFilesIn(chosen)) {
      throw new Poe2BuildError('bad-file', 'the phases are not whole')
    }
    return { build: await store.join(chosen, { into, drop: leaving, site }) }
  }
}
