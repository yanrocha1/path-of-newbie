import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { NativeChatSessionOptionPickers } from '@/components/native-chat/session/options/controls/NativeChatSessionOptionPickers'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../../shared/native-chat/input/native-chat-session-options'
import { freeModelChoices, freeModelLearns } from '../../../../../shared/poe2/free-models'
import { aiLabel } from '../../ai/ai-label'
import { keySnapshot } from '../../api-keys/key-snapshot'
import { useActiveAccount } from '../../accounts/accounts-store'
import { AiLogo } from '../../ai/AiLogo'
import type { AiEntry } from '../../ai/ai-registry'
import { useText, type TextKey } from '../../i18n/use-text'
import type { ModelSearch } from '../use-launch-options'
import { AiChoice } from './AiChoice'
import { claudeSnapshot, waitsForVersion } from './claude-snapshot'
import { PickerPartsContext } from './picker-parts'

const EFFORT_NOTES: Readonly<Record<string, TextKey>> = {
  none: 'effortFast',
  minimal: 'effortFast',
  low: 'effortFast',
  medium: 'effortBalanced',
  high: 'effortDeep',
  xhigh: 'effortDeepest',
  max: 'effortDeepest',
  ultra: 'effortDeepest',
  ultracode: 'effortDeepest'
}

/** The AI alone, while its models are not known: not ready yet, or still being read. */
function OnlyAi(props: {
  ai: AiEntry
  search: ModelSearch | null
  open: boolean
  onOpen: (open: boolean) => void
}): React.JSX.Element {
  const { t } = useText()
  const { ai, search, open, onOpen } = props
  return (
    <Popover open={open} onOpenChange={onOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="xs" title={t('changeAi')}>
          <span data-composer-label className="flex min-w-0 items-center gap-1">
            <AiLogo ai={ai} size={15} />
            <span className="truncate">{aiLabel(ai, t)}</span>
            <ChevronDown className="size-3 shrink-0" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" className="w-96 p-0">
        <AiChoice ai={ai} onPicked={() => onOpen(false)} />
        {search ? (
          <p className="poe2-menu-note" role="status">
            {t(search.isLooking ? 'modelsLooking' : 'modelsMissing')}
          </p>
        ) : null}
        {search && !search.isLooking ? (
          <button type="button" className="poe2-menu-row is-action" onClick={search.lookAgain}>
            {t('modelsAgain')}
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

/** Only the free models, by their own names: the picker already says whose and that they are free. */
export function freeSnapshot(
  snapshot: SessionOptionDescriptor[],
  usual: string
): SessionOptionDescriptor[] {
  return snapshot.map((option) => {
    if (option.kind.type !== 'select') {
      return option
    }
    const choices =
      option.category === 'model'
        ? freeModelChoices(option.kind.choices, option.kind.currentValue).map((choice) => ({
            ...choice,
            label: choice.label.replaceAll(/^OpenCode ?\/ ?| Free$/gi, '')
          }))
        : option.kind.choices.map((choice) =>
            choice.value === 'default' ? { ...choice, label: usual } : choice
          )
    return { ...option, kind: { ...option.kind, choices } }
  })
}

/** One button for the AI, its model and its effort: Orca's picker with our choice of AI on top and
 *  what the chosen effort changes for the person below. */
export function OptionPickers(props: {
  ai: AiEntry
  surface: SessionOptionsSurface
  snapshot: SessionOptionDescriptor[]
  isWorking: boolean
  focusComposer: () => void
  /** Before the conversation, while the models are being looked for. */
  search?: ModelSearch | null
  /** The open conversation. */
  sessionId?: string
}): React.JSX.Element {
  const { t } = useText()
  const versions = useActiveAccount(props.ai)?.versions
  // A menu open when the models come stays open, now with them.
  const [open, setOpen] = useState(false)
  const { ai, search = null, sessionId, ...picker } = props
  const free = ai.account === 'free'
  const snapshot = free
    ? freeSnapshot(props.snapshot, t('effortUsual'))
    : ai.account === 'key'
      ? keySnapshot(props.snapshot, t('effortUsual'))
      : ai.account === 'claude'
        ? claudeSnapshot(props.snapshot, versions, sessionId)
        : props.snapshot
  const model = snapshot.find((option) => option.category === 'model')?.kind
  if (model?.type !== 'select' || model.choices.length === 0) {
    return <OnlyAi ai={ai} search={search} open={open} onOpen={setOpen} />
  }
  const effort = snapshot.find((option) => option.id === 'effort')?.kind
  const value = effort?.type === 'select' ? effort.currentValue : undefined
  const note = value === undefined ? undefined : EFFORT_NOTES[value]
  return (
    <PickerPartsContext
      value={{
        icon: <AiLogo ai={ai} size={15} named />,
        header: (close) => <AiChoice ai={ai} onPicked={close} />,
        footer: (
          <p className="poe2-menu-note">
            {note ? <b>{t(note)}</b> : null} {t('effortNote')}
            {free ? <span className="mt-1.5 block">{t('freeOnlyTalks')}</span> : null}
            {ai.account === 'key' ? (
              <span className="mt-1.5 block">{t('keyMoreModels')}</span>
            ) : null}
            {free && model.currentValue ? (
              <span className="mt-1.5 block">
                {t(
                  freeModelLearns(model.currentValue) ? 'freeModelLearns' : 'freeModelKeepsNothing'
                )}
              </span>
            ) : null}
          </p>
        ),
        modelDetail: (id) =>
          free && freeModelLearns(id)
            ? t('freeModelLearnsShort')
            : ai.account === 'claude' && waitsForVersion(model.choices, id)
              ? t('modelVersionLater')
              : undefined
      }}
    >
      <NativeChatSessionOptionPickers {...picker} snapshot={snapshot} defaultOpen={open} />
    </PickerPartsContext>
  )
}
