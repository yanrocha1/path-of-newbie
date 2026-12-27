import { useId } from 'react'
import { Folder, FolderPlus, KeyRound, Send, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { NATIVE_CHAT_PERMISSION_MODE_ICONS } from '@/components/native-chat/session/options/controls/native-chat-permission-mode-labels'
import { AGENT_CHAT_PERMISSION_MODES } from '../../../../../shared/agent-launch/permissions/agent-chat-permission-values'
import { useGameFiles } from '../../game-files/use-game-files'
import { ACCESS_WORDS } from '../../access/access-modes'
import { useAiAccessRead } from '../../access/ai-access-store'
import { useAccessChoice } from '../../access/use-access-choice'
import { useText } from '../../i18n/use-text'
import { OptionRow, RadioRow, RowIcon } from '../rows'

/** How new conversations begin. */
function NewChatMode(): React.JSX.Element | null {
  const { t } = useText()
  const group = useId()
  const access = useAiAccessRead()
  const choose = useAccessChoice((mode) => window.api.poe2AiAccess.setNewChatMode(mode))
  return access ? (
    <SettingsGroup
      title={t('accessNewChats')}
      description={`${t('accessNewChatsText')} ${t('freeOnlyTalks')}`}
    >
      <div role="radiogroup" aria-label={t('accessNewChats')}>
        {AGENT_CHAT_PERMISSION_MODES.map((mode) => (
          <RadioRow
            key={mode}
            group={group}
            picture={<RowIcon icon={NATIVE_CHAT_PERMISSION_MODE_ICONS[mode]} />}
            label={t(ACCESS_WORDS[mode].name)}
            text={t(ACCESS_WORDS[mode].text)}
            checked={access.newChatMode === mode}
            onPick={() => choose(mode)}
          />
        ))}
      </div>
    </SettingsGroup>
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
      <SettingsGroup title={t('gameFilesTitle')} description={t('gameFilesHint')}>
        <div role="radiogroup" aria-label={t('gameFilesTitle')}>
          {options.map(({ value, label, text }) => (
            <RadioRow
              key={value}
              group={group}
              label={label}
              text={text}
              checked={mode === value}
              onPick={() => void setMode(value)}
            />
          ))}
        </div>
        <p data-settings-row="" className="py-3 text-sm text-muted-foreground">
          {t('gameFilesLastsHere')}
        </p>
        {problem ? (
          <p data-settings-row="" role="alert" className="py-3 text-sm text-destructive">
            {t(problem)}
          </p>
        ) : null}
      </SettingsGroup>
      {mode === 'chosen' || folders.length > 0 ? (
        <SettingsGroup
          title={t('gameFilesFolders')}
          action={
            mode === 'chosen' ? (
              <Button variant="outline-strong" size="sm" onClick={() => void addFolder()}>
                <FolderPlus />
                {t('gameFilesAdd')}
              </Button>
            ) : undefined
          }
        >
          {folders.map((folder) => (
            <OptionRow key={folder} icon={<RowIcon icon={Folder} />} label={folder}>
              {mode === 'chosen' ? (
                <Button
                  variant="outline-strong"
                  size="sm"
                  aria-label={t('gameFilesRemove', { folder })}
                  onClick={() => void removeFolder(folder)}
                >
                  {t('setRemove')}
                </Button>
              ) : null}
            </OptionRow>
          ))}
          {folders.length === 0 ? (
            <p data-settings-row="" className="py-3 text-sm text-muted-foreground">
              {t('gameFilesNone')}
            </p>
          ) : null}
        </SettingsGroup>
      ) : null}
      <SettingsGroup title={t('accessClosedTitle')}>
        <OptionRow
          icon={<RowIcon icon={KeyRound} />}
          label={t('accessClosedLabel')}
          text={t('accessClosedText')}
        />
        <OptionRow
          icon={<RowIcon icon={TriangleAlert} />}
          label={t('accessLimitsLabel')}
          text={t('accessLimitsText')}
        />
      </SettingsGroup>
      <SettingsGroup title={t('gameFilesNever')}>
        <OptionRow
          icon={<RowIcon icon={Send} />}
          label={t('gameFilesNeverLabel')}
          text={t('gameFilesSentTo')}
        />
      </SettingsGroup>
    </>
  )
}
