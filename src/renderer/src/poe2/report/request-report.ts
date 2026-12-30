import {
  REPORT_LIMITS,
  shortenedForReport,
  type Poe2ReportMessage,
  type Poe2ReportPreview,
  type Poe2ReportScreen
} from '../../../../shared/poe2/report'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useSettingsPlace } from '../settings/settings-place'
import { useShellPlace } from '../shell/shell-place'
import type { ReportWords } from './report-draft'

declare global {
  // oxlint-disable-next-line typescript-eslint/consistent-type-definitions -- declaration merging requires interface
  interface Window {
    /** Set by public/poe2-start-report.js, which listens from before the app loads. */
    poe2StartReport?: { errors: readonly string[] }
  }
}

export function openScreen(): Poe2ReportScreen {
  const { tab, view } = useShellPlace.getState()
  if (!usePoe2Preferences.getState().setupDone) {
    return 'setup'
  }
  if (useSettingsPlace.getState().open) {
    return 'settings'
  }
  return view === 'tabs' ? tab : view
}

/** Has the report written for reading. Nothing leaves the computer. */
export async function requestReport(
  { problem, ...draft }: ReportWords,
  conversation: Poe2ReportMessage[] | null,
  item: string | null
): Promise<Poe2ReportPreview> {
  const { language, ai } = usePoe2Preferences.getState()
  const errors = [...(window.poe2StartReport?.errors ?? []), ...(problem ? [problem] : [])]
  return window.api.poe2Report.preview({
    kind: draft.kind,
    happened: draft.happened,
    screen: draft.screen ?? openScreen(),
    language,
    ai,
    errors: errors.map((error) => shortenedForReport(error)).slice(-REPORT_LIMITS.errors),
    includeFacts: draft.facts,
    item,
    includeBuild: draft.build,
    conversation,
    images: await Promise.all(
      draft.photos.map(async (photo) => new Uint8Array(await photo.arrayBuffer()))
    )
  })
}
