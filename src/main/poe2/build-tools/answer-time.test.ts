import { afterEach, expect, it } from 'vitest'
import { numbersIn, offerIn } from '../../../shared/poe2/build-tools'
import { StructuredAgentSessionAdapterRouter } from '../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-router'
import { stoppingAppTools } from '../stop-app-tools'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { setBuildTools } from './build-tools-door'
import { withWorkshop } from './build-tools-pretend.test-support'
import { pobCode } from '../paths/apart-offers'

afterEach(() => setBuildTools(null))

it('has an AI that keeps on trying answer the player, and begins again with their next message', () => {
  let clock = 0
  const agents = { registration: () => undefined, registrations: () => [] }
  return withWorkshop(
    async ({ store, tools, ask }) => {
      await store.importCode(pobCode(PRETEND_XML))
      setBuildTools(tools)
      const router = stoppingAppTools(
        new StructuredAgentSessionAdapterRouter(Object(agents), async () => {})
      )
      const tries = (chat?: string) =>
        ask('try_changes', { options: [{ changes: [{ kind: 'item', slot: 'Ring 1' }] }] }, chat)

      expect((await tries()).text).not.toContain('waiting')
      clock = 70_000
      const late = await tries()
      expect([late.ok, late.text.endsWith('with the best you found.')]).toEqual([true, true])
      expect(numbersIn(late.text)?.options).toHaveLength(1)

      clock = 121_000
      const tooLate = await tries()
      expect([tooLate.ok, tooLate.text.includes('Answer now')]).toEqual([false, true])
      // What was found can still be kept, and another conversation has its own time.
      const offered = await ask('offer_build', { build: 'draft-1', name: 'Best' })
      expect(offerIn(offered.text)).not.toBeNull()
      expect(offered.text).not.toContain('waiting')
      expect((await tries('another')).text).not.toContain('waiting')

      // Without a program behind it, only what the app does itself is left to see.
      await (async () => router.dispatch(Object({ sessionId: 'chat' })))().catch(() => undefined)
      const next = await tries()
      expect([next.ok, next.text.includes('waiting')]).toEqual([true, false])
    },
    { now: () => clock }
  )
})
