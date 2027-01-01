// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { NativeChatStructuredComposerTransport } from '@/components/native-chat/composer/submit/native-chat-structured-composer-transport'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  MAX_ATTACHMENT_BYTES,
  type AttachmentKind,
  type KeptAttachment
} from '../../../../../shared/poe2/attachments'
import { aiById, type AiId } from '../../ai/ai-registry'
import { updatePreferences } from '../../preferences/preferences-store'
import { dropSentQuestion, takeDraftAlong } from '../new-question'
import { sendPlainText } from '../send-plain-text'
import { hasDrafts } from '../unsent-drafts'
import {
  attach,
  bringAttached,
  dropAttachedFiles,
  filesInPaste,
  handsFilesOver,
  readAttachedFiles,
  setAttachedFiles,
  takeReturnedFiles,
  wordsAlone
} from './attached-files'
import { ComposeField } from './ComposeField'
import { dropPrints, readPrints } from './prints'

const bringFiles = vi.hoisted(() => vi.fn(async (_files: readonly File[]) => {}))
vi.mock('../../bring/bring-store', () => ({ bringFiles }))
vi.mock('../voice/use-voice', () => ({
  useVoice: () => ({ step: { kind: 'off' }, start: () => {} })
}))

const FOLDER =
  'C:\\Users\\Zé da Silva\\OneDrive\\App\\agent-session-attachments\\11111111-1111-4111-8111-1111111111'
let count = 0
const gone = new Set<string>()
const kinds: Record<string, AttachmentKind> = { pdf: 'pdf', build: 'build', exe: 'other' }
const factsOf = (path: string): KeptAttachment => {
  const name = path.split('\\').at(-1)!
  const kind = kinds[name.split('.').at(-1)!] ?? 'text'
  const build = { name: 'Lich de Faísca', character: 'Lich', level: 42, count: 1 }
  return { path, name, kind, ...(kind === 'build' && { build }) }
}
const keep = vi.fn(async ({ name }: { name: string; bytes: Uint8Array }) =>
  name === 'senhas.txt'
    ? { ok: false as const, why: 'private' as const }
    : {
        ok: true as const,
        ...factsOf(`${FOLDER}${String((count += 1)).padStart(2, '0')}\\${name}`)
      }
)
const file = (name: string, type = ''): File => new File(['x'], name, { type })
const picture = (name = 'image.png'): File => file(name, 'image/png')
const names = (scope = 's'): string[] => readAttachedFiles(scope).map(({ name }) => name)

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  gone.clear()
  dropAttachedFiles()
  dropPrints()
  updatePreferences({ language: 'pt' })
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  Object.assign(window, {
    api: {
      ...window.api,
      ui: { saveClipboardImageAsTempFile: async () => `${FOLDER}99\\print.png` },
      poe2Attachments: {
        keep,
        look: async (paths: string[]) =>
          paths.map((path) => (gone.has(path) ? null : factsOf(path))),
        open: async (path: string) => ({ name: factsOf(path).name, bytes: new Uint8Array([1]) })
      }
    }
  })
})

const onSend = vi.fn()
const field = (props: { value?: string; ai?: AiId } = {}): React.JSX.Element => (
  <TooltipProvider>
    <ComposeField
      scope="s"
      value={props.value ?? ''}
      ai={aiById(props.ai ?? 'claude')}
      canSend
      onChange={() => {}}
      onSend={onSend}
    />
  </TooltipProvider>
)
const paste = (files: File[], text = ''): boolean =>
  fireEvent.paste(screen.getByRole('textbox'), { clipboardData: { files, getData: () => text } })
const enter = (): boolean => fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })

