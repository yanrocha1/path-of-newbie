import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import type { PlanState } from '../../../../shared/poe2/plan'
import type { SwapCard } from '../../../../shared/poe2/swap'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { aiById } from '../ai/ai-registry'
import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { PlanOffer } from '../plan/PlanOffer'
import { usePlans } from '../plan/plan-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { DialogProvider } from '../shell/dialog'
import { StatusNotice } from '../shell/StatusNotice'
import { AiGuide } from './AiGuide'
import type { Account } from './use-account'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-edges.css'
import '../styles/poe2-controls.css'
import '../styles/poe2-shell.css'
import '../shell/shell.css'
import '../styles/poe2-chat.css'
import '../styles/poe2-setup.css'
import '../styles/poe2-character.css'
import '../styles/poe2-screens.css'

const TAB = { tabId: 'pretend', worktreeId: 'pretend', conversation: 'local:pretend' }

/** Everything here is invented; nothing opens a sign-in page. */
const NUMBERS = { life: 1240, shield: 310, damage: 1830, fire: 62, cold: 41, lightning: 38 }
const step = (name: string, gain: number): SwapCard => ({
  kind: 'step',
  slot: null,
  skill: null,
  out: [{ kind: 'support', name: 'Swift Affliction I', skill: 'Contagion' }],
  in: [{ kind: 'support', name, skill: 'Contagion' }],
  before: { ...NUMBERS, chaos: 0 },
  after: { ...NUMBERS, chaos: 0, damage: 1830 + gain },
  damage: { of: 'total', skill: '', from: 'player', countsSwap: true },
  manaCost: 0,
  worse: [],
  unread: [],
  lacks: {},
  places: [],
  points: null
})
const ready = (taken: number): PlanState => ({
  status: 'ready',
  steps: [step('Magnified Area II', 120), step('Prolonged Duration II', 90)],
  taken,
  place: 'here',
  canUndo: taken > 0,
  hidden: 0,
  build: 'mine'
})
const PLANS: Record<string, PlanState> = {
  working: { status: 'working', stage: 'searching', since: Date.now() - 65_000 },
  first: ready(0),
  second: ready(1),
  done: ready(2),
  stopped: { status: 'stopped', reason: 'timeout' }
}

const account = (notice: Account['notice']): Account =>
  ({ notice, installed: true, signedIn: false, connect: () => {}, cancel: () => {} }) as never

function Page({ of }: { of: 'plans' | 'notices' }): React.JSX.Element {
  const { t } = useText()
  if (of === 'plans') {
    return (
      <div
        className="poe2-native"
        style={{ display: 'grid', alignContent: 'start', gap: 24, padding: 20 }}
      >
        {Object.keys(PLANS).map((id) => (
          <PlanOffer
            key={id}
            id={id}
            answerId={id}
            wanted={{ kind: 'plan', goal: 'both', anoint: false }}
            latest
            writtenAt={null}
          />
        ))}
      </div>
    )
  }
  const claude = aiById('claude')
  return (
    <div
      style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, padding: '20px 0' }}
    >
      <div className="panel-notice">
        <StatusNotice icon="browser" title={t('offlineTitle')} text={t('offlineText')} />
      </div>
      {(['signedOut', 'signInTimedOut', 'connecting'] as const).map((notice) => (
        <div key={notice} className="account">
          <AiGuide ai={claude} account={account(notice as Account['notice'])} />
        </div>
      ))}
    </div>
  )
}

const shown = (of: 'plans' | 'notices', width: number, language: 'pt' | 'en') =>
  defineFixture({
    width,
    setup: () => {
      usePoe2Preferences.setState({
        language,
        setupDone: true,
        readyToPlaySeen: true,
        character: 'build'
      })
      useBuild.setState({ told: { key: 'mine' } as never })
      usePlans.setState(
        Object.fromEntries(
          Object.entries(PLANS).map(([id, state]) => [id, { state, busy: null, problem: null }])
        ) as never,
        true
      )
      pretendMain({
        poe2Plan: { get: async (id) => PLANS[id] ?? { status: 'none' } },
        poe2SignIn: { current: async () => ({ code: 'needed' }) }
      })
    },
    render: () => (
      <div className="poe2" style={{ height: 1660 }}>
        <DialogProvider>
          <NativeChatViewTabContext.Provider value={TAB}>
            <Page of={of} />
          </NativeChatViewTabContext.Provider>
        </DialogProvider>
      </div>
    )
  })

export const plans = shown('plans', 460, 'pt')
export const plansEnglish = shown('plans', 390, 'en')
export const notices = shown('notices', 560, 'pt')
export const noticesEnglish = shown('notices', 390, 'en')
