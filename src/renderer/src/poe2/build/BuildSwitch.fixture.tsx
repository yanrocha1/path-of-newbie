import type { Poe2Build, Poe2KeptBuild } from '../../../../shared/poe2/build'
import { buildName } from '../../../../shared/poe2/build/build-name'
import { saidLevel } from '../../../../shared/poe2/build/build-view'
import type { CopiedItemCard, CopiedResult } from '../../../../shared/poe2/copied-item'
import { LIVE_OFF, type CharacterShot, type LiveState } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { atlasOwner } from '../atlas/atlas-owner'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useLive as useLiveState } from '../live/live-store'
import { CARD, Full, pause, prepare } from '../playing/pretend-app.fixture-data'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useShellPlace } from '../shell/shell-place'
import type { TabId } from '../shell/tabs'
import { loadBuild } from './current-build'
import { tellKept } from './kept-builds'

// The whole app with three builds kept. Every one of them is invented.

const like = (
  fileName: string,
  [className, ascendancy]: readonly [string, string],
  level: number,
  importedAt: string
): Poe2Build => ({
  ...PRETEND_BUILD,
  source: { kind: 'file', importedAt, fileName },
  character: { ...PRETEND_BUILD.character, className, ascendancy, level }
})
const LICH = like('Bruxa do Brejo.xml', ['Witch', 'Lich'], 62, '2026-01-01T00:00:00.000Z')
const HUNTER = like('Besta Nova.xml', ['Mercenary', 'Witchhunter'], 14, '2026-01-09T00:00:00.000Z')
const MONK = like('Monge Gelado.xml', ['Monk', 'Invoker'], 41, '2025-12-20T00:00:00.000Z')
const BUILDS: Record<string, Poe2Build> = { hunter: HUNTER, lich: LICH, monk: MONK }

type More = Pick<Poe2KeptBuild, 'label' | 'origin' | 'characters' | 'refused' | 'marked'>
const none: More = {
  label: '',
  origin: { kind: 'file', from: 'Besta Nova.xml' },
  characters: [],
  refused: [],
  marked: null
}
const MORE: Record<string, More> = {
  hunter: none,
  lich: { ...none, origin: { kind: 'guide', from: 'maxroll.gg' } },
  monk: { ...none, origin: { kind: 'guide', from: 'mobalytics.gg' } }
}

const LICH_ID = '2026/01/01 10:00:00'
const DAY = 24 * 60 * 60 * 1000
let current = 'hunter'
let byCode = false
const came = (build: Poe2Build): Poe2Build =>
  byCode ? { ...build, source: { kind: 'code', importedAt: build.source.importedAt } } : build
const kept = (): Poe2KeptBuild[] =>
  Object.entries(BUILDS)
    .map(([id, build], place) => ({
      id,
      current: id === current,
      name: buildName(came(build)),
      ...MORE[id]!,
      ...(byCode ? { origin: { kind: 'code', from: '' } as const } : {}),
      ...(twins && id === 'monk'
        ? { className: 'Witch', ascendancy: 'Lich' }
        : { className: build.character.className, ascendancy: build.character.ascendancy }),
      level: saidLevel(build),
      usedAt: Date.now() - place * place * 3 * DAY,
      broughtAt: build.source.importedAt,
      owner: atlasOwner(build),
      stage: null,
      isPlanner: false,
      guide: '',
      parts: [],
      reach: null
    }))
    .toSorted((one, other) => Number(other.current) - Number(one.current))

type Scene = {
  readonly press?: readonly string[]
  readonly live?: Partial<LiveState>
  readonly tab?: TabId
  readonly chatting?: boolean
  readonly twins?: boolean
  readonly language?: 'en'
  /** They came as pasted codes, without a file to take a name from. */
  readonly byCode?: boolean
  readonly card?: Partial<CopiedResult>
  readonly shots?: readonly CharacterShot[]
}

const cardOf = ({ card }: Scene): CopiedItemCard | null =>
  card ? { ...CARD, result: { ...CARD.result!, ...card } } : null

let twins = false
function prepareKept(told: Scene): void {
  const { live, tab = 'playing', chatting = true } = told
  twins = told.twins === true
  byCode = told.byCode === true
  prepare({ tab, chatting, card: cardOf(told), language: told.language })
  current = 'hunter'
  Object.assign(window.api.preflight, {
    refreshAgents: async () => ({ agents: ['claude'] }),
    detectAgents: async () => ['claude']
  })
  pretendAlso({
    poe2Accounts: {
      get: async () => ({
        accounts: [
          {
            id: 'a',
            person: 'a',
            ai: 'claude',
            name: 'jogador@example.com',
            email: 'jogador@example.com',
            plan: 'pro',
            active: true,
            needsSignIn: false,
            old: false,
            limits: { fiveHours: null, week: null, readAt: null, state: 'unknown' }
          }
        ],
        withoutAccount: ['chatgpt']
      })
    },
    poe2Live: { shots: async () => [{ character: LICH_ID, shots: told.shots ?? [] }] },
    poe2Follow: { get: () => new Promise(() => {}) },
    poe2Build: {
      getCurrent: async () => came(BUILDS[current]!),
      listKept: async () => kept(),
      useKept: async (id) => {
        current = id
        tellKept(kept())
        return { ok: true, build: came(BUILDS[id]!) }
      },
      removeKept: async () => undefined,
      renameKept: async () => undefined,
      linkCharacter: async () => undefined,
      keepMarked: async () => undefined,
      keepPace: async () => undefined,
      keepRooms: async () => undefined,
      keepStage: async () => undefined
    }
  })
  tellKept(kept())
  usePoe2Preferences.setState({ ai: 'claude', character: 'build' })
  useLiveState.setState({ state: live ? { ...LIVE_OFF, on: true, ...live } : null })
  useShellPlace.setState({ tab, view: 'tabs', chatting })
}

