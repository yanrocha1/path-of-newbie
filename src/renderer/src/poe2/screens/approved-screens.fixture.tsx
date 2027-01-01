// The screens of the approved pictures, with their data: tests/poe2-room/beside-approved.mjs puts
// each beside its picture.
import { defineFixture } from '../../component-fixtures/component-fixture'
// oxlint-disable-next-line no-restricted-imports -- the same conversation, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { useBuild } from '../build/current-build'
import { showGearOf } from '../build/gear-view'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useWindows } from '../windows/windows-store'
import { useSettingsPlace, type SettingsPageId } from '../settings/settings-place'
import { Poe2Shell } from '../shell/Poe2Shell'
import { showImprove, tellAllKnown } from './approved-improve.fixture-data'
import {
  APPROVED,
  APPROVED_BOT,
  APPROVED_MAIN,
  showApproved,
  showApprovedRoad,
  tellApproved
} from './approved-screens.fixture-data'

const approved = (
  story: Story,
  whose: 'own' | 'goal' = 'own',
  showStory = showApproved,
  after?: () => Promise<void>
): ReturnType<typeof defineFixture> => {
  const show = (): void => {
    showStory(story)
    showGearOf(whose)
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      await pause()
      await pause()
      await pause()
      await after?.()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}
const SAID = {
  pt: [
    ['person', 'O que eu faço agora?'],
    [
      'ai',
      'Coloque o próximo ponto em **Breath of Fire**, o que está aceso na árvore.\n\nFrio já está no limite. Suba **fogo** agora: troque o elmo ou o segundo anel.'
    ],
    ['person', 'Qual primeiro?'],
    ['ai', 'O **anel**. Custa menos.']
  ],
  en: [
    ['person', 'What do I do now?'],
    [
      'ai',
      'Put the next point in **Breath of Fire**, the one lit in the tree.\n\nCold is at its limit. Raise **fire** now: change the helmet or the second ring.'
    ],
    ['person', 'Which one first?'],
    ['ai', 'The **ring**. It costs less.']
  ]
} as const
/** The same person with another class and a name that takes two lines. */
function tellLongName(): void {
  tellApproved()
  useBuild.setState(({ build: before }) => ({
    build: before && {
      ...before,
      source: { ...before.source, fileName: 'Bruxa do Fogo e das Caveiras de Ossos.xml' },
      character: { ...before.character, ascendancy: 'Infernalist' }
    }
  }))
}
const talking = (
  language: 'pt' | 'en',
  tab: 'playing' | 'build' | 'shop' = 'playing',
  tell = tellApproved
) =>
  scene({
    language,
    tab,
    character: APPROVED,
    talk: SAID[language],
    main: APPROVED_MAIN,
    own: { ...APPROVED_BOT, chatOpen: true },
    after: async () => {
      tell()
      if (tab === 'shop') {
        tellAllKnown()
      }
      await pause()
      await pause()
    }
  })

export const playing = approved({ tab: 'playing' })
export const playingEnglish = approved({ tab: 'playing', language: 'en' })
export const playingWithChat = talking('pt')
export const playingWithChatEnglish = talking('en')
export const playingWithoutAi = approved({ tab: 'playing', withoutAi: true })
export const build = approved({ tab: 'build' })
export const buildEnglish = approved({ tab: 'build', language: 'en' })
export const buildGoal = approved({ tab: 'build' }, 'goal')
export const buildGoalEnglish = approved({ tab: 'build', language: 'en' }, 'goal')
export const leveling = approved({}, 'own', showApprovedRoad)
export const levelingEnglish = approved({ language: 'en' }, 'own', showApprovedRoad)
export const improve = approved({}, 'own', showImprove)
export const improveEnglish = approved({ language: 'en' }, 'own', showImprove)
export const improveWithoutAi = approved({ withoutAi: true }, 'own', showImprove)
export const improveWithChat = talking('pt', 'shop')
export const buildWithChat = talking('pt', 'build')
export const buildLongName = talking('pt', 'build', tellLongName)

/** The settings over the tab, at the top of the page and at its end. */
const settings = (language: 'pt' | 'en', page: SettingsPageId = 'general', toEnd = false) =>
  approved(
    { tab: 'playing', over: 'settings', language, asksSite: true },
    'own',
    undefined,
    async () => {
      useCopiedItem.setState({ state: { on: true, broken: false, card: null, asksSite: true } })
      useWindows.setState(({ state }) => ({
        state: state && { ...state, over: { ...state.over, on: true } }
      }))
      usePoe2Preferences.setState({ lastMap: true, spoilers: false })
      useSettingsPlace.setState({ open: true, page, menu: false })
      await pause()
      const scroller = document.querySelector('.settings-body .po-window > div > div')
      scroller?.scrollTo(0, toEnd ? scroller.scrollHeight : 0)
    }
  )
export const settingsGeneral = settings('pt')
export const settingsGeneralEnglish = settings('en')
export const settingsGeneralEnd = settings('pt', 'general', true)
export const settingsAgent = settings('pt', 'agent')
export const settingsAccounts = settings('pt', 'accounts')
export const settingsLook = settings('pt', 'look')
export const settingsFilter = settings('pt', 'filter')
export const settingsNotebook = settings('pt', 'notebook')
export const settingsCharacter = settings('pt', 'character')
export const settingsData = settings('pt', 'data')
export const settingsAbout = settings('pt', 'about')
export const settingsFolders = settings('pt', 'folders')

/** The first run at one of its steps: `press` are the words of the buttons that lead there. */
const firstRun = (language: 'pt' | 'en', ...press: string[]) =>
  approved(
    { tab: 'playing', over: 'first-use', character: 'none', language },
    'own',
    undefined,
    async () => {
      for (const words of press) {
        // The AI is only known to be there a little after its step opens.
        for (let wait = 0; wait < 10; wait++) {
          const button = [...document.querySelectorAll<HTMLElement>('.setup button')].find(
            ({ textContent }) => textContent?.includes(words)
          )
          if (button) {
            button.click()
            break
          }
          await pause()
        }
        await pause()
      }
      usePoe2Preferences.setState({ agentName: '' })
      await pause()
    }
  )
export const firstUse = firstRun('pt')
export const firstUseEnglish = firstRun('en')
export const chooseAi = firstRun('pt', 'Criar meu assistente')
export const createBot = firstRun(
  'pt',
  'Criar meu assistente',
  'Continuar',
  'Continuar',
  'Continuar'
)
export const createBotEnglish = firstRun(
  'en',
  'Create my assistant',
  'Continue',
  'Continue',
  'Continue'
)
export const withoutBot = firstRun('pt', 'Agora não')
