import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { afterEach, expect, it, vi } from 'vitest'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { companionChoices } from '../../../shared/poe2/companion-choices'
import { savedNotebook } from '../../../shared/poe2/notebook'
import { readSavedPanel } from '../../../shared/poe2/windows/panel-saved'
import {
  initializeJournalDomainDatabase,
  openJournalDomainDatabase
} from '../../native-chat/agent-session-journal/database/journal-domain-database'
import { bootstrapProfileStateAuthority } from '../../persistence/profile-state/startup/profile-state-authority-bootstrap'
import { AtlasPointsFile } from '../atlas/atlas-points-file'
import { Poe2BuildStore } from '../build/build-store'
import { readCopiedItemSaved } from '../copied-item/copied-item-setting'
import { NOBODY } from '../../../shared/poe2/leveling'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { guideGameReader } from '../leveling/guide-game'
import { NO_OWNER } from '../leveling/campaign-answers'
import { levelingDesk } from '../leveling/leveling-desk'
import { levelingFiles } from '../leveling/leveling-files'
import { documentsShelf } from '../documents/documents-shelf'
import { readMemory } from '../live/live-memory'
import { ownPieces } from '../live/own-pieces'
import { PathReader } from '../paths/path-reader'
import { PlanShelf } from '../plan/plan-shelf'
import { SwapHistory } from '../swap/swap-history'
import { openSavedData } from './open-saved-data'
import { copiesFolder, listCopies } from './safe-copies'
import { readSafeState } from './safe-state'
import { isOlderThan } from './version-order'

// What each version left saved for an invented person, as it wrote it. A new version has to open them
// all. `guardar-exemplo.mjs` keeps the one of a version being released; none is ever changed,
// but for the folder names, made neutral once before the code was opened.
const EXAMPLES = path.join(import.meta.dirname, 'examples')
const versions = readdirSync(EXAMPLES)

type Expected = {
  nickname: string
  aboutMe: string
  namedChats: number
  build: { ascendancy: string; level: number; xml: number } | null
  /** Of the older versions these are not there: they had only one build. */
  otherBuilds?: number
  paths?: string[]
  documents?: number
  swaps: number
  plans: number
  atlas: string[]
  events: number | null
  /** The character whose pieces they are; before the pieces were each character's own, nobody. */
  wearer?: string
  pieces: string[]
  copiedItem: boolean
  opacity: number | null
  chats: number
  accounts: string[]
}

const made: string[] = []
afterEach(() => {
  for (const folder of made.splice(0)) {
    rmSync(folder, { recursive: true, force: true })
  }
})

function savedBy(version: string): { folder: string; expected: Expected } {
  const folder = mkdtempSync(path.join(os.tmpdir(), `poe2-from-${version}-`))
  made.push(folder)
  const from = path.join(EXAMPLES, version)
  for (const entry of readdirSync(from, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name === 'expected.json') {
      continue
    }
    const source = path.join(entry.parentPath, entry.name)
    const target = path.join(folder, path.relative(from, source))
    mkdirSync(path.dirname(target), { recursive: true })
    if (entry.name.endsWith('.gz')) {
      writeFileSync(target.slice(0, -'.gz'.length), gunzipSync(readFileSync(source)))
    } else {
      cpSync(source, target)
    }
  }
  return { folder, expected: JSON.parse(readFileSync(path.join(from, 'expected.json'), 'utf8')) }
}

const json = (folder: string, file: string): Record<string, unknown> =>
  JSON.parse(readFileSync(path.join(folder, file), 'utf8'))

it('has the versions people began with', () => {
  expect(versions).toEqual(expect.arrayContaining(['0.3.0', '0.4.0', '0.7.1', '0.8.0']))
})

