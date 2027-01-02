import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  copyFor,
  HOUR,
  longestSilence,
  MINUTE,
  pretendPlayer,
  type PretendPlayer
} from './counting-trade-site.test-support'
import { limitHeaders } from './pretend-trade-site.test-support'
import {
  byTheClock,
  freeFrom,
  heard,
  heldUntil,
  NO_LIMITS,
  NOTHING_USED,
  roomAt
} from './trade-limits'

const SECOND = 1000
const EVERY = 7.5 * SECOND
const NOW = Date.parse('2030-01-01T12:00:00Z')

describe('a player who copies more than the site allows', () => {
  let player: PretendPlayer
  beforeEach(async () => {
    player = await pretendPlayer()
  })
  afterEach(() => player.done())

  /** The app never takes more than its share of any window, and is never refused. */
  const expectWithin = (share = 0.8): void => {
    expect(player.site.seen.refused).toBe(0)
    expect(player.site.seen.fullest).toBeLessThanOrEqual(share)
  }

  it('forty in five minutes: slower, never silent', async () => {
    await copyFor(player, 40, EVERY)
    expectWithin()
    expect(player.site.seen.searches).toHaveLength(24)
    expect(player.seen.longestSaid).toBeLessThan(30 * SECOND)
    expect(longestSilence(player)).toBeLessThan(MINUTE)
    // And goes on like that.
    await copyFor(player, 80, EVERY)
    expectWithin()
    expect(player.site.seen.searches.length).toBeGreaterThan(50)
    expect(longestSilence(player)).toBeLessThan(MINUTE)
  })

  it('four hundred in six hours, and as many after', async () => {
    await copyFor(player, 800, 54 * SECOND)
    expectWithin()
    expect(player.site.seen.searches.length).toBeGreaterThan(700)
    expect(player.seen.longestSaid).toBeLessThan(3 * MINUTE)
    expect(longestSilence(player)).toBeLessThan(3 * MINUTE)
  })

  it('counts what is asked outside the app', async () => {
    await copyFor(player, 80, EVERY, (at) => (at % 4 === 0 ? player.site.outside() : undefined))
    // The person's own go over that share, and the app gives way.
    expectWithin(28 / 30)
    expect(player.seen.longestSaid).toBeLessThan(3 * MINUTE)
  })

  it('opened after the person used most of it, hears that from the first answer', async () => {
    for (let one = 0; one < 20; one += 1) {
      player.site.outside()
      await player.time.pass(6 * SECOND)
    }
    await copyFor(player, 80, EVERY)
    expectWithin()
  })

  it('knows its own questions when opened again', async () => {
    await copyFor(player, 80, EVERY, async (at) => {
      if (at % 10 === 9) {
        await player.close()
        await player.reopen()
      }
    })
    expectWithin()
    expect(player.seen.longestSaid).toBeLessThan(MINUTE)
  })

  it.each([HOUR, -HOUR])(
    'the clock changed by %d with the app open changes nothing',
    async (by) => {
      await copyFor(player, 80, EVERY, (at) => (at === 30 ? player.time.setClock(by) : undefined))
      expectWithin()
      expect(player.site.seen.searches.length).toBeGreaterThan(30)
      expect(player.seen.longestSaid).toBeLessThan(MINUTE)
    }
  )

  it.each([
    ['ahead', 24 * HOUR, false],
    ['ahead, and the PC turned off and on', 24 * HOUR, true],
    ['back', -24 * HOUR, false]
  ])('the clock set %s with the app closed never goes over', async (_how, by, restarts) => {
    await copyFor(player, 80, EVERY, async (at) => {
      if (at === 30) {
        await player.close()
        player.time.setClock(by)
        if (restarts) {
          player.time.restartPc()
        }
        await player.reopen()
      }
    })
    expectWithin()
    expect(player.seen.longestSaid).toBeLessThan(6 * MINUTE)
  })

  it('the clock set ahead at every opening does not win more questions', async () => {
    await copyFor(player, 80, EVERY, async (at) => {
      if (at % 5 === 4) {
        await player.close()
        player.time.setClock(24 * HOUR)
        await player.reopen()
      }
    })
    expectWithin()
  })

  it('a night with the PC off costs one question to hear that all is free', async () => {
    await copyFor(player, 40, EVERY)
    await player.close()
    await player.time.pass(9 * HOUR)
    player.time.restartPc()
    await player.reopen()
    player.seen.longestSaid = 0
    const { answered } = player.seen
    await copyFor(player, 5, 20 * SECOND)
    expect(player.seen.longestSaid).toBe(0)
    expect(player.seen.answered).toBe(answered + 5)
  })
})