const scene = (told: Scene) =>
  defineFixture({
    setup: () => prepareKept(told),
    interact: async () => {
      await pause()
      prepareKept(told)
      await loadBuild()
      await pause()
      const card = cardOf(told)
      if (card) {
        useCopiedItem.setState({ state: { on: true, broken: false, card } })
        await pause()
      }
      for (const label of told.press ?? []) {
        const named = [...document.querySelectorAll<HTMLElement>('button')].find(
          (button) =>
            button.getAttribute('aria-label')?.startsWith(label) ||
            button.textContent?.startsWith(label)
        )
        named?.click()
        await pause()
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })

export const closed = scene({})
export const list = scene({ press: ['Build desta conversa'] })
export const removing = scene({
  press: ['Build desta conversa', 'Remover build: Monge Gelado']
})
export const switched = scene({ press: ['Build desta conversa', 'Bruxa do Brejo'] })
const shot = (
  days: number,
  why: CharacterShot['why'],
  [level, pieces]: readonly [number, number],
  [life, shield, damage, chaos, mana]: readonly [number, number, number, number, number]
): CharacterShot => ({
  at: Date.now() - days * DAY,
  why,
  level,
  pieces,
  numbers: { life, shield, damage, chaos, mana, ...(level > 60 && { cold: 75, fire: 61 }) },
  damageOf: 'player'
})
const SHOTS: readonly CharacterShot[] = [
  shot(9, 'first', [28, 4], [412, 180, 890, -12, 260]),
  shot(6, 'level', [41, 6], [604, 512, 2310, -5, 331]),
  shot(2, 'stage', [61, 8], [873, 1204, 6120, 8, 480]),
  shot(0, 'piece', [62, 9], [861, 1391, 7045, 21, 480])
]
const LICH_IN_PLAY = {
  className: 'lich',
  character: { level: 62, taken: null, source: 'game-log', at: '2026-01-10T00:00:00Z' },
  characters: [
    { id: '2026/01/01 10:00:00', className: 'lich', level: 62, points: 70 },
    { id: '2026/01/09 10:00:00', className: 'witchhunter', level: 14, points: 15 }
  ]
} as const satisfies Partial<LiveState>
const SEVERAL = { press: [], tab: 'builds', live: LICH_IN_PLAY, chatting: false } as const

export const offer = scene({ live: LICH_IN_PLAY })
export const page = scene(SEVERAL)
export const pageByCode = scene({ ...SEVERAL, byCode: true })
export const pageLinking = scene({ ...SEVERAL, press: ['Ligar a um personagem: Monge'] })
export const pageRenaming = scene({ ...SEVERAL, press: ['Mudar o nome: Bruxa'] })
export const pageRemoving = scene({ ...SEVERAL, press: ['Remover build: Monge'] })
const PRESS_SHOTS = ['Antes e depois']
export const pageWithShots = scene({ ...SEVERAL, shots: SHOTS })
export const beforeAfter = scene({ ...SEVERAL, shots: SHOTS, press: PRESS_SHOTS })
export const beforeAfterEnd = scene({
  ...SEVERAL,
  press: PRESS_SHOTS,
  shots: [shot(3, 'level', [74, 9], [790, 1240, 5800, 8, 460]), SHOTS[3]!].map((one, at) => ({
    ...one,
    pointsOfBuild: true,
    level: 74 + at
  }))
})
export const beforeAfterOne = scene({ ...SEVERAL, shots: SHOTS.slice(0, 1), press: PRESS_SHOTS })
export const beforeAfterEnglish = scene({
  ...SEVERAL,
  shots: SHOTS,
  press: ['Before and after'],
  language: 'en'
})
/** The class goes with two of them. */
export const whichBuild = scene({ live: LICH_IN_PLAY, twins: true })
export const noBuild = scene({
  live: {
    ...LICH_IN_PLAY,
    className: 'titan',
    characters: [{ id: '2026/01/02 10:00:00', className: 'titan', level: 9, points: 9 }]
  }
})
export const copied = scene({
  live: LICH_IN_PLAY,
  card: { of: { is: 'character', className: 'lich', level: 62 } }
})
export const copiedWithoutBuild = scene({
  live: {
    ...LICH_IN_PLAY,
    className: 'titan',
    characters: [{ id: '2026/01/02 10:00:00', className: 'titan', level: 9, points: 9 }]
  },
  card: {
    answer: 'not-measured',
    why: 'character-without-build',
    of: { is: 'character', className: 'titan', level: 9 },
    place: null,
    reasons: []
  }
})
