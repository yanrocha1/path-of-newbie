// The conversation of 0.5: a queue while the AI answers, two at once, finding, questions of the moment,
// the notebook and the person's own phrases. Everything here is invented.
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from './ChatPanel.fixture'
import { tellDeath } from '../playing/fallen.fixture-data'
import { ONE_LEVEL } from '../playing/level-news.fixture-data'
import { useNoteTaken } from './notebook'
import { tellAnswer } from './pretend-answer.fixture-data'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const press = async (frame: HTMLElement, selector: string): Promise<void> => {
  frame.querySelector<HTMLElement>(selector)?.click()
  await wait(500)
}
const own = {
  pt: {
    notes: [
      'Lembre que eu não uso arma de duas mãos.',
      'De agora em diante, só peças baratas.',
      'Prefiro respostas curtas.'
    ],
    asks: ['Explique em uma frase.', 'Vale a pena para mim agora?', 'O que faço no próximo nível?']
  }
}
const QUEUE = {
  pt: ['E a resistência a gelo, está boa?', 'Vale trocar o cajado também?'],
  en: ['And is my cold resistance fine?', 'Should I swap the staff too?']
}
const working = { witch: 'working' } as const

export const queue = scene({
  language: 'pt',
  tells: tellAnswer,
  queue: QUEUE.pt,
  others: working
})
export const queueWriting = scene({
  language: 'pt',
  tells: tellAnswer,
  queue: QUEUE.pt.slice(0, 1),
  others: working,
  after: async (frame) => {
    const field = frame.querySelector<HTMLTextAreaElement>('.poe2-compose textarea')
    field?.focus()
    document.execCommand('insertText', false, 'E depois das botas?')
    await wait(300)
  }
})
export const queueEnglish = scene({
  language: 'en',
  tells: tellAnswer,
  queue: QUEUE.en,
  others: working
})
export const twoAtOnce = scene({
  language: 'pt',
  history: '',
  others: { monk: 'working', older: 'ended' }
})
export const twoAtOnceEnglish = scene({
  language: 'en',
  history: '',
  others: { monk: 'working', older: 'ended' }
})
export const readyElsewhere = scene({
  language: 'pt',
  others: { older: 'ended' },
  after: (frame) => press(frame, '.chat-top button[aria-expanded="true"]')
})
export const finding = scene({
  language: 'pt',
  after: async (frame) => {
    await press(frame, '.chat-top button[title*="Ctrl+F"]')
    document.execCommand('insertText', false, 'anel')
    await wait(700)
  }
})
export const myAsks = scene({
  language: 'pt',
  own: own.pt,
  after: (frame) => press(frame, '.compose-asks')
})
export const noteTaken = scene({
  language: 'pt',
  own: own.pt,
  after: async () => {
    useNoteTaken.setState({ taken: 'kept' })
    await wait(300)
  }
})

const EMPTY = { kind: 'new' } as const
const justHappened = async (): Promise<void> => {
  tellDeath({ more: { levelNews: { ...ONE_LEVEL, of: 'invented' } } })
  await wait(400)
}
export const starters = scene({ language: 'pt', selection: EMPTY })
export const startersNow = scene({ language: 'pt', selection: EMPTY, after: justHappened })
export const startersNowEnglish = scene({ language: 'en', selection: EMPTY, after: justHappened })
