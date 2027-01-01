import { BoundedMap } from '../../../shared/collections/bounded-map'
import { isPoe2BuildError } from '../../../shared/poe2/build'
import { buildName } from '../../../shared/poe2/build/build-name'
import type { ReadBuild } from '../build/build-files'
import type { BuildReader } from '../build/build-reader'
import type { Poe2BuildStore } from '../build/build-store'
import type { PlannerGameData } from '../build/planner-game-data'
import { plainName } from '../../../shared/poe2/build-tools'
import type { Draft, Drafts } from './drafts'
import { closest } from './engine-names'
import type { BuildMeasurer } from './measure-build'
import { attachedBuild } from '../attachments/attachments-door'
import { FileRefused } from '../game-files/folder-jail'
import { pastedIn } from './pasted-builds'
import { nameIn } from './read-changes'
import { namesToAi, ToolRefused } from './tool-refused'
import { wholePerson, type PersonToMeasure } from './whole-person'

export type PersonNow = PersonToMeasure | 'not-followed' | 'not-allowed' | 'not-known' | 'no-pieces'

export type BuildChoices = {
  readonly store: Pick<Poe2BuildStore, 'getSaved' | 'listKept' | 'openKept'>
  readonly reader: Pick<BuildReader, 'code' | 'link'>
  readonly person: () => Promise<PersonNow>
  /** The answer needed the player, and what lets the AI know them is turned off. */
  readonly personMissed?: () => void
  readonly game: () => Promise<PlannerGameData>
  readonly drafts: Drafts
  readonly measurer: Pick<BuildMeasurer, 'measure'>
}

export type ChosenBuild = Omit<Draft, 'key'>

const PERSON_WORDS = new Set(['person', 'player', 'me', 'mine', 'my character'])
const NO_PERSON: Readonly<Record<Extract<PersonNow, string>, string>> = {
  'not-followed':
    'Following the game is turned off, so the app does not know the level and the points of the player. The app now shows them, above this conversation, a button that turns it on right there: tell them so in a few words, and never send them to the settings. Until then use "current" for the build, and do not call its numbers theirs.',
  'not-allowed':
    'The player has not let the AI know their character. The app now asks them, above this conversation, with a button that lets it: tell them so in a few words, and never send them to the settings. Until then use "current" for the build.',
  'not-known':
    'The app does not know the level and the points of the player yet. Use "current" for the build, and do not call its numbers theirs.',
  'no-pieces':
    'The app knows no item the player wears. Tell them to open "Conferir minhas peças" ("Check my items") in the "Jogando" ("Playing") tab, point at each piece in the game and press Ctrl+C. Until then use "current", and do not call its numbers theirs.'
}

const plainBuild = (name: string, { build, xml }: ReadBuild): ChosenBuild => ({
  of: 'build',
  name,
  build,
  xml,
  made: [],
  notes: []
})

