import type { AgentFaceId } from '../../../../shared/poe2/player'
import type { Frames } from '../motion/motion'

/** What a face answers with, once: a hello, an answer ready, one that failed, a plan that ran out. */
export type FaceMood = 'hello' | 'well' | 'wrong' | 'limit'

/** Where the head goes on the way; it always begins and ends at rest. */
type Way = readonly [first: string, middle: string, end: string]

const HOP: Way = [
  'translateY(4%) scale(1.06, 0.93)',
  'translateY(-15%) scale(0.98, 1.05)',
  'translateY(2%) scale(1.03, 0.97)'
]
const NO: Way = ['translateX(-7%) rotate(-4deg)', 'translateX(6%) rotate(3deg)', 'translateX(-3%)']

/** Each in its own way: the ember flares, the flask sloshes, the helmet slips over the eyes. */
const WAYS: Record<AgentFaceId, Record<Exclude<FaceMood, 'hello'>, Way>> = {
  newbie: {
    well: HOP,
    wrong: NO,
    limit: ['translateY(3%)', 'translateY(7%) rotate(-7deg)', 'translateY(6%) rotate(-6deg)']
  },
  ember: {
    well: ['scale(1.08, 0.88)', 'translateY(-4%) scale(0.92, 1.2)', 'scale(1.04, 0.95)'],
    wrong: ['scale(0.94, 0.86)', 'scale(0.84, 0.74)', 'scale(0.95, 0.9)'],
    limit: ['scale(0.97, 0.9)', 'scale(0.9, 0.78)', 'scale(0.92, 0.82)']
  },
  chest: {
    well: ['scale(1.05, 0.9)', 'translateY(-6%) scale(0.97, 1.12)', 'scale(1.04, 0.94)'],
    wrong: ['scale(1.07, 0.84)', 'scale(0.99, 1.03)', 'scale(1.03, 0.95)'],
    limit: ['scale(1.02, 0.95)', 'scale(1.06, 0.87)', 'scale(1.05, 0.89)']
  },
  flask: {
    well: ['rotate(-11deg)', 'translateY(-6%) rotate(10deg)', 'rotate(-4deg)'],
    wrong: ['rotate(12deg)', 'rotate(15deg)', 'rotate(-4deg)'],
    limit: ['rotate(5deg)', 'translateY(2%) rotate(13deg)', 'translateY(2%) rotate(11deg)']
  },
  skull: {
    well: ['rotate(-8deg)', 'translateY(-9%) rotate(7deg)', 'translateY(2%) scale(1.02, 0.97)'],
    wrong: ['translateX(-6%)', 'translateX(6%)', 'translateX(-4%)'],
    limit: ['rotate(-5deg)', 'translateY(4%) rotate(-14deg)', 'translateY(4%) rotate(-12deg)']
  },
  helmet: {
    well: ['translateY(3%)', 'translateY(-13%) rotate(6deg)', 'translateY(3%) rotate(-2deg)'],
    wrong: [
      'translateY(5%) rotate(5deg)',
      'translateY(9%) rotate(9deg)',
      'translateY(3%) rotate(3deg)'
    ],
    limit: [
      'translateY(4%)',
      'translateY(11%) scale(1.02, 0.95)',
      'translateY(10%) scale(1.02, 0.96)'
    ]
  },
  toad: {
    well: [
      'translateY(3%) scale(1.13, 0.82)',
      'translateY(-20%) scale(0.93, 1.12)',
      'scale(1.09, 0.88)'
    ],
    wrong: ['scale(1.06, 0.92)', 'scale(1.12, 0.8)', 'scale(1.04, 0.95)'],
    limit: [
      'scale(1.04, 0.95)',
      'translateY(2%) scale(1.1, 0.84)',
      'translateY(2%) scale(1.09, 0.86)'
    ]
  }
}

/** When the eyes close and open again, of the whole gesture. */
const EYES: Record<FaceMood, readonly [from: number, to: number]> = {
  hello: [0.42, 0.62],
  well: [0.4, 0.7],
  wrong: [0.12, 0.6],
  limit: [0.22, 0.84]
}
const LASTS_MS: Record<FaceMood, number> = { hello: 780, well: 640, wrong: 620, limit: 960 }
const LID = 0.08

export function gestureOf(
  face: AgentFaceId,
  mood: FaceMood
): { head: Frames; eyes: Frames; lasts: number; glows: boolean } {
  const [first, middle, end] = WAYS[face][mood === 'hello' ? 'well' : mood]
  const [shut, open] = EYES[mood]
  // It comes up from below before its own way of being glad.
  const begins = mood === 'hello' ? 'translateY(26%) scale(0.86)' : 'none'
  return {
    head: [
      { transform: begins, ...(mood === 'hello' ? { opacity: 0 } : {}) },
      {
        transform: first,
        ...(mood === 'hello' ? { opacity: 1 } : {}),
        offset: mood === 'hello' ? 0.26 : 0.18
      },
      { transform: middle, offset: mood === 'limit' ? 0.4 : 0.45 },
      { transform: end, offset: mood === 'limit' ? 0.8 : 0.74 },
      { transform: 'none', ...(mood === 'hello' ? { opacity: 1 } : {}) }
    ],
    eyes: [
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: shut - LID },
      { opacity: 1, offset: shut },
      { opacity: 1, offset: open },
      { opacity: 0, offset: open + LID },
      { opacity: 0, offset: 1 }
    ],
    lasts: LASTS_MS[mood],
    glows: mood === 'hello' || mood === 'well'
  }
}
