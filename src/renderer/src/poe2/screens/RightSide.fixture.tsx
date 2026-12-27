// The whole app with an invented build, for pictures at any size of window. It fills the page.
import treeUrl from '../../../../../resources/poe2-trees/1_0.json?url'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import type { CopiedItemState } from '../../../../shared/poe2/copied-item'
import { useCampaign } from '../atlas/campaign'
import { usePoe2Preferences, type Poe2Language } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useShellPlace } from '../shell/shell-place'
import type { TabId } from '../shell/tabs'
import { madeUpBuild, madeUpCheckUp, madeUpStats, type FindingCount } from './made-up-builds'
import { madeUpWishes } from './made-up-wishes'

const POINTS = 128
const STORED = 'poe2.preferences.v1'

/** Points that touch one another, from one of the starts of the tree. */
function walk(tree: Poe2CompactTree): readonly number[] {
  const all = Object.values(tree.nodes)
  const start = all.find((node) => node.kind === 'class-start') ?? all[0]
  const found = new Set(start ? [start.id] : [])
  for (const id of found) {
    if (found.size >= POINTS) {
      break
    }
    for (const next of tree.nodes[id]?.edges ?? []) {
      if (tree.nodes[next]?.ascendancy === undefined) {
        found.add(next)
      }
    }
  }
  return [...found].slice(0, POINTS)
}

type Shown = {
  tab?: TabId
  findings?: FindingCount
  example?: boolean
  language?: Poe2Language
  chatting?: boolean
  copied?: CopiedItemState['card']
  /** The engine is still at what to look for. */
  wishing?: boolean
  /** The name of the piece the person said they wear, whatever the place. */
  own?: string
  interact?: (frame: HTMLElement) => void | Promise<void>
}

function stubApi({ findings = 2, copied = null, wishing = false, own }: Shown): void {
  const tree = fetch(treeUrl).then((answer) => answer.json() as Promise<Poe2CompactTree>)
  const build = tree.then((read) => madeUpBuild(walk(read), findings === 8))
  pretendMain({
    poe2Build: { getCurrent: () => build },
    poe2Engine: {
      getTreeData: () => tree,
      selectPhase: async (asked) => ({
        status: 'calculated',
        phaseKey: '',
        fromCache: false,
        stats: madeUpStats(
          {
            activeSpec: asked.spec ?? 0,
            activeItemSet: asked.itemSet ?? 0,
            activeSkillSet: asked.skillSet ?? 0
          },
          findings
        )
      }),
      checkUp: async () => ({
        status: 'calculated',
        phaseKey: '',
        values: madeUpCheckUp(findings)
      }),
      pieceWishes: async ({ slot }) =>
        wishing
          ? new Promise(() => {})
          : { status: 'calculated', phaseKey: '', values: madeUpWishes(slot, own) }
    },
    poe2CopiedItem: { get: async () => ({ on: true, broken: false, card: copied }) }
  })
  Reflect.set(window.api, 'preflight', {
    refreshAgents: async () => ({ agents: ['opencode'] }),
    detectAgents: async () => ['opencode']
  })
}

function shown(state: Shown): ReturnType<typeof defineFixture> {
  const { tab = 'playing', language = 'pt', example = false, chatting = false, interact } = state
  return defineFixture({
    setup: () => {
      stubApi(state)
      const known = {
        setupDone: true,
        readyToPlaySeen: true,
        language,
        gameLanguage: language,
        ai: 'opencode',
        character: example ? 'example' : 'build',
        nickname: ''
      } as const
      localStorage.setItem(STORED, JSON.stringify(known))
      void window.api.poe2Build.getCurrent().then((build) => {
        const key = build ? summariseBuild(build).key : ''
        usePoe2Preferences.setState({ ...known, build: example ? '' : key })
      })
      usePoe2Preferences.setState(known)
      useCampaign.setState({ answer: 'done' })
      useShellPlace.setState({ tab, chatting })
    },
    interact,
    render: () => (
      <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column' }}>
        <Poe2Shell />
      </div>
    )
  })
}

export const build0 = shown({ tab: 'build', findings: 0 })
export const build2 = shown({ tab: 'build', findings: 2 })
export const build8 = shown({ tab: 'build', findings: 8 })
export const buildEnglish2 = shown({ tab: 'build', language: 'en' })
/** Press a piece to see it wait. */
export const buildWishing = shown({ tab: 'build', wishing: true })
/** The person kept their own piece in the one that is pressed. */
export const buildOwnPiece = shown({ tab: 'build', own: 'Doom Grip' })
export const buildOwnPieceEnglish = shown({ tab: 'build', own: 'Doom Grip', language: 'en' })
export const buildExample = shown({ tab: 'build', example: true })
export const playingExample = shown({ example: true })
export const chat = shown({ chatting: true })
