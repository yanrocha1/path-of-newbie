// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2WishesOfPiece } from '../../../../shared/poe2/engine'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import { stageKey, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { textsIn } from '../i18n/texts'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { madeUpStats } from '../screens/made-up-builds'
import { PieceWishes } from './PieceWishes'
import { wishWords } from './wish-words'

const SELECTION = { itemSetId: '1', weaponSet: 1, skillSetId: '1', treeIndex: 1 } as const
const HEAD = {
  name: 'Elmo Fraco',
  base: 'Rusted Greathelm',
  kind: 'helmet',
  rarity: 'rare',
  unusable: false
} as const
const FIRE = {
  lines: ['+30% to Fire Resistance'],
  instead: null,
  better: false,
  gain: { is: 'number', what: ['fire'], minion: false, by: 30, short: 108 }
} as const

let root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const build = {
    source: { kind: 'code', importedAt: 'today' },
    character: { className: 'Mercenary', ascendancy: 'None', level: 14 },
    notes: {},
    sets: { items: [], trees: [], skills: [] }
  }
  useBuild.setState({ build, told: { key: 'mine' }, selection: SELECTION } as never)
  const stats = madeUpStats({ activeSpec: 1, activeItemSet: 1, activeSkillSet: 1 }, 0)
  useCalculated.setState({ of: stageKey('mine', SELECTION), stats, working: false } as never)
  root = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

async function show(own: Poe2WishesOfPiece['own'], language: 'pt' | 'en'): Promise<string> {
  usePoe2Preferences.setState({ character: 'build', language })
  const values = { status: 'wishes', wishes: [FIRE], own }
  const poe2Engine = {
    pieceWishes: async () => ({ status: 'calculated', values }),
    checkUp: async () => ({ status: 'not-calculated', reason: 'timeout' })
  }
  Object.assign(window, { api: { poe2Engine } })
  await act(async () => root.render(<PieceWishes slot="helmet" opened onOpen={() => {}} />))
  return document.body.textContent ?? ''
}

it.each([
  [
    'pt',
    'Com as peças que você usa',
    /Faltam 108% com as peças que você usa/,
    'o resto é da build'
  ],
  ['en', 'With the pieces you wear', /108% missing with the pieces you wear/, 'the rest is']
] as const)(
  'in %s, says that what is short is of the person, by their own piece',
  async (...all) => {
    const [language, whose, short, rest] = all
    const text = await show({ head: HEAD }, language)
    expect(text).toContain(whose)
    expect(text).toMatch(short)
    expect(text).not.toContain(rest)
    const own = document.querySelector('.wish-own')
    expect(own?.textContent).toContain('Elmo Fraco')
    expect(own?.querySelector('.copied-image svg, .copied-image img')).toBeTruthy()
    act(() => root.unmount())
    root = createRoot(document.body.appendChild(document.createElement('div')))
    // The other pieces are lent by the build: that is said too.
    useBuild.setState({ told: { key: 'other' } } as never)
    useCalculated.setState({ of: stageKey('other', SELECTION) } as never)
    const stats = madeUpStats({ activeSpec: 1, activeItemSet: 1, activeSkillSet: 1 }, 0)
    useCalculated.setState({ stats } as never)
    expect(await show({ head: HEAD, lent: true }, language)).toContain(rest)
  }
)

it.each([
  ['pt', /Faltam 108% na build/],
  ['en', /108% missing in the build/]
] as const)(
  'in %s, never calls the lack of the build one of the person',
  async (language, short) => {
    const text = await show(null, language)
    expect(text).toMatch(short)
    expect(text).not.toMatch(/que você usa\.|pieces you wear/)
    expect(document.querySelector('.wish-own')).toBeNull()
  }
)

it('says of which skill the damage is', () => {
  const gain = { is: 'share', what: 'damage', minion: false, by: 0.124, skill: 'Comet' } as const
  const said = (of: typeof gain | (Omit<typeof gain, 'skill'> & { skill: null })): string =>
    wishWords(of, textsIn('pt'), String, {} as never, true, ENGLISH_WORDS).text
  expect(said(gain)).toBe('+12% de dano de Comet')
  expect(said({ ...gain, skill: null })).not.toContain('Comet')
})
