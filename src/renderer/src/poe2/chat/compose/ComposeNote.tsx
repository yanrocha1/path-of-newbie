import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ClassSymbol } from '../../art/ClassSymbol'
import { BuildSwitch } from '../../build/BuildSwitch'
import { forgetImportError } from '../../build/current-build'
import { useShownCharacter } from '../../build/shown-character'
import { useText } from '../../i18n/use-text'
import { Icon } from '../../shell/Icon'

/** Whose build the conversation is about, and the way to another one. */
export function ComposeNote(): React.JSX.Element {
  const { t } = useText()
  const [open, setOpen] = useState(false)
  const character = useShownCharacter()
  // The profile at the foot says the class and the level.
  const build = character
    ? character.example
      ? t('example')
      : character.name
    : t('withoutCharacter')
  const label = t('buildOfChat', { build })
  return (
    <Popover
      open={open}
      onOpenChange={(isOpen) => {
        forgetImportError()
        setOpen(isOpen)
      }}
    >
      <PopoverTrigger asChild>
        <button type="button" className="build-of-chat" aria-label={label} title={label}>
          {character ? (
            <ClassSymbol character={character} size={18} />
          ) : (
            <Icon name="build" size={16} />
          )}
          <span>{build}</span>
          <ChevronDown size={14} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-88 p-1">
        <BuildSwitch onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
