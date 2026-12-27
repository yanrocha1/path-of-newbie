import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { tellNotices, useAiAccessRead } from '../access/ai-access-store'
import { QuestionOverField } from '../chat/next-prompt'
import { useText } from '../i18n/use-text'
import { useGameFiles } from './use-game-files'

/** Shown over the field when the AI of this conversation wanted to read and reading is off. Only
 *  these buttons allow it; `onAllowed` lets the conversation go on. */
export function GameFilesRequest(props: {
  scopeKey: string
  /** The free AI, whose makers may keep what it reads. */
  free: boolean
  onAllowed: () => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { state, problem, setMode, addFolder } = useGameFiles()
  const owesFree = useAiAccessRead()?.freeModelTold === false && props.free
  if (!state?.askedBy || structuredAgentSessionDraftScopeKey(state.askedBy) !== props.scopeKey) {
    return null
  }
  const allow = async (change: () => Promise<boolean>): Promise<void> => {
    if (owesFree) {
      await tellNotices(['free-model'])
    }
    if (await change()) {
      props.onAllowed()
    }
  }
  const found = state.gameFolders.length > 0
  return (
    <div className="game-files-request" role="status">
      <QuestionOverField />
      <p>{t('gameFilesAsk')}</p>
      <p className="note">{t(found ? 'gameFilesGameHint' : 'gameFilesNotFound')}</p>
      <p className="note">{t('gameFilesSentTo')}</p>
      <p className="note">{t('gameFilesLasts')}</p>
      {owesFree ? <p>{t('accessFreeWhat')}</p> : null}
      {problem ? <p role="alert">{t(problem)}</p> : null}
      <div>
        {found ? (
          <button type="button" onClick={() => void allow(() => setMode('game'))}>
            {t('gameFilesAllow')}
          </button>
        ) : null}
        <button type="button" onClick={() => void allow(addFolder)}>
          {t('gameFilesAdd')}
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() => void window.api.poe2GameFiles.dismiss()}
        >
          {t('gameFilesNotNow')}
        </button>
      </div>
    </div>
  )
}
