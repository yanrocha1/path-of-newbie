// The problem report over the app, with an invented problem and picture.
import type { PreloadApi } from '../../../../preload/api-types'
import type { Poe2ReportSent } from '../../../../shared/poe2/report'
import { VOICE_MODEL_ID } from '../../../../shared/poe2/voice'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { Full, pause, prepare } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { changeDraft, startNewDraft } from './report-draft'
import { REPORT_TEXT } from './report-words'

const REPORT = `Relato de problema · Path of Newbie
2026-12-23 14:30

Quem mandou: Fulano de Teste

O QUE ACONTECEU
Abri a árvore e a janela ficou preta.

O APP E O COMPUTADOR
Versão do app: 0.9.0
Sistema: Windows 11 Pro (10.0.26100, x64)
Tela aberta: Árvore

ÚLTIMOS ERROS DO APP
[nesta janela] TypeError: x is null at open (app/out/renderer/assets/index-Bx12Zz90.js:12:34)

[2026-12-23 14:29] open: EPERM, open '[***]'

Onde aparece [***], o app cortou algo pessoal.`

const TOLD = 'Abri a árvore e a janela ficou preta. Só voltou quando fechei o app.'

/** A screen that never was: a dark window with a few boxes. */
async function pretendPhoto(): Promise<File> {
  const canvas = new OffscreenCanvas(960, 540)
  const pen = canvas.getContext('2d')!
  const boxes = [
    ['#1d1b1a', 0, 0, 960, 540],
    ['#33241a', 40, 40, 300, 460],
    ['#a94b1d', 70, 80, 180, 40],
    ['#100f0e', 380, 40, 540, 460]
  ] as const
  for (const [color, left, top, width, height] of boxes) {
    pen.fillStyle = color
    pen.fillRect(left, top, width, height)
  }
  return new File([await canvas.convertToBlob()], 'print.png', { type: 'image/png' })
}

type Story = {
  language?: 'pt' | 'en'
  /** False is the app without an address, which only saves. */
  canSend?: boolean
  photos?: number
  /** Pressing the main button, and what the service then says. */
  outcome?: Poe2ReportSent | 'never'
  sees?: boolean
  /** Pressing Speak, with the recognizer here or still to be downloaded. */
  speaks?: 'ready' | 'absent'
  extras?: string
  /** The dialog is closed again. */
  closes?: boolean
}

const press = async (where: string): Promise<void> => {
  document.querySelector<HTMLButtonElement>(where)?.click()
  await pause()
}

/** The voice is Orca's channel, not one of ours, so it is set apart. */
function pretendVoice(speaks: Story['speaks']): void {
  const answers: Partial<PreloadApi['speech']> = {
    getModelStates: async () =>
      speaks === 'ready' ? [{ id: VOICE_MODEL_ID, status: 'ready' }] : [],
    startDictation: async () => undefined,
    cancelDictation: async () => undefined
  }
  Reflect.set(window.api, 'speech', { ...window.api.speech, ...answers })
}

function report(story: Story) {
  const { language = 'pt', canSend = true, photos = 0, outcome } = story
  const start = (): void => {
    prepare({ language, card: null })
    pretendVoice(story.speaks)
    pretendAlso({
      poe2Report: {
        preview: async ({ images }) => ({
          ok: true,
          id: '1',
          summary: REPORT,
          extras: story.extras ?? null,
          images: images.map((image) => URL.createObjectURL(new Blob([image.slice()])))
        }),
        save: async () => 'saved',
        canSend: async () => canSend,
        send: () =>
          outcome === 'never' ? new Promise(() => {}) : Promise.resolve(outcome ?? 'sent')
      }
    })
  }
  return defineFixture({
    setup: () => {
      startNewDraft()
      start()
    },
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      start()
      await pause()
      if (photos > 0 || outcome || story.sees) {
        const photo = await pretendPhoto()
        changeDraft({ happened: TOLD, photos: Array<File>(photos).fill(photo) })
      }
      await press('.po-bar > button:nth-last-child(2)')
      if (story.speaks) {
        await press('.report .buttons > .action')
      }
      if (story.sees) {
        const see = REPORT_TEXT.see[language]
        const links = [...document.querySelectorAll<HTMLButtonElement>('.report .quiet')]
        links.find(({ textContent }) => textContent === see)?.click()
        await pause()
      }
      if (outcome) {
        await press('.report .buttons > .primary')
      }
      if (story.closes) {
        await press('dialog > header button')
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

export const empty = report({})
export const emptyEnglish = report({ language: 'en' })
export const photo = report({ photos: 1 })
export const threePhotos = report({ photos: 3 })
export const sending = report({ photos: 1, outcome: 'never' })
export const received = report({ photos: 1, outcome: 'sent' })
export const failed = report({ photos: 1, outcome: 'offline' })
export const failedEnglish = report({ language: 'en', photos: 1, outcome: 'hour' })
export const waiting = report({ photos: 1, outcome: 'offline', closes: true })
export const seen = report({ photos: 1, sees: true })
export const seenExtras = report({
  sees: true,
  extras: 'CONVERSA\nPessoa: Que gema entra aqui?\n\nChatGPT: Contagion entra.'
})
export const onlyFile = report({ canSend: false })
export const onlyFileSeen = report({ canSend: false, sees: true })
export const speaking = report({ speaks: 'ready' })
export const voiceToDownload = report({ speaks: 'absent' })
