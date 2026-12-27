import { ChevronDown } from 'lucide-react'
import { NATIVE_CHAT_PERMISSION_MODE_ICONS } from '@/components/native-chat/session/options/controls/native-chat-permission-mode-labels'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  AGENT_CHAT_PERMISSION_MODES,
  isAgentChatPermissionMode
} from '../../../../shared/agent-launch/permissions/agent-chat-permission-values'
import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { ACCESS_WORDS } from './access-modes'
import { useAccessChoice } from './use-access-choice'

/** Orca's shield beside the message, with its same four modes. It is this conversation's alone. */
export function AccessPicker(props: {
  mode: AiAccessMode
  onChange: (mode: AiAccessMode) => void | Promise<unknown>
}): React.JSX.Element {
  const { t } = useText()
  const { mode } = props
  const ofGemini = usePoe2Preferences((state) => state.ai === 'gemini')
  const choose = useAccessChoice(props.onChange)
  const Icon = NATIVE_CHAT_PERMISSION_MODE_ICONS[mode]
  const name = t(ACCESS_WORDS[mode].name)
  const label = t('accessButton', { mode: name })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          data-access={mode}
          aria-label={label}
          title={label}
        >
          <Icon className="size-4 shrink-0" aria-hidden />
          <span className="access-name">{name}</span>
          <ChevronDown className="size-3 shrink-0" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" collisionPadding={8} className="w-80">
        <DropdownMenuRadioGroup aria-label={t('accessTitle')} value={mode}>
          {AGENT_CHAT_PERMISSION_MODES.map((each) => {
            const Each = NATIVE_CHAT_PERMISSION_MODE_ICONS[each]
            return (
              <DropdownMenuRadioItem
                key={each}
                value={each}
                onSelect={() => {
                  if (each !== mode) {
                    choose(each)
                  }
                }}
              >
                <span className="access-choice" data-mode={each}>
                  <Each className="size-4 shrink-0" aria-hidden />
                  <span>
                    <b>{t(ACCESS_WORDS[each].name)}</b>
                    <small>{t(ACCESS_WORDS[each].text)}</small>
                  </span>
                </span>
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
        {ofGemini ? <p className="poe2-menu-note">{t('accessGemini')}</p> : null}
        <p className="poe2-menu-note">{t('accessOnlyHere')}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** What the conversation says its mode is; asking for everything while it says nothing. */
export function shownMode(value: unknown): AiAccessMode {
  return isAgentChatPermissionMode(value) ? value : 'ask'
}
