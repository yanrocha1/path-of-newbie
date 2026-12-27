// The Atlas of the app itself, with invented people and conversations around it.
import { readAtlasPackage } from '../../../../shared/poe2/atlas'
import { routeReceipt } from '../../../../shared/poe2/atlas-tools/route-receipt'
import type { AtlasByLanguage } from '../../../../shared/poe2/atlas/atlas-ipc'
import { mechanicPlan } from '../../../../shared/poe2/atlas-tools/ready-routes'
import enText from '../../../../../resources/poe2-atlas/en.json?raw'
import ptText from '../../../../../resources/poe2-atlas/pt-BR.json?raw'
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { build, scene } from '../chat/ChatPanel.fixture'
import { useLimitTold } from '../chat/limit-told'
import type { Said } from '../chat/pretend-page.fixture-data'
import { usePoe2Preferences, type Poe2Language } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import { useAtlasPlace } from './atlas-place'
import { currentPlans, putInUse } from './atlas-routes'
import { changeKept } from './atlas-store'
import { treeProgress } from './atlas-progress'
import { useCampaign } from './campaign'

const read = (text: string) => {
  const file = readAtlasPackage(text)
  if (!file.ok) {
    throw new Error(file.problem)
  }
  return file.atlas
}
const both: AtlasByLanguage = { en: read(enText), pt: read(ptText) }
const ID = '33333333-3333-4333-8333-333333333333'
const WITCH = build('Bruxa de Fogo.xml', 'Witch', 'Infernalist', 88)

const pause = (ms = 500): Promise<void> => new Promise((done) => setTimeout(done, ms))

async function press(frame: ParentNode, words: string): Promise<void> {
  const button = [...frame.querySelectorAll('button')].find((one) =>
    one.textContent?.includes(words)
  )
  if (!button) {
    throw new Error(`No button "${words}"`)
  }
  button.click()
  await pause()
}

const choiceIn = (frame: ParentNode): Element => {
  const choice = frame.querySelector('.atlas-choice')
  if (!choice) {
    throw new Error('Nothing to choose')
  }
  return choice
}

/** The Breach route of the invented talk, waiting on its card. */
function offerBreach(language: Poe2Language): void {
  const isPt = language === 'pt'
  const name = isPt ? 'Rota de Fenda' : 'Breach route'
  const plan = mechanicPlan(both.en, 'tree-2', name)
  if (plan) {
    changeKept((atlas) => ({
      ...atlas,
      routes: [
        {
          id: ID,
          name: { text: name, safe: true },
          why: {
            text: isPt
              ? 'Você pediu Breach, e a sua build limpa grupos grandes.'
              : 'You asked for Breach, and your build clears big packs.',
            safe: true
          },
          by: 'ai',
          at: '2026-12-26T12:00:00Z',
          offered: true,
          plans: { ...currentPlans(), 'tree-2': plan },
          passed: {},
          changed: ['tree-2']
        }
      ]
    }))
  }
}

type Shown = {
  language?: Poe2Language
  talk?: readonly Said[]
  withRoute?: boolean
  /** The whole map in the picture, also where the panel scrolls. */
  map?: boolean
  after?: (frame: HTMLElement) => Promise<void> | void
}

const shown = ({ language = 'pt', talk, withRoute, map, after }: Shown = {}) =>
  scene({
    language,
    tab: 'atlas',
    character: WITCH,
    talk: talk ?? [
      ['person', language === 'pt' ? 'Terminei a campanha!' : 'I finished the campaign!'],
      ['ai', language === 'pt' ? 'Boa! Agora vêm os mapas.' : 'Nice! Now come the maps.']
    ],
    ...(talk ? { others: { witch: 'ended' as const }, asked: talk[0]![1] } : {}),
    main: { poe2Atlas: { getData: async () => both } },
    after: async (frame) => {
      useAtlasPlace.setState({ tree: null })
      useAtlasData.setState({ atlas: both[language], both, pointsRead: true })
      useCampaign.setState({ answer: 'done' })
      usePoe2Preferences.setState({ gameLanguage: language, aiLater: false })
      useLimitTold.setState({ answers: 0 })
      await pause()
      if (withRoute) {
        offerBreach(language)
        await pause()
      }
      await after?.(frame)
      if (map) {
        frame.querySelector('.atlas-map')?.scrollIntoView({ block: 'nearest' })
      }
      await pause(900)
    }
  })

const ASKED: readonly Said[] = [
  ['person', 'Monta uma rota de Fenda para mim no Atlas.'],
  ['route', routeReceipt(ID)],
  ['ai', 'Montei a rota de Fenda inteira. Os primeiros pontos já aumentam as Dádivas do Ventre.']
]
const WHICH: readonly Said[] = [
  ['person', 'Quero montar meu Atlas'],
  ['ai', 'Claro! Você quer escolher a mecânica ou prefere que eu escolha?']
]

/** The main tree's order, with nobody asking. */
export const start = shown()
export const startEnglish = shown({ language: 'en' })
export const pick = shown({
  after: async (frame) => {
    await press(choiceIn(frame), 'Quero escolher o caminho')
    choiceIn(frame).scrollIntoView({ block: 'end' })
  }
})
export const talkWho = shown({ talk: WHICH })
export const talkMechanics = shown({
  talk: WHICH,
  after: async (frame) => {
    const chat = frame.querySelector('.companion-composer')
    await press(chat ?? frame, 'Quero escolher o caminho')
  }
})
export const card = shown({ talk: ASKED, withRoute: true })
export const breachInUse = shown({
  map: true,
  talk: ASKED,
  withRoute: true,
  after: async () => {
    putInUse(ID)
    useAtlasPlace.setState({ tree: 'tree-2' })
    await pause()
  }
})
/** Some points of it are placed already. */
export const breachBegun = shown({
  map: true,
  talk: ASKED,
  withRoute: true,
  after: async (frame) => {
    putInUse(ID)
    useAtlasPlace.setState({ tree: 'tree-2' })
    await pause()
    for (let turn = 0; turn < 6; turn += 1) {
      await press(frame, 'Já coloquei')
    }
    if (treeProgress('tree-2').placed.length === 0) {
      throw new Error('No point was placed')
    }
  }
})
/** The limit of the AI is over. */
export const withoutAi = shown({
  map: true,
  after: async (frame) => {
    useLimitTold.setState({ answers: 1 })
    await pause()
    await press(choiceIn(frame), 'Quero escolher o caminho')
    await press(choiceIn(frame), 'Ritual')
  }
})
