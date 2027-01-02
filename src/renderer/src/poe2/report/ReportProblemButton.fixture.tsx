// The problem report over the app, with an invented problem and picture.
import type { PreloadApi } from '../../../../preload/api-types'
import type { Poe2MyReport, Poe2ReportKind, Poe2ReportSent } from '../../../../shared/poe2/report'
import { VOICE_MODEL_ID } from '../../../../shared/poe2/voice'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useLastCopied } from '../copied-item/last-copied'
import { CARD, Full, pause, prepare } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useMyReports } from './my-reports-store'
import { changeDraft, startNewDraft } from './report-draft'

const REPORT = `Relato de problema · Path of Newbie
2026-12-23 14:30

Tipo: Algo quebrou

O QUE ACONTECEU
Abri a árvore e a janela ficou preta.

O APP E O COMPUTADOR
Versão do app: 0.12.0
Sistema: Windows 11 Pro (10.0.26100, x64)
Tela aberta: Árvore

ÚLTIMOS ERROS DO APP
[nesta janela] TypeError: x is null at open (app/out/renderer/assets/index-Bx12Zz90.js:12:34)

[2026-12-23 14:29] open: EPERM, open '[***]'

Onde aparece [***], o app cortou algo pessoal.`

const TOLD_ENGLISH =
  'I opened the tree and the window went black. Only closing the app brought it back.'
const TOLD: Record<Poe2ReportKind, string> = {
  broken: 'Abri a árvore e a janela ficou preta. Só voltou quando fechei o app.',
  number: 'A vida do anel está errada: no jogo é 667, e aqui aparece 612.',
  idea: 'Queria comparar dois anéis lado a lado, sem ter que copiar os dois de novo.'
}
const DAY_MS = 24 * 3600 * 1000
const sentBefore = (
  number: string,
  days: number,
  start: string,
  more: Partial<Poe2MyReport>
): Poe2MyReport => ({
  number,
  at: Date.parse('2026-12-28T15:00:00Z') - days * DAY_MS,
  kind: 'broken',
  start,
  state: 'arrived',
  wait: null,
  fixed: null,
  answer: null,
  isNew: false,
  ...more
})
const MINE: readonly Poe2MyReport[] = [
  sentBefore('2', 1, 'A vida do anel está errada: no jogo é 667, e aqui 612', {
    state: 'fixed',
    fixed: '0.12.1',
    answer: 'Era a runa que não entrava na conta. Obrigado pelo item!',
    isNew: true
  }),
  sentBefore('3', 3, 'Queria comparar dois anéis lado a lado', {
    state: 'answered',
    answer: 'Boa ideia. Entrou na lista do que vem depois.'
  }),
  sentBefore('4', 5, 'O mapa do Atlas abre em inglês', { state: 'seen' }),
  sentBefore('5', 6, 'O botão de voltar some na janela pequena', {})
]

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
  kind?: Poe2ReportKind
  /** The words are there. */
  told?: boolean
  /** The last item copied is known. */
  copied?: boolean
  withoutAi?: boolean
  mine?: readonly Poe2MyReport[]
  /** The person's own reports are open. */
  opensMine?: boolean
  /** The app closed by itself before, and the window of the report was not opened. */
  crashed?: boolean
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
  const { language = 'pt', canSend = true, photos = 0, outcome, kind = 'broken', mine = [] } = story
  let listed = mine
  const start = (): void => {
    prepare({ language, card: null, withoutAi: story.withoutAi })
    useMyReports.setState({ reports: mine, hasCrashed: story.crashed === true })
    useLastCopied.setState({ card: story.copied ? CARD : null, build: null })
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
        send: async ({ number }) => {
          if (outcome === 'never') {
            return new Promise(() => {})
          }
          if (outcome === 'queued') {
            const waiting = { state: 'queued', wait: 'offline' } as const
            const own = { ...sentBefore(number, 0, TOLD[kind], waiting), kind }
            listed = [own, ...mine]
            useMyReports.setState({ reports: listed })
          }
          return outcome ?? 'sent'
        },
        mine: async () => [...listed],
        look: async () => [...listed],
        closed: async () => (story.crashed ? { at: 1 } : null)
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
      if (story.crashed) {
        return
      }
      if (photos > 0 || outcome || story.sees || story.told) {
        const photo = await pretendPhoto()
        const happened = language === 'en' ? TOLD_ENGLISH : TOLD[kind]
        changeDraft({ kind, happened, photos: Array<File>(photos).fill(photo) })
      }
      await press('.po-bar > button:nth-last-child(2)')
      if (story.speaks) {
        await press('.report .speak')
      }
      if (story.sees) {
        await press('.report .see')
        await pause()
      }
      if (outcome) {
        await press('.report .po-button[data-kind="main"]')
      }
      if (story.opensMine) {
        await press('.report .mine')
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
export const broken = report({ photos: 1, told: true, copied: true, mine: MINE })
export const wrongNumber = report({ kind: 'number', told: true, copied: true, mine: MINE })
export const idea = report({ kind: 'idea', told: true, copied: true, mine: MINE })
export const ideaEnglish = report({ kind: 'idea', language: 'en', copied: true, mine: MINE })
export const withoutAi = report({ withoutAi: true })
export const threePhotos = report({ photos: 3 })
export const sending = report({ photos: 1, outcome: 'never' })
export const received = report({ photos: 1, outcome: 'sent' })
export const queued = report({ photos: 1, outcome: 'queued', mine: MINE })
export const queuedEnglish = report({ language: 'en', photos: 1, outcome: 'queued', mine: MINE })
export const failed = report({ photos: 1, outcome: 'refused' })
export const failedEnglish = report({ language: 'en', photos: 1, outcome: 'crowded' })
export const waiting = report({ photos: 1, outcome: 'refused', closes: true })
export const myReports = report({ photos: 1, outcome: 'queued', mine: MINE, opensMine: true })
export const myReportsEnglish = report({
  language: 'en',
  photos: 1,
  outcome: 'queued',
  mine: MINE,
  opensMine: true
})
export const crashed = report({ crashed: true })
export const crashedEnglish = report({ language: 'en', crashed: true })
export const seen = report({ photos: 1, sees: true })
export const seenExtras = report({
  sees: true,
  extras:
    'ÚLTIMO ITEM COPIADO\nItem Class: Rings\nRarity: Rare\nDoom Loop\n\nCONVERSA\nPessoa: Que gema entra aqui?\n\nChatGPT: Contagion entra.'
})
export const onlyFile = report({ canSend: false })
export const onlyFileSeen = report({ canSend: false, sees: true })
export const speaking = report({ speaks: 'ready' })
export const voiceToDownload = report({ speaks: 'absent' })
export const writingEnglish = report({ language: 'en', told: true, copied: true, mine: MINE })
export const threePhotosEnglish = report({ language: 'en', photos: 3 })
export const speakingEnglish = report({ language: 'en', speaks: 'ready' })
