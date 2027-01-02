import { randomBytes } from 'node:crypto'
import {
  DOCUMENT_LIMITS,
  documentReceipt,
  joinDocument,
  partNames,
  readDocument,
  type Problem
} from '../../../shared/poe2/documents'
import { hideStory } from '../../../shared/poe2/documents/hide-story'
import { asData } from '../game-files/file-tools'
import type { FileAnswer } from '../game-files/game-files'
import { isDiskFull } from '../saved-data/held-files'
import { speaksOf } from './asked-of-documents'
import { DELETED, placeFor, type Answer } from './document-place'
import {
  asMarked,
  find,
  inSight,
  keyOf,
  lineOf,
  markOf,
  titlesOf,
  titleWords
} from './document-titles'
import { keepPictures, picturesOf, type AttachedPicture } from './keep-pictures'
import { isGone, type ShelfDocument, type Shelved } from './documents-shelf'
import { HOW_TO_WRITE, spoilersTold } from './how-to-write'
import { looksCut, type Asked } from './read-asked'

export const MOST_DOCUMENTS = 100
/** Sites that take no program reading them: naming one as a source says that it was read. */
const CLOSED_SITES = /https:\/\/(?:[\w-]+\.)*(maxroll\.gg|mobalytics\.gg)\b/i

export const no = (text: string): FileAnswer => ({ text, ok: false })
export const yes = (text: string): FileAnswer => ({ text, ok: true })

const KEEPING_FAILED =
  'NOT KEPT: the app could not write to the disk. Say so in one short sentence; do not try again by yourself.'

const PROBLEM: Readonly<Record<Problem['what'], string>> = {
  'no-title': 'no title: [pagina] Title',
  'no-version': 'no "versao": the page tells the player so. Add the one you checked, or say it',
  'no-source': 'no [fontes]: the page tells the player so. Add the pages you opened, or say it',
  'unknown-piece': 'no such piece, shown as plain cards',
  'empty-piece': 'a piece with nothing in it was left out',
  'bad-link': 'not a web address, left as text',
  'bad-picture':
    'not a picture the app has, left out: a game name, wiki File.png, pintura or anexo',
  'many-parts': `over ${DOCUMENT_LIMITS.goodTabs} parts is too long a menu: join some`,
  'too-much': 'over the limit, the rest was left out',
  outside: 'outside of any piece, left out'
}

const problemsSaid = (problems: readonly Problem[]): readonly string[] =>
  problems
    .slice(0, 8)
    .map(({ what, about }) => `- ${PROBLEM[what]}${about === undefined ? '' : ` ("${about}")`}`)

