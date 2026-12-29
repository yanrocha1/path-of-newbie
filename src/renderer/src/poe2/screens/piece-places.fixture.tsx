// The places of the pieces with all there may be in them: a weapon of both hands, flasks and charms,
// and a build in stages. Whom it shows is invented (approved-screens.fixture-data.ts).
import type { Poe2Build, Poe2BuildItem } from '../../../../shared/poe2/build'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { OwnPieces } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { useBuild } from '../build/current-build'
import { showGearOf } from '../build/gear-view'
import { useOwnPieces } from '../live/own-pieces-store'
import { Full, pause } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { APPROVED, APPROVED_MAIN, PIECES, showApproved } from './approved-screens.fixture-data'

const piece = (name: string, base: string): Poe2BuildItem => ({
  ...APPROVED.sets.items[0]!.slots['Weapon 1']!,
  id: name,
  name,
  base
})
const BELT = {
  'Flask 1': piece('Ultimate Life Flask', 'Ultimate Life Flask'),
  'Flask 2': piece('Ultimate Mana Flask', 'Ultimate Mana Flask'),
  'Charm 1': piece('Ruby Charm', 'Ruby Charm'),
  'Charm 2': piece('Topaz Charm', 'Topaz Charm')
}
const { 'Weapon 2': _other, ...ASKED } = APPROVED.sets.items[0]!.slots
const set = {
  ...APPROVED.sets.items[0]!,
  slots: { ...ASKED, ...BELT, 'Weapon 1': piece('Vortex Pole', 'Ashen Staff') }
}
const BUILD: Poe2Build = {
  ...APPROVED,
  sets: {
    ...APPROVED.sets,
    items: [
      { ...set, title: 'Nv 90–100' },
      { ...set, id: 'later', title: 'Nv 65–90' }
    ]
  }
}
const KINDS = {
  'Flask 1': ['lifeFlask', 'Life Flasks'],
  'Flask 2': ['manaFlask', 'Mana Flasks'],
  'Charm 1': ['charm', 'Charms'],
  'Weapon 1': ['staff', 'Staves']
} as const
const worn = Object.entries(KINDS).map(([slot, [kind, plural]]) => {
  const { name, base } = set.slots[slot as keyof typeof set.slots]!
  const own = slot === 'Weapon 1' ? 'Dusk Pole' : name
  return {
    slot,
    name: own,
    base,
    kind,
    rarity: 'rare',
    text: `Item Class: ${plural}\nRarity: Rare\n${own}\n${base}\n--------\nItem Level: 40`
  } as OwnPieces['worn'][number]
})
const PIECES_NOW: OwnPieces = {
  ...PIECES,
  worn: [...worn, ...PIECES.worn.filter(({ slot }) => !slot.startsWith('Weapon'))]
}

const bothHands = (
  tab: 'build' | 'playing',
  whose: 'own' | 'goal',
  language: 'pt' | 'en' = 'pt'
) => {
  const show = (): void => {
    showApproved({ tab, language })
    pretendAlso({
      ...APPROVED_MAIN,
      poe2Build: { getCurrent: async () => BUILD },
      poe2Live: { ...APPROVED_MAIN.poe2Live, getPieces: async () => PIECES_NOW }
    })
    const told = summariseBuild(BUILD)
    usePoe2Preferences.setState({ build: told.key })
    useBuild.setState({ build: BUILD, told, selection: savedSelection(BUILD), loaded: true })
    useOwnPieces.setState({ pieces: PIECES_NOW, later: null, seenChange: null })
    showGearOf(whose)
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      await pause()
      show()
      await pause()
      await pause()
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

export const own = bothHands('build', 'own')
export const goal = bothHands('build', 'goal')
export const goalEnglish = bothHands('build', 'goal', 'en')
export const playing = bothHands('playing', 'own')
export const playingGoal = bothHands('playing', 'goal')
