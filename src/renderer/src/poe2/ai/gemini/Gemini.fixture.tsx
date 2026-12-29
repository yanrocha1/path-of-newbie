// Gemini on the screens, with a made-up account: no program opens and nothing leaves this PC.
import { AIS } from '../ai-registry'
import { ANTIGRAVITY_BUSY, ANTIGRAVITY_WENT_AHEAD } from '../../../../../shared/poe2/antigravity'
import type { Poe2Account } from '../../../../../shared/poe2/accounts'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { AnswerFailed } from '../../chat/AnswerFailed'
import { AiChoice } from '../../chat/compose/AiChoice'
import { textsIn } from '../../i18n/texts'
import { Full, pause, prepare } from '../../playing/pretend-app.fixture-data'
import { pretendAlso } from '../../playing/pretend-main.fixture-data'
import { updatePreferences, type Poe2Language } from '../../preferences/preferences-store'
import { useSettingsPlace } from '../../settings/settings-place'
import { DialogProvider } from '../../shell/dialog'
import { Poe2Shell } from '../../shell/Poe2Shell'
import { useShellPlace } from '../../shell/shell-place'
import { aiById } from '../ai-registry'

const HOUR = 3_600_000
const ACCOUNT: Poe2Account = {
  id: 'gemini-1',
  person: 'gemini-1',
  ai: 'gemini',
  name: 'Conta de teste',
  email: null,
  plan: null,
  active: true,
  needsSignIn: false,
  old: false,
  limits: {
    fiveHours: { usedPercent: 38, resetsAt: Date.now() + 2 * HOUR },
    week: { usedPercent: 61, resetsAt: Date.now() + 70 * HOUR },
    readAt: Date.now() - 60_000,
    state: 'ok'
  }
}

type Scene = { language?: Poe2Language; signedIn?: boolean; installed?: boolean; code?: boolean }

function begin(over: 'settings' | 'first-use', scene: Scene): void {
  const { language = 'pt', signedIn, installed = true, code } = scene
  prepare({ over, character: 'none', language, card: null })
  const agents = installed ? ['antigravity', 'opencode'] : ['opencode']
  Reflect.set(window.api, 'preflight', {
    ...window.api.preflight,
    refreshAgents: async () => ({ agents }),
    detectAgents: async () => agents
  })
  pretendAlso({
    poe2Accounts: {
      get: async () => ({
        accounts: signedIn ? [ACCOUNT] : [],
        withoutAccount: ['chatgpt', 'claude', ...(signedIn ? [] : (['gemini'] as const))]
      })
    },
    poe2Antigravity: { signIn: () => new Promise(() => {}) },
    poe2SignIn: { current: async () => (code ? { code: 'needed' } : null) }
  })
  updatePreferences({ ai: 'gemini', aiLater: false, asksName: false })
}

async function press(...words: readonly string[]): Promise<void> {
  for (const word of words) {
    await pause()
    ;[...document.querySelectorAll('button')]
      .find(({ textContent }) => textContent?.trim() === word)
      ?.click()
  }
  await pause()
}

/** The first question of the first run: with an AI. */
async function wantAi(): Promise<void> {
  await pause()
  document.querySelector<HTMLElement>('.setup-two > button')?.click()
  await pause()
}

const app = (): React.JSX.Element => (
  <Full>
    <Poe2Shell />
  </Full>
)

const settings = (scene: Scene): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => {
      begin('settings', scene)
      useSettingsPlace.setState({ open: true, page: 'accounts', menu: false })
    },
    interact: async () => {
      await press()
      document
        .querySelector('.settings-body .po-setting .ai-name')
        ?.scrollIntoView({ block: 'start' })
    },
    render: app
  })

/** From the first screen to the choice of the AI, and as many steps after it. */
const firstRun = (scene: Scene, after: number, ...then: readonly string[]) =>
  defineFixture({
    setup: () => begin('first-use', scene),
    interact: async () => {
      const { t } = textsIn(scene.language ?? 'pt')
      await wantAi()
      await press(...Array.from({ length: after }, () => t('next')), ...then)
    },
    render: app
  })

const chosen = (id: string, language: Poe2Language = 'pt'): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => begin('first-use', { language }),
    interact: async () => {
      await wantAi()
      document
        .querySelectorAll<HTMLElement>('.setup [role="radiogroup"] input')
        [AIS.findIndex((ai) => ai.id === id)]?.click()
      await pause()
    },
    render: app
  })

export const choose = firstRun({}, 0)
export const chooseEnglish = firstRun({ language: 'en' }, 0)
/** The two whose choice says one thing more, above the button. */
export const chooseFree = chosen('opencode')
export const chooseKey = chosen('key')
export const chooseKeyEnglish = chosen('key', 'en')
export const install = firstRun({ installed: false }, 1)
export const signIn = firstRun({}, 1)
export const code = firstRun({ code: true }, 1, 'Entrar na conta do Gemini')
export const account = settings({ signedIn: true })
export const accountEnglish = settings({ signedIn: true, language: 'en' })

const TOLD = [
  ['usageLimitReached', 'Individual quota reached.'],
  [undefined, 'Verification Required'],
  [undefined, 'User location is not supported'],
  [undefined, ANTIGRAVITY_WENT_AHEAD],
  [undefined, ANTIGRAVITY_BUSY]
] as const

const notices = (language: Poe2Language): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => begin('settings', { signedIn: true, language }),
    interact: pause,
    render: () => (
      <Full>
        <DialogProvider>
          <div
            className="poe2-native"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
              alignContent: 'start',
              gap: 16,
              padding: 24,
              height: '100%',
              overflow: 'auto'
            }}
          >
            {TOLD.map(([kind, words]) => (
              <AnswerFailed
                key={words}
                kind={kind}
                words={words}
                resetsAt={kind ? Date.now() + 2 * HOUR : undefined}
                onChooseAi={() => {}}
              />
            ))}
            <div className="poe2" style={{ width: 384, height: 'fit-content' }}>
              <AiChoice ai={aiById('gemini')} />
            </div>
          </div>
        </DialogProvider>
      </Full>
    )
  })

/** The shield, open over the box where the person writes. */
export const shield = defineFixture({
  setup: () => {
    begin('settings', { signedIn: true })
    useSettingsPlace.setState({ open: false })
    useShellPlace.setState({ chatting: true })
  },
  interact: async () => {
    await pause()
    document
      .querySelector('[data-access]')
      ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    await pause()
  },
  render: app
})

export const told = notices('pt')
export const toldEnglish = notices('en')
