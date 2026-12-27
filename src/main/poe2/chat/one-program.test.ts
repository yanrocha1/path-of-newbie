import { beforeEach, expect, it, vi } from 'vitest'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/workspace/identity/floating-workspace-id'
import { StructuredAgentSessionIdleSweep } from '../../native-chat/agent-session-wire/termination/structured-agent-session-idle-sweep'
import { appIdleSweep, withOneProgram } from './one-program'

const host = vi.hoisted(() => ({ releaseIdleSession: vi.fn(async (_id: string) => {}) }))
vi.mock(
  '../../native-chat/agent-session-wire/host/structured-agent-session-registry',
  async (load) => ({ ...(await load<object>()), getStructuredAgentSessionHost: () => host })
)

const turnContext = { handedOver: vi.fn(), turnEnded: vi.fn() }
/** What this computer does, for the tests on how many programs are open. */
let clock = 0
const open = new Set<string>()
const wired = (
  machine?: Parameters<typeof withOneProgram>[1]
): Parameters<typeof withOneProgram>[0] =>
  withOneProgram(
    { resolveSessionInstructions: async () => 'help', turnContext: turnContext as never },
    { isOpen: (id) => open.has(id), now: () => clock, ...machine }
  )

let wiring: ReturnType<typeof wired>
const start = (
  sessionId: string,
  provider = 'opencode',
  workspaceId = FLOATING_TERMINAL_WORKTREE_ID
) =>
  wiring.resolveSessionInstructions(
    { sessionId, provider, location: { workspaceId } } as never,
    'folder',
    null as never,
    false
  )
const write = (sessionId: string) => wiring.turnContext.handedOver?.(sessionId, {} as never)
const answered = (sessionId: string) =>
  wiring.turnContext.turnEnded?.(
    sessionId,
    'turn',
    async () => null as never,
    async () => {}
  )
const replied = (sessionId: string) =>
  wiring.turnContext.turnReplied?.(sessionId, 'turn', async () => null as never)
const closed = () => host.releaseIdleSession.mock.calls.map(([id]) => id)

beforeEach(() => {
  host.releaseIdleSession.mockReset().mockResolvedValue(undefined)
  clock = 0
  open.clear()
  wiring = wired()
})

it.each(['opencode', 'claude', 'codex'])(
  'closes the program of the conversation left behind when another begins, with %s',
  async (provider) => {
    await start('first', provider)
    expect(closed()).toEqual([])
    await start('second', provider)
    // The window may still count the first as open, and that must not keep its program.
    expect(host.releaseIdleSession.mock.calls).toEqual([['first', true]])
  }
)

it('closes one that was still answering only when its answer ends', async () => {
  await start('first')
  await start('second')
  host.releaseIdleSession.mockClear()
  await answered('second')
  expect(closed()).toEqual([])
  await answered('first')
  expect(closed()).toEqual(['first'])
})

it('follows the person back to a conversation whose program still runs', async () => {
  await start('first')
  await start('second')
  host.releaseIdleSession.mockClear()
  write('first')
  expect(closed()).toEqual(['second'])
  write('first')
  await answered('first')
  expect(closed()).toEqual(['second'])
})

it("leaves a bot's chat alone", async () => {
  await start('bot', 'claude', 'folder:bot')
  await start('first')
  await answered('bot')
  expect(closed()).toEqual([])
})

it('goes on when a program cannot be closed', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  host.releaseIdleSession.mockRejectedValue(new Error('busy'))
  await start('first')
  await expect(start('second')).resolves.toBe('help')
  await vi.waitFor(() => expect(warn).toHaveBeenCalled())
  warn.mockRestore()
})

it('closes the program of a conversation left idle for ten minutes, not before', async () => {
  let now = 0
  const stopAgent = vi.fn(async () => {})
  const child = { phase: 'running' }
  const sweep = new StructuredAgentSessionIdleSweep({
    sessions: Object.assign(
      new Map([
        [
          'first',
          {
            child,
            journal: {
              reads: { input: async () => ({ submissions: [] }) },
              readWork: async () => null
            }
          }
        ]
      ]),
      {
        lastActivityAt: () => 0,
        touch: () => {}
      }
    ),
    serialize: async (_id: string, task: () => Promise<unknown>) => task(),
    now: () => now,
    isDisposed: () => false,
    deliveryActive: () => false,
    childWorkOpen: () => false,
    hasOpenDispatch: () => false,
    providerHoldsDispatch: () => false,
    confirmIdle: () => undefined,
    store: { getRecord: () => null },
    stopAgent,
    closeConversation: async () => true,
    logger: console,
    ...appIdleSweep(undefined)
  } as never)
  now = 9 * 60_000
  await sweep.tick()
  expect(stopAgent).not.toHaveBeenCalled()
  now = 10 * 60_000
  await sweep.tick()
  expect(stopAgent).toHaveBeenCalledWith('first')
})

it('never opens a third program while two conversations still answer', async () => {
  const answering = new Set(['first', 'second'])
  const release = vi.fn(async (id: string) => {
    if (!answering.has(id)) {
      open.delete(id)
    }
  })
  const waits: (() => void)[] = []
  wiring = wired({ release, wait: () => new Promise((resolve) => waits.push(resolve)) })
  for (const id of ['first', 'second']) {
    await start(id)
    open.add(id)
  }
  const third = vi.fn(() => open.add('third'))
  const starting = Promise.resolve(start('third')).then(third)
  await vi.waitFor(() => expect(waits).toHaveLength(1))
  expect(third).not.toHaveBeenCalled()
  answering.delete('first')
  waits[0]!()
  await starting
  expect([...open]).toEqual(['second', 'third'])
})

it('says it cannot start when no place opens in two minutes', async () => {
  wiring = wired({
    release: async () => {},
    wait: async () => {
      clock += 30_000
    }
  })
  await start('first')
  await start('second')
  open.add('first').add('second')
  await expect(start('third')).rejects.toThrow('still answering')
  expect(clock).toBe(120_000)
})

it('lets the queue of a conversation left behind go on without taking the place of the one in use', async () => {
  await start('first')
  await start('second')
  host.releaseIdleSession.mockClear()
  // Its program stays open: the next message of the queue is handed to it.
  replied('first')
  write('first')
  // Or it had closed in between, and the queue opens it again.
  replied('first')
  await start('first')
  clock = 60_000
  write('first')
  expect(closed()).toEqual([])
  await answered('first')
  expect(closed()).toEqual(['first'])
  // The person came back and wrote.
  write('first')
  expect(closed()).toEqual(['first', 'second'])
})

it('two that wait for a place never wait for each other', async () => {
  const starting = new Map<string, Promise<unknown>>()
  // As in the host: one that is starting is let go only once its start is over.
  host.releaseIdleSession.mockImplementation(async (id) => void (await starting.get(id)))
  wiring = wired({
    wait: async () => {
      clock += 500
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  await start('first')
  await start('second')
  open.add('first').add('second')
  const begin = (id: string): Promise<unknown> => {
    const begun = start(id)
    starting.set(
      id,
      begun.catch(() => {})
    )
    return begun
  }
  const third = begin('third')
  const fourth = begin('fourth')
  await new Promise((resolve) => setTimeout(resolve, 5))
  open.clear()
  await expect(Promise.all([third, fourth])).resolves.toEqual(['help', 'help'])
}, 2_000)
