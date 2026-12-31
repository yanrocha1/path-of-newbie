import { useContext, useEffect, useState } from 'react'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import type { FollowNews, FollowTrouble, MissingSwap } from '../../../../shared/poe2/followed-build'
import { useText, type TextKey } from '../i18n/use-text'
import { usePathInUse } from '../paths/path-store'
import { pathTitle } from '../paths/path-words'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon, type IconName } from '../shell/Icon'
import { NoticeShown } from '../shell/notice-shown'
import { Button } from '../system/Button'
import { useIsAnswering } from '../windows/shown-chat'
import { forgetImportError, switchToBuild } from './current-build'
import {
  closeFollowNotice,
  closeNoRoom,
  keepMine,
  takeFollowed,
  useFollowed,
  type BuildUpdated
} from './followed-build'
import { useKeptBuilds } from './kept-builds'

export const TROUBLE_TEXT: Readonly<Record<FollowTrouble, TextKey>> = {
  gone: 'followGone',
  unreadable: 'followUnreadable',
  damaged: 'followDamaged'
}

const SHOWN_SWAPS = 4
/** Long enough to be read once, and longer when a plan has to be asked for again. */
const readingTime = ({ plan, isBack }: BuildUpdated): number => (plan || isBack ? 60_000 : 12_000)

/** Gone by itself, but only after the person was here to read it: they save in another program. The way
 *  back to another build stays until they close it. */
