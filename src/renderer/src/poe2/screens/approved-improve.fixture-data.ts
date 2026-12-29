// The invented person of the approved pictures, with every piece known and one build kept.
import type { Poe2Build, Poe2KeptBuild } from '../../../../shared/poe2/build'
import type { OwnPieces } from '../../../../shared/poe2/live'
import { atlasOwner } from '../atlas/atlas-owner'
import { tellKept } from '../build/kept-builds'
import { useOwnPieces } from '../live/own-pieces-store'
import type { Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import {
  APPROVED,
  APPROVED_MAIN,
  LEVEL,
  PIECES,
  showApproved
} from './approved-screens.fixture-data'

const inHand2 = { ...PIECES.worn[0]!, slot: 'Weapon 1 Swap', name: 'Grave Song', base: 'Bone Wand' }
export const ALL_PIECES: OwnPieces = {
  ...PIECES,
  worn: [
    ...PIECES.worn,
    {
      ...inHand2,
      text: 'Item Class: Wands\nRarity: Rare\nGrave Song\nBone Wand\n--------\nItem Level: 40\n--------\n+38 to maximum Life'
    } as OwnPieces['worn'][number]
  ]
}
export const keptAs = (
  build: Poe2Build,
  id: string,
  current: boolean,
  characters: readonly string[]
): Poe2KeptBuild => ({
  id,
  current,
  name: id,
  label: '',
  origin: { kind: 'file', from: '' } as unknown as Poe2KeptBuild['origin'],
  characters,
  refused: [],
  marked: null,
  className: build.character.className,
  ascendancy: build.character.ascendancy,
  level: LEVEL,
  usedAt: 0,
  broughtAt: build.source.importedAt,
  owner: atlasOwner(build),
  stage: null,
  isPlanner: false,
  guide: '',
  parts: [],
  reach: null
})
/** The app knows every piece, and that the character in the game is of this build. */
export function tellAllKnown(
  pieces: OwnPieces = ALL_PIECES,
  kept: readonly Poe2KeptBuild[] = [keptAs(APPROVED, 'Voidbound Lich', true, ['one'])]
): void {
  pretendAlso({
    poe2Live: { ...APPROVED_MAIN.poe2Live, getPieces: async () => pieces },
    poe2Build: { ...APPROVED_MAIN.poe2Build, listKept: async () => kept }
  })
  useOwnPieces.setState({ pieces })
  tellKept(kept)
}
export function showImprove(story: Story = {}): void {
  showApproved({ tab: 'shop', ...story })
  tellAllKnown()
}