/** What each action of the tool does and says. The desk calls them one at a time. */
export function answersToTheAi(of: {
  readonly spoilers: () => Promise<boolean>
  readonly put: (all: Map<string, Shelved>, one: Shelved) => Promise<void>
  readonly told: (one: ShelfDocument) => void
  readonly left: (id: string) => void
  readonly now: () => Date
  readonly picture: AttachedPicture
}) {
  const { put, told, left, now, picture } = of
  let stamps = 0

  async function list(all: Map<string, Shelved>): Promise<FileAnswer> {
    const spoilers = await of.spoilers()
    const lines = inSight(all).map((one) => lineOf(one, spoilers))
    return yes(
      [
        lines.length === 0 ? 'There are no pages yet.' : `Pages there are:\n${asData(lines)}`,
        HOW_TO_WRITE,
        spoilersTold(spoilers)
      ]
        .filter(Boolean)
        .join('\n\n')
    )
  }

  async function read(all: Map<string, Shelved>, { id }: Asked): Promise<FileAnswer> {
    const one = find(all, id)
    if (!one || isGone(one) || one.leaving) {
      return no(one ? DELETED : 'There is no such page. Call this tool empty to see them.')
    }
    return yes(
      [
        `The page ${one.id}. To change it, write with this id only the parts asked.`,
        spoilersTold(await of.spoilers()),
        asData(one.text.split('\n'))
      ]
        .filter(Boolean)
        .join('\n')
    )
  }

  async function write(
    all: Map<string, Shelved>,
    asked: Asked,
    chat: string,
    answer: Answer
  ): Promise<FileAnswer> {
    if (asked.text === '') {
      return no(`NOT KEPT: "text" is empty.\n\n${HOW_TO_WRITE}`)
    }
    const part = hideStory(asked.text)
    // The head of a part alone takes that part out; anything else needs something to show.
    const hasParts = partNames(part).length > 0
    if (!hasParts && readDocument(`${part}\n`, true).page === null) {
      return no(`NOT KEPT: the app found no page in it.\n\n${HOW_TO_WRITE}`)
    }
    const place = placeFor(all, asked, chat, answer)
    if ('refused' in place) {
      return no(place.refused)
    }
    const { into } = place
    const own = await keepPictures(part, into?.pictures ?? {}, (written) => picture(chat, written))
    const text = into ? joinDocument(into.text, own.text) : own.text
    if (text.length > DOCUMENT_LIMITS.text) {
      return no(
        `NOT KEPT: a page has at most ${DOCUMENT_LIMITS.text} letters and this one would have ${text.length}. Say it with less, or make another page for the rest.`
      )
    }
    if (!into && inSight(all).length >= MOST_DOCUMENTS) {
      return no(
        `NOT KEPT: there are already ${MOST_DOCUMENTS} pages, the most there can be. Ask the player which one to delete in "Documentos" ("Documents"). Never choose it for them.`
      )
    }
    const { page, problems } = readDocument(text)
    const isCut = asked.more !== true && looksCut(part)
    const isComing = asked.more === true || isCut || page === null
    stamps += 1
    const stamp = `${now().getTime().toString(36)}${stamps.toString(36)}`
    // The parts of one request go back together.
    const goesOn = into !== null && answer.wrote.has(into.id) ? into.before : undefined
    const textBefore = goesOn ? goesOn.text : (into?.text ?? null)
    const pictures = picturesOf(own.pictures, [text, textBefore])
    const one: ShelfDocument = {
      ...into,
      before: {
        text: textBefore,
        stamps: [...(goesOn?.stamps ?? []), stamp]
      },
      id: into?.id ?? newId(all),
      text,
      pictures: Object.keys(pictures).length > 0 ? pictures : undefined,
      state: isComing ? 'making' : 'ready',
      madeAt: now().toISOString(),
      chat
    }
    try {
      await put(all, one)
    } catch (error) {
      console.error('[poe2] a document was not kept', error)
      return no(isDiskFull(error) ? `${KEEPING_FAILED} The disk is full.` : KEEPING_FAILED)
    }
    const times = (answer.wrote.get(one.id) ?? 0) + 1
    answer.wrote.set(one.id, times)
    told(one)
    if (one.leaving) {
      return no(DELETED)
    }
    const closed = CLOSED_SITES.exec(part)?.[1]
    const inPart = isComing ? readDocument(`${part}\n`, true).problems : problems
    const wrong = [
      ...problemsSaid(inPart),
      ...(own.missing.length > 0
        ? [`- no such attached picture, left out: ${own.missing.slice(0, 5).join(', ')}`]
        : []),
      ...(closed
        ? [
            `- ${closed} takes no AI reading it: keep it in [fontes] only if the player gave you its text`
          ]
        : [])
    ]
    return yes(
      [
        documentReceipt({ id: one.id, stamp, title: asMarked(titleWords(text)) }),
        `KEPT in ${one.id}. It has now: ${asData(partNames(text).length > 0 ? partNames(text) : ['only the opening'])}`,
        ...(wrong.length > 0 ? ['To put right in it, with the same id:', ...wrong] : []),
        isCut
          ? 'The text seems cut at the end: write that last part again, whole, with this id.'
          : isComing
            ? 'Now write the next part, with this id. Leave "more" out in the last one.'
            : 'The player sees a card that opens it, with a "Desfazer" ("Undo") button. Answer in one or two sentences, without repeating the page, and say what you did not confirm.'
      ].join('\n')
    )
  }

  async function remove(
    all: Map<string, Shelved>,
    { id }: Asked,
    chat: string,
    answer: Answer
  ): Promise<FileAnswer> {
    const { asked } = answer
    const one = find(all, id)
    if (!one || isGone(one) || one.leaving) {
      return no(
        one ? 'It is already deleted.' : 'There is no such page. Call this tool empty to see them.'
      )
    }
    const named = inSight(all).filter(({ text }) => speaksOf(asked.words, titlesOf(text)))
    const isIt =
      asked.remove === 'all' ||
      (asked.remove === 'one' &&
        !answer.removed &&
        (named.length > 0
          ? named.length === 1 && named[0] === one
          : one.chat === chat || inSight(all).length === 1))
    if (!isIt) {
      return no(
        'NOT DELETED: only the player asks for it, in their own words and saying which page. Tell them in one short sentence that the "Apagar" ("Delete") button is on the page, in "Documentos" ("Documents").'
      )
    }
    answer.removed = true
    // For the rest of this answer, not even as a new page.
    answer.told.add(markOf(keyOf(titleWords(one.text))))
    await put(all, { ...one, leaving: true })
    left(one.id)
    return yes(
      'DELETED. For one minute the player can press "Desfazer" ("Undo") in "Documentos" ("Documents"). Say it in one short sentence.'
    )
  }

  return { list, read, write, remove }
}

function newId(all: Map<string, Shelved>): string {
  for (;;) {
    const id = `doc-${randomBytes(4).toString('hex')}`
    if (!all.has(id)) {
      return id
    }
  }
}
