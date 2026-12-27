// What the engine would say of what the invented build will ask.
import type {
  AheadLack,
  AheadWhere,
  LiveAhead,
  OwnNumbers,
  SpiritShort
} from '../../../../shared/poe2/live'
import { tellLevel } from './level-news.fixture-data'
import { prepare, type Story } from './pretend-app.fixture-data'
import { PRETEND_BUILD, pretendStats } from './pretend-build.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

export const LACK: AheadLack = {
  what: 'int',
  level: 31,
  stage: null,
  need: 62,
  has: 48,
  by: { gem: 'Despair' },
  points: { count: 2, gives: 10 },
  unsure: false,
  of: 'mine'
}

export const whereFor = (of: AheadLack): AheadWhere => ({
  of,
  rows: [
    {
      slot: 'Ring 1',
      own: {
        name: 'Doom Loop',
        base: 'Sapphire Ring',
        kind: 'ring',
        rarity: 'rare',
        unusable: false
      },
      lines: ['+18 to Intelligence'],
      instead: null,
      gives: 18,
      left: 0
    },
    {
      slot: 'Gloves',
      own: null,
      lines: ['+11 to Intelligence'],
      instead: '+12 to maximum Mana',
      gives: 11,
      left: 3
    }
  ]
})

/** The app only knows all the Spirit there is at the end of the campaign. */
function withSpirit({ asked, has, unsure }: SpiritShort): OwnNumbers {
  const stats = pretendStats({ spec: 1 })
  return {
    status: 'calculated',
    stats: {
      ...stats,
      resources: {
        ...stats.resources,
        spirit: unsure ? null : has,
        spiritReserved: asked,
        spiritUnreserved: unsure ? null : has - asked
      }
    },
    ownPieces: 9,
    unread: [],
    withoutAscendancy: false,
    progress: unsure ? 'unknown' : 'end'
  }
}

export function showAhead(
  story: Story,
  ahead: LiveAhead,
  {
    level = 28,
    where = ahead.next && whereFor(ahead.next)
  }: { level?: number; where?: AheadWhere | null } = {}
): void {
  prepare({ card: null, ...story })
  const { spirit } = ahead
  const { nodes } = PRETEND_BUILD.sets.trees[4]!
  tellLevel(null, level, nodes.slice(0, level - 1))
  pretendAlso({
    poe2Live: {
      ahead: async () => ahead,
      ...(spirit && { numbers: async () => withSpirit(spirit) }),
      whereToGet: async () => where ?? { of: null, rows: [] }
    }
  })
}
