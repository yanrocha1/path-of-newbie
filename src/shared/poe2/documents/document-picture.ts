import { readWords, splitParts, sayWords } from './document-words'
import type { Picture } from './document-types'
import { fold } from './document-names'

/** The wiki's own names: letters, numbers and a few signs. Anything else could lead out of its folder. */
const WIKI_FILE = /^[A-Za-z0-9][A-Za-z0-9_'(),-]{0,110}\.(?:png|jpe?g|webp)$/i
const FILE_PAGE =
  /^(?:https:\/\/(?:www\.)?poe2wiki\.net\/(?:wiki\/|w\/index\.php\?title=))?(?:File|Arquivo|Ficheiro):/i
/** What the app writes in the place of "1" once the picture is kept. */
const KEPT = /^img-[0-9a-f]{12}$/
const ATTACHED = /^(?:[1-9]\d?|attached-[0-9a-f]{8}|img-[0-9a-f]{12})$/i

const KINDS: Readonly<Record<string, Picture['from']>> = {
  wiki: 'wiki',
  poe2wiki: 'wiki',
  pintura: 'painting',
  painting: 'painting',
  anexo: 'attached',
  anexada: 'attached',
  attached: 'attached',
  attachment: 'attached'
}

export function wikiFile(written: string): string | null {
  const name = written.replace(FILE_PAGE, '').trim().replaceAll('%27', "'").replace(/\s+/g, '_')
  return WIKI_FILE.test(name) ? name.charAt(0).toUpperCase() + name.slice(1) : null
}

export const isKeptPicture = (name: string): boolean => KEPT.test(name)

function pictureIn(written: string): Pick<Picture, 'from' | 'name'> | null {
  const text = written.replace(/[{}[\]`*"]/g, '').trim()
  const isPage = FILE_PAGE.test(text)
  if (isPage || /^https?:/i.test(text)) {
    const name = isPage ? wikiFile(text) : null
    return name ? { from: 'wiki', name } : null
  }
  const [, first = '', rest = ''] = /^(\p{L}[\p{L}\d]*)(?:\s*:\s*|\s+|$)(.*)$/u.exec(text) ?? []
  const from = KINDS[fold(first)]
  const name = rest.trim()
  if (from === 'wiki') {
    const file = wikiFile(name)
    return file ? { from, name: file } : null
  }
  if (/^attached-[0-9a-f]{8}$/i.test(text)) {
    return { from: 'attached', name: text.toLowerCase() }
  }
  if (from === 'attached') {
    return name === '' || ATTACHED.test(name) ? { from, name: name.toLowerCase() || '1' } : null
  }
  if (from === 'painting' && name) {
    return { from, name: name.slice(0, 60) }
  }
  const file = /\.(?:png|jpe?g|webp)$/i.test(text) ? wikiFile(text) : null
  return file
    ? { from: 'wiki', name: file }
    : text
      ? { from: 'name', name: text.slice(0, 80) }
      : null
}

/** `name | what it shows`. Null for an address, or anything that is no picture of ours. */
export function readPicture(value: string): Picture | null {
  const [written = '', ...rest] = splitParts(value)
  const picture = pictureIn(written.replaceAll('||', ''))
  const caption = readWords(rest.join(' ').slice(0, 200))
  // A caption that hides a name says that the picture shows it.
  const spoiler = written.includes('||') || caption.some(({ kind }) => kind === 'spoiler')
  return picture && { ...picture, caption, spoiler }
}

/** What the wiki's pictures may be named after without telling the story: mechanics, and the parts of
 *  the game's own windows. */
const PLAIN = new Set(
  `abyss ailment amulet and arcane armour art atlas atlases aura bar base bench belt body boots bow breach buff
  campfire charge charm chart charts chest corruption craft crafting crossbow currency curse damage defence
  delirium diagram disenchant dodge energy equipment essence evasion example expedition flask focus gem gems
  gloves gold guide helmet icon in interface inventory item items jewel key level life list mana map
  mechanic menu modifier of omen panel passive points precursor quality quiver reforging ring ritual roll
  rune runes salvage screen shield skill skills socket sockets spear spirit staff stash strongbox
  support tablet the trade tree ui uncut wand waystone waystones weapon window`.split(/\s+/)
)

/** Nobody looked at it, so without spoilers it shows only when its own name proves what it is. */
export function isPlainWikiFile(file: string, isKnown: (name: string) => boolean): boolean {
  const words = file.replace(/\.\w+$/, '').replaceAll('_', ' ')
  const item = /^(.+) (?:inventory|skill|currency)[ -]icon$/i.exec(words)?.[1]
  return (
    (item !== undefined && isKnown(item)) ||
    words
      .toLowerCase()
      .split(/[\s'(),-]+/)
      .every((word) => word === '' || /^\d+$/.test(word) || PLAIN.has(word))
  )
}

export const captionOf = ({ caption }: Picture): string => sayWords(caption, null)
