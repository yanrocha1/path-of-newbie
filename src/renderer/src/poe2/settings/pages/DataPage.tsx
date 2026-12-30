import { useEffect, useState } from 'react'
import {
  Eraser,
  FolderClosed,
  ListRestart,
  LogOut,
  MessageSquareX,
  RotateCcw,
  Trash2,
  type LucideIcon
} from 'lucide-react'
import { useAtlasOpen } from '../../atlas/atlas-data'
import { useHasAtlasAnswers } from '../../atlas/atlas-store'
import { useBuild } from '../../build/current-build'
import { deleteChats } from '../../chat/delete-chat'
import { useKeptChats } from '../../chat/kept-chats'
import { hasDrafts } from '../../chat/unsent-drafts'
import { CountSetting } from '../../count/CountSetting'
import { useDocuments } from '../../documents/documents-store'
import { useText, type TextKey } from '../../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { useLastNotices } from '../../session-help/last-notices'
import { useWindows } from '../../windows/windows-store'
import { resetSettings } from '../app-size'
import { dataFolderOf } from '../data-folder'
import { forgetMe } from '../forget-me'
import { leaveSites } from '../leave-sites'
import { closeSettings } from '../settings-place'
import { Button } from '../../system/Button'
import { SettingGroup, SettingRow } from '../../system/Settings'
import { ConfirmButton } from '../ConfirmButton'

function DataFolder(): React.JSX.Element {
  const { t } = useText()
  const [folder, setFolder] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    let active = true
    void window.api.app
      .getFloatingTerminalCwd({ path: '', requireTrusted: true })
      .then((path) => active && setFolder(dataFolderOf(path)))
      .catch((error: unknown) => console.error('[poe2] the data folder is unknown', error))
    return () => {
      active = false
    }
  }, [])
  return (
    <SettingRow
      symbol={FolderClosed}
      name={t('dataFolder')}
      text={<span className="settings-copyable">{folder}</span>}
    >
      <Button
        disabled={!folder}
        onClick={() => void window.api.ui.writeClipboardText(folder).then(() => setCopied(true))}
      >
        {t(copied ? 'dataCopied' : 'dataCopy')}
      </Button>
    </SettingRow>
  )
}

type Erasing = 'busy' | 'done' | 'failed' | null