it.each(versions)('opens all that %s saved', async (version) => {
  const { folder, expected } = savedBy(version)
  const ask = vi.fn(async () => 'close' as const)
  expect(await openSavedData({ folder, version: POE2_APP_IDENTITY.version, ask })).toBe(true)
  expect(ask).not.toHaveBeenCalled()
  // Nothing was found damaged, and all of it has a copy.
  expect((await readSafeState(folder)).aside).toEqual([])
  expect(await listCopies(folder)).toHaveLength(1)

  const choices = json(folder, 'floating-workspace/app-preferences.json')
  expect(companionChoices(choices).character).toBe(expected.build ? 'build' : 'none')
  expect(choices).toMatchObject({ nickname: expected.nickname, aboutMe: expected.aboutMe })
  expect(Object.keys(choices.chats as object)).toHaveLength(expected.namedChats)
  expect(savedNotebook(choices).notes).toEqual(choices.notes ?? null)

  const store = new Poe2BuildStore({ userDataDir: folder })
  const saved = await store.getSaved()
  expect(
    saved && {
      ascendancy: saved.build.character.ascendancy,
      level: saved.build.character.level,
      xml: saved.xml?.length
    }
  ).toEqual(expected.build)
  const kept = await store.listKept()
  expect(kept).toHaveLength(saved ? 1 + (expected.otherBuilds ?? 0) : 0)
  const paths = await new PathReader(store).list(kept.find(({ current }) => current)?.id ?? '')
  expect(paths.flatMap(({ kind, name }) => (kind === 'path' ? [name] : [])).toSorted()).toEqual(
    expected.paths ?? []
  )
  expect(await documentsShelf(() => folder).all()).toHaveLength(expected.documents ?? 0)
  // The swaps are of the build itself, also while one of its paths is in use.
  const base = saved ? String(json(folder, 'poe2-build.json').xml) : ''
  expect(await new SwapHistory(folder).behind(base)).toHaveLength(expected.swaps)
  expect(await new PlanShelf(folder).all()).toHaveLength(expected.plans)

  if (saved) {
    const open = () =>
      levelingDesk({
        root: folder,
        place: async () => store.shelf.placeOf(saved),
        files: levelingFiles(),
        game: guideGameReader(getPobEngineResourcePaths().pobRoot),
        person: async () => NOBODY,
        owner: async () => NO_OWNER,
        changed: () => {}
      })
    expect((await open().get())?.acts).toHaveLength(7)
    expect(await open().mark('bonus/a1-frio', true)).toBe(true)
    const steps = (await open().get())?.acts[0]?.steps ?? []
    expect(steps.find(({ id }) => id === 'bonus/a1-frio')?.state).toBe('done')
  }

  const { text, hasDamaged } = await new AtlasPointsFile(folder).read()
  expect(hasDamaged).toBe(false)
  const atlases = (JSON.parse(text ?? '{}') as { atlases?: Record<string, { label: string }> })
    .atlases
  expect(Object.values(atlases ?? {}).map(({ label }) => label)).toEqual(expected.atlas)

  expect((await readMemory(folder))?.events.length ?? null).toBe(expected.events)
  const { wearer } = expected
  const { worn } = await ownPieces(folder, () =>
    wearer ? { is: 'character', key: wearer, known: [wearer] } : { is: 'anyone' }
  ).state()
  expect(worn.map(({ slot }) => slot).toSorted()).toEqual(expected.pieces)
  expect((await readCopiedItemSaved(folder)).on).toBe(expected.copiedItem)
  if (expected.opacity !== null) {
    const saved = json(folder, 'poe2-windows.json')
    const { panel } = readSavedPanel(saved, () => ({ x: 0, y: 0, width: 1920 }))
    expect(panel.opacity).toBe(expected.opacity)
  }
})

it.each(versions)('opens the conversations and accounts of %s', async (version) => {
  const { folder, expected } = savedBy(version)
  const { db, readOnly } = openJournalDomainDatabase(await initializeJournalDomainDatabase(folder))
  try {
    expect(readOnly).toBe(false)
    expect(db.prepare('SELECT count(*) AS n FROM agent_session_records').get()?.n).toBe(
      expected.chats
    )
    expect(db.prepare('SELECT count(*) AS n FROM journal_items').get()?.n).toBeGreaterThan(0)
  } finally {
    db.close()
  }

  const profile = readdirSync(path.join(folder, 'profiles'))[0] ?? ''
  const { authority, initialState } = bootstrapProfileStateAuthority({
    userDataPath: folder,
    dataFile: path.join(folder, 'profiles', profile, 'orca-data.json'),
    databaseFile: path.join(folder, 'profiles', profile, 'profile-state.db'),
    profileId: profile
  })
  try {
    const state =
      initialState?.takeParsedState?.() ?? JSON.parse(initialState?.serializedState ?? '{}')
    const { settings } = state as {
      settings?: { claudeManagedAccounts?: { email: string }[] }
    }
    expect((settings?.claudeManagedAccounts ?? []).map(({ email }) => email)).toEqual(
      expected.accounts
    )
  } finally {
    authority?.close()
  }
})

const olderOnes = versions.filter((one) => isOlderThan(one, POE2_APP_IDENTITY.version))
it.each(olderOnes)('copies all that %s left before it first opens it', async (version) => {
  const { folder } = savedBy(version)
  const ask = vi.fn(async () => 'close' as const)
  const openedBy = (one: string) => openSavedData({ folder, version: one, ask })
  await openedBy(version)
  await openedBy(version)
  expect(await listCopies(folder)).toHaveLength(1)
  const choices = 'floating-workspace/app-preferences.json'
  writeFileSync(path.join(folder, choices), JSON.stringify({ nickname: 'Later' }))

  expect(await openedBy(POE2_APP_IDENTITY.version)).toBe(true)
  const [copy = '', ...others] = await listCopies(folder)
  expect(copy).toMatch(new RegExp(`-from-${version}$`))
  expect(others).toHaveLength(1)
  const inCopy = path.join(copiesFolder(folder), copy)
  const files = readdirSync(inCopy, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(inCopy, path.join(entry.parentPath, entry.name)))
  for (const file of files) {
    expect(
      readFileSync(path.join(inCopy, file)).equals(readFileSync(path.join(folder, file)))
    ).toBe(true)
  }
  expect(files.map((file) => file.replaceAll('\\', '/'))).toEqual(
    expect.arrayContaining([choices, 'poe2-build.json', 'agent-session-domain.db'])
  )
  expect(json(inCopy, choices).nickname).toBe('Later')

  await openedBy(POE2_APP_IDENTITY.version)
  expect(await listCopies(folder)).toHaveLength(2)
  expect(ask).not.toHaveBeenCalled()
})

it('knows which version is older', () => {
  expect(isOlderThan('0.4.1', '0.10.0')).toBe(true)
  expect(isOlderThan('0.4.1', '0.4.1')).toBe(false)
  expect(isOlderThan('1.0.0', '0.9.9')).toBe(false)
})
