import path from 'node:path'
import { isPoe2BuildError, type Poe2BuildErrorCode } from '../../../shared/poe2/build'
import { buildName } from '../../../shared/poe2/build/build-name'
import { phasesOf } from '../../../shared/poe2/build/phases'
import { plainName } from '../../../shared/poe2/build-tools'
import { toUseReceipt } from '../../../shared/poe2/use-build'
import type { Turn } from '../access/once-per-request'
import { attachedBuild } from '../attachments/attachments-door'
import type { BuildReader } from '../build/build-reader'
import type { Poe2BuildStore } from '../build/build-store'
import { withStage } from '../build-tools/at-level'
import type { ChosenBuild } from '../build-tools/choose-build'
import { nameIn } from '../build-tools/read-changes'
import { namesToAi, ToolRefused } from '../build-tools/tool-refused'
import { asData } from '../game-files/file-tools'
import { FileRefused } from '../game-files/folder-jail'
import { joinPhases, MOST_FILES, type AskedPhases } from './join-phases'
import { keptAs } from './kept-as'
import { characterOf, type FoundToUse, type UseBuildDesk } from './use-build-desk'

export type UseBuildParts = {
  readonly desk: UseBuildDesk
  readonly store: Pick<Poe2BuildStore, 'listKept' | 'openKept'>
  readonly reader: Pick<BuildReader, 'text' | 'laid' | 'joined'>
  /** The drafts and what the player pasted, as the other tools name them. */
  readonly choose: (sessionId: string, name: string, signal: AbortSignal) => Promise<ChosenBuild>
  readonly readFile: (
    asked: string,
    sessionId: string
  ) => Promise<{ fileName: string; text: string }>
  /** Null when the person has to click. */
  readonly takeTurn: (sessionId: string) => Turn | null
}

const WHY_NOT: Partial<Readonly<Record<Poe2BuildErrorCode, string>>> = {
  'poe1-build': 'it is of Path of Exile 1',
  'unknown-version': 'it is of a version of the game or of the program that the app does not know',
  'too-large': 'it is too large',
  'too-many':
    '"Minhas builds" ("My builds") is full. The player has to remove one first, in that tab',
  offline: 'there is no internet',
  'site-unreachable': 'the site did not answer',
  'link-not-accepted': 'the app does not open links of that site',
  'not-saved': 'the disk did not let the app write it'
}
export const whyNotUsed = (code: Poe2BuildErrorCode): string =>
  WHY_NOT[code] ?? 'what is in it is not a build the app understands'

const IN_USE = 'That build is the one in use already. Say so in one short sentence.'
const LONGEST_PATH = 1000
const shortId = (id: string): string => `build-${id.slice(0, 8)}`

async function listBuilds({ store }: UseBuildParts): Promise<string> {
  const kept = await store.listKept()
  if (kept.length === 0) {
    return '"Minhas builds" ("My builds") is empty. The player can attach a build file here, or send a link or a code.'
  }
  const lines: string[] = []
  for (const one of kept) {
    const saved = await store.openKept(one.id)
    const phases = saved ? phasesOf(saved.build) : []
    const stages = phases.map(({ title, level, final }) =>
      plainName(title || (final ? 'endgame' : level === null ? 'stage' : `level ${level}`))
    )
    lines.push(
      [
        `${shortId(one.id)}: "${plainName(one.label || one.name || one.className)}"`,
        one.ascendancy ? `${one.className}, ${one.ascendancy}` : one.className,
        one.level === null ? 'level not said' : `level ${one.level}`,
        stages.length > 0 ? `${stages.length} stages: ${stages.join(', ')}` : 'one stage',
        ...(one.current ? ['IN USE'] : [])
      ].join(' | ')
    )
  }
  return asData(lines)
}

async function keptOne(
  { store }: UseBuildParts,
  written: string
): Promise<Extract<FoundToUse, { kept: string }> | null> {
  const wanted = plainName(written).toLowerCase()
  const kept = await store.listKept()
  const found = kept.filter(
    (one) =>
      shortId(one.id) === wanted ||
      [one.label, one.name].some((name) => name !== '' && plainName(name).toLowerCase() === wanted)
  )
  if (found.length > 1) {
    throw new ToolRefused(
      `${found.length} builds have that name. Say which by its id: ${found.map(({ id }) => shortId(id)).join(', ')}.`
    )
  }
  const [one] = found
  if (!one) {
    return null
  }
  if (one.current) {
    throw new ToolRefused(IN_USE)
  }
  const saved = await store.openKept(one.id)
  if (!saved) {
    throw new ToolRefused('That build did not open. Say so in one short sentence.')
  }
  return { kept: one.id, build: saved.build, name: one.label || one.name }
}

