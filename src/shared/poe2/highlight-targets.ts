/** The inventory's places, by the piece's role and never by the item in it. */
export const ITEM_SLOTS = [
  'weapon',
  'offhand',
  'helmet',
  'body',
  'gloves',
  'boots',
  'belt',
  'amulet',
  'ring1',
  'ring2',
  'lifeFlask',
  'manaFlask',
  'charm1',
  'charm2',
  'charm3'
] as const

export const STATS = ['life', 'shield', 'damage', 'fire', 'cold', 'lightning', 'chaos'] as const

export type ItemSlot = (typeof ITEM_SLOTS)[number]
export type StatId = (typeof STATS)[number]

/** One id for the words in the answer and the piece on the screen. */
export type HighlightTarget =
  | `item:${ItemSlot}`
  | `stat:${StatId}`
  | `gem:${string}`
  | `tree:${string}`
  | `atlas:${string}`
  | `offer:${string}`

type Named = Readonly<Record<string, string>>

/** The example build's gems and next points; the build engine will list the real ones. The atlas
 *  ones say only their place in the route: a name or a bonus can hint at the game's content. */
export const EXAMPLE_POINTS: { gem: Named; tree: Named; atlas: Named } = {
  gem: {
    'essence-drain': 'Essence Drain',
    contagion: 'Contagion',
    despair: 'Despair',
    'withering-presence': 'Withering Presence',
    convalescence: 'Convalescence'
  },
  tree: { '62436': 'Energy Shield, +15% maximum', '3215': 'Melding, +40% shield' },
  atlas: {
    '1621': '3rd point of the route',
    '10745': '4th point',
    '53033': '5th point'
  }
}

const TARGETS: readonly HighlightTarget[] = [
  ...ITEM_SLOTS.map((slot) => `item:${slot}` as const),
  ...STATS.map((stat) => `stat:${stat}` as const),
  ...Object.keys(EXAMPLE_POINTS.gem).map((id) => `gem:${id}` as const),
  ...Object.keys(EXAMPLE_POINTS.tree).map((id) => `tree:${id}` as const)
]

export type MarkFinder = (written: string) => HighlightTarget | null

/** An AI may change the capitals or leave the kind out: `chaos` for `stat:chaos`. */
export function markFinder(targets: readonly HighlightTarget[]): MarkFinder {
  const bySpelling = new Map<string, HighlightTarget>()
  for (const target of targets) {
    const full = target.toLowerCase()
    const short = full.slice(full.indexOf(':') + 1)
    bySpelling.set(full, target)
    // A gem of the player's build may share its name with an earlier piece.
    if (!bySpelling.has(short)) {
      bySpelling.set(short, target)
    }
  }
  return (written) => bySpelling.get(written.toLowerCase()) ?? null
}

/** The example's pieces. What is for sale is not here: the AI gives it as a button, and no screen lists
 *  it. Nor is the Atlas, whose tab is hidden. */
export const findMarkTarget = markFinder(TARGETS)

/** The pieces of an imported build. Its tree and Atlas are not drawn yet, so nothing points there. */
export function findBuildTarget(pieces: {
  items: readonly ItemSlot[]
  stats: readonly StatId[]
  gems: readonly string[]
}): MarkFinder {
  return markFinder([
    ...pieces.items.map((slot) => `item:${slot}` as const),
    ...pieces.stats.map((stat) => `stat:${stat}` as const),
    ...pieces.gems.map((id) => `gem:${id}` as const)
  ])
}

const MY_BUILDS = /\]\([ \t]*<?poe2:my-builds>?[ \t]*\)/i

/** The answer asks the player to pick a build. The app shows the list; the AI never sees it. */
export function offersBuilds(answer: string): boolean {
  return MY_BUILDS.test(answer)
}

export const MY_BUILDS_INSTRUCTIONS =
  '- When the player wants to use, open or switch to a build, call use_build: this same conversation goes on with it. list_builds shows the ones they keep. Only when you cannot tell which build or file they mean, write [the builds on your PC](poe2:my-builds) once, with those words in their language: the app shows under your answer the builds saved on this PC for them to pick. Never ask them to carry a summary to another conversation.'

const HOW_TO_MARK = [
  '- When you point at a piece of the build on their screen, mark its words as [words](poe2:target). The app shows a number there and lights the piece.',
  '  Example: Start with your [chaos resistance](poe2:stat:chaos), then the [first ring](poe2:item:ring1).'
]

/** For an imported build the targets are written beside each piece in its data. */
export function buildMarkInstructions(): string {
  return [
    ...HOW_TO_MARK,
    `  Mark at most 3 pieces per answer, only those that matter, and never explain the mark. Use only the "target" values in the build data, and stat: with one of ${STATS.join(', ')}.`
  ].join('\n')
}

/** Teaches the mark: an ordinary Markdown link, which every AI already writes. */
export function markInstructions(): string {
  const listed = (points: Named): string =>
    Object.entries(points)
      .map(([id, name]) => `${id} (${name})`)
      .join('; ')
  return [
    ...HOW_TO_MARK,
    '  Mark at most 3 pieces per answer, only those that matter. Use only these targets, never another, and never explain the mark:',
    `  item: ${ITEM_SLOTS.join(', ')}`,
    `  stat: ${STATS.join(', ')}`,
    `  gem: ${listed(EXAMPLE_POINTS.gem)}`,
    `  tree: ${listed(EXAMPLE_POINTS.tree)}`
  ].join('\n')
}
