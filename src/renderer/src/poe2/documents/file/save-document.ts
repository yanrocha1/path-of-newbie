import { classNameId } from '../../../../../shared/poe2/class-names'
import { artFor, type ArtChoice } from '../../art/class-art'
import inter from '../../assets/Inter.ttf?inline'
import loraItalic from '../../assets/Lora-Italic.ttf?inline'
import lora from '../../assets/Lora.ttf?inline'
import { readKept, type KeptDocument } from '../documents-store'
import { fileOfText, type FileChoices } from './document-file'

/** The app's own paintings, never the game's art. Each is only read by the file that takes it. */
const PAINTINGS = import.meta.glob<string>('../../assets/classes/*.webp', {
  query: '?inline',
  import: 'default'
})

async function paintingOf(document: KeptDocument, choice: ArtChoice): Promise<string | null> {
  const className = readKept(document).page?.className
  const id = classNameId(className) && artFor(choice, { className })
  return (await (id && PAINTINGS[`../../assets/classes/${id}.webp`]?.())) || null
}

export async function documentToFile(
  document: KeptDocument,
  choices: FileChoices & { readonly art: ArtChoice }
): Promise<{ readonly name: string; readonly html: string }> {
  const parts = { fonts: { inter, lora, loraItalic }, art: await paintingOf(document, choices.art) }
  const file = fileOfText(document.text, choices, parts, document.madeAt)
  if (!file) {
    throw new Error('there is no page in it')
  }
  return file
}

/** The system asks where to put it. Null when the person closed that window. */
export async function saveDocument(
  ...asked: Parameters<typeof documentToFile>
): Promise<string | null> {
  return (await window.api.poe2Documents.save(await documentToFile(...asked))).saved
}