it('takes several files of any kind at once, pasted, each as a chip that comes off', async () => {
  render(field())
  expect(paste([file('minhas anotações.txt'), file('Guia ação.build'), picture()])).toBe(false)
  await screen.findByText('Lich de Faísca')
  expect(screen.getByText('Build · Lich · nível 42')).toBeTruthy()
  expect(screen.getByText('TXT')).toBeTruthy()
  expect(readPrints('s')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Remover minhas anotações.txt' }))
  expect(names()).toEqual(['Guia ação.build'])
  enter()
  await waitFor(() => expect(onSend).toHaveBeenCalledOnce())
})

it('takes them by the button too, of any kind', async () => {
  const { container } = render(field())
  const picker = container.querySelector('input[type=file]')!
  expect(picker.getAttribute('accept')).toBeNull()
  fireEvent.change(picker, { target: { files: [file('a.exe'), file('b.txt')] } })
  await screen.findByText('b.txt')
  expect(names()).toEqual(['a.exe', 'b.txt'])
})

it('leaves pasted words as words, even with the picture a sheet adds to them', () => {
  const getData = (): string => 'Vida\t1200'
  const list = (...files: File[]): FileList => files as unknown as FileList
  expect(filesInPaste({ files: list(), getData })).toEqual([])
  expect(filesInPaste({ files: list(picture()), getData })).toEqual([])
  expect(filesInPaste({ files: list(picture('mapa.png')), getData })).toHaveLength(1)
  expect(filesInPaste({ files: list(picture()), getData: () => '' })).toHaveLength(1)
})

it('refuses with the reason: a login, too large, too many, a folder', async () => {
  const large = file('filme.mp4')
  Object.defineProperty(large, 'size', { value: MAX_ATTACHMENT_BYTES + 1 })
  const folder = file('Pasta')
  folder.arrayBuffer = () => Promise.reject(new Error('NotReadableError'))
  expect(await attach('s', [file('senhas.txt'), large, folder, file('ok.txt')])).toEqual([
    { why: 'private', name: 'senhas.txt' },
    { why: 'size', name: 'filme.mp4' },
    { why: 'failed', name: 'Pasta' }
  ])
  expect(names()).toEqual(['ok.txt'])
  const many = Array.from({ length: 12 }, (_, at) => file(`${at}.txt`))
  expect((await attach('s', many)).map(({ why }) => why)).toEqual(['count', 'count', 'count'])
  expect(names()).toHaveLength(10)
})

it.each<[AiId, string, RegExp]>([
  ['chatgpt', 'guia.pdf', /ChatGPT não lê PDF/],
  ['opencode', 'guia.pdf', /OpenCode não lê PDF/],
  ['claude', 'jogo.exe', /Nenhuma IA lê/],
  ['claude', 'guia.pdf', /^$/],
  ['opencode', 'notas.txt', /^$/]
])('says before sending what %s cannot read of %s', async (ai, name, said) => {
  render(field({ ai }))
  paste([file(name)])
  await screen.findByText(name.split('.')[1]!.toUpperCase())
  expect(screen.queryByRole('status')?.textContent ?? '').toMatch(said)
})

it('says that the free AI may not see a picture', async () => {
  render(field({ ai: 'opencode' }))
  paste([picture()])
  expect((await screen.findByRole('status')).textContent).toMatch(/pode não ver imagens/)
})

it('does not send a file that is gone from the disk, and says which', async () => {
  render(field({ value: 'olha' }))
  paste([file('some.txt'), file('fica.txt')])
  await waitFor(() => expect(readAttachedFiles('s').every(({ kept }) => kept)).toBe(true))
  gone.add(readAttachedFiles('s')[0]!.kept!.path)
  enter()
  expect((await screen.findByRole('alert')).textContent).toContain('some.txt')
  expect(onSend).not.toHaveBeenCalled()
  expect(names()).toEqual(['fica.txt'])
  enter()
  await waitFor(() => expect(onSend).toHaveBeenCalledOnce())
})

it('sends the words with the files, and gives both back when refused', async () => {
  await attach('s', [file('ação 1.txt')])
  const send = vi.fn((_text: string) => Promise.resolve(false))
  const files = readAttachedFiles('s')
  const transport = {
    send,
    sendOut: false,
    onError: () => {}
  } as unknown as NativeChatStructuredComposerTransport
  const isSent = sendPlainText({
    text: 'olha',
    scopeKey: 's',
    aiName: 'Claude',
    transport,
    setDraft: () => {},
    files,
    setFiles: (next) => setAttachedFiles('s', next(readAttachedFiles('s'))),
    refused: 'não foi'
  })
  expect(names()).toEqual([])
  expect(await isSent).toBe(false)
  expect(names()).toEqual(['ação 1.txt'])
  const sent = send.mock.calls[0]![0]
  expect(sent).toBe(`olha\n\n@"${files[0]!.kept!.path}"`)
  expect(wordsAlone(sent)).toBe('olha')
})

it('hands builds with no words to the talk that brings one, and nothing else', async () => {
  await attach('s', [file('a.build'), file('b.build')])
  expect(handsFilesOver('s', 'adapta para o meu nível')).toBe(false)
  expect(handsFilesOver('s', ' ')).toBe(true)
  await bringAttached('s')
  expect(bringFiles.mock.calls[0]![0].map(({ name }) => name)).toEqual(['a.build', 'b.build'])
  expect(names()).toEqual([])
  await attach('s', [file('a.build'), file('b.txt')])
  expect(handsFilesOver('s', '')).toBe(false)
})

it('keeps the files with what is being written, wherever it goes', async () => {
  const [from, to] = ['um', 'dois'].map(structuredAgentSessionDraftScopeKey) as [string, string]
  const slow = Promise.withResolvers<void>()
  keep.mockImplementationOnce(async ({ name }) => {
    await slow.promise
    return { ok: true, ...factsOf(`${FOLDER}77\\${name}`) }
  })
  const reading = attach(from, [file('lento.txt')])
  takeDraftAlong('um', 'dois')
  slow.resolve()
  await reading
  expect(readAttachedFiles(from)).toEqual([])
  expect(readAttachedFiles(to)[0]).toMatchObject({ name: 'lento.txt', kept: { kind: 'text' } })
  expect(hasDrafts()).toBe(true)
  updateNativeChatComposerDraft(to, { text: 'outra coisa' }, 'immediate')
  dropSentQuestion(to, 'enviada')
  expect(names(to)).toEqual(['lento.txt'])
  dropSentQuestion(to, 'outra coisa')
  expect(names(to)).toEqual([])
})

it('makes chips again of a message that came back to be changed', async () => {
  const text = `olha\n\n@"${FOLDER}42\\Guia ação.build"`
  updateNativeChatComposerDraft('s', { text }, 'immediate')
  await takeReturnedFiles('s')
  expect(readNativeChatComposerDraft('s').text).toBe('olha')
  expect(readAttachedFiles('s')).toMatchObject([
    { name: 'Guia ação.build', kept: { kind: 'build' } }
  ])
})
