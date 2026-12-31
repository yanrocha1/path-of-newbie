import { useState } from 'react'
import { FileClock, RefreshCw } from 'lucide-react'
import { useBuild } from '../build/current-build'
import type { NotFollowed } from '../../../../shared/poe2/followed-build'
import {
  readFollowedNow,
  takeTheFile,
  turnFollowing,
  useFollowed,
  type BuildUpdated
} from '../build/followed-build'
import { TROUBLE_TEXT } from '../build/FollowPanel'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useIsAnswering } from '../windows/shown-chat'
import { Button } from '../system/Button'
import { SettingGroup, SettingRow } from '../system/Settings'

const LOCALES = { pt: 'pt-BR', en: 'en-US' } as const

const NOT_FOLLOWED: Readonly<Record<NotFollowed, TextKey>> = {
  place: 'setFollowPlace',
  dropped: 'setFollowDropped',
  planner: 'setFollowPlanner'
}

type Asked = 'no' | 'reading' | 'answered' | 'failed'

/** What the last press gave, for as long as this page is open. `before`: the update shown when it
 *  was pressed. */
function useOutcome(asked: Asked, before: BuildUpdated | null): TextKey | null {
  const state = useFollowed((all) => all.state)
  const notSaved = useFollowed((all) => all.failed)
  const isFull = useFollowed((all) => all.isFull)
  const updated = useFollowed((all) => all.updated)
  const busy = useFollowed((all) => all.busy)
  const answering = useIsAnswering()
  if (asked === 'failed') {
    return 'setFollowFailed'
  }
  if (state?.news) {
    return state.news.ask
      ? 'setFollowChoose'
      : notSaved
        ? isFull
          ? 'buildTooMany'
          : 'followNotSaved'
        : answering
          ? 'followWaits'
          : null
  }
  if (asked !== 'answered' || busy || state?.trouble) {
    return null
  }
  return updated && updated !== before ? 'setFollowDone' : 'setFollowSame'
}

function FileRow({ file, readAt }: { file: string; readAt: string | null }): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const trouble = useFollowed(({ state }) => state?.trouble ?? null)
  const [asked, setAsked] = useState<Asked>('no')
  const [before, setBefore] = useState<BuildUpdated | null>(null)
  const outcome = useOutcome(asked, before)
  const when = readAt
    ? new Date(readAt).toLocaleString(LOCALES[language], { dateStyle: 'short', timeStyle: 'short' })
    : null
  const differs = useFollowed(({ state }) => state?.differs === true)
  const busy = useFollowed((all) => all.busy)
  const answering = useIsAnswering()
  const ask = async (what: () => Promise<unknown>): Promise<void> => {
    setBefore(useFollowed.getState().updated)
    setAsked('reading')
    setAsked((await what()) ? 'answered' : 'failed')
  }
  return (
    <SettingRow
      symbol={FileClock}
      name={file}
      text={
        <>
          {when ? t('setFollowRead', { when }) : null}
          <span role="status">
            {trouble ? (
              <span data-problem="">{t(TROUBLE_TEXT[trouble], { file })}</span>
            ) : differs ? (
              <span data-said="">{t('setFollowDiffers')}</span>
            ) : outcome ? (
              <span data-said="">{t(outcome)}</span>
            ) : null}
          </span>
        </>
      }
    >
      {differs ? (
        <Button
          disabled={asked === 'reading' || busy || answering}
          onClick={() => void ask(takeTheFile)}
        >
          {t('followTake')}
        </Button>
      ) : (
        <Button disabled={asked === 'reading'} onClick={() => void ask(readFollowedNow)}>
          {t('setFollowNow')}
        </Button>
      )}
    </SettingRow>
  )
}

/** On until the person turns it off: they already picked this file, and nothing else is read. */
export function FollowSetting(): React.JSX.Element {
  const { t } = useText()
  const state = useFollowed((all) => all.state)
  const source = useBuild(({ build }) => build?.source.kind ?? null)
  const [failed, setFailed] = useState(false)
  const file = state?.file ?? null
  const why: TextKey | null = file
    ? null
    : state?.notFollowed
      ? NOT_FOLLOWED[state.notFollowed]
      : source === null
        ? 'setFollowNoBuild'
        : source === 'planner'
          ? 'setFollowPlanner'
          : source === 'file'
            ? 'setFollowAgain'
            : 'setFollowNoFile'
  return (
    <SettingGroup title={t('followTitle')}>
      <SettingRow
        symbol={RefreshCw}
        name={t('setFollow')}
        text={
          <>
            {t('setFollowText')}
            {state && why ? <span>{t(why)}</span> : null}
            {failed ? (
              <span role="alert" data-problem="">
                {t('setFollowFailed')}
              </span>
            ) : null}
          </>
        }
        id="settings-follow"
        on={state?.on ?? true}
        disabled={!state}
        onChange={(on) => void turnFollowing(on).then((done) => setFailed(!done))}
      />
      {file ? <FileRow key={file} file={file} readAt={state?.readAt ?? null} /> : null}
    </SettingGroup>
  )
}
