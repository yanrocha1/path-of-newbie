// The loot filter, the last notices and the reminder of the vendors. All of it is invented.
import {
  NO_CLEANING,
  NO_NEVER_SINK,
  NO_SESSION_HELP,
  type FilterCleaning,
  type FilterState,
  type NeverSinkState,
  type VendorReminder
} from '../../../../shared/poe2/session-help'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { textsIn } from '../i18n/texts'
import { Full, pause, prepare, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { useSettingsPlace, type SettingsPageId } from '../settings/settings-place'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useLastNotices, type LastNotice } from './last-notices'

type Told = {
  page?: SettingsPageId
  filter?: Partial<FilterState>
  reminder?: VendorReminder
  notices?: boolean
  /** The notice opened, as after a press on its line. */
  opened?: boolean
}

const ON: Partial<FilterState> = {
  on: true,
  base: 'Pretend.filter',
  bases: [
    { id: 'Pretend.filter', name: 'Pretend' },
    { id: 'OnlineFilters/Invented1', name: 'Invented strict' }
  ],
  made: {
    level: 30,
    slots: ['Weapon 1', 'Body Armour', 'Boots', 'Ring 1', 'Flask 1'],
    knowsBuild: true
  }
}

const cleaned = (cleaning: Partial<FilterCleaning>, rest: Partial<FilterState> = {}) =>
  ({
    filter: { ...ON, ...rest, cleaning: { ...NO_CLEANING, suggests: true, step: 0, ...cleaning } }
  }) satisfies Told
const sink = (neverSink: Partial<NeverSinkState>, rest: Partial<FilterState> = {}) =>
  cleaned({}, { ...rest, neverSink: { ...NO_NEVER_SINK, ...neverSink } })
const OUT = sink({ using: '1.2.0', offer: '1.3.0', isNews: true })
const CHANGED = sink(
  { using: '1.3.0', before: 'Pretend 3-STRICT' },
  { todo: 'reload', todoAbout: 'under' }
)
const MAPS = cleaned({ step: 4, due: 4, keep: ['Belts', 'Rings'] })
const SUGGESTED = cleaned({ due: 2, suggested: 2 })
const DONE = cleaned({ step: 2, due: 2, isFresh: true }, { todo: 'reload', todoAbout: 'cleaner' })
const ASKED = cleaned({ step: 3, asked: { step: 2, keep: ['Rings'] } })

function pretendNotices({ language = 'pt' }: Story): readonly LastNotice[] {
  const { t } = textsIn(language)
  const said: readonly Pick<LastNotice, 'kind' | 'title'>[] = [
    { kind: 'vendors', title: t('vendorTitle', { n: 28 }) },
    { kind: 'filter', title: t('filterReload') },
    { kind: 'level', title: t('playLevelNews', { n: 28 }) },
    { kind: 'live', title: t('liveStopped') },
    { kind: 'version', title: t('versionOut', { version: '0.5.0' }) }
  ]
  const today = new Date().setHours(21, 42, 0, 0)
  return said.map((one, index) => ({ ...one, at: today - index * index * 97 * 60_000 }))
}

const at = (story: Story, { page, filter, reminder, notices, opened }: Told) => {
  const show = (): void => {
    prepare({ card: null, gameLevel: 30, ...story })
    const state = {
      filter: { ...NO_SESSION_HELP.filter, ...filter },
      vendors: { on: true, reminder: reminder ?? null }
    }
    pretendAlso({
      poe2SessionHelp: {
        get: async () => state,
        clean: async (change) => {
          const now = state.filter.cleaning
          const step = 'step' in change ? change.step : now.step
          return { ...state, filter: { ...state.filter, cleaning: { ...now, step } } }
        }
      }
    })
    useLastNotices.setState({ notices: notices ? pretendNotices(story) : [] })
    useSettingsPlace.setState({ open: page !== undefined, page: page ?? 'general', menu: false })
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      await pause()
      if (opened) {
        document.querySelector<HTMLElement>('.folded button')?.click()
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

const english: Story = { language: 'en' }
const REMINDER: VendorReminder = { level: 28, slots: ['Weapon 1', 'Body Armour'] }

export const filterOff = at({}, { page: 'filter' })
export const filterOffEnglish = at(english, { page: 'filter' })
export const filterOn = at({}, { page: 'filter', filter: ON })
export const filterOnEnglish = at(english, { page: 'filter', filter: ON })
export const filterSimple = at({}, { page: 'filter', filter: { ...ON, base: 'simple' } })
export const filterTaken = at(
  {},
  { page: 'filter', filter: { ...ON, made: null, trouble: 'taken' } }
)
export const choose = at({}, { filter: { ...ON, todo: 'choose' } })
export const chooseEnglish = at(english, { filter: { ...ON, todo: 'choose' } })
export const reload = at({}, { filter: { ...ON, todo: 'reload' } })
export const other = at({}, { filter: { ...ON, inGame: 'other' } })
export const otherEnglish = at(english, { filter: { ...ON, inGame: 'other' } })
export const notLoaded = at({}, { filter: { ...ON, inGame: 'failed' } })
export const stopped = at({}, { filter: { ...ON, trouble: 'base-gone' } })
export const cleanPage = at({}, { page: 'filter', ...MAPS })
export const cleanPageEnglish = at(english, { page: 'filter', ...MAPS })
export const cleanNobody = at({}, { page: 'filter', ...cleaned({ step: null }) })
export const cleanLine = at({}, SUGGESTED)
export const cleanSuggested = at({}, { ...SUGGESTED, opened: true })
export const cleanSuggestedEnglish = at(english, { ...SUGGESTED, opened: true })
export const cleanDone = at({}, { ...DONE, opened: true })
export const cleanDoneEnglish = at(english, { ...DONE, opened: true })
export const cleanFresh = at({}, { ...cleaned({ step: 2, due: 2, isFresh: true }), opened: true })
export const cleanCharacter = at(
  {},
  { ...cleaned({}, { todo: 'reload', todoAbout: 'character' }), opened: true }
)
export const cleanAsked = at({}, { ...ASKED, opened: true })
export const cleanAskedEnglish = at(english, { ...ASKED, opened: true })
export const sinkPage = at({}, { page: 'filter', ...OUT })
export const sinkPageEnglish = at(english, { page: 'filter', ...OUT })
export const sinkPageBack = at({}, { page: 'filter', ...CHANGED })
export const sinkPageFull = at(
  {},
  {
    page: 'filter',
    ...sink({
      using: '1.2.0',
      offer: '1.3.0',
      before: 'Pretend 3-STRICT',
      hasOwnBlocks: true,
      notGotten: true
    })
  }
)
export const sinkOut = at({}, { ...OUT, opened: true })
export const sinkOutEnglish = at(english, { ...OUT, opened: true })
export const sinkChanged = at({}, { ...CHANGED, opened: true })
export const sinkAsked = at(
  {},
  {
    ...sink({ asked: { to: 'carry', version: '1.3.0', from: 'Pretend 3-STRICT', blocks: 4 } }),
    opened: true
  }
)
export const vendors = at({}, { reminder: REMINDER, notices: true })
export const vendorsEnglish = at(english, { reminder: REMINDER })
export const notices = at({}, { page: 'notices', notices: true })
export const noticesEnglish = at(english, { page: 'notices', notices: true })
export const noNotices = at({}, { page: 'notices' })
