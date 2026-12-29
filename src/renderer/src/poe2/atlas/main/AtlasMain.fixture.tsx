// The main tree of the Atlas in the window of the app, with the app's own Atlas and invented points.
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { build, scene } from '../../chat/ChatPanel.fixture'
import { summariseBuild } from '../../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../../shared/poe2/build/build-view'
import { atlasInTwo, readAtlasPackage, type AtlasPackage } from '../../../../../shared/poe2/atlas'
import type { AtlasByLanguage } from '../../../../../shared/poe2/atlas/atlas-ipc'
import { recommendedPlan } from '../../../../../shared/poe2/atlas-tools/ready-routes'
import { LIVE_OFF, type AtlasHeard, type LiveOption } from '../../../../../shared/poe2/live'
import enText from '../../../../../../resources/poe2-atlas/en.json?raw'
import ptText from '../../../../../../resources/poe2-atlas/pt-BR.json?raw'
import { useBuild } from '../../build/current-build'
import { tellKept, useKeptBuilds } from '../../build/kept-builds'
import { useLive } from '../../live/live-store'
import { usePoe2Preferences, type Poe2Language } from '../../preferences/preferences-store'
import { useAtlasData } from '../atlas-data'
import { useAtlasPlace } from '../atlas-place'
import { changeKept } from '../atlas-store'
import { useCampaign } from '../campaign'

const read = (text: string): AtlasPackage => {
  const file = readAtlasPackage(text)
  if (!file.ok) {
    throw new Error(file.problem)
  }
  return file.atlas
}
const both: AtlasByLanguage = { en: read(enText), pt: read(ptText) }
const WITCH = build('Bruxa de Fogo.xml', 'Witch', 'Infernalist', 88)
/** As the window has it in its list. */
const MONK = build('Monge Gelado.xml', 'Monk', 'Invoker', 61)
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

type Shown = {
  language?: Poe2Language
  /** The game's, when it is another. */
  game?: Poe2Language
  /** How many steps of the route are placed, or which points. */
  placed: number | readonly number[]
  /** The last ones were marked by the game, which does not say the option. */
  byGame?: boolean
  after?: (frame: HTMLElement) => Promise<void> | void
}

const shown = ({ language = 'pt', game = language, placed, byGame, after }: Shown) =>
  scene({
    language,
    tab: 'atlas',
    character: WITCH,
    talk:
      language === 'pt'
        ? [
            ['person', 'Terminei a campanha!'],
            ['ai', 'Boa! Agora vêm os mapas.']
          ]
        : [
            ['person', 'I finished the campaign!'],
            ['ai', 'Nice! Now come the maps.']
          ],
    main: { poe2Atlas: { getData: async () => both } },
    after: async (frame) => {
      useAtlasPlace.setState({ tree: null })
      useAtlasData.setState({
        atlas: atlasInTwo(both[game], both[language]),
        both,
        pointsRead: true
      })
      useCampaign.setState({ answer: 'done' })
      useLive.setState({ state: byGame ? { ...LIVE_OFF, on: true } : null })
      usePoe2Preferences.setState({ gameLanguage: game, aiLater: false })
      await pause(400)
      const plan = recommendedPlan(both.en, language)
      const steps = plan?.parts.flatMap((part) => part.steps) ?? []
      const points =
        typeof placed === 'number' ? steps.slice(0, placed).map(({ point }) => point) : placed
      const options = byGame
        ? []
        : steps.flatMap(({ point, option }) =>
            option && points.includes(point) ? [[point, option]] : []
          )
      const main = {
        plan,
        placed: points,
        options: Object.fromEntries(options),
        passed: [],
        past: points.length > 0 ? [{ passed: [] }] : []
      }
      changeKept((atlas) => ({ ...atlas, trees: { ...atlas.trees, main } }))
      await pause(600)
      await after?.(frame)
      await pause(900)
    }
  })

const button = async (frame: ParentNode, words: RegExp): Promise<void> => {
  const found = [...frame.querySelectorAll<HTMLElement>('.mr-room button')].find((one) =>
    words.test(one.textContent || (one.ariaLabel ?? ''))
  )
  if (!found) {
    throw new Error(`No button says ${String(words)}`)
  }
  found.click()
  await pause(500)
}
const search = async (frame: ParentNode, words: string): Promise<void> => {
  const input = frame.querySelector<HTMLInputElement>('.mr-search input')!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, words)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await pause(400)
}

const pressFirst = async (frame: ParentNode): Promise<void> => {
  frame.querySelector<HTMLElement>('.mr-part .po-row button')!.click()
  await pause(500)
}

/** Essence Dowsing, with its eight options, is the next one after these. */
const EIGHT = (recommendedPlan(both.en, 'pt')?.parts.flatMap((part) => part.steps) ?? []).findIndex(
  ({ point }) => point === 63810
)
const HALF = 18
const others = (frame: HTMLElement): Promise<void> =>
  button(frame, /^(Ver as outras|See the others)$/)

