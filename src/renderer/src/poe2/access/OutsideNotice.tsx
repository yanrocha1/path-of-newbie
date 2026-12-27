import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { getStructuredAgentSessionReadOwner } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { hasOutsideText, isFromOutside } from '../../../../shared/poe2/outside-text'
import { useText } from '../i18n/use-text'
import '../styles/poe2-access.css'

const LOCAL = structuredAgentSessionTargetForHost(LOCAL_EXECUTION_HOST_ID)!
/** Read once is enough for each conversation while the app is open. */
const seen = new Set<string>()

/** Says that someone else's words are in a conversation where nothing is asked. It changes nothing
 *  by itself. */
export function OutsideNotice(props: {
  sessionId: string
  /** What is about to be sent. */
  draft: string
  hasFiles?: boolean
  onAskAgain: () => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { sessionId, draft } = props
  const [, setClosed] = useState(0)
  const owner = useMemo(() => getStructuredAgentSessionReadOwner(sessionId, LOCAL), [sessionId])
  const items = useSyncExternalStore(
    useCallback((listener) => owner.subscribe(listener), [owner]),
    () => owner.getSnapshot().state.items
  )
  const isOutside = useMemo(() => hasOutsideText(items), [items])
  if (seen.has(sessionId) || !(isOutside || props.hasFiles || isFromOutside(draft))) {
    return null
  }
  return (
    <div className="outside-notice" role="status">
      <p>{t('accessOutside')}</p>
      <button type="button" onClick={props.onAskAgain}>
        {t('accessAskAgain')}
      </button>
      <button
        type="button"
        className="quiet"
        onClick={() => {
          seen.add(sessionId)
          setClosed((times) => times + 1)
        }}
      >
        {t('accessSeen')}
      </button>
    </div>
  )
}
