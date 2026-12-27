/** What a point or a line is for the person: theirs, the next ones, wanted later, or neither. */
export type ArtState = 'on' | 'next' | 'later' | 'off'

/** One stroke over the other, the widest first. Widths are in the tree's own units. */
export type LineLook = readonly { readonly width: number; readonly color: string }[]

/** The colours across the game's own line drawings (Character and CharacterAscendancy orbits). */
const LOOKS: Record<'tree' | 'ascendancy', Record<ArtState, LineLook>> = {
  tree: {
    off: [
      { width: 13, color: '#5e5846' },
      { width: 8, color: '#0c0b05' },
      { width: 4, color: '#2c200e' }
    ],
    later: [
      { width: 13, color: '#5f7d92' },
      { width: 8, color: '#0b1014' },
      { width: 4, color: '#91b6d0' }
    ],
    next: [
      { width: 14, color: '#b8a458' },
      { width: 9, color: '#483e06' },
      { width: 6, color: '#ffc58f' }
    ],
    on: [
      { width: 34, color: '#a07b3f4d' },
      { width: 18, color: '#8e5d24' },
      { width: 14, color: '#ffd785' },
      { width: 9, color: '#5f4509' },
      { width: 6, color: '#fffdf7' }
    ]
  },
  ascendancy: {
    off: [
      { width: 24, color: '#101010cc' },
      { width: 12, color: '#4a463b' },
      { width: 7, color: '#040302' }
    ],
    later: [
      { width: 24, color: '#101010cc' },
      { width: 12, color: '#5f7d92' },
      { width: 5, color: '#91b6d0' }
    ],
    next: [
      { width: 24, color: '#4b3422cc' },
      { width: 14, color: '#887343' },
      { width: 6, color: '#ffc58f' }
    ],
    on: [
      { width: 30, color: '#4b342299' },
      { width: 18, color: '#6b5536' },
      { width: 12, color: '#b9a25e' },
      { width: 6, color: '#f3f3b9' }
    ]
  }
}

export const lineLook = (state: ArtState, of: 'tree' | 'ascendancy' = 'tree'): LineLook =>
  LOOKS[of][state]
