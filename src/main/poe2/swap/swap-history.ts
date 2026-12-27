import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isPoe2Build, type Poe2Build } from '../../../shared/poe2/build'
import type { SwapCard } from '../../../shared/poe2/swap'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { putInPlace, readText } from '../saved-data/held-files'

export const POE2_SWAPS_FILE = 'poe2-build-swaps.json'
/** How many can still be undone, more than a whole plan has. An older one is only remembered, to say why it cannot. */
const MOST_KEPT = 20
const MOST_REMEMBERED = 50

export type KeptSwap = {
  readonly id: string
  readonly card: SwapCard
  /** The build before it, exactly as it was; null when it is only remembered. */
  readonly earlier: { readonly xml: string; readonly build: Poe2Build } | null
  /** The texts it goes between. */
  readonly before: string
  readonly after: string
}

function isEarlier(value: unknown): value is NonNullable<KeptSwap['earlier']> {
  const earlier: { xml?: unknown; build?: unknown } =
    value && typeof value === 'object' ? value : {}
  return typeof earlier.xml === 'string' && isPoe2Build(earlier.build)
}

function isKept(value: unknown): value is KeptSwap {
  const kept: Partial<Record<keyof KeptSwap, unknown>> =
    value && typeof value === 'object' ? value : {}
  return (
    typeof kept.id === 'string' &&
    typeof kept.before === 'string' &&
    typeof kept.after === 'string' &&
    Boolean(kept.card) &&
    typeof kept.card === 'object' &&
    (kept.earlier === null || isEarlier(kept.earlier))
  )
}

/** The builds that accepted swaps replaced. It lives in the app's data and never in the person's. */
export class SwapHistory {
  /** `folder` is of the build on the screens: each one has a history of its own. */
  constructor(private readonly folder: string | (() => Promise<string>)) {}

  private async filePath(folder?: string): Promise<string> {
    const own = typeof this.folder === 'string' ? this.folder : await this.folder()
    return path.join(folder ?? own, POE2_SWAPS_FILE)
  }

  private async read(folder?: string): Promise<readonly KeptSwap[]> {
    try {
      const saved: unknown = JSON.parse(await readText(await this.filePath(folder)))
      return Array.isArray(saved) ? saved.filter(isKept) : []
    } catch {
      return []
    }
  }

  /** The swaps that made the build with this text, newest first. Any other is of another build.
   *  `folder`: of a build that is not the one on the screens. */
  async behind(xml: string, folder?: string): Promise<readonly KeptSwap[]> {
    const left = [...(await this.read(folder))]
    const found: KeptSwap[] = []
    let current = fingerprintXml(xml)
    for (;;) {
      const at = left.findIndex(({ after }) => after === current)
      const [kept] = at === -1 ? [] : left.splice(at, 1)
      if (!kept) {
        return found
      }
      found.push(kept)
      current = kept.before
    }
  }

  /** Before the build itself is written: a swap must never be saved without its way back. */
  async keep(
    { id, card, after }: Pick<KeptSwap, 'id' | 'card' | 'after'>,
    earlier: NonNullable<KeptSwap['earlier']>
  ): Promise<void> {
    const before = fingerprintXml(earlier.xml)
    const all = [{ id, card, earlier, before, after }, ...(await this.behind(earlier.xml))]
    const kept = all
      .slice(0, MOST_REMEMBERED)
      .map((swap, at) => (at < MOST_KEPT ? swap : { ...swap, earlier: null }))
    const file = await this.filePath()
    await writeFile(`${file}.tmp`, JSON.stringify(kept), 'utf8')
    await putInPlace(`${file}.tmp`, file)
  }

  async clear(): Promise<void> {
    const file = await this.filePath()
    await rm(file, { force: true })
    // Left by a stop while saving, with whole builds in it.
    await rm(`${file}.tmp`, { force: true })
  }
}
