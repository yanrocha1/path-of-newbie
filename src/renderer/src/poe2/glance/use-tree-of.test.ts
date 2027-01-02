import { expect, it, vi } from 'vitest'
import { readTree } from './use-tree-of'

it('reads a tree once for all who ask together, and again after it failed', async () => {
  const tree = vi.fn(async () => null).mockRejectedValueOnce(new Error('not read'))
  vi.stubGlobal('poe2Glance', { tree })
  const both = await Promise.allSettled([readTree('1_0'), readTree('1_0')])
  expect(both.map(({ status }) => status)).toEqual(['rejected', 'rejected'])
  expect(tree).toHaveBeenCalledTimes(1)
  await expect(readTree('1_0')).resolves.toBeNull()
  expect(tree).toHaveBeenCalledTimes(2)
  vi.unstubAllGlobals()
})
