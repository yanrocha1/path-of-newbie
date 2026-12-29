// The Tree and the Atlas with the data of the approved pictures (docs/path-of-newbie/visual/novo):
// tests/poe2-room/beside-approved.mjs puts each beside its picture.
import { defineFixture } from '../../component-fixtures/component-fixture'
import { atlasInTwo, readAtlasPackage, type AtlasPackage } from '../../../../shared/poe2/atlas'
import { recommendedPlan } from '../../../../shared/poe2/atlas-tools/ready-routes'
import enText from '../../../../../resources/poe2-atlas/en.json?raw'
import ptText from '../../../../../resources/poe2-atlas/pt-BR.json?raw'
import { useAtlasData } from '../atlas/atlas-data'
import { useAtlasPlace } from '../atlas/atlas-place'
import { changeAtlas } from '../atlas/atlas-progress'
import { changeKept } from '../atlas/atlas-store'
import { useCampaign } from '../atlas/campaign'
import { useLive } from '../live/live-store'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { showApproved } from '../screens/approved-screens.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useTreeView } from '../tree/tree-view'

const read = (text: string): AtlasPackage => {
  const file = readAtlasPackage(text)
  if (!file.ok) {
    throw new Error(file.problem)
  }
  return file.atlas
}
const PLACED = 17
const OF_MECHANICS = [12, 3]

/** The Atlas of the picture: the main tree with 17 points, and two of the mechanics begun. */
function showAtlas(tree: string | null, count = PLACED, texts: 'pt' | 'en' = 'pt'): void {
  const both = { en: read(enText), pt: read(ptText) }
  const atlas = atlasInTwo(both.en, both[texts])
  useAtlasPlace.setState({ tree })
  useAtlasData.setState({ atlas, both, pointsRead: true })
  useCampaign.setState({ answer: 'done' })
  const plan = recommendedPlan(atlas, 'pt')
  const steps = plan?.parts.flatMap((part) => part.steps).slice(0, count) ?? []
  const main = {
    plan,
    placed: steps.map(({ point }) => point),
    options: Object.fromEntries(
      steps.flatMap(({ point, option }) => (option ? [[point, option]] : []))
    ),
    passed: [],
    past: []
  }
  const others = atlas.trees.filter(({ kind }) => kind !== 'main')
  const begun = OF_MECHANICS.flatMap((count, at) => {
    const one = others[at]
    if (!one) {
      return []
    }
    // Along the lines, as they are put in the game.
    const placed: number[] = []
    const wait = [...one.starts]
    const seen = new Set(wait)
    while (wait.length > 0 && placed.length < count) {
      const id = wait.shift()!
      if (!one.starts.includes(id)) {
        placed.push(id)
      }
      for (const next of one.nodes[String(id)]?.edges ?? []) {
        if (!seen.has(next)) {
          seen.add(next)
          wait.push(next)
        }
      }
    }
    return [[one.id, { plan: null, placed, options: {}, passed: [], past: [] }]]
  })
  changeKept((kept) => ({ ...kept, trees: { ...kept.trees, main, ...Object.fromEntries(begun) } }))
}

const room = (
  story: Story,
  more: {
    mine?: boolean
    tree?: string
    placed?: number
    after?: (frame: HTMLElement) => void
  } = {}
): ReturnType<typeof defineFixture> => {
  const show = (): void => {
    showApproved(story)
    useTreeView.setState({ mine: more.mine ?? true })
    if (story.tab === 'atlas') {
      showAtlas(more.tree ?? null, more.placed, story.language)
    }
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      await pause()
      await pause()
      await pause()
      if (more.after) {
        more.after(document.body)
        await pause()
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}
const openMore = (frame: HTMLElement): void =>
  frame.querySelector<HTMLElement>('.mr-words .po-icon-button')?.click()

export const tree = room({ tab: 'tree' })
export const treeEnglish = room({ tab: 'tree', language: 'en' })
export const treeTarget = room({ tab: 'tree' }, { mine: false })
export const treeMore = room({ tab: 'tree' }, { after: openMore })
export const treeWithoutGame = room(
  { tab: 'tree' },
  { after: () => useLive.setState({ state: null }) }
)
export const atlas = room({ tab: 'atlas' })
export const atlasEnglish = room({ tab: 'atlas', language: 'en' })
/** From the first point: the longest list of what comes after. */
export const atlasLong = room({ tab: 'atlas' }, { placed: 0 })
export const atlasLongEnglish = room({ tab: 'atlas', language: 'en' }, { placed: 0 })
const few = (): void => {
  const { state } = useLive.getState()
  const { character } = state ?? {}
  const taken = character?.taken?.slice(0, 3) ?? []
  useLive.setState({
    state: state && character ? { ...state, character: { ...character, taken } } : null
  })
}
export const treeLong = room({ tab: 'tree' }, { after: few })
export const treeLongEnglish = room({ tab: 'tree', language: 'en' }, { after: few })
export const atlasMechanic = room({ tab: 'atlas' }, { tree: 'tree-2' })
/** All its points, and no route. */
export const atlasMechanicWhole = room(
  { tab: 'atlas' },
  {
    tree: 'tree-2',
    after: () => {
      const tree = read(enText).trees.find(({ id }) => id === 'tree-2')!
      const placed = Object.values(tree.nodes).map(({ id }) => id)
      changeAtlas('tree-2', { placed: placed.filter((id) => !tree.starts.includes(id)) })
    }
  }
)

/** A part of the game's file is missing, in the middle or at its beginning. */
const doubted = (
  missing: 'middle' | 'beginning',
  language: 'pt' | 'en' = 'pt'
): ReturnType<typeof defineFixture> =>
  room(
    { tab: 'tree', language },
    {
      after: () => {
        const { state } = useLive.getState()
        useLive.setState({ state: state && { ...state, missing } })
      }
    }
  )
export const treeGap = doubted('middle')
/** In "Você", with nothing read of the game. */
export const treeUnread = room(
  { tab: 'tree' },
  {
    after: () => {
      const { state } = useLive.getState()
      useLive.setState({ state: state && { ...state, character: null, characters: [] } })
    }
  }
)
export const treeGapEnglish = doubted('middle', 'en')
export const treeBeginning = doubted('beginning')