/** Finds the build the AI names, among those the person already has here or sent in the conversation. */
export function buildChooser(of: BuildChoices) {
  /** A link is opened once, however many times the AI asks for it. */
  const read = new BoundedMap<string, ReadBuild>({
    maxEntries: 10,
    maxBytes: 16 * 1024 * 1024,
    sizeOf: ({ xml }) => xml.length * 2
  })

  async function current(): Promise<ChosenBuild> {
    const saved = await of.store.getSaved()
    if (!saved) {
      throw new ToolRefused(
        'No build is in use. Begin one with new_build, or ask the player for a build link or code.'
      )
    }
    if (!saved.xml) {
      throw new ToolRefused(
        'The text of the build in use was lost: ask the player to import it again.'
      )
    }
    const kept = (await of.store.listKept()).find((one) => one.current)
    return plainBuild(kept?.label || kept?.name || buildName(saved.build), {
      build: saved.build,
      xml: saved.xml
    })
  }

  async function person(signal: AbortSignal): Promise<ChosenBuild> {
    const now = await of.person()
    if (typeof now === 'string') {
      if (now === 'not-followed' || now === 'not-allowed') {
        of.personMissed?.()
      }
      throw new ToolRefused(NO_PERSON[now])
    }
    const game = await of.game()
    const { spiritLeft, ...withSkills } = wholePerson(now, game, true)
    const measured = await of.measurer.measure(withSkills, signal)
    // Nobody can reserve more Spirit than they have: these are not the skills they use.
    const isOver =
      !('reason' in measured) && (measured.stats.resources.spiritUnreserved ?? 0) + spiritLeft < 0
    const { spiritLeft: _, ...whole } = isOver
      ? wholePerson(now, game, false)
      : { ...withSkills, spiritLeft }
    return { ...whole, of: 'person', name: '', made: [] }
  }

  async function pasted(sessionId: string, which: string): Promise<ChosenBuild> {
    const all = pastedIn(sessionId)
    const [, number] = /^pasted[- ](\d)$/.exec(which) ?? []
    const source = number ? all[Number(number) - 1] : all.at(-1)
    if (!source) {
      throw new ToolRefused(
        all.length === 0
          ? 'The player sent no build link or code in this chat that the app can open. Ask them to paste a Path of Building code, or a link of a build from a site such as pobb.in, poe.ninja or maxroll.gg.'
          : `The player sent ${all.length} here: pasted-1 to pasted-${all.length}.`
      )
    }
    let found = read.get(source)
    if (!found) {
      try {
        found = await (source.startsWith('https:')
          ? of.reader.link(source)
          : of.reader.code(source))
      } catch (error) {
        throw new ToolRefused(
          isPoe2BuildError(error)
            ? `The build the player sent could not be opened (${error.code}).`
            : 'The build the player sent could not be opened now.'
        )
      }
      read.set(source, found)
    }
    return plainBuild(buildName(found.build), found)
  }

  async function attached(sessionId: string, which: string): Promise<ChosenBuild | null> {
    try {
      const found = await attachedBuild(sessionId, which)
      return found && plainBuild(found.name, await found.read())
    } catch (error) {
      throw new ToolRefused(
        error instanceof FileRefused
          ? error.message
          : isPoe2BuildError(error)
            ? `The build in the attached file could not be opened (${error.code}).`
            : 'The build in the attached file could not be opened now.'
      )
    }
  }

  async function kept(written: string): Promise<ChosenBuild> {
    const all = await of.store.listKept()
    const nameOf = (one: (typeof all)[number]): string => one.label || one.name
    // The AI only sees a name as `plainName` leaves it.
    const plain = (name: string): string => plainName(name).toLowerCase()
    const wanted = plain(written)
    const named = all.filter((one) =>
      [one.label, one.name].some((name) => name !== '' && plain(name) === wanted)
    )
    if (named.length > 1) {
      throw new ToolRefused(
        `${named.length} builds in "Minhas builds" ("My builds") are called "${written}". Ask the player to give one of them another name.`
      )
    }
    const [one] = named
    const saved = one && (await of.store.openKept(one.id))
    if (!one || !saved?.xml) {
      const names = all.map(nameOf)
      const near = closest(written, names)
      throw new ToolRefused(
        one
          ? `"${written}" did not open.`
          : `There is no build "${written}". ${names.length > 0 ? `"Minhas builds" ("My builds") has: ${namesToAi(near.length > 0 ? near : names)}.` : '"Minhas builds" ("My builds") is empty.'} Also: "current", "person", "pasted", the name of an attached file or a draft.`
      )
    }
    return plainBuild(nameOf(one), { build: saved.build, xml: saved.xml })
  }

  return async (sessionId: string, written: unknown, signal: AbortSignal): Promise<ChosenBuild> => {
    const which = nameIn(written, 'build')
    const word = which.toLowerCase()
    if (!word || word === 'current') {
      return current()
    }
    if (PERSON_WORDS.has(word)) {
      return person(signal)
    }
    if (/^pasted(?:[- ]\d)?$/.test(word)) {
      return pasted(sessionId, word)
    }
    const inFile = await attached(sessionId, word)
    if (inFile) {
      return inFile
    }
    if (/^draft[- ]?\d+$/.test(word)) {
      const draft = of.drafts.get(sessionId, `draft-${word.replace(/\D/g, '')}`)
      if (!draft) {
        throw new ToolRefused(
          `The app no longer has ${which}. Make it again from the build it began from.`
        )
      }
      return draft
    }
    return kept(which)
  }
}
