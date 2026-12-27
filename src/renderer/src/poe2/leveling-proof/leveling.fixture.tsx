// Drawings for 0.6: nothing here is wired to the app.
import { defineFixture } from '../../component-fixtures/component-fixture'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { markByHand } from '../playing/live-character'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import { ActScreen } from './ActScreen.fixture-data'
import { BuildActs } from './BuildActs.fixture-data'
import { ProofFrame, type BandEnd, type ProofTab } from './ProofFrame.fixture-data'
import { RoadScreen } from './RoadScreen.fixture-data'
import { levelAt, useLeveling, type Leveling, type Moment } from './steps.fixture-data'
import './leveling-proof.css'

type Proposal = {
  tabs: (over: boolean) => readonly ProofTab[]
  tab: (over: boolean) => ProofTab
  end: BandEnd
  Screen: (props: { of: Leveling }) => React.JSX.Element
}

const A: Proposal = {
  tabs: (over) => ['playing', over ? 'atlas' : 'leveling', 'build', 'tree', 'shop'],
  tab: (over) => (over ? 'atlas' : 'leveling'),
  end: 'icons',
  Screen: ActScreen
}
const B: Proposal = {
  tabs: (over) => ['playing', 'build', 'tree', ...(over ? (['atlas'] as const) : []), 'shop'],
  tab: () => 'build',
  end: 'apart',
  Screen: BuildActs
}
const C: Proposal = {
  tabs: () => ['playing', 'build', 'trees', 'shop'],
  tab: () => 'playing',
  end: 'build',
  Screen: RoadScreen
}

const BROUGHT = [
  'Trouxe o guia da minha Lich. Monta o leveling?',
  'Pronto. São cinco atos e o começo do endgame.'
] as const
const OVER = ['Terminei a campanha!', 'Boa! Ficou um bônus para trás no ato 3.'] as const

function Page({ of: proposal, moment }: { of: Proposal; moment: Moment }): React.JSX.Element {
  const leveling = useLeveling(moment)
  const { Screen, end } = proposal
  return (
    <ProofFrame tabs={proposal.tabs(leveling.over)} tab={proposal.tab(leveling.over)} end={end}>
      <Screen of={leveling} />
    </ProofFrame>
  )
}

function shown(proposal: Proposal, moment: Moment): ReturnType<typeof defineFixture> {
  const [asked, answer] = moment === 'over' ? OVER : BROUGHT
  return defineFixture({
    ...scene({
      language: 'pt',
      character: PRETEND_BUILD,
      side: 'tabs',
      ...(moment === 'none'
        ? { selection: { kind: 'new' } }
        : {
            talk: [
              ['person', asked],
              ['ai', answer]
            ]
          }),
      after: () =>
        markByHand(PRETEND_BUILD.source.importedAt, { level: levelAt(moment), taken: null })
    }),
    render: () => <Page of={proposal} moment={moment} />
  })
}

export const abaAto = shown(A, 'act')
export const abaSpoilers = shown(A, 'spoilers')
export const abaFim = shown(A, 'over')
export const abaVazia = shown(A, 'none')
export const buildAto = shown(B, 'act')
export const buildSpoilers = shown(B, 'spoilers')
export const buildFim = shown(B, 'over')
export const buildVazia = shown(B, 'none')
export const caminhoAto = shown(C, 'act')
export const caminhoSpoilers = shown(C, 'spoilers')
export const caminhoFim = shown(C, 'over')
export const caminhoVazio = shown(C, 'none')
