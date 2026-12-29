// The screens of the approved pictures, with their data: tests/poe2-room/beside-approved.mjs puts
// each beside its picture.
import { defineFixture } from '../../component-fixtures/component-fixture'
// oxlint-disable-next-line no-restricted-imports -- the same conversation, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { showGearOf } from '../build/gear-view'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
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
  showStory = showApproved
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
      'Coloque o próximo ponto em **Breath of Fire**, o que está aceso na árvore.\n\nGelo já está no limite. Suba **fogo** agora: troque o elmo ou o segundo anel.'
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
const talking = (language: 'pt' | 'en', tab: 'playing' | 'build' | 'shop' = 'playing') =>
  scene({
    language,
    tab,
    character: APPROVED,
    talk: SAID[language],
    main: APPROVED_MAIN,
    own: { ...APPROVED_BOT, chatOpen: true },
    after: async () => {
      tellApproved()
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
