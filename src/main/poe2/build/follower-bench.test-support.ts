// A followed file on a real disk, with the store, the swaps and the follower of the app around it.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, expect, vi } from 'vitest'
import type { FollowState } from '../../../shared/poe2/followed-build'
import type { SwapRequest } from '../../../shared/poe2/swap'
import { SwapDesk } from '../swap/swap-desk'
import { SwapHistory } from '../swap/swap-history'
import {
  PRETEND_SUPPORTS,
  PRETEND_TREE,
  PRETEND_XML,
  pretendEngine
} from '../swap/swap-pretend.test-support'
import { BuildFollower } from './build-follower'
import { Poe2BuildStore } from './build-store'
import path from 'node:path'

export const PACE = { look: 20, settle: 40, gone: 120, damaged: 200, away: 30, read: 2000 }
export const RING =
  'Item Class: Rings\r\nRarity: Rare\r\nNew Loop\r\nSapphire Ring\r\n--------\r\n+55 to maximum Life'
export const SUPPORT: SwapRequest = {
  id: 'local:chat/support',
  suggestion: {
    kind: 'support',
    skill: 'contagion',
    remove: 'Swift Affliction I',
    add: 'magnified area ii'
  },
  itemText: null,
  attribute: null,
  calculate: true
}
export const RING_SWAP: SwapRequest = {
  ...SUPPORT,
  id: 'local:chat/ring',
  suggestion: { kind: 'item', slot: 'ring1' },
  itemText: RING
}

export const RUNE = '<RuneSlot slotName="Helmet Rune #1" runeName="Iron Rune"/>'
export const level = (value: number, xml = PRETEND_XML): string =>
  xml.replace('level="42"', `level="${value}"`)

export let home: string
export let data: string
export let file: string
export let store: Poe2BuildStore
export let desk: SwapDesk
export let follower: BuildFollower
export let told: FollowState[]
export let writes: number
/** Where a reading of the file under way stops, and goes on when the test says so. */
export let midway: () => Promise<void>

export function open(pace = PACE): void {
  told = []
  writes = 0
  midway = async () => {}
  store = new Poe2BuildStore({
    userDataDir: data,
    onChanged: () => void (writes += 1)
  })
  desk = new SwapDesk({
    store,
    engine: pretendEngine(),
    readSupports: async () => PRETEND_SUPPORTS,
    readTree: async () => PRETEND_TREE
  })
  const history = new SwapHistory(data)
  follower = new BuildFollower({
    store: store.original,
    behind: async (xml) => {
      await midway()
      return history.behind(xml)
    },
    changed: (state) => void told.push(state),
    pace
  })
}

export async function bring(place = file, xml = PRETEND_XML): Promise<void> {
  await writeFile(place, xml)
  await follower.follow(place, await store.importText(xml, path.basename(place)), xml)
}

/** The first look at the file just brought is over: it gives the time of the reading once more. */
export async function firstLook(): Promise<void> {
  const { readAt } = follower.state()
  await until((state) => state.readAt !== readAt)
}

export const pause = (ms = 150): Promise<void> => new Promise((done) => setTimeout(done, ms))
export const levelNow = async (): Promise<number | undefined> =>
  (await store.getCurrent())?.character.level
export const until = (is: (state: FollowState) => boolean): Promise<FollowState> =>
  vi.waitFor(
    () => {
      const state = follower.state()
      expect(is(state)).toBe(true)
      return state
    },
    { timeout: 4000, interval: 10 }
  )
export const news = async (): Promise<NonNullable<FollowState['news']>> =>
  (await until((state) => state.news !== null)).news!
export const trouble = async (which: FollowState['trouble']): Promise<FollowState> =>
  until((state) => state.trouble === which)
export const accept = async (swap: SwapRequest): Promise<void> => {
  await desk.check(swap)
  expect(await desk.accept(swap.id)).toMatchObject({ status: 'accepted' })
}
export const reopen = (): void => {
  follower.close()
  open()
}

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'poe2-follow-'))
  data = path.join(home, 'data')
  await mkdir(data)
  await mkdir(path.join(home, 'Builds'))
  file = path.join(home, 'Builds', 'Minha Lich.xml')
  open()
  // That there is no build yet is told too, before or after the first import: it is no writing.
  await follower.get()
  writes = 0
})
afterEach(async () => {
  follower.close()
  await follower.get()
  await rm(home, { recursive: true, force: true })
})

export const stopMidway = (wait: typeof midway): void => {
  midway = wait
}