export const start = shown({ placed: 0 })
export const near = shown({ placed: HALF })
export const whole = shown({ placed: HALF, after: (frame) => button(frame, /^Árvore inteira$/) })
export const eight = shown({ placed: EIGHT })
export const eightOpen = shown({ placed: EIGHT, after: others })
export const eightOpenEnglish = shown({ language: 'en', placed: EIGHT, after: others })
export const done = shown({ placed: 90 })
export const followed = shown({ placed: 8, byGame: true })
export const menu = shown({ placed: HALF, after: (frame) => button(frame, /^Mais$/) })
export const found = shown({ placed: HALF, after: (frame) => search(frame, 'altar') })
export const drawing = shown({
  placed: HALF,
  after: async (frame) => {
    await button(frame, /^Mais$/)
    await button(frame, /^Mudar rota$/)
  }
})
/** The next one tells of the story, and its name is hidden. */
export const unnamed = shown({ placed: EIGHT + 1 })
/** The next one has a second suggestion, for who is already strong. */
const STRONG = (
  recommendedPlan(both.en, 'pt')?.parts.flatMap((part) => part.steps) ?? []
).findIndex(({ point }) => point === 5401)
export const strong = shown({ placed: STRONG })
/** The game in English: only the names are. */
export const gameInEnglish = shown({ placed: STRONG, game: 'en' })
/** Found by what it does in Portuguese and by its name in English. */
export const foundInBoth = shown({
  placed: HALF,
  game: 'en',
  after: (frame) => search(frame, 'dominio da relva')
})
/** Another point, open from the search. */
export const opened = shown({
  placed: HALF,
  after: async (frame) => {
    await search(frame, 'altar')
    await button(frame, /Massas Reunidas/)
  }
})
/** A recommended option that gives with one hand and takes with the other. */
export const bothSides = shown({
  placed: HALF,
  after: async (frame) => {
    await search(frame, 'tábua adicional pode ser usada')
    await pressFirst(frame)
  }
})

const ANA: LiveOption = { id: 'ana', className: 'infernalist', level: 88, points: 101 }
const BIA: LiveOption = { id: 'bia', className: 'infernalist', level: 71, points: 84 }
const RUI: LiveOption = { id: 'rui', className: 'invoker', level: 82, points: 96 }
const ROUTE = (recommendedPlan(both.en, 'pt')?.parts.flatMap((part) => part.steps) ?? []).flatMap(
  ({ point }) => (both.en.trees[0]!.nodes[String(point)]?.point === 'free' ? [] : [point])
)
const took = (who: string, point: number, second: number): AtlasHeard => ({
  who,
  tree: both.en.trees[0]!.id,
  point,
  taken: true,
  at: `2026/12/01 10:00:${String(second).padStart(2, '0')}`
})
/** Eighteen points of one league: 8 of the monk and 10 of the witch. */
const OF_RUI = [0, 3, 4, 7, 8, 11, 12, 15]
const tellGame = async (characters: readonly LiveOption[], atlas: readonly AtlasHeard[]) => {
  useLive.setState({ state: { ...LIVE_OFF, on: true, characters, atlas } })
  await pause(600)
}
const eighteen = (): Promise<void> =>
  tellGame(
    [ANA, RUI],
    ROUTE.slice(0, 18).map((point, at) => took(OF_RUI.includes(at) ? 'rui' : 'ana', point, at))
  )
const wholeTree = (frame: HTMLElement): Promise<void> => button(frame, /^Árvore inteira$/)

/** Both the witch and the monk are played, and the Atlas has the points of the two. */
export const joined = shown({ placed: 0, after: eighteen })
export const joinedWhole = shown({
  placed: 0,
  after: async (frame) => {
    await eighteen()
    await wholeTree(frame)
  }
})
/** The same Atlas with the build of the monk, who has no route of their own. */
export const joinedMonk = shown({
  placed: 0,
  after: async () => {
    await eighteen()
    const { kept } = useKeptBuilds.getState()
    tellKept(kept.map((one) => ({ ...one, current: one.className === 'Monk' })))
    useBuild.setState({ build: MONK, told: summariseBuild(MONK), selection: savedSelection(MONK) })
    await pause(600)
  }
})
/** The person said that this one is of another league. */
export const setApart = shown({
  placed: 0,
  after: async (frame) => {
    await eighteen()
    await button(frame, /^Mais$/)
    await button(frame, /^Separar: é de outra liga$/)
  }
})
export const setApartEnglish = shown({
  language: 'en',
  placed: 0,
  after: async (frame) => {
    await eighteen()
    await button(frame, /^More$/)
    await button(frame, /^Separate: it is in another league$/)
  }
})
/** Another witch takes again a point that nobody gave back: the app sees another league by itself. */
export const newLeague = shown({
  placed: 0,
  after: async () => {
    const before = ROUTE.slice(0, 6).map((point, at) => took('ana', point, at))
    await tellGame([ANA], before)
    await tellGame([BIA, ANA], [...before, took('bia', ROUTE[0]!, 30)])
  }
})
