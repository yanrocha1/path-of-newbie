import { create } from 'zustand'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { textsIn } from '../i18n/texts'

/** What a notice is about, which says where a click goes once it is gone. */
export const NOTICE_KINDS = [
  'forget',
  'data',
  'closed',
  'follow',
  'question',
  'switch',
  'changed',
  'which-build',
  'pieces',
  'live',
  'ai',
  'ai-missed',
  'beside',
  'panel-key',
  'unrecognised',
  'campaign',
  'version',
  'filter',
  'vendors',
  'to-game',
  'level'
] as const
export type NoticeKind = (typeof NOTICE_KINDS)[number]

export type LastNotice = {
  readonly kind: NoticeKind
  /** As it was said. */
  readonly title: string
  readonly at: number
}
export type SaidNotice = Pick<LastNotice, 'kind' | 'title'>

const KEY = 'poe2.last-notices.v1'
const MOST = 12
const LONGEST = 160

function isNotice(raw: unknown): raw is LastNotice {
  const { kind, title, at } = (raw ?? {}) as Record<string, unknown>
  return (
    NOTICE_KINDS.some((one) => one === kind) &&
    typeof title === 'string' &&
    typeof at === 'number' &&
    Number.isFinite(at)
  )
}

function read(): readonly LastNotice[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter(isNotice).slice(0, MOST) : []
  } catch {
    return []
  }
}

/** `saying`: those with something to say at this moment. `asked`: the one to bring to the front. */
export const useLastNotices = create<{
  notices: readonly LastNotice[]
  saying: readonly NoticeKind[]
  asked: NoticeKind | null
}>(() => ({ notices: read(), saying: [], asked: null }))

function keep(notices: readonly LastNotice[]): void {
  useLastNotices.setState({ notices })
  try {
    localStorage.setItem(KEY, JSON.stringify(notices))
  } catch (error) {
    console.error('[poe2] the last notices were not kept', error)
  }
}

const same = (one: SaidNotice, other: SaidNotice): boolean =>
  one.kind === other.kind && one.title === other.title

export function noteNotice({ kind, title }: SaidNotice, at = Date.now()): void {
  const notice = { kind, title: title.trim().slice(0, LONGEST), at }
  if (notice.title) {
    const others = useLastNotices.getState().notices.filter((one) => !same(one, notice))
    keep([notice, ...others].slice(0, MOST))
  }
}

/** Still being said since then: the notices change sides with the window, and that is no news. */
let ongoing: readonly SaidNotice[] = []

/** All that is being said now, the first one on top. */
export function noticesSaid(now: readonly SaidNotice[]): void {
  for (const notice of now.toReversed()) {
    if (!ongoing.some((one) => same(one, notice))) {
      noteNotice(notice)
    }
  }
  ongoing = now
  useLastNotices.setState({ saying: now.map(({ kind }) => kind) })
}

export function forgetNotices(): void {
  useLastNotices.setState({ notices: [] })
  localStorage.removeItem(KEY)
}

/** What a level changes is told in Playing, and not in the place of the notices. */
export function noteLevels(): () => void {
  let last: string | null = null
  const look = (): void => {
    const news = useLive.getState().state?.levelNews
    const now = news ? `${news.of} ${news.level}` : null
    if (news && now !== last) {
      const { t } = textsIn(usePoe2Preferences.getState().language)
      noteNotice({ kind: 'level', title: t('playLevelNews', { n: news.level }) })
    }
    last = now ?? last
  }
  look()
  return useLive.subscribe(look)
}
