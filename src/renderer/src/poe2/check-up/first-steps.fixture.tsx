// The first steps of "O que falta" in the Build tab, with an invented build that lacks many things.
import type { Poe2CheckUpFinding } from '../../../../shared/poe2/engine'
import { inApp, type Story } from '../playing/pretend-app.fixture-data'

const MANY: readonly Poe2CheckUpFinding[] = [
  {
    basis: 'broken',
    kind: 'attribute',
    attribute: 'dex',
    now: 31,
    need: 58,
    by: { gem: 'Despair' }
  },
  { basis: 'missing', kind: 'resistance', element: 'chaos', now: -12, cap: 75 },
  { basis: 'missing', kind: 'empty-slot', slot: 'Ring 2' },
  { basis: 'missing', kind: 'empty-slot', slot: 'Jewel 2491' },
  { basis: 'missing', kind: 'empty-charms', count: 1 },
  {
    basis: 'advice',
    kind: 'slow-boots',
    name: 'Doom Stride',
    unique: false,
    now: 0,
    common: 20,
    best: 25
  },
  { basis: 'advice', kind: 'mana', seconds: 6 },
  { basis: 'advice', kind: 'freeze' }
]
const steps = (more: Partial<Story> = {}): ReturnType<typeof inApp> =>
  inApp({ tab: 'build', listOpen: true, lacks: MANY, ...more })

export const three = steps()
export const english = steps({ language: 'en' })
export const all = steps({ press: ['Ver tudo (8)'] })
export const two = steps({ lacks: MANY.slice(0, 2) })

const pressing = (title: RegExp, press?: readonly string[]): ReturnType<typeof inApp> => {
  const story = steps({ press })
  return {
    ...story,
    interact: async (frame: HTMLElement) => {
      await story.interact?.(frame)
      const steps = [...document.querySelectorAll<HTMLElement>('.check-what')]
      steps.find(({ textContent }) => title.test(textContent ?? ''))?.click()
      await new Promise((done) => setTimeout(done, 900))
    }
  }
}
export const toGem = pressing(/Destreza/)
export const toPiece = pressing(/mais uma peça/)
export const toPoint = pressing(/Encaixe de joia/, ['Ver tudo (8)'])
