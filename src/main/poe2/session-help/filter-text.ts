import { createHash } from 'node:crypto'
import type { Keepable } from '../../../shared/poe2/session-help/filter-steps'
import { familyOf, type BaseList } from './base-list'
import { cleaningBlocks, keptBlocks, type Cleaning } from './filter-cuts'
import { namedIn } from './filter-family'
import { sureBlock, SURE_CLASSES } from './filter-rules'
import type { Wanted } from './wanted-pieces'

// The game goes from the top down and stops at the first block that fits, so ours come first. Every
// block goes through `sureBlock`: what the game might not know is left out, never risked.

const LINE = '\r\n'
const MARK = '# path-of-newbie '

const names = (all: readonly string[]): string =>
  [...new Set(all)]
    .toSorted()
    .map((name) => `"${name}"`)
    .join(' ')

const LOOK = {
  unique: [
    'SetFontSize 45',
    'SetTextColor 255 244 230 255',
    'SetBorderColor 255 150 80 255',
    'SetBackgroundColor 132 52 16 250',
    'PlayAlertSound 3 220',
    'PlayEffect Orange',
    'MinimapIcon 0 Orange Star'
  ],
  base: [
    'SetFontSize 42',
    'SetTextColor 255 232 210 255',
    'SetBorderColor 244 132 66 255',
    'SetBackgroundColor 84 34 12 245',
    'PlayAlertSound 2 180',
    'PlayEffect Orange Temp',
    'MinimapIcon 1 Orange Diamond'
  ],
  like: [
    'SetFontSize 38',
    'SetBorderColor 214 116 60 255',
    'SetBackgroundColor 44 22 12 235',
    'MinimapIcon 2 Orange Circle'
  ]
} as const

type Block = { readonly conditions: readonly string[]; readonly look: readonly string[] }

const written = (blocks: readonly Block[], bases: BaseList): string[] => [
  ...new Set(
    blocks.flatMap(
      ({ conditions, look }) => sureBlock(conditions, look, (name) => bases.has(name)) ?? []
    )
  )
]

/** By name, and not by level or defences: names are what filters in use are made of. */
function likeIt({ goal, likeFrom }: Wanted, bases: BaseList): Block[] {
  if (likeFrom === null) {
    return []
  }
  const isAnyOfThem = likeFrom === 0 && goal.defence === null
  const family = familyOf(bases, goal).filter(({ level }) => level >= likeFrom)
  return [
    {
      conditions: [
        `Class == "${goal.itemClass}"`,
        'Rarity Magic Rare',
        ...(isAnyOfThem ? [] : [`BaseType == ${names(family.map(({ name }) => name))}`])
      ],
      look: LOOK.like
    }
  ]
}

/** What the build still looks for, the most certain first. */
export function wantedBlocks(wanted: readonly Wanted[], bases: BaseList): string[] {
  const basesOf = (isUnique: boolean): string =>
    names(
      wanted.flatMap((one) => (one.lacksBase && one.isUnique === isUnique ? one.goal.name : []))
    )
  const exact: readonly Block[] = [
    { conditions: ['Rarity Unique', `BaseType == ${basesOf(true)}`], look: LOOK.unique },
    { conditions: ['Rarity Normal Magic Rare', `BaseType == ${basesOf(false)}`], look: LOOK.base }
  ]
  return written([...exact, ...wanted.flatMap((one) => likeIt(one, bases))], bases)
}

/** What is worn; of charms and flasks even the plain ones may help. */
const WORN = SURE_CLASSES.filter(
  (one) => !['Charms', 'Life Flasks', 'Mana Flasks', 'Stackable Currency'].includes(one)
)

/** For who has no filter: it hides nothing, and only makes smaller what almost never helps. */
export function simpleFilter(bases: BaseList): string {
  const worn = `Class == ${names(WORN)}`
  const blocks: readonly Block[] = [
    {
      conditions: ['Rarity Unique'],
      look: ['SetFontSize 42', 'SetBorderColor 175 96 37 255', 'MinimapIcon 1 Brown Star']
    },
    {
      conditions: ['Class == "Stackable Currency"'],
      look: ['SetFontSize 40', 'SetBorderColor 170 158 130 255']
    },
    { conditions: ['Rarity Rare', worn], look: ['SetFontSize 34'] },
    { conditions: ['Rarity Magic', worn, 'AreaLevel >= 20'], look: ['SetFontSize 28'] },
    { conditions: ['Rarity Normal', worn, 'AreaLevel >= 12'], look: ['SetFontSize 22'] }
  ]
  return written(blocks, bases).join(LINE + LINE)
}

const digest = (text: string): string => createHash('sha256').update(text).digest('hex')

/** The first line says what the rest was when the app wrote it. */
const signed = (text: string): string => `${MARK}${digest(text)}${LINE}${text}`

/** Whether the app wrote this and nobody changed it since: only then may it be replaced or erased. */
export function isOurs(text: string): boolean {
  const end = text.indexOf(LINE)
  return end > 0 && text.slice(0, end) === `${MARK}${digest(text.slice(end + LINE.length))}`
}

const HEAD = [
  '# Made by the Path of Newbie app, which writes it again as you go on. / Feito pelo app Path of Newbie, que o refaz conforme voce avanca.',
  '# To change your loot filter, change your own file. / Para mudar o seu filtro, mude o seu arquivo.'
]
const SIMPLE_UNDER = '# Simple filter / Filtro simples'
const OWN_UNDER = '# Your own filter / O seu filtro'

const composed = (blocks: readonly string[], under: string | null, bases: BaseList): string =>
  signed(
    [
      ...HEAD,
      ...blocks,
      under === null ? SIMPLE_UNDER : OWN_UNDER,
      under ?? simpleFilter(bases),
      ''
    ].join(LINE + LINE)
  )

/** The app's own file with another filter under what the app had put in it, for when nobody knows who
 *  plays. What the new one shows for what it is stops being hidden. Null when it is not the app's. */
export function withUnder(ours: string, under: string | null, bases: BaseList): string | null {
  const all = isOurs(ours) ? ours.split(LINE + LINE) : []
  const end = all.findIndex((one) => one === SIMPLE_UNDER || one === OWN_UNDER)
  if (end === -1) {
    return null
  }
  const isNamed = namedIn(under ?? '')
  const blocks = all.slice(0, end).flatMap((block) => {
    if (!block.startsWith(`Hide${LINE}`)) {
      return block.startsWith(`Show${LINE}`) ? [block] : []
    }
    const rarity = /^ {4}Rarity (\w+)/m.exec(block)?.[1] ?? 'Normal'
    const line = /^ {4}BaseType == (.*)$/m.exec(block.replaceAll('\r', ''))?.[1] ?? ''
    const kept = (line.match(/"[^"]+"/g) ?? []).filter(
      (name) => !isNamed(name.slice(1, -1), rarity)
    )
    return kept.length > 0 ? [block.replace(line, () => kept.join(' '))] : []
  })
  return composed(blocks, under, bases)
}

/** `under`: the person's own filter as it is in their file, or null for the app's simple one. */
export function filterText(
  wanted: readonly Wanted[],
  under: string | null,
  bases: BaseList,
  /** What the person said never to hide, and how much to hide; null hides nothing. */
  { keep = [], cleaning = null }: { keep?: readonly Keepable[]; cleaning?: Cleaning | null } = {}
): string {
  return composed(
    [
      ...wantedBlocks(wanted, bases),
      ...keptBlocks(keep, bases),
      ...(cleaning ? cleaningBlocks(cleaning, bases, namedIn(under ?? '')) : [])
    ],
    under,
    bases
  )
}