/** One press, and then what came of it, said in the row itself. */
function EraseRow(props: {
  icon: LucideIcon
  label: TextKey
  texts: Record<'done' | 'failed', TextKey> & { idle?: TextKey }
  button?: TextKey
  confirm: TextKey
  nothing?: boolean
  erase: () => Promise<boolean>
  below?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const [erasing, setErasing] = useState<Erasing>(null)
  const ended = erasing === 'done' || erasing === 'failed' ? erasing : null
  const said = props.texts[ended ?? 'idle']
  return (
    <SettingRow
      symbol={props.icon}
      name={t(props.label)}
      below={props.below}
      text={said ? <span role={ended === 'failed' ? 'alert' : 'status'}>{t(said)}</span> : null}
    >
      <ConfirmButton
        label={t(props.button ?? 'setErase')}
        confirm={t(props.confirm)}
        disabled={erasing === 'busy' || (props.nothing === true && erasing !== 'failed')}
        onConfirm={() => {
          setErasing('busy')
          void props.erase().then((all) => setErasing(all ? 'done' : 'failed'))
        }}
      />
    </SettingRow>
  )
}

const FORGETS = ['forgetsYou', 'forgetsWords', 'forgetsPlay', 'forgetsLast', 'forgetsDocs'] as const
const STAYS = ['staysBuild', 'staysPieces', 'staysChats'] as const

/** What `forgetMe` erases and what it leaves: whoever changes one changes the other. */
function ForgetLists({ withAtlas }: { withAtlas: boolean }): React.JSX.Element {
  const { t } = useText()
  const lists: readonly (readonly [TextKey, readonly TextKey[]])[] = [
    ['forgets', withAtlas ? [...FORGETS, 'forgetsAtlas'] : FORGETS],
    ['stays', withAtlas ? [...STAYS, 'staysAtlas'] : STAYS]
  ]
  return (
    <div className="settings-forgets">
      {lists.map(([title, lines]) => (
        <section key={title} aria-label={t(title)}>
          <h4>{t(title)}</h4>
          <ul>
            {lines.map((line) => (
              <li key={line}>{t(line)}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function DataPage(): React.JSX.Element {
  const { t } = useText()
  const hasBuild = useBuild((state) => state.build !== null)
  const { nickname, agentName, aboutMe, notes, asks } = usePoe2Preferences()
  const hasAtlasAnswers = useHasAtlasAnswers()
  // Who has no Atlas tab is not told that there is one.
  const isAtlasKnown = useAtlasOpen() || hasAtlasAnswers
  const chats = useKeptChats()
  const hasDocuments = useDocuments(({ documents }) => documents.length > 0)
  const hasNotices = useLastNotices(({ notices }) => notices.length > 0)
  // Words never sent: in the small window, or in a conversation behind these settings.
  const unsent = useWindows(({ state }) => state?.unsent ?? false) || hasDrafts()
  return (
    <>
      <SettingGroup title={t('dataHere')} about={t('dataHereText')}>
        <DataFolder />
      </SettingGroup>
      <CountSetting />
      <SettingGroup title={t('dataClean')} about={t('dataCleanText')}>
        <SettingRow
          symbol={Trash2}
          name={t('removeBuild')}
          text={t(hasBuild ? 'removeBuildText' : 'removeBuildNone')}
        >
          <ConfirmButton
            label={t('setRemove')}
            confirm={t('removeBuildYes')}
            disabled={!hasBuild}
            // The screens follow by the change the app announces.
            onConfirm={() => void window.api.poe2Build.clear()}
          />
        </SettingRow>
        <EraseRow
          icon={Eraser}
          label="forgetMe"
          texts={{
            done: 'forgetMeDone',
            failed: 'forgetMeFailed'
          }}
          confirm="forgetMeYes"
          // A conversation may still carry what was already cleared by hand.
          nothing={
            !nickname &&
            !agentName &&
            !aboutMe &&
            !notes?.length &&
            asks.length === 0 &&
            !hasAtlasAnswers &&
            chats.length === 0 &&
            !hasNotices &&
            !hasDocuments &&
            !unsent
          }
          erase={forgetMe}
          below={<ForgetLists withAtlas={isAtlasKnown} />}
        />
        <EraseRow
          icon={MessageSquareX}
          label="deleteChats"
          texts={{
            idle: chats.length > 0 ? 'deleteChatsText' : 'deleteChatsNone',
            done: 'deleteChatsNone',
            failed: 'deleteChatsFailed'
          }}
          confirm="deleteChatsYes"
          nothing={chats.length === 0}
          erase={async () => (await deleteChats(chats)) && window.api.poe2Path.forgetOffers()}
        />
        <EraseRow
          icon={LogOut}
          label="leaveSites"
          texts={{ idle: 'leaveSitesText', done: 'leaveSitesDone', failed: 'leaveSitesFailed' }}
          confirm="leaveSitesYes"
          nothing={false}
          erase={leaveSites}
        />
      </SettingGroup>
      <SettingGroup title={t('dataRestart')}>
        <SettingRow symbol={ListRestart} name={t('redoSetup')} text={t('redoSetupText')}>
          <Button
            onClick={() => {
              closeSettings()
              updatePreferences({ setupDone: false, asksName: true })
            }}
          >
            {t('redoSetupGo')}
          </Button>
        </SettingRow>
        <EraseRow
          icon={RotateCcw}
          label="resetSettings"
          texts={{
            idle: 'resetSettingsText',
            done: 'resetSettingsDone',
            failed: 'forgetMeFailed'
          }}
          button="setRestore"
          confirm="resetSettingsYes"
          erase={resetSettings}
        />
      </SettingGroup>
    </>
  )
}
