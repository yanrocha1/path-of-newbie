import type { PictureKey } from '../../../../../shared/poe2/game-pictures'
import { classNameId } from '../../../../../shared/poe2/class-names'
import { artFor, type ArtChoice, type CharacterClass } from '../../art/class-art'
import inter from '../../assets/Inter.ttf?inline'
import loraItalic from '../../assets/Lora-Italic.ttf?inline'
import lora from '../../assets/Lora.ttf?inline'
import { askPicture } from '../../pictures/picture-door'
import { readKept, type KeptDocument } from '../documents-store'
import { isScene, type PaintingId } from '../page/paintings'
import {
  documentFile,
  documentFileName,
  wantsOf,
  type FileChoices,
  type FileParts,
  type FileWants
} from './document-file'

/** The app's own paintings. Each is only read by the file that takes it. */
const PAINTINGS = import.meta.glob<string>(
  ['../../assets/classes/*.webp', '../../assets/paintings/*.webp'],
  { query: '?inline', import: 'default' }
)
/** Main refuses a file larger than 40 million letters; the fonts and paintings take a few. */
const MOST_PICTURE_LETTERS = 24_000_000
/** What the site does not give in this time stays out, and the person gets the file. */
const LONGEST_WAIT_MS = 15_000

async function paintingsFor(wants: FileWants): Promise<FileParts['paintings']> {
  const found: Partial<Record<PaintingId, string>> = {}
  await Promise.all(
    [...wants.paintings].map(async (id) => {
      const folder = isScene(id) ? 'paintings' : 'classes'
      const painting = await PAINTINGS[`../../assets/${folder}/${id}.webp`]?.()
      if (painting) {
        found[id] = painting
      }
    })
  )
  return found
}

/** Most are already at hand: the page was on the screen. */
async function picturesFor(wants: FileWants): Promise<FileParts['pictures']> {
  const found: Partial<Record<PictureKey, string>> = {}
  let size = 0
  let isOver = false
  const all = Promise.all(
    wants.pictures.map(async (keys) => {
      for (const key of keys) {
        const address = found[key] ?? (isOver ? null : await askPicture(key))
        if (address) {
          if (!isOver && !found[key] && size + address.length <= MOST_PICTURE_LETTERS) {
            size += address.length
            found[key] = address
          }
          return
        }
      }
    })
  )
  await Promise.race([all, new Promise((done) => setTimeout(done, LONGEST_WAIT_MS))])
  isOver = true
  return { ...found }
}

export async function documentToFile(
  document: KeptDocument,
  asked: Omit<FileChoices, 'art'> & {
    readonly art: ArtChoice
    readonly mine: CharacterClass | null
  }
): Promise<{ readonly name: string; readonly html: string }> {
  const { page } = readKept(document)
  if (!page) {
    throw new Error('there is no page in it')
  }
  const { art, mine, ...choices } = asked
  const about = classNameId(page.className) ? { className: page.className } : mine
  const chosen = { ...choices, art: artFor(art, about) }
  const wants = wantsOf(page, chosen)
  const [paintings, pictures] = await Promise.all([
    art === 'off' ? {} : paintingsFor(wants),
    picturesFor(wants)
  ])
  const parts = {
    fonts: { inter, lora, loraItalic },
    paintings,
    pictures,
    own: document.pictures ?? {}
  }
  return {
    name: documentFileName(page),
    html: documentFile(page, chosen, parts, document.madeAt)
  }
}

/** The system asks where to put it. Null when the person closed that window. */
export async function saveDocument(
  ...asked: Parameters<typeof documentToFile>
): Promise<string | null> {
  return (await window.api.poe2Documents.save(await documentToFile(...asked))).saved
}
