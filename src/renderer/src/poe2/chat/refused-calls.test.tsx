// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
// Before the test, or the wait for it would count as the conversation's.
import '@/components/native-chat/NativeChatView'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { TooltipProvider } from '@/components/ui/tooltip'
import { refreshBots } from '@/lib/bot-catalog'
import { useAppStore } from '@/store'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { isPoe2AllowedRuntimeRpcMethod } from '../../../../shared/poe2/rpc-allowlist'
import { leaveOutRefusedCalls } from '../shell/left-out-calls'
import { Conversation } from './Conversation'
import { usePoe2Preferences } from '../preferences/preferences-store'

afterEach(() => {
  cleanup()
  leaveOutRefusedCalls(false)
})

const TAB = {
  id: 'tab',
  entityId: '0190a000-0000-7000-8000-000000000001',
  worktreeId: 'folder',
  groupId: 'group',
  contentType: 'agent-session',
  agentSessionAgent: 'claude',
  label: 'Minha build',
  createdAt: 1
}

it('asks main for nothing that main refuses when a conversation opens', async () => {
  const asked: string[] = []
  const api = (name: string): unknown =>
    new Proxy(() => {}, {
      get: (_target, key) => (key === 'then' ? undefined : api(`${name}.${String(key)}`)),
      apply: (_target, _this, [request]: [{ method: string }]) => {
        if (name === 'runtime.call' || name === 'runtime.subscribe') {
          asked.push(request.method)
        }
        return name === 'runtime.call'
          ? Promise.resolve({ ok: false, error: { code: 'forbidden', message: 'no' } })
          : name === 'runtime.subscribe'
            ? Promise.resolve({ unsubscribe() {}, sendBinary() {} })
            : /\.on[A-Z]/.test(name)
              ? () => {}
              : Promise.resolve(name.startsWith('preflight') ? { agents: [] } : null)
      }
    })
  vi.stubGlobal('api', new Proxy({}, { get: (_target, key) => api(String(key)) }))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useAppStore.setState({ settings: getDefaultSettings('/pretend') })
  usePoe2Preferences.setState({ chatOpen: true })
  leaveOutRefusedCalls()
  render(
    <TooltipProvider>
      <ConfirmationDialogProvider>
        <Conversation tab={TAB as never} onChooseAi={() => {}} />
      </ConfirmationDialogProvider>
    </TooltipProvider>
  )
  for (let looks = 0; looks < 50 && !asked.includes('agentSession.subscribe'); looks++) {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)))
  }
  expect(asked).toContain('agentSession.subscribe')
  await act(async () => {
    // A link in an answer, and a conversation that begins.
    await refreshBots()
    await useAppStore.getState().checkAgentCliUpdates({ kind: 'local' })
  })
  expect(asked.filter((method) => !isPoe2AllowedRuntimeRpcMethod(method))).toEqual([])
}, 30_000)
