import names from '../build/game-names.json'
import { classNameId } from '../class-names'
import { campaignNameIn } from '../leveling/spoiler-names'
import { readWords, splitParts, sayWords } from './document-words'
import type { Picture, Words } from './document-types'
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

let english: ReadonlySet<string> | null = null
function isGameName(name: string): boolean {
  english ??= new Set([...names.gems, ...names.bases, ...names.uniques].map(fold))
  return english.has(fold(name))
}

/** What piles up is not in that list; its names say what it is. */
const PILES =
  /\b(?:Orb|Essence|Rune|Catalyst|Omen|Shard|Soul Core|Waystone|Idol|Alloy|Ore|Reliquary Key)\b/
const LITTLE = new Set(
  'a an and as at by com da das de do dos e em for from in na no o of on or para the to with'.split(
    ' '
  )
)
/** As the game writes a name: "Rune of the Prism", and not "o mapa fica escuro". */
const isWrittenAsName = (text: string): boolean =>
  /^[\p{Lu}\d]/u.test(text) &&
  !/[.!?;,:]$/.test(text) &&
  text.split(/\s+/).every((word) => LITTLE.has(word) || /^[\p{Lu}\d('’]/u.test(word))

const isSure = ({ from, name }: Pick<Picture, 'from' | 'name'>): boolean =>
  from !== 'name' || isGameName(name) || (isWrittenAsName(name) && PILES.test(name))

/** An address or a file: it was asked for as a picture, even when it cannot be one here. */
const REQUEST =
  /^(?:\p{L}+[\s:]+)?(?:(?:https?|data|file):|[a-z]:\\|\.{1,2}[/\\]|\S+[/\\]\S+$)|\.(?:png|jpe?g|webp|gif|svg|avif|bmp)(?:[?#]\S*)?$/iu

/** Nothing else it could mean. */
export function asksForPicture(value: string): boolean {
  const picture = readPicture(value)
  const [written = ''] = splitParts(value)
  return picture ? isSure(picture) : REQUEST.test(written.replaceAll('||', '').trim())
}

export const readCaption = (value: string): Words =>
  readWords(splitParts(value).slice(1).join(' ').slice(0, 200))

/** `name | what it shows`. Null for an address, a sentence, or anything that is no picture of ours. */
export function readPicture(value: string): Picture | null {
  const [written = ''] = splitParts(value)
  const picture = pictureIn(written.replaceAll('||', ''))
  if (picture?.from === 'name' && !isGameName(picture.name) && !isWrittenAsName(picture.name)) {
    return null
  }
  if (
    picture?.from === 'painting' &&
    picture.name.split(/\s+/).length > 2 &&
    !isWrittenAsName(picture.name)
  ) {
    return null
  }
  const caption = readCaption(value)
  // A caption that hides a name says that the picture shows it.
  const spoiler = written.includes('||') || caption.some(({ kind }) => kind === 'spoiler')
  return picture && { ...picture, caption, spoiler }
}

/** What the wiki's pictures may be named after without telling the story: mechanics, numbers, kinds of
 *  piece and the parts of the game's own windows. A word that could be of a boss or a place stays out. */
const PLAIN = new Set(
  `abyss abyssal active ailment ailments amulet amulets and anoint anointing arcane area armor armour armours arrow
  arrows art ascendancies ascendancy atlas atlases attack attribute attributes augment augmentation aura
  auras axe axes bar base bases basic belt belts bench bleed bleeding block body bolt bolts bonus boots bow
  bows box breach breaches breachstone buckler bucklers buff buffs button buttons by campfire cast catalyst
  catalysts chance character charge charges charm charms chart charts chest chests chill class classes claw
  claws cold combo comparison cooldown corrupted corruption cost craft crafting crit critical crossbow
  crossbows currency curse curses dagger daggers damage debuff defence defences delirious delirium desecrated
  dexterity diagram disenchant distilled dodge drop drops effect effects electrocute electrocution elemental
  emotion emotions empty endurance energy equipment equipped essence essences evade evasion example examples
  exceptional expedition experience explosive explosives explicit filter fire flail flails flask flasks focus
  foci for formula fragment fragments freeze frenzy from gear gem gems gloves gold graph grid guide health
  helmet helmets hideout highlighted hit hover hud icon icons ignite image implicit in increased infographic
  intelligence interface inventory item items jewel jewels key keys keystone keystones large layout legend
  level levels life lightning limit lineage list logbook logbooks loot mace maces magic mana map maps mark
  market max maximum mechanic mechanics medium menu menus minimap mod modifier modifiers mods new node nodes
  normal notable notables of off omen omens on option options orb orbs overview page panel panels passive
  passives penetration physical pin points poison power precursor prefix prefixes preview price prices
  progress progression quality quarterstaff quarterstaves quiver quivers radius random range rare rarities
  rarity recipe recombinator reduced reforging remnant remnants requirement requirements reservation resistance
  resistances respec reward rewards ring rings ritual roll rolls rune runes s salvage scaling sceptre sceptres
  screen screenshot search selected selection settings shield shields shock shop shrine shrines skill skills
  slot slots small socket socketed sockets spear spears speed spell spells spirit splinter splinters staff
  stash stat stats stave staves strength strongbox strongboxes stun suffix suffixes support supports sword
  swords tab table tablet tablets tabs tag tags talisman talismans the tier tiers tile tiles to tooltip
  tooltips tower towers trade trap tree types type ui uncut unidentified unique uniques used using vendor
  verisium view wand wands ward waystone waystones weapon weapons weight weights wheel window windows with
  x`.split(/\s+/)
)
const isPlainWord = (word: string): boolean =>
  /^(?:[a-z]?\d+[a-z]?)?$/.test(word) || PLAIN.has(word)

/** Nobody looked at it, so without spoilers it shows only when its own name proves what it is: a piece,
 *  gem or class the app knows, or only words that tell nothing. */
export function isPlainWikiFile(file: string, isKnown: (name: string) => boolean): boolean {
  const words = file.replace(/\.\w+$/, '').replaceAll('_', ' ')
  const item = /^(.+) (?:inventory|skill|currency)[ -]icon$/i.exec(words)?.[1]
  if (
    item !== undefined &&
    (isKnown(item) || PILES.test(item)) &&
    campaignNameIn(item, [...names.uniques, ...names.bases, ...names.gems]) === null
  ) {
    return true
  }
  // The words alone may be harmless, and together the name of a place.
  if (campaignNameIn(words) !== null) {
    return false
  }
  const all = words.split(/[\s'(),-]+/).filter(Boolean)
  const arePlain = (some: readonly string[]): boolean =>
    some.every((word) => isPlainWord(word.toLowerCase()))
  const isNamed = (name: string): boolean => isKnown(name) || classNameId(name) !== null
  return (
    arePlain(all) ||
    words
      .split(' ')
      .some(
        (_, at, each) => at > 0 && isNamed(each.slice(0, at).join(' ')) && arePlain(each.slice(at))
      )
  )
}

export const captionOf = ({ caption }: Picture): string => sayWords(caption, null)
