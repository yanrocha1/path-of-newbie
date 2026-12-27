import { toUseReceipt, type BuildToUse } from '../../../../shared/poe2/use-build'
import type { Poe2Language } from '../preferences/saved-preferences'
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { build, scene } from './ChatPanel.fixture'

// A build put in use from the conversation. Everything here is invented.

const ID = '22222222-2222-4222-8222-222222222222'
const TOLD = {
  pt: ['Troca a build pela versão que você corrigiu.', 'Está pronta no cartão: é só clicar.'],
  en: ['Switch the build to the version you fixed.', 'It is ready on the card: just click.']
} as const
const DONE = {
  pt: 'Pronto, troquei para a versão corrigida. A conversa continua com ela.',
  en: 'Done, you are on the fixed version now. This conversation goes on with it.'
} as const

const offered = (language: Poe2Language, more: Partial<BuildToUse> = {}) => {
  const card: BuildToUse = {
    id: ID,
    state: 'waiting',
    name: language === 'pt' ? 'Bruxa de Fogo corrigida' : 'Fire Witch, fixed',
    character: 'Infernalist',
    level: 42,
    stages: 5,
    before: language === 'pt' ? 'Bruxa de Fogo' : 'Fire Witch',
    isNewer: true,
    ...more
  }
  return scene({
    language,
    ...(card.state === 'used' && {
      character: build(`${card.name}.xml`, 'Witch', 'Infernalist', 42)
    }),
    after: (frame) => frame.querySelector('.use-build')?.scrollIntoView({ block: 'nearest' }),
    talk: [
      ['person', TOLD[language][0]],
      ['tool', toUseReceipt(ID)],
      ['ai', card.state === 'used' ? DONE[language] : TOLD[language][1]]
    ],
    main: { poe2UseBuild: { get: async () => card } }
  })
}

export const waiting = offered('pt')
export const waitingEnglish = offered('en')
export const used = offered('pt', { state: 'used' })
export const undone = offered('pt', { state: 'undone' })
export const otherClass = offered('pt', {
  name: 'Monge do Trovão com Maldição e um nome bem comprido',
  character: 'Invoker',
  level: null,
  stages: 1,
  isNewer: false
})