async function findToUse(
  parts: UseBuildParts,
  { build: written, others, pick }: AskedPhases,
  name: string,
  sessionId: string,
  signal: AbortSignal
): Promise<FoundToUse & { readonly told?: string }> {
  const word = written.toLowerCase()
  if (word === '' || word === 'current' || word === 'person') {
    throw new ToolRefused(
      'Say in "build" which one: an attached file, a file of the PC, a draft, "pasted" or one of list_builds.'
    )
  }
  const joined = await joinPhases(parts, { build: written, others, pick }, sessionId)
  if (joined?.read) {
    return { read: joined.read, name: name || buildName(joined.read.build), told: joined.told }
  }
  const attached = await attachedBuild(sessionId, word)
  if (attached) {
    const read = await attached.read()
    return {
      read,
      name: name || attached.name || buildName(read.build),
      ...(joined && { told: joined.told })
    }
  }
  if (/^(?:draft|pasted)(?:[- ]?\d+)?$/.test(word)) {
    const chosen = await parts.choose(sessionId, written, signal)
    const { xml, build } = chosen.saved ? withStage(chosen, chosen.saved) : chosen
    const source = { ...build.source, importedAt: new Date().toISOString() }
    const isMade = word.startsWith('draft')
    return {
      read: {
        xml,
        build: {
          ...build,
          source: isMade ? { kind: 'code', importedAt: source.importedAt } : source
        }
      },
      name: name || chosen.name
    }
  }
  const kept = await keptOne(parts, written)
  if (kept) {
    return kept
  }
  if (!/\.(?:build|xml)$/i.test(word)) {
    const names = (await parts.store.listKept()).map((one) => one.label || one.name)
    throw new ToolRefused(
      `There is no build "${plainName(written)}". "Minhas builds" ("My builds") has: ${namesToAi(names)}. A file needs its whole name, as list_files gives it, or its full path.`
    )
  }
  const { fileName, text } = await parts.readFile(written, sessionId)
  const read = await parts.reader.text(text, fileName)
  return { read, name: name || buildName(read.build) || path.parse(fileName).name }
}

const pathIn = (value: unknown): string | null => {
  if (value === undefined || value === null) {
    return null
  }
  if (typeof value !== 'string' || value.trim() === '' || value.length > LONGEST_PATH) {
    throw new ToolRefused('Each file must be one name or one path.')
  }
  return value.trim()
}
function othersIn(value: unknown): readonly string[] | null {
  if (value === undefined || value === null) {
    return null
  }
  if (!Array.isArray(value) || value.length > MOST_FILES) {
    throw new ToolRefused(`"others" must be a list of up to ${MOST_FILES} files.`)
  }
  return value.flatMap((one) => pathIn(one) ?? [])
}

const CARD = [
  'NOT IN USE YET. The player now sees, in this conversation, a card of this build with one button, "Usar esta build" ("Use this build"): their click puts it in use at once.',
  'This same conversation goes on with the new build, and the one in use now stays in "Minhas builds" ("My builds"). Answer in one short sentence that it is ready on the card. Never say that you cannot do it, never send them to look for it in a list, and never ask them to copy a summary to another conversation.'
].join('\n')

async function bringOne(
  parts: UseBuildParts,
  fields: Record<string, unknown>,
  sessionId: string,
  signal: AbortSignal
): Promise<string> {
  // A path of this PC may be long: the names of the other tools may not.
  const written = typeof fields.build === 'string' ? fields.build.trim() : ''
  if (written === '' || written.length > LONGEST_PATH) {
    throw new ToolRefused('"build" must be one name or one path.')
  }
  const name =
    fields.name === undefined || fields.name === null ? '' : plainName(nameIn(fields.name, 'name'))
  const asked = { build: written, others: othersIn(fields.others), pick: pathIn(fields.pick) }
  const found = await findToUse(parts, asked, name, sessionId, signal)
  const told = found.told ? [found.told] : []
  signal.throwIfAborted()
  const place = 'kept' in found ? found.kept : await keptAs(parts.store, found.read)
  if (
    place !== null &&
    (await parts.store.listKept()).some((one) => one.current && one.id === place)
  ) {
    throw new ToolRefused(IN_USE)
  }
  const id = parts.desk.offer(sessionId, found)
  const turn = parts.takeTurn(sessionId)
  if (!turn) {
    return [toUseReceipt(id), CARD, ...told].join('\n')
  }
  const done = await parts.desk.use(id).catch((error: unknown) => {
    turn.giveBack()
    throw error
  })
  if (!done.ok) {
    turn.giveBack()
    throw new ToolRefused(
      `The build was not put in use: ${done.reason === 'gone' ? 'it is gone' : whyNotUsed(done.reason)}. Nothing was changed. Say it in one short sentence.`
    )
  }
  const { build } = 'kept' in found ? found : found.read
  return [
    toUseReceipt(id, true),
    `DONE: "${plainName(found.name)}" (${plainName(characterOf(build.character))}) is the build in use now. The one before it stays in "Minhas builds" ("My builds"), and the player sees one line of it here with a "Desfazer" ("Undo") button.`,
    ...told,
    'This conversation goes on with the new build: what you knew of the build before is of the old one, so call see_build before you speak of numbers or pieces. Say in one short sentence what was changed.'
  ].join('\n')
}

/** `list_builds` and `use_build`. */
export async function runUseBuild(
  tool: 'list_builds' | 'use_build',
  parts: UseBuildParts | undefined,
  fields: Record<string, unknown>,
  sessionId: string,
  signal: AbortSignal
): Promise<string> {
  if (!parts) {
    throw new ToolRefused('The builds cannot be changed now.')
  }
  try {
    return await (tool === 'list_builds'
      ? listBuilds(parts)
      : bringOne(parts, fields, sessionId, signal))
  } catch (error) {
    if (error instanceof FileRefused) {
      throw new ToolRefused(error.message)
    }
    throw isPoe2BuildError(error)
      ? new ToolRefused(
          `The build could not be used: ${whyNotUsed(error.code)}. Nothing was changed. Tell the player this reason in one short sentence.`
        )
      : error
  }
}
