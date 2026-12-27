import { isToldIn, isWideMoment, moveOnce, type Frames } from './motion'

/** The few symbols that come alive. Each moves as what it stands for; the rest of the app's stay still. */
export const GESTURES = ['life', 'shield', 'mana', 'spirit', 'damage', 'heat', 'unique'] as const
export type Gesture = (typeof GESTURES)[number]

/** What moves inside `[data-gesture]`: the symbol itself, and the layers of light of `SymbolLight`. */
const PARTS = {
  symbol: '.living > svg',
  glow: '.symbol-light > .glow',
  fill: '.symbol-light > .fill',
  core: '.symbol-light > .fill > b'
} as const

type Movement = {
  duration: number
  parts: Partial<Record<keyof typeof PARTS, Frames>>
}

const MOVEMENTS: Record<Gesture, Movement> = {
  // A calm heart: two beats, each a strong one and a soft one.
  life: {
    duration: 1900,
    parts: {
      symbol: [
        { transform: 'none' },
        { transform: 'scale(1.09)', offset: 0.09 },
        { transform: 'scale(1.01)', offset: 0.19 },
        { transform: 'scale(1.05)', offset: 0.27 },
        { transform: 'none', offset: 0.45 },
        { transform: 'none', offset: 0.5 },
        { transform: 'scale(1.08)', offset: 0.59 },
        { transform: 'scale(1.01)', offset: 0.69 },
        { transform: 'scale(1.04)', offset: 0.77 },
        { transform: 'none' }
      ],
      glow: [
        { opacity: 0, transform: 'scale(0.8)' },
        { opacity: 0.9, transform: 'scale(1)', offset: 0.1 },
        { opacity: 0.45, transform: 'scale(0.92)', offset: 0.19 },
        { opacity: 0.7, transform: 'scale(1)', offset: 0.28 },
        { opacity: 0.12, transform: 'scale(0.85)', offset: 0.5 },
        { opacity: 0.8, transform: 'scale(1)', offset: 0.6 },
        { opacity: 0.4, transform: 'scale(0.92)', offset: 0.69 },
        { opacity: 0.6, transform: 'scale(1)', offset: 0.78 },
        { opacity: 0, transform: 'scale(0.85)' }
      ],
      fill: [
        { opacity: 0 },
        { opacity: 0.95, offset: 0.1 },
        { opacity: 0.5, offset: 0.19 },
        { opacity: 0.8, offset: 0.28 },
        { opacity: 0.25, offset: 0.5 },
        { opacity: 0.9, offset: 0.6 },
        { opacity: 0.45, offset: 0.69 },
        { opacity: 0.7, offset: 0.78 },
        { opacity: 0 }
      ]
    }
  },
  // Light crosses the metal from side to side.
  shield: {
    duration: 850,
    parts: {
      fill: [
        { opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { opacity: 1, offset: 0.85 },
        { opacity: 0 }
      ],
      core: [
        { transform: 'translateX(25%) skewX(-18deg)' },
        { transform: 'translateX(300%) skewX(-18deg)' }
      ]
    }
  },
  // It fills up, sways and settles.
  mana: {
    duration: 1900,
    parts: {
      fill: [
        { opacity: 0 },
        { opacity: 1, offset: 0.08 },
        { opacity: 1, offset: 0.68 },
        { opacity: 0 }
      ],
      core: [
        { transform: 'translateY(70%) rotate(-9deg)' },
        { transform: 'translateY(42%) rotate(8deg)', offset: 0.3 },
        { transform: 'translateY(24%) rotate(-5deg)', offset: 0.5 },
        { transform: 'translateY(20%) rotate(2deg)', offset: 0.7 },
        { transform: 'translateY(20%)' }
      ],
      glow: [
        { opacity: 0 },
        { opacity: 0, offset: 0.3 },
        { opacity: 0.6, offset: 0.62 },
        { opacity: 0 }
      ]
    }
  },
  // A light halo opens around it while it floats a little.
  spirit: {
    duration: 1900,
    parts: {
      symbol: [
        { transform: 'none' },
        { transform: 'translateY(-5%)', offset: 0.45 },
        { transform: 'none' }
      ],
      glow: [
        { opacity: 0, transform: 'scale(0.5)' },
        { opacity: 0.85, transform: 'scale(0.82)', offset: 0.35 },
        { opacity: 0, transform: 'scale(1.12)' }
      ],
      fill: [{ opacity: 0 }, { opacity: 0.7, offset: 0.4 }, { opacity: 0 }]
    }
  },
  // Light runs up the blade and sparks at the tip.
  damage: {
    duration: 800,
    parts: {
      fill: [
        { opacity: 0 },
        { opacity: 1, offset: 0.1 },
        { opacity: 1, offset: 0.38 },
        { opacity: 0, offset: 0.5 },
        { opacity: 0 }
      ],
      core: [
        { transform: 'none' },
        { transform: 'translateX(263%)', offset: 0.42 },
        { transform: 'translateX(263%)' }
      ],
      glow: [
        { opacity: 0, transform: 'scale(0.2)' },
        { opacity: 0, transform: 'scale(0.2)', offset: 0.34 },
        { opacity: 1, transform: 'scale(1) rotate(20deg)', offset: 0.52 },
        { opacity: 0, transform: 'scale(0.4) rotate(60deg)' }
      ]
    }
  },
  // Warmth from under it, slow: it asks for a look, not for a fright.
  heat: {
    duration: 2300,
    parts: {
      glow: [
        { opacity: 0, transform: 'translateY(22%) scale(0.8, 0.5)' },
        { opacity: 0.85, transform: 'translateY(8%) scale(1, 0.85)', offset: 0.35 },
        { opacity: 0.55, transform: 'translateY(12%) scale(0.95, 0.75)', offset: 0.52 },
        { opacity: 0.8, transform: 'translateY(4%) scale(1, 0.92)', offset: 0.68 },
        { opacity: 0, transform: 'scale(0.95, 0.8)' }
      ]
    }
  },
  unique: {
    duration: 1300,
    parts: {
      fill: [
        { opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { opacity: 1, offset: 0.8 },
        { opacity: 0 }
      ],
      core: [{ transform: 'skewX(-18deg)' }, { transform: 'translateX(300%) skewX(-18deg)' }]
    }
  }
}

export const durationOf = (gesture: Gesture): number => MOVEMENTS[gesture].duration

/** One gesture, once; null when nothing may move, or when the place has something to tell. */
export function playGesture(region: Element, gesture: Gesture): Promise<unknown> | null {
  if (isWideMoment() || isToldIn(region)) {
    return null
  }
  const { duration, parts } = MOVEMENTS[gesture]
  const moves = (Object.keys(PARTS) as (keyof typeof PARTS)[]).flatMap((part) => {
    const frames = parts[part]?.map((frame) => ({ easing: 'ease-in-out', ...frame }))
    const move =
      frames &&
      moveOnce(region.querySelector(PARTS[part]), frames, { duration, easing: 'linear' }, true)
    return move ? [move.finished] : []
  })
  return moves.length > 0 ? Promise.allSettled(moves) : null
}
