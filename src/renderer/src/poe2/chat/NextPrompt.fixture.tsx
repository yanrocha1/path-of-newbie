import { openSettings } from '../settings/settings-place'
// oxlint-disable-next-line no-restricted-imports -- the whole app, prepared by the page of the conversation.
import { scene } from './ChatPanel.fixture'
import { tellSuggestion } from './pretend-answer.fixture-data'

// The next message, suggested in the empty field. Everything here is invented.

type Language = 'pt' | 'en'
type Told = Partial<Parameters<typeof scene>[0]>

const next = (language: Language, told: Told = {}, text?: string) =>
  scene({
    language,
    tells: (said, epoch, tell) => tellSuggestion(text, said, epoch, tell),
    ...told
  })

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const take = async (frame: HTMLElement): Promise<void> => {
  frame.querySelector<HTMLElement>('.compose-words button')?.click()
  await wait(300)
}

export const suggested = next('pt')
export const suggestedEnglish = next('en')
export const long = next(
  'pt',
  {},
  'Compare botas com velocidade de movimento e botas com muita vida e me diga quais das duas valem mais a pena para mim agora'
)
export const taken = next('pt', { after: take })
export const switchedOff = next('pt', { own: { suggestsNext: false } })
export const story = next('pt', {}, 'Como eu venço o Count Geonor?')
export const copiedItem = next('pt', { above: 'item' })
export const settings = next('pt', {
  after: async () => {
    openSettings('agent')
    await wait(500)
    document.querySelector('#settings-suggest-next')?.scrollIntoView({ block: 'center' })
    await wait(200)
  }
})
