import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { ownPieces } from './own-pieces'
import { ownerOfBuild } from './piece-piles'

const RING =
  'Item Class: Rings\nRarity: Rare\nÂnsia da Maldição\nGold Ring\n--------\nItem Level: 40'

it('the pieces known only by a build go to its newer version, and the older one keeps them', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'poe2-pieces-along-'))
  const wornBy = (build: string) =>
    ownPieces(root, () => ({ is: 'character', key: ownerOfBuild(build), known: [] }))
  await wornBy('old').wear([{ slot: 'Ring 1', text: RING }])
  await wornBy('old').alsoFor('old', 'new')
  for (const build of ['old', 'new']) {
    expect((await wornBy(build).texts()).map(({ text }) => text)).toEqual([RING])
  }
  await rm(root, { recursive: true, force: true })
})
