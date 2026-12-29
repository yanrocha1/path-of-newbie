import { useId } from 'react'
import { Folder, KeyRound, Send, TriangleAlert } from 'lucide-react'
import { NATIVE_CHAT_PERMISSION_MODE_ICONS } from '@/components/native-chat/session/options/controls/native-chat-permission-mode-labels'
import { AGENT_CHAT_PERMISSION_MODES } from '../../../../../shared/agent-launch/permissions/agent-chat-permission-values'
import { useGameFiles } from '../../game-files/use-game-files'
import { ACCESS_WORDS } from '../../access/access-modes'
import { useAiAccessRead } from '../../access/ai-access-store'
import { useAccessChoice } from '../../access/use-access-choice'
import { useText } from '../../i18n/use-text'
import { Button } from '../../system/Button'
import { SettingGroup, SettingNote, SettingOption, SettingRow } from '../../system/Settings'

/** How new conversations begin. */
function NewChatMode(): React.JSX.Element | null {
  const { t } = useText()
  const group = useId()
  const access = useAiAccessRead()
  const choose = useAccessChoice((mode) => window.api.poe2AiAccess.setNewChatMode(mode))
  return access ? (
    <SettingGroup
      title={t('accessNewChats')}
      about={`${t('accessNewChatsText')} ${t('freeOnlyTalks')}`}
    >
      <div role="radiogroup" aria-label={t('accessNewChats')}>
        {AGENT_CHAT_PERMISSION_MODES.map((mode) => (
          <SettingOption
            key={mode}
            group={group}
            symbol={NATIVE_CHAT_PERMISSION_MODE_ICONS[mode]}
            name={t(ACCESS_WORDS[mode].name)}
            text={t(ACCESS_WORDS[mode].text)}
            checked={access.newChatMode === mode}
            onPick={() => choose(mode)}
          />
        ))}
      </div>
    </SettingGroup>
  ) : null
}

/** What the AI may do by itself, and what stays closed. */
export function FoldersPage(): React.JSX.Element | null {
  const { t } = useText()
  const group = useId()
  const { state, problem, setMode, addFolder, removeFolder } = useGameFiles()
  if (!state) {
    return null
  }
  const { mode, gameFolders } = state
  const options = [
    { value: 'off', label: t('gameFilesOff'), text: t('gameFilesOffHint') },
    {
      value: 'game',
      label: t('gameFilesGame'),
      text: t(gameFolders.length > 0 ? 'gameFilesGameHint' : 'gameFilesNotFound')
    },
    { value: 'chosen', label: t('gameFilesChosen'), text: t('gameFilesChosenHint') }
  ] as const
  const folders = mode === 'game' ? gameFolders : mode === 'chosen' ? state.folders : []
  return (
    <>
      <NewChatMode />
      <SettingGroup title={t('gameFilesTitle')} about={t('gameFilesHint')}>
        <div role="radiogroup" aria-label={t('gameFilesTitle')}>
          {options.map(({ value, label, text }) => (
            <SettingOption
              key={value}
              group={group}
              name={label}
              text={text}
              checked={mode === value}
              onPick={() => void setMode(value)}
            />
          ))}
        </div>
        <SettingNote>{t('gameFilesLastsHere')}</SettingNote>
        {problem ? <SettingNote role="alert">{t(problem)}</SettingNote> : null}
      </SettingGroup>
      {mode === 'chosen' || folders.length > 0 ? (
        <SettingGroup
          title={t('gameFilesFolders')}
          action={
            mode === 'chosen' ? (
              <Button symbol="new" onClick={() => void addFolder()}>
                {t('gameFilesAdd')}
              </Button>
            ) : undefined
          }
        >
          {folders.map((folder) => (
            <SettingRow key={folder} symbol={Folder} name={folder}>
              {mode === 'chosen' ? (
                <Button
                  aria-label={t('gameFilesRemove', { folder })}
                  onClick={() => void removeFolder(folder)}
                >
                  {t('setRemove')}
                </Button>
              ) : null}
            </SettingRow>
          ))}
          {folders.length === 0 ? <SettingNote>{t('gameFilesNone')}</SettingNote> : null}
        </SettingGroup>
      ) : null}
      <SettingGroup title={t('accessClosedTitle')}>
        <SettingRow symbol={KeyRound} name={t('accessClosedLabel')} text={t('accessClosedText')} />
        <SettingRow
          symbol={TriangleAlert}
          name={t('accessLimitsLabel')}
          text={t('accessLimitsText')}
        />
      </SettingGroup>
      <SettingGroup title={t('gameFilesNever')}>
        <SettingRow symbol={Send} name={t('gameFilesNeverLabel')} text={t('gameFilesSentTo')} />
      </SettingGroup>
    </>
  )
}
