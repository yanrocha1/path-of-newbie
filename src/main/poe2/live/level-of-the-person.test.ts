import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { headOfItem, type CopiedResult } from '../../../shared/poe2/copied-item'
import { Poe2BuildStore } from '../build/build-store'
import { createCopiedItemDesk } from '../copied-item/copied-item-desk'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { HIGH_LICH, LOW_MERCENARY } from '../engine/wish-builds.test-support'
import { itemInEnglish } from '../item-language'
import { registerPoe2Live } from './live-ipc'
import { pretendLog } from './live-pretend.test-support'
import { TEST_GAME_FOLDER } from './log-places'
import { loadPassivePoints } from './passive-points'

vi.mock('electron', () => ({
  app: { getPath: () => path.join(tmpdir(), 'nobody'), isPackaged: false },
  BrowserWindow: { fromWebContents: () => null },
  dialog: {},
  ipcMain: { handle: () => {} }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: () => true,
  sendToTrustedUIRenderer: () => {}
}))
vi.mock('../../windows/windows-native-registry', () => ({
  loadWindowsNativeRegistry: () => {
    throw new Error('a test looked for the real game')
  }
}))

const item = (itemClass: string, name: string, base: string, asks: number, mod: string): string =>
  [
    `Item Class: ${itemClass}`,
    'Rarity: Rare',
    name,
    base,
    '--------',
    `Requires: Level ${asks}`,
    '--------',
    'Item Level: 75',
    '--------',
    mod
  ].join('\r\n')
const crossbow = (asks: number, name = 'Doom Song'): string =>
  item('Crossbows', name, 'Makeshift Crossbow', asks, 'Adds 30 to 60 Physical Damage')
const wand = (asks: number, name = 'Doom Song'): string =>
  item('Wands', name, 'Withered Wand', asks, '60% increased Spell Damage')
const GLOVES = item('Gloves', 'Old Grip', 'Suede Bracers', 1, '+12 to maximum Life')

/** As the game writes it for whoever is below its level. */
const tooHigh = (text: string): string => text.replace(/(Requires: Level \d+)/, '$1 (unmet)')

const weaker = (text: string): string =>
  text.replace('30 to 60', '3 to 6').replace('60% increased', '6% increased')

/** What the person kept, for each kind of weapon copied. */
const KEPT = [
  ['nothing', null],
  ['a piece of that place', (of: typeof crossbow) => weaker(of(1, 'Old Song'))],
  ['a piece of another place', () => GLOVES]
] as const

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('the level a copied item is measured with', () => {
  let root: string
  let service: PobEngineService
  let store: Poe2BuildStore
  let live: ReturnType<typeof registerPoe2Live>

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'poe2-level-of-the-person-'))
    vi.stubEnv('POE2_TEST_PERSON_HOME', path.join(root, 'person'))
    store = new Poe2BuildStore({ userDataDir: root })
    service = new PobEngineService({
      buildStore: store,
      resourcePaths: {
        ...getPobEngineResourcePaths(),
        workerEntryPath: path.resolve('src/main/poe2/engine/pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
    await mkdir(path.join(root, 'person', TEST_GAME_FOLDER, 'logs'), { recursive: true })
  })
  afterEach(async () => {
    await live?.desk.setOn(false)
    await service.close()
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true })
  })

  async function play(xml: string, className: string, level: number): Promise<void> {
    await store.importText(xml, 'mine.xml')
    live = registerPoe2Live(store, service)
    // The first point tells whose the lines are.
    const { byLogId, startOf } = await loadPassivePoints(getPobEngineResourcePaths().pobRoot)
    const start = startOf.get(className === 'Lich' ? 'witch' : 'mercenary')!
    const [first] = [...byLogId].find(
      ([, { near, ascendancy }]) => near.has(start) && ascendancy === null
    )!
    const log = pretendLog().level('Ana', className, level).take(first)
    await writeFile(path.join(root, 'person', TEST_GAME_FOLDER, 'logs', 'Client.txt'), log.text())
    await live.desk.setOn(false)
    await live.desk.setOn(true)
    await live.desk.look()
  }
  /** From what the game copies to what the card says. */
  async function told(text: string): Promise<CopiedResult> {
    const desk = createCopiedItemDesk({
      judge: async (...asked) => ({ reading: null, ...(await live.copied.judge(...asked)) }),
      build: () => store.getCurrent(),
      inEnglish: itemInEnglish,
      changed: () => {}
    })
    desk.take(text)
    await vi.waitFor(() => expect(desk.card()?.result).toBeTruthy(), { timeout: 30_000 })
    return desk.card()!.result!
  }
  const levels = ({ needs, reasons }: CopiedResult) =>
    [...needs, ...reasons].filter(({ is }) => is === 'level')

  describe.each([
    // The build is of level 14, and of 94 for the Lich.
    ['Mercenary', 4, LOW_MERCENARY, crossbow],
    ['Mercenary', 40, LOW_MERCENARY, crossbow],
    ['Mercenary', 69, LOW_MERCENARY, crossbow],
    ['Lich', 92, HIGH_LICH, wand]
  ] as const)('%s of level %i', (className, level, xml, weapon) => {
    it.each(KEPT)(
      'is the one the game told, with %s kept',
      async (_what, kept) => {
        await play(xml, className, level)
        const raw = kept?.(weapon)
        if (raw) {
          expect(await live.copied.wear(raw, headOfItem(raw), null, true)).toMatchObject({
            is: 'kept'
          })
        }
        const can = await told(weapon(level - 1))
        expect(can.of).toMatchObject({ is: 'character', level })
        expect(levels(can)).toEqual([])
        const cannot = await told(tooHigh(weapon(level + 1)))
        expect(levels(cannot)).toEqual([{ is: 'level', asks: level + 1, has: level }])
        const isMeasured = raw?.includes('Old Song') === true
        expect(cannot.answer === 'alone').toBe(!isMeasured)
        // The rest of the pieces are of the build, and the card says so.
        expect(cannot.lent).toBe(isMeasured ? true : undefined)
      },
      60_000
    )
  })

  it('is not made up from the build when the game never told it', async () => {
    await store.importText(LOW_MERCENARY, 'mine.xml')
    live = registerPoe2Live(store, service)
    const old = weaker(crossbow(1, 'Old Song'))
    await live.copied.wear(old, headOfItem(old), null, true)
    const found = await told(crossbow(39))
    expect(found).toMatchObject({ answer: 'better', against: 'mine', lent: true })
    expect(levels(found)).toEqual([{ is: 'level', asks: 39, has: null }])
  }, 60_000)
})
