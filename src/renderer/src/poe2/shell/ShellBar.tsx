import { useAgent } from '../agent/use-agent'
import { BOT_OF_FACE } from '../agent/bot-look'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { ReportDialog } from '../report/ReportDialog'
import { useMyReports } from '../report/my-reports-store'
import { useReportDraft } from '../report/report-draft'
import { REPORT_TEXT } from '../report/report-words'
import { openSettings } from '../settings/settings-place'
import { LeftBar } from '../system/LeftBar'
import { useIsAnswering } from '../windows/shown-chat'
import { useDialog } from './dialog'
import { toggleChat } from './shell-place'
import { useChatVisible } from './use-chat-visible'

const BOT = 'bot'

/** The bot, a problem to tell and the settings. Without an AI the bot gives its place to the way to
 *  connect one, and the app is the same. */
export function ShellBar(props: { onConnectAi: () => void }): React.JSX.Element {
  const { t, l } = useText()
  const { open } = useDialog()
  const { name, face } = useAgent()
  const isWithoutAi = usePoe2Preferences((state) => state.aiLater)
  const isOpen = useChatVisible()
  const answering = useIsAnswering()
  const isUnsent = useReportDraft((draft) => draft.notSent !== null)
  const isQueued = useMyReports(({ reports }) => reports.some(({ state }) => state === 'queued'))
  const hasNews = useMyReports(({ reports }) => reports.some(({ isNew }) => isNew))
  const report = hasNews ? 'hasNews' : isUnsent ? 'waiting' : isQueued ? 'inQueue' : 'title'
  return (
    <LeftBar
      bots={isWithoutAi ? [] : [{ id: BOT, look: BOT_OF_FACE[face], name, answering }]}
      open={isOpen ? BOT : null}
      onOpen={toggleChat}
      add={isWithoutAi ? { name: t('barConnectAi'), onPress: props.onConnectAi } : undefined}
      report={{ name: l(REPORT_TEXT[report]), waiting: report !== 'title' }}
      onReport={() => open({ title: l(REPORT_TEXT.tellUs), body: <ReportDialog /> })}
      onSettings={() => openSettings()}
    />
  )
}