describe('the caution', () => {
  const allowed = [{ most: 30, seconds: 300 }]
  const asked = (times: number) => ({
    ...NOTHING_USED,
    own: Array.from({ length: times }, (_, at) => NOW - 10 * SECOND + at),
    allowed
  })

  it('is for what the app does by itself, and the person may use more', () => {
    expect(freeFrom(asked(13), NOW, 'app')).toBeGreaterThan(NOW)
    expect(freeFrom(asked(13), NOW, 'person')).toBe(NOW)
  })

  it('leaves two free in the shortest window', () => {
    const short = { ...asked(3), allowed: [{ most: 5, seconds: 10 }] }
    expect(roomAt({ ...short, own: short.own.slice(1) }, NOW, 'person')).toBe(NOW)
    expect(roomAt(short, NOW, 'person')).toBeGreaterThan(NOW)
  })

  it('keeps some for the person on the site, whoever asks', () => {
    expect(freeFrom(asked(23), NOW, 'person')).toBeLessThan(NOW + 200 * SECOND)
    expect(freeFrom(asked(24), NOW, 'person')).toBeGreaterThan(NOW + 200 * SECOND)
  })
})

describe('what the site says', () => {
  const headers = (state: string): Headers => new Headers(limitHeaders('search', state))
  const after = (state: string): number => freeFrom(heard(NOTHING_USED, headers(state), NOW), NOW)

  it('is read of every window, with room to spare', () => {
    expect(after('1:10:0,1:60:0,2:300:0')).toBe(NOW)
    expect(after('3:10:0,3:60:0,3:300:0')).toBe(NOW + 15 * SECOND)
    // The ninth oldest of the minute is not of the last ten seconds.
    expect(after('1:10:0,9:60:0,9:300:0')).toBe(NOW + 55 * SECOND)
    expect(heldUntil(headers('6:10:60,6:60:0,6:300:0'), NOW)).toBe(NOW + 71 * SECOND)
    for (const broken of ['', 'x', '1:2', ':::']) {
      expect(after(broken)).toBe(NOW)
      expect(heldUntil(headers(broken), NOW)).toBe(NOW)
    }
  })

  it('does not make older questions of others look new each time', () => {
    const first = heard(NOTHING_USED, headers('0:10:0,0:60:0,18:300:0'), NOW)
    const later = NOW + 50 * SECOND
    const again = heard(first, headers('0:10:0,0:60:0,18:300:0'), later)
    expect(freeFrom(again, later)).toBe(NOW + 245 * SECOND)
    // One more, and new: only that one is.
    const more = heard(first, headers('1:10:0,1:60:0,19:300:0'), later)
    expect(more.others.at(-1)).toBe(later)
    expect(more.others.at(-2)).toBe(NOW - 60 * SECOND)
  })
})

it('a wait the site asked for outlives a clock set ahead with the app closed', () => {
  const limits = {
    ...NO_LIMITS,
    search: NOW + 10 * MINUTE,
    stoppedUntil: NOW + 6 * HOUR,
    seen: { at: NOW, up: HOUR }
  }
  const at = NOW + 24 * HOUR
  expect(byTheClock(limits, { at, up: HOUR + MINUTE }, true)).toMatchObject({
    search: at + 9 * MINUTE,
    stoppedUntil: at + 6 * HOUR - MINUTE
  })
  // Turned off for the night: the site's wait still counts from there, the app's own stop has ended.
  expect(byTheClock(limits, { at, up: MINUTE }, true)).toMatchObject({
    search: at + 9 * MINUTE,
    stoppedUntil: NOW + 6 * HOUR
  })
})
