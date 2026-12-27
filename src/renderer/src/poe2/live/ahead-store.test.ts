import { beforeEach, expect, it, vi } from 'vitest'
import type { AheadLack, AheadWhere } from '../../../../shared/poe2/live'
import { askWhereToGet, useAheadStore } from './ahead-store'

const lack = { what: 'int', level: 31, need: 62, has: 48 } as AheadLack
const whereToGet = vi.fn<() => Promise<AheadWhere>>()
const shown = () => useAheadStore.getState().where?.read

beforeEach(() => {
  whereToGet.mockReset()
  vi.stubGlobal('window', { api: { poe2Live: { whereToGet } } })
  useAheadStore.setState({ of: 'me', ahead: { next: lack, spirit: null }, where: null })
})

it('asks again for what was not all measured, and keeps the whole answer', async () => {
  // Not even what the person will lack could be measured again.
  whereToGet.mockResolvedValueOnce({ of: null, rows: [], missed: true })
  await askWhereToGet()
  expect(shown()).toMatchObject({ rows: [], missed: true })
  whereToGet.mockResolvedValueOnce({ of: lack, rows: [], missed: true })
  await askWhereToGet()
  whereToGet.mockResolvedValueOnce({ of: lack, rows: [] })
  await askWhereToGet()
  expect(shown()).toEqual({ of: lack, rows: [] })
  await askWhereToGet()
  expect(whereToGet).toHaveBeenCalledTimes(3)
})

it('does not take a failure for nowhere to get it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  whereToGet.mockRejectedValueOnce(new Error('the engine fell'))
  await askWhereToGet()
  expect(shown()).toMatchObject({ rows: [], missed: true })
})
