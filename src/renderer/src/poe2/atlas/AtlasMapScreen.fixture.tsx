// The Atlas tab with an invented file: a real one is only in the person's own data folder.
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { Poe2Build } from '../../../../shared/poe2/build'
import type { AtlasPackage, AtlasPlan } from '../../../../shared/poe2/atlas'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { usePoe2Preferences, type Poe2Language } from '../preferences/preferences-store'
import { AtlasOffer } from '../proposal/AtlasOffer'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { StoppedAnswersProvider } from '../chat/stopped-answers-context'
import { DialogProvider } from '../shell/dialog'
import { AtlasTab } from './AtlasTab'
import { useAtlasData } from './atlas-data'
import { NO_PROFILE, type AtlasAnswers, type AtlasProgress } from './atlas-saved'
import { useBuild } from '../build/current-build'
import { atlasOwner } from './atlas-owner'
import { useAtlasStore } from './atlas-store'
import { useCampaign } from './campaign'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { CampaignSetting } from './CampaignSetting'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-shell.css'
import '../styles/poe2-chat.css'
import '../styles/poe2-screens.css'

const ATLAS = madeUpAtlas()
const ROUTE = ATLAS.routes[0]!
const TWIN: Poe2Build = {
  schemaVersion: 1,
  character: {
    className: 'Witch',
    ascendancy: 'Teste',
    level: 90,
    mainSocketGroup: 1,
    targetVersion: '0_1'
  },
  source: { kind: 'code', importedAt: 'invented' },
  sets: {
    items: [],
    activeItemSetId: '1',
    skills: [],
    activeSkillSetId: '1',
    trees: [],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
  notes: { trust: 'untrusted-third-party', text: '' }
}
const PLAN: AtlasPlan = {
  tree: 'main',
  name: ROUTE.name,
  origin: 'package',
  parts: ROUTE.parts
}

type Shown = Partial<AtlasProgress> & {
  width: number
  language?: Poe2Language
  spoilers?: boolean
  answers?: Partial<AtlasAnswers>
  atlas?: AtlasPackage
  interact?: (frame: HTMLElement) => void | Promise<void>
  render?: () => React.JSX.Element
}

function Frame({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    // In the app the panel scrolls; here all of it goes in the picture.
    <div className="poe2" style={{ height: 'auto', overflow: 'visible' }}>
      <DialogProvider>
        <div className="shell" style={{ height: 'auto' }}>
          <main>{children}</main>
        </div>
      </DialogProvider>
    </div>
  )
}

function shown(state: Shown): ReturnType<typeof defineFixture> {
  const {
    width,
    language = 'pt',
    spoilers = false,
    answers,
    atlas = ATLAS,
    interact,
    render,
    ...progress
  } = state
  const now = { placed: [101, 102], options: {}, passed: [], plan: PLAN, ...progress }
  return defineFixture({
    width,
    setup: () => {
      pretendMain()
      usePoe2Preferences.setState({ language, spoilers, character: 'none', build: '' })
      useAtlasData.setState({ atlas, pointsRead: true })
      useCampaign.setState({ answer: 'done' })
      const mine = {
        label: 'Witch · Teste',
        trees: { main: { ...now, past: [] } },
        answers: { profile: NO_PROFILE, goals: [], ...answers }
      }
      useBuild.setState({ build: null, loaded: true })
      useAtlasStore.setState({ atlases: { '': mine }, of: {}, guessed: {}, saved: true })
    },
    interact,
    render: () => <Frame>{render ? render() : <AtlasTab />}</Frame>
  })
}

const pause = (): Promise<void> => new Promise((done) => setTimeout(done, 120))

async function press(frame: ParentNode, words: string): Promise<void> {
  const button = [...frame.querySelectorAll('button')].find((one) =>
    one.textContent?.includes(words)
  )
  if (!button) {
    throw new Error(`No button "${words}"`)
  }
  button.click()
  await pause()
}

/** What is rare is in the menu of the main tree. */
async function pressRare(frame: HTMLElement, more: string, words: string): Promise<void> {
  await press(frame, more)
  await press(frame, words)
}

function write(field: HTMLInputElement | HTMLTextAreaElement | null, text: string): void {
  if (!field) {
    throw new Error('No field')
  }
  const kind = field instanceof HTMLInputElement ? HTMLInputElement : HTMLTextAreaElement
  Object.getOwnPropertyDescriptor(kind.prototype, 'value')?.set?.call(field, text)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

const ANSWERS: Partial<AtlasAnswers> = {
  goals: ['currency', 'bosses'],
  profile: { ...NO_PROFILE, clear: 'fast', survival: 'steady' }
}
const BEFORE_GATE = { placed: [101, 102, 103] }
const SECOND_PART = { placed: [101, 102, 103, 104, 105], options: { 104: 'safer' }, passed: [104] }

export const step420 = shown({ width: 420 })
export const gate420 = shown({
  width: 420,
  ...BEFORE_GATE,
  interact: (frame) => press(frame, 'Ainda não')
})
export const gate700 = shown({ width: 700, ...BEFORE_GATE, language: 'en', spoilers: true })
export const gate1100 = shown({ width: 1100, ...BEFORE_GATE })
export const secondPart1100 = shown({ width: 1100, ...SECOND_PART })
/** The question itself is hidden here, and so is the option. */
export const hiddenGate420 = shown({
  width: 420,
  placed: [101, 102, 103, 104, 105, 106],
  passed: [104],
  plan: {
    ...PLAN,
    parts: [
      { steps: [{ point: 101 }] },
      { steps: [{ point: 201, gate: { text: 'Is Secret Boss gone?' } }] }
    ]
  }
})
export const hiddenOption420 = shown({
  width: 420,
  placed: [101, 102, 103],
  plan: { ...PLAN, parts: [{ steps: [{ point: 104, option: 'hidden' }] }] }
})
export const secondPart420 = shown({ width: 420, ...SECOND_PART, language: 'en', spoilers: true })
export const empty1100 = shown({ width: 1100, placed: [], plan: null })

export const build420 = shown({
  width: 420,
  plan: null,
  placed: [],
  answers: ANSWERS,
  interact: (frame) => pressRare(frame, 'Mais', 'Montar pela minha build')
})
export const build1100 = shown({
  width: 1100,
  plan: null,
  placed: [],
  answers: ANSWERS,
  interact: (frame) => pressRare(frame, 'Mais', 'Montar pela minha build')
})
export const buildEnglish700 = shown({
  width: 700,
  plan: null,
  placed: [],
  language: 'en',
  spoilers: true,
  answers: { ...ANSWERS, profile: { ...NO_PROFILE, damage: 'fire', survival: 'sturdy' } },
  interact: (frame) => pressRare(frame, 'More', 'Make one for my build')
})
export const buildUsed1100 = shown({
  width: 1100,
  plan: null,
  placed: [],
  answers: ANSWERS,
  interact: async (frame) => {
    await pressRare(frame, 'Mais', 'Montar pela minha build')
    await press(frame, 'Usar esta rota')
  }
})

export const mechanic1100 = shown({
  width: 1100,
  interact: (frame) => press(frame, 'Test mechanic')
})

/** The options of a placed point, one of them hidden. */
export const chosenOptions700 = shown({
  width: 700,
  ...SECOND_PART,
  interact: async (frame) => {
    write(frame.querySelector('.main-side input'), 'point 1-4')
    await pause()
    await press(frame, 'Test Point 1-4')
  }
})

export const importProblem420 = shown({
  width: 420,
  interact: async (frame) => {
    await pressRare(frame, 'Mais', 'Importar rota')
    const dialog = document.querySelector('dialog')
    write(
      dialog?.querySelector('textarea') ?? null,
      '{"format":"path-of-newbie/atlas-plan","tree":"test-ritual","parts":[]}'
    )
    await pause()
    dialog?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
    await pause()
  }
})

const STEPS = {
  tree: 1,
  title: 'Secret Boss idea',
  steps: [
    { point: 103, reason: 'Secret Boss gives more' },
    { point: 104, option: 3, gate: 'Is Secret Boss gone?' }
  ]
}
const PROPOSAL = `\`\`\`poe2-atlas\n${JSON.stringify(STEPS)}\n\`\`\``

export const proposal420 = shown({
  width: 420,
  plan: null,
  render: () => (
    <aside className="poe2-native" style={{ position: 'static', display: 'block', padding: 20 }}>
      <StoppedAnswersProvider
        items={[
          {
            itemId: 'answer',
            sequence: 1,
            revision: 1,
            observedAt: 1,
            body: {
              kind: 'message',
              role: 'assistant',
              blocks: [{ type: 'text', text: PROPOSAL }]
            }
          }
        ]}
      >
        <AtlasOffer answerId="answer" words={PROPOSAL} stopped={false} />
      </StoppedAnswersProvider>
    </aside>
  )
})

export const setting700 = shown({
  width: 700,
  render: () => (
    <div className="poe2-native" style={{ position: 'static', display: 'block', padding: 20 }}>
      <SettingsGroup title="Jogo">
        <CampaignSetting />
      </SettingsGroup>
    </div>
  )
})

/** Points are placed already; the last touch does not fit. */
export const draftFull420 = shown({
  width: 420,
  placed: [101, 102, 103, 104, 105, 106, 201, 202, 203, 204, 205, 206, 301, 302],
  plan: { ...PLAN, parts: [{ steps: [{ point: 303 }, { point: 304 }, { point: 305 }] }] },
  interact: (frame) => pressRare(frame, 'Mais', 'Mudar rota')
})
/** Placed, and nobody said with which option. */
export const optionLeft420 = shown({
  width: 420,
  placed: [101, 102, 103, 104],
  plan: { ...PLAN, parts: [{ steps: [{ point: 104, option: 'more' }, { point: 105 }] }] }
})
export const noFit420 = shown({
  width: 420,
  atlas: { ...ATLAS, segments: ATLAS.segments.filter(({ fit }) => !fit) },
  interact: (frame) => pressRare(frame, 'Mais', 'Montar pela minha build')
})
/** The person marked another option than the route asks for. */
export const optionApart420 = shown({
  width: 420,
  placed: [101, 102, 103, 104],
  options: { 104: 'safer' },
  plan: { ...PLAN, parts: [{ steps: [{ point: 104, option: 'more' }, { point: 105 }] }] }
})
/** A far point was chosen: the question on the way comes before marking it. */
export const gateOnWay1100 = shown({
  width: 1100,
  interact: async (frame) => {
    write(frame.querySelector('.main-side input'), 'point 1-5')
    await pause()
    await press(frame, 'Test Point 1-5')
  }
})
/** Two builds alike: the invented one was imported after the other got its points. */
export const twins420 = shown({
  width: 420,
  interact: async () => {
    const { atlases } = useAtlasStore.getState()
    useAtlasStore.setState({
      atlases: { a: atlases['']! },
      of: { [atlasOwner(TWIN).key]: 'a' }
    })
    useBuild.setState({ build: TWIN })
    await pause()
  }
})
const NAMED: Poe2Build = {
  ...TWIN,
  source: { kind: 'file', importedAt: 'invented', fileName: 'invented.xml' }
}
const openNamed = async (fileName: string): Promise<void> => {
  const { atlases } = useAtlasStore.getState()
  const label = 'Witch · Teste · invented'
  useAtlasStore.setState({
    atlases: { a: { ...atlases['']!, label, level: 85, at: '2026-12-20T12:00:00Z' } },
    of: { [atlasOwner(NAMED).key]: 'a' }
  })
  const build: Poe2Build = { ...NAMED, source: { kind: 'file', importedAt: 'later', fileName } }
  usePoe2Preferences.setState({ character: 'build' })
  useBuild.setState({ build, told: summariseBuild(build), selection: savedSelection(build) })
  await pause()
}
/** The same file, at a higher level: it goes on, and says with which Atlas. */
export const guessed420 = shown({ width: 420, interact: () => openNamed('invented.xml') })
/** The file has another name: the empty Atlas offers the one that has points. */
export const alike420 = shown({ width: 420, interact: () => openNamed('renamed.xml') })
export const owner420 = shown({
  width: 420,
  interact: async (frame) => {
    await openNamed('invented.xml')
    await press(frame, 'Trocar')
  }
})