function useUpdatedWhileNew(): BuildUpdated | null {
  const updated = useFollowed((all) => all.updated)
  const onScreen = useContext(NoticeShown)
  useEffect(() => {
    if (!updated || updated.before !== null || !onScreen) {
      return
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const start = (): void => {
      timer ??= setTimeout(() => {
        if (useFollowed.getState().updated === updated) {
          useFollowed.setState({ updated: null })
        }
      }, readingTime(updated))
    }
    if (document.hasFocus()) {
      start()
    }
    addEventListener('focus', start)
    return () => {
      removeEventListener('focus', start)
      clearTimeout(timer)
    }
  }, [updated, onScreen])
  return updated
}

function Swap({ out, in: enters }: MissingSwap): React.JSX.Element {
  const { t } = useText()
  const [left, came] = [out, enters].map((names) => [...new Set(names)].join(', '))
  return (
    <li>
      {left && came ? (
        <>
          <span className="was">{left}</span>
          <Icon name="arrow" size={14} />
          <span>{came}</span>
        </>
      ) : (
        <span>
          {left ? t('followOnlyOut', { name: left }) : t('followOnlyIn', { name: came ?? '' })}
        </span>
      )}
    </li>
  )
}

function Choice({ news, file }: { news: FollowNews; file: string }): React.JSX.Element {
  const { t } = useText()
  const busy = useFollowed((all) => all.busy)
  const failed = useFollowed((all) => all.failed)
  const answering = useIsAnswering()
  const isFull = useFollowed((all) => all.isFull)
  const { id, ask, missing, isOther } = news
  const more = missing.length - SHOWN_SWAPS
  return (
    <section className="follow-choice" aria-label={t('followChoose')}>
      <h3>{t('followChoose')}</h3>
      <p>
        {t(
          isOther
            ? missing.length > 0
              ? 'followChooseOther'
              : 'followChooseOtherOnly'
            : ask === 'undone'
              ? 'followChooseUndone'
              : ask === 'unknown'
                ? 'followChooseUnknown'
                : missing.length === 1
                  ? 'followChooseOne'
                  : 'followChooseMany',
          { file }
        )}
      </p>
      {missing.length > 0 ? (
        <ul>
          {missing.slice(0, SHOWN_SWAPS).map((swap) => (
            <Swap key={swap.id} {...swap} />
          ))}
          {more > 0 ? <li>{t('followMore', { n: more })}</li> : null}
        </ul>
      ) : null}
      <p role="status" className={failed ? 'warning' : undefined}>
        {t(
          failed
            ? isFull
              ? 'buildTooMany'
              : 'followNotSaved'
            : answering
              ? 'followChooseLater'
              : isOther
                ? 'followTakeBeside'
                : missing.length > 0
                  ? 'followTakeText'
                  : 'followTakeWhole'
        )}
      </p>
      <div className="swap-buttons">
        <Button disabled={busy} onClick={() => void keepMine(id)}>
          {t('followKeep')}
        </Button>
        <Button disabled={busy || answering} onClick={() => void takeFollowed(id)}>
          {t('followTake')}
        </Button>
      </div>
    </section>
  )
}

function Line(props: {
  icon: IconName
  words: string
  warning?: boolean
  /** `short`: the same in one word, for when the notice is a single line. */
  action?: { label: string; short?: string; run: () => void }
  onClose?: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { action, onClose } = props
  return (
    <div className="follow-line" data-warning={props.warning || undefined}>
      <Icon name={props.icon} size={17} />
      <p role="status">{props.words}</p>
      {action ? (
        <button
          type="button"
          className="action"
          data-quick={action.short && ''}
          data-short={action.short}
          onClick={action.run}
        >
          {action.label}
        </button>
      ) : null}
      {onClose ? (
        <button
          type="button"
          className="close"
          aria-label={t('followClose')}
          title={t('followClose')}
          onClick={onClose}
        >
          <Icon name="close" size={15} />
        </button>
      ) : null}
    </div>
  )
}

/** The file had another build: both are kept, and the one before is a press away. */
function CameBeside({ file, before }: { file: string; before: Poe2KeptBuild }): React.JSX.Element {
  const { t } = useText()
  const [failed, setFailed] = useState(false)
  const answering = useIsAnswering()
  const build = before.label || before.name
  const goBack = async (): Promise<void> => {
    if (await switchToBuild(before.id)) {
      closeFollowNotice()
    } else {
      forgetImportError()
      setFailed(true)
    }
  }
  return (
    <Line
      icon={failed ? 'alert' : 'build'}
      warning={failed}
      words={t(failed ? 'switchFailed' : 'followBeside', { file, build })}
      action={
        answering
          ? undefined
          : { label: t('placeBack', { build }), short: t('followBack'), run: () => void goBack() }
      }
      onClose={closeFollowNotice}
    />
  )
}

/** What the followed file did, in one line; or the choice only the person can make. */
export function FollowPanel(): React.JSX.Element | null {
  const state = useFollowed((all) => all.state)
  const closed = useFollowed((all) => all.closed)
  const failed = useFollowed((all) => all.failed)
  const isFull = useFollowed((all) => all.isFull)
  const isFullClosed = useFollowed((all) => all.isFullClosed)
  const updated = useUpdatedWhileNew()
  const before = useKeptBuilds(({ kept }) => kept.find(({ id }) => id === updated?.before))
  const answering = useIsAnswering()
  const text = useText()
  const { t } = text
  const path = usePathInUse()?.path
  const isShown = usePoe2Preferences(({ character }) => character === 'build')
  if (!state || !isShown) {
    return null
  }
  const { news, trouble } = state
  const file = state.file ?? ''
  if (news?.ask) {
    return <Choice news={news} file={file} />
  }
  if (news && failed && isFullClosed) {
    return null
  }
  if (news && failed) {
    const run = (): void => void takeFollowed(news.id)
    return (
      <Line
        icon="alert"
        warning
        words={t(isFull ? 'followNoRoom' : 'followNotSaved', { file })}
        action={{ label: t('followTryAgain'), run }}
        onClose={isFull ? closeNoRoom : undefined}
      />
    )
  }
  if (news) {
    return answering ? <Line icon="build" words={t('followWaits')} /> : null
  }
  if (trouble && trouble !== closed) {
    const words = t(TROUBLE_TEXT[trouble], { file })
    return <Line icon="alert" warning words={words} onClose={closeFollowNotice} />
  }
  if (before && !before.current) {
    return <CameBeside key={before.id} file={file} before={before} />
  }
  return updated ? (
    <Line
      icon="accept"
      words={[
        // Saving the guide's file never takes the person out of the path they chose.
        path && path.kind !== 'original'
          ? t('pathFollowed', { name: pathTitle(text, path) })
          : t('followUpdated'),
        updated.isBack ? t('followIsBack') : null,
        updated.plan ? t('followPlanWasOld') : null
      ]
        .filter(Boolean)
        .join(' ')}
      onClose={closeFollowNotice}
    />
  ) : null
}
