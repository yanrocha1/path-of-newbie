import type { AttachmentKind, KeptAttachment } from '../../../../shared/poe2/attachments'
import { dropAttachedFiles } from './compose/attached-files'
import { useDragging } from './compose/dropped-files'
import { dropPrints } from './compose/prints'
import type { Poe2Language } from '../preferences/saved-preferences'
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { scene } from './ChatPanel.fixture'

// Files in the conversation. Everything here is invented, and no file of this PC is read.

const PLACE = '/pretend/agent-session-attachments/11111111-1111-4111-8111-1111111111'
const KINDS: Readonly<Record<string, AttachmentKind>> = { pdf: 'pdf', build: 'build', exe: 'other' }
let count = 10

const keep = async ({ name }: { name: string }) => {
  if (/senhas|passwords/.test(name)) {
    return { ok: false as const, why: 'private' as const }
  }
  const kind = KINDS[name.split('.').at(-1)!] ?? 'text'
  const kept: KeptAttachment = {
    path: `${PLACE}${(count += 1)}/${name}`,
    name,
    kind,
    ...(kind === 'build' && {
      build: { name: name.replace('.build', ''), character: 'Lich', level: null, count: 1 }
    })
  }
  return { ok: true as const, ...kept }
}

async function picture(name: string): Promise<File> {
  const canvas = new OffscreenCanvas(240, 240)
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#26221d'
  pen.fillRect(0, 0, 240, 240)
  pen.fillStyle = '#c8783c'
  pen.fillRect(40, 60, 160, 22)
  pen.fillStyle = '#8d8579'
  pen.fillRect(40, 104, 120, 14)
  pen.fillRect(40, 134, 140, 14)
  pen.fillRect(40, 164, 90, 14)
  return new File([await canvas.convertToBlob({ type: 'image/png' })], name, { type: 'image/png' })
}

function write(frame: HTMLElement, text: string): void {
  const field = frame.querySelector<HTMLTextAreaElement>('.poe2-compose textarea')
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(field, text)
  field?.dispatchEvent(new Event('input', { bubbles: true }))
}

/** Pastes as the person would, so the field itself takes the files. */
async function paste(frame: HTMLElement, names: readonly string[]): Promise<void> {
  const data = new DataTransfer()
  for (const name of names) {
    data.items.add(name.endsWith('.png') ? await picture(name) : new File(['x'], name))
  }
  const event = new ClipboardEvent('paste', {
    bubbles: true,
    cancelable: true,
    clipboardData: data
  })
  frame.querySelector('.poe2-compose textarea')?.dispatchEvent(event)
  await new Promise((resolve) => setTimeout(resolve, 900))
}

const files = (
  language: Poe2Language,
  names: readonly string[],
  text: string,
  more: Partial<Parameters<typeof scene>[0]> = {},
  last?: () => void
) =>
  scene({
    language,
    main: {
      poe2Attachments: {
        keep,
        look: async (paths) => paths.map(() => null),
        open: async () => null
      }
    },
    ...more,
    after: async (frame) => {
      dropAttachedFiles()
      dropPrints()
      useDragging.setState({ over: false })
      Object.assign(window.api.ui, {
        saveClipboardImageAsTempFile: async () => `${PLACE}10/image.png`
      })
      write(frame, text)
      await paste(frame, names)
      last?.()
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
  })

const MIXED = ['Guia do Lich ação.build', 'print.png', 'minhas anotações.txt']
const ASK = 'Adapta essa build para o meu nível e para as peças que eu tenho.'

export const mixed = files('pt', MIXED, ASK)
export const mixedEnglish = files(
  'en',
  ['Lich guide.build', 'print.png', 'my notes.txt'],
  'Adapt this build to my level and the items I have.'
)
export const newChat = files('pt', MIXED, ASK, { selection: { kind: 'new' } })
export const unread = files(
  'pt',
  ['print.png', 'guia do ato 3.pdf', 'planejador.exe'],
  'O que você acha disso?',
  { access: { free: true } }
)
export const refused = files('pt', ['minhas senhas.txt', 'Guia do Lich ação.build'], ASK)
export const dropping = files('pt', ['Guia do Lich ação.build'], '', {}, () =>
  useDragging.setState({ over: true })
)
export const many = files(
  'pt',
  [
    ...MIXED,
    'fase 1 do guia.build',
    'fase 2 do guia.build',
    'um nome de arquivo muito comprido mesmo.txt',
    'print 2.png',
    'filtro.filter'
  ],
  ASK
)
export const sent = scene({
  language: 'pt',
  after: (frame) => {
    // A low window opens at the end of the answer; the picture is of the message.
    for (const part of frame.querySelectorAll('.poe2-chat *')) {
      part.scrollTop = 0
    }
  },
  talk: [
    [
      'person',
      `${ASK}\n\n@"${PLACE}22/Guia do Lich ação.build" @"${PLACE}23/minhas anotações.txt"`
    ],
    [
      'ai',
      'Li os dois. Essa build é um **Lich** e pede mais espírito do que você tem. Medi no motor com o seu nível e montei um caminho em três passos; a sua build de agora continua igual até você aceitar.'
    ]
  ]
})
