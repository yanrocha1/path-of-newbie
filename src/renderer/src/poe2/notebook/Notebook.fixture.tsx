import { keptFrom, noteId, type Note } from '../../../../shared/poe2/notebook'
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import type { Said } from '../chat/pretend-page.fixture-data'
import { tellKept } from '../build/kept-builds'
import { openSettings } from '../settings/settings-place'
import { useLearning } from './learn'

// Everything here is invented.

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const DAY_MS = 86_400_000

const note = (text: string, kind: Note['kind'], more: Partial<Note> = {}): Note => ({
  id: noteId(text),
  text,
  kind,
  by: 'ai',
  at: 1,
  times: 1,
  isNew: false,
  ...more
})
const NOTES = [
  note('Joga só no fim de semana, por pouco tempo.', 'play'),
  note('Lembre que eu não uso arma de duas mãos.', 'play', { by: 'person' }),
  note('Vai manter a build de fogo até o fim da campanha.', 'play', { isNew: true }),
  note('Prefere respostas curtas, com o próximo passo no fim.', 'prefer'),
  note('Só quer peças baratas.', 'prefer', { times: 3 }),
  note('Odeia trocar de arma toda hora.', 'bothered', { isNew: true }),
  note('Cansou de morrer para chefe com pouca vida.', 'bothered')
]
const playedAt = (days: number): string => new Date(Date.now() - days * DAY_MS).toISOString()
const LIVE: LiveState = {
  ...LIVE_OFF,
  on: true,
  ai: 'on',
  className: 'infernalist',
  character: { level: 44, taken: [], source: 'game-log', at: playedAt(0) },
  characters: [
    { id: 'a', className: 'infernalist', level: 44, points: 52, playedAt: playedAt(0) },
    { id: 'b', className: 'invoker', level: 61, points: 74, playedAt: playedAt(1) },
    { id: 'c', className: 'ranger', level: 18, points: 17, playedAt: playedAt(20) }
  ]
}
const REPEATS: readonly Said[] = [
  ['person', 'Compara com o que eu uso agora'],
  ['ai', 'O novo dá mais vida.'],
  ['person', 'Compara com o que eu uso agora?'],
  ['ai', 'Fique com o seu.'],
  ['person', 'compara com o que uso agora'],
  ['ai', 'Troque: dá mais resistência.']
]
const own = { ...keptFrom(NOTES), asks: ['Explique em uma frase.'] }

/** `to`: the title that has to be at the top. */
const open = (to?: string) => async (): Promise<void> => {
  openSettings('notebook')
  await wait(900)
  const title = [...document.querySelectorAll('.settings-body h3')].find(
    (one) => one.textContent === to
  )
  title?.scrollIntoView({ block: 'start' })
  await wait(200)
}
const found = async (): Promise<void> => {
  useLearning.setState({
    now: {
      is: 'found',
      isPartial: false,
      lines: [
        { kind: 'play', text: 'Joga de bruxa e gosta de invocar esqueletos.' },
        { kind: 'prefer', text: 'Quer saber o porquê antes de trocar uma peça.' },
        { kind: 'bothered', text: 'Acha ruim quando a resposta tem número demais.' }
      ]
    }
  })
  await open('O que a IA aprendeu sobre você')()
}
const refuse = async (): Promise<void> => {
  await open('O que a IA aprendeu sobre você')()
  const field = document.querySelector<HTMLInputElement>('.settings-body .po-settings form input')
  if (!field?.form) {
    throw new Error('No field to write in')
  }
  const write = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  write?.call(field, 'Minha senha é batata frita')
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await wait(100)
  field.form.requestSubmit()
  await wait(300)
  field.scrollIntoView({ block: 'center' })
  await wait(200)
}
const main = { poe2Live: { get: async () => LIVE } }

const nothingYet = async (): Promise<void> => {
  tellKept([])
  await open()()
}
export const empty = scene({ language: 'pt', character: null, after: nothingYet })
export const full = scene({ language: 'pt', own, main, talk: REPEATS, after: open() })
export const learned = scene({
  language: 'pt',
  own,
  main,
  after: open('O que a IA aprendeu sobre você')
})
export const refused = scene({ language: 'pt', own, main, after: refuse })
export const requests = scene({
  language: 'pt',
  own,
  main,
  talk: REPEATS,
  after: open('Meus pedidos')
})
export const beforeKeeping = scene({ language: 'pt', main, after: found })
export const fullEnglish = scene({ language: 'en', own, main, after: open() })
