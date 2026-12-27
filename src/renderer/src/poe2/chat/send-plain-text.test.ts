import { describe, expect, it, vi } from 'vitest'
import { sendPlainText, type PlainTextTransport } from './send-plain-text'

function sending(text: string, overrides: Partial<PlainTextTransport> = {}) {
  let draft = text
  const send = vi.fn<PlainTextTransport['send']>(() => Promise.resolve(true))
  const onError = vi.fn()
  const done = sendPlainText({
    text,
    scopeKey: 'chat-1',
    aiName: 'Claude',
    refused: 'recusada',
    transport: { send, onError, sendOut: false, ...overrides } as PlainTextTransport,
    setDraft: (next) => {
      draft = next(draft)
    }
  })
  return { done, send, onError, draft: () => draft }
}

describe('sendPlainText', () => {
  it.each(['/mcp', '/permissions', '/model opus', 'arma nova?'])(
    'sends %j as the words it is',
    async (text) => {
      const { done, send, draft } = sending(text)
      expect(await done).toBe(true)
      expect(send).toHaveBeenCalledExactlyOnceWith(text, [])
      expect(draft()).toBe('')
    }
  )

  it('gives the text back when the message is refused', async () => {
    const { done, onError, draft } = sending('olá', { send: () => Promise.resolve(false) })
    expect(await done).toBe(false)
    expect(draft()).toBe('olá')
    expect(onError).toHaveBeenLastCalledWith('recusada')
  })

  it('gives the pictures back too, and sends them without words', async () => {
    const print = { id: 'p1', path: 'D:/prints/p1.png' }
    let prints: readonly (typeof print)[] = [print]
    const send = vi.fn<PlainTextTransport['send']>(() => Promise.resolve(false))
    await sendPlainText({
      text: '',
      scopeKey: 'chat-1',
      aiName: 'Claude',
      refused: 'recusada',
      transport: { send, onError: vi.fn(), sendOut: false } as unknown as PlainTextTransport,
      setDraft: () => {},
      prints,
      setPrints: (next) => {
        prints = next(prints)
      }
    })
    expect(send).toHaveBeenCalledExactlyOnceWith('', [print])
    expect(prints).toEqual([print])
  })

  it('gives back what was refused beside what was added since', async () => {
    const one = { id: 'p1', path: 'D:/prints/p1.png' }
    const two = { id: 'p2', path: 'D:/prints/p2.png' }
    let draft = 'olá'
    let prints: readonly (typeof one)[] = [one]
    let answer: (sent: boolean) => void = () => {}
    const done = sendPlainText({
      text: draft,
      scopeKey: 'chat-1',
      aiName: 'Claude',
      refused: 'recusada',
      transport: {
        send: () => new Promise<boolean>((resolve) => void (answer = resolve)),
        onError: vi.fn(),
        sendOut: false
      } as unknown as PlainTextTransport,
      setDraft: (next) => {
        draft = next(draft)
      },
      prints,
      setPrints: (next) => {
        prints = next(prints)
      }
    })
    draft = 'e a arma?'
    prints = [two]
    answer(false)
    expect(await done).toBe(false)
    expect(draft).toBe('olá\n\ne a arma?')
    expect(prints).toEqual([one, two])
  })

  it.each([
    ['at once', () => false],
    ['later', () => Promise.resolve(false)]
  ])(
    'leaves in the field a question that was never there, when refused %s',
    async (_when, send) => {
      let draft = ''
      await sendPlainText({
        text: 'esta build é boa?',
        scopeKey: 'chat-1',
        aiName: 'Claude',
        refused: 'recusada',
        transport: { send, onError: vi.fn(), sendOut: false } as unknown as PlainTextTransport,
        setDraft: (next) => {
          draft = next(draft)
        }
      })
      expect(draft).toBe('esta build é boa?')
    }
  )

  it('sends nothing while the conversation is held', async () => {
    const { done, send, draft } = sending('olá', { sendBlockedReason: 'espere' })
    expect(await done).toBe(false)
    expect(send).not.toHaveBeenCalled()
    expect(draft()).toBe('olá')
  })
})
