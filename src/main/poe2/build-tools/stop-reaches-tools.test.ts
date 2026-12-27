import { afterEach, expect, it } from 'vitest'
import { StructuredAgentSessionAdapterRouter } from '../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-router'
import { runAppTool } from '../app-tools'
import { stoppingAppTools } from '../stop-app-tools'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { setBuildTools } from './build-tools-door'
import { withWorkshop } from './build-tools-pretend.test-support'
import { pobCode } from '../paths/apart-offers'

afterEach(() => setBuildTools(null))

it('ends the calculation with the button Stop, whichever the AI', () =>
  withWorkshop(async ({ store, tools, lending }) => {
    await store.importCode(pobCode(PRETEND_XML))
    setBuildTools(tools)
    lending.onLoad = () => new Promise(() => {})
    const agents = { registration: () => undefined, registrations: () => [] }
    const router = stoppingAppTools(
      new StructuredAgentSessionAdapterRouter(Object(agents), async () => {})
    )
    const stops = [
      () => router.cancelTurn(Object({ sessionId: 'chat' })),
      () => router.interruptTurn(Object({ sessionId: 'chat' })),
      () => router.closeSession('chat')
    ]
    for (const stop of stops) {
      const asked = runAppTool('see_build', {}, 'chat')
      // Without a program behind it, only what the app does itself is left to see.
      await (async () => stop())().catch(() => undefined)
      expect((await asked).text).toContain('pressed Stop')
    }
  }))
