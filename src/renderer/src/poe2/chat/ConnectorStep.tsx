import { useCallback, useEffect, useRef, useState } from 'react'
import { AI_GUIDES } from '../ai/ai-guide'
import type { AiEntry } from '../ai/ai-registry'
import { useProgramDownload } from '../ai/use-program-download'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Icon } from '../shell/Icon'
import { InstallByHand } from './InstallByHand'
import { checkInstalled, useOnline } from './use-account'

function DownloadProgress(props: {
  megabytes: { done: number; total: number | null } | null
}): React.JSX.Element {
  const { t } = useText()
  const { megabytes } = props
  const total = megabytes?.total
  const words = !megabytes
    ? t('downloadChecking')
    : total
      ? t('downloadOf', { done: megabytes.done, total })
      : t('downloadStarting')
  return (
    <div className="guide-progress">
      <progress
        aria-label={t('downloading')}
        max={megabytes ? (total ?? undefined) : 1}
        value={megabytes ? (total ? megabytes.done : undefined) : 1}
      />
      <div className="row">
        <span>{words}</span>
        {total ? <b>{Math.floor((megabytes.done / total) * 100)}%</b> : null}
      </div>
    </div>
  )
}

type ConnectorStepProps = {
  ai: AiEntry
  /** Starts by itself: the person has just chosen this AI. */
  autoStart?: boolean
  /** Set when the app's own copy is there but too old: what to do once the new one arrived. */
  onReplaced?: () => void
}

/** Gets the AI's connector, the small official program that lets this app talk to it. */
export function ConnectorStep(props: ConnectorStepProps): React.JSX.Element {
  return AI_GUIDES[props.ai.id].byHand ? (
    <InstallByHand ai={props.ai} onReplaced={props.onReplaced} />
  ) : (
    <DownloadStep {...props} />
  )
}

function DownloadStep(props: ConnectorStepProps): React.JSX.Element {
  const { t } = useText()
  const { ai, autoStart = false, onReplaced } = props
  const { download, start, cancel, isStalled, startAgain } = useProgramDownload(ai)
  const online = useOnline()
  const [refused, setRefused] = useState(false)
  /** One that stopped is being dropped for another: the person cancelled nothing. */
  const [isRestarting, setIsRestarting] = useState(false)
  /** It has arrived and the app is taking it in: offering the download again would confuse. */
  const [finding, setFinding] = useState(false)
  // Only a download that ends here counts: an earlier one stays "done" too.
  const wasRunning = useRef(false)
  useEffect(() => {
    if (download.kind === 'done' && wasRunning.current) {
      onReplaced?.()
      setFinding(true)
      checkInstalled(ai)
        .catch((error: unknown) => console.error('[poe2] connector check failed', error))
        .finally(() => setFinding(false))
    }
    wasRunning.current = download.kind === 'running'
  }, [ai, download.kind, onReplaced])
  const begin = useCallback((): void => {
    setRefused(false)
    start().catch((error: unknown) => {
      console.error('[poe2] the download did not start', error)
      setRefused(true)
    })
  }, [start])
  const beginAgain = (): void => {
    setRefused(false)
    setIsRestarting(true)
    startAgain()
      .catch((error: unknown) => {
        console.error('[poe2] the download did not start again', error)
        setRefused(true)
      })
      .finally(() => setIsRestarting(false))
  }
  const begun = useRef(false)
  useEffect(() => {
    if (autoStart && online && !begun.current && download.kind === 'idle') {
      begun.current = true
      begin()
    }
  }, [autoStart, online, download.kind, begin])

  const guide = AI_GUIDES[ai.id]
  if (isRestarting) {
    return <DownloadProgress megabytes={{ done: 0, total: null }} />
  }
  if (download.kind === 'running') {
    return (
      <>
        <DownloadProgress megabytes={download.megabytes} />
        {isStalled ? (
          <>
            <p role="status">{t('downloadStalled')}</p>
            <button type="button" className="primary" onClick={beginAgain}>
              {t('downloadAgain')}
            </button>
          </>
        ) : null}
        <p>{t(guide.downloadFrom)}</p>
        <button type="button" className="secondary" onClick={cancel}>
          {t('cancel')}
        </button>
      </>
    )
  }
  if (finding) {
    return <DownloadProgress megabytes={null} />
  }
  const problem = !online
    ? 'downloadOffline'
    : refused
      ? 'downloadFailed'
      : download.kind === 'idle'
        ? download.problem
        : null
  const failed = problem !== null && problem !== 'downloadCancelled' && online
  return (
    <>
      {problem ? (
        <p className="loss" role="alert">
          {t(problem, { ai: ai.name })}
        </p>
      ) : null}
      {onReplaced ? <p>{t('outdatedCopy', { ai: ai.name })}</p> : null}
      <p>{t(guide.downloadFrom)}</p>
      <button type="button" className="primary" disabled={!online} onClick={begin}>
        {t(problem && online ? 'downloadAgain' : 'downloadConnector')}
      </button>
      {failed ? (
        <button type="button" className="action" onClick={() => openOutside(guide.installPage)}>
          <Icon name="openOutside" size={17} />
          {t('downloadByHand')}
        </button>
      ) : null}
    </>
  )
}
