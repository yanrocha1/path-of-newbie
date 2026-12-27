// The Playing tab with what the invented build will ask of the person.
import type { LiveAhead } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useAheadStore } from '../live/ahead-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { LACK, showAhead, whereFor } from './look-ahead.fixture-data'
import { Full, pause, type Story } from './pretend-app.fixture-data'

async function shown(where: string): Promise<HTMLElement> {
  for (let tries = 0; tries < 40; tries += 1) {
    const found = document.querySelector<HTMLElement>(where)
    if (found) {
      return found
    }
    await pause()
  }
  throw new Error(`Never shown: ${where}`)
}

const at = (
  story: Story,
  ahead: LiveAhead,
  { opens = false, ...more }: { opens?: boolean } & Parameters<typeof showAhead>[2] = {}
) =>
  defineFixture({
    setup: () => {
      useAheadStore.setState({ of: null, ahead: null, where: null })
      showAhead(story, ahead, more)
    },
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      showAhead(story, ahead, more)
      // It is measured a moment after the last change.
      const line = await shown(ahead.next ? '.pl-ahead' : '.pl-spirit')
      // On a small screen the numbers are under the pieces.
      document.querySelector('.pl-spirit')?.scrollIntoView({ block: 'end' })
      if (opens) {
        line.click()
        await shown('.pl-where')
        await pause()
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })

const next = (change: Partial<typeof LACK> = {}): LiveAhead => ({
  next: { ...LACK, ...change },
  spirit: null
})

export const line = at({}, next())
export const lineEnglish = at({ language: 'en' }, next())
export const lineOfBuild = at({}, next({ of: 'lent', stage: '3', by: { slot: 'Body Armour' } }))
export const where = at({}, next(), { opens: true })
export const whereEnglish = at({ language: 'en' }, next(), { opens: true })
export const nowhere = at({}, next({ points: null }), {
  opens: true,
  where: { of: next({ points: null }).next, rows: [] }
})
export const whereMissed = at({}, next({ points: null }), {
  opens: true,
  where: { of: next({ points: null }).next, rows: [], missed: true }
})
export const wherePartly = at({}, next(), {
  opens: true,
  where: { ...whereFor(LACK), missed: true }
})

const spirit = (change: object = {}): LiveAhead => ({
  next: null,
  spirit: {
    asked: 90,
    has: 60,
    off: [{ name: 'Herald of Ash', spirit: 30 }],
    unsure: false,
    of: 'mine',
    ...change
  }
})
export const spiritShort = at({}, spirit())
export const spiritShortEnglish = at({ language: 'en' }, spirit())
export const spiritMaybe = at({}, spirit({ unsure: true }))
export const spiritMaybeEnglish = at({ language: 'en' }, spirit({ unsure: true }))
export const spiritOfSome = at({}, spirit({ unsure: true, of: 'some' }))
export const spiritAndLine = at({}, { ...next(), spirit: spirit({ of: 'build' }).spirit })
