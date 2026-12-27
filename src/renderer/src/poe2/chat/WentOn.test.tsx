// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { MessageRow } from '@/components/native-chat/messages/rows/NativeChatMessageRow'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  AGENT_SESSION_RESTART_CONTINUATION_NOTE,
  AGENT_SESSION_RESTART_CONTINUATION_REFUSED_NOTE,
  restartContinuationMessage
} from '../../../../shared/agent-session/lifecycle/stopping/agent-session-restart-continuation'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { CompanionSurface } from './companion-surface'

afterEach(cleanup)

function said(role: 'user' | 'system', text: string, language: 'pt' | 'en' = 'pt'): string {
  usePoe2Preferences.setState({ language })
  const message: NativeChatMessage = {
    id: 'one',
    role,
    source: 'transcript',
    timestamp: 1,
    blocks: [{ type: 'text', text }]
  }
  const { container, unmount } = render(
    <TooltipProvider>
      <CompanionSurface value={{} as never}>
        <MessageRow message={message} expandSignal={false} onScrollMessageToTop={() => {}} />
      </CompanionSurface>
    </TooltipProvider>
  )
  const words = container.textContent ?? ''
  unmount()
  return words
}

it('says in the language of the app that the answer goes on, and never what Orca wrote', () => {
  const asked = restartContinuationMessage({ activity: {} as never })
  expect(said('user', asked)).toBe('Você pediu para a IA continuar a resposta.')
  expect(said('user', asked, 'en')).toBe('You asked the AI to go on with its answer.')
  expect(said('system', AGENT_SESSION_RESTART_CONTINUATION_NOTE)).toBe('')
  expect(said('system', AGENT_SESSION_RESTART_CONTINUATION_REFUSED_NOTE)).toContain(
    'Mande outra mensagem'
  )
})

it('keeps what the person wrote', () => {
  expect(said('user', 'E a minha bota?')).toContain('E a minha bota?')
})
