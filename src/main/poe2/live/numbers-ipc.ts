import { ipcMain } from 'electron'
import { ITEM_SLOTS } from '../../../shared/poe2/highlight-targets'
import { POE2_LIVE_CHANNELS, type GoalPlace, type WeaponSet } from '../../../shared/poe2/live'
import { onlyApp, quietly } from './live-ipc-guards'
import { isSaidAttributes } from './own-attributes'
import type { personNow } from './person-now'

function weaponSetAsked(raw: unknown): WeaponSet {
  if (raw !== undefined && raw !== 1 && raw !== 2) {
    throw new Error('Blocked by Path of Newbie: invalid weapon set')
  }
  return raw ?? 1
}

function placeAsked(raw: unknown): GoalPlace {
  const { slot, weaponSet, itemSetId }: Partial<Record<string, unknown>> = Object(raw)
  const known = ITEM_SLOTS.find((one) => one === slot)
  if (!known || typeof itemSetId !== 'string' || itemSetId.length > 64) {
    throw new Error('Blocked by Path of Newbie: invalid place')
  }
  return { slot: known, weaponSet: weaponSetAsked(weaponSet), itemSetId }
}

export function registerNumbers({
  ready,
  numbers,
  lastNumbers,
  numbersWith,
  sayAttributes
}: Pick<
  ReturnType<typeof personNow>,
  'numbers' | 'lastNumbers' | 'numbersWith' | 'sayAttributes'
> & {
  readonly ready: Promise<void>
}): void {
  ipcMain.handle(POE2_LIVE_CHANNELS.numbers, async (event, weaponSet: unknown) => {
    onlyApp(event)
    return quietly(numbers(weaponSetAsked(weaponSet)))
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.numbersWith, async (event, place: unknown) => {
    onlyApp(event)
    return quietly(numbersWith(placeAsked(place)))
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.sayAttributes, async (event, said: unknown, of: unknown) => {
    onlyApp(event)
    if (
      (said !== null && !isSaidAttributes(said)) ||
      (of !== null && (typeof of !== 'string' || of.length > 200))
    ) {
      throw new Error('Blocked by Path of Newbie: invalid attributes')
    }
    return quietly(sayAttributes(said, of))
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.lastNumbers, async (event, weaponSet: unknown) => {
    onlyApp(event)
    await ready
    return quietly(lastNumbers(weaponSetAsked(weaponSet)))
  })
}
