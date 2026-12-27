import type { SessionOptionDescriptor } from '../../../../shared/native-chat/input/native-chat-session-options'
import { keyModels } from '../../../../shared/poe2/api-keys/key-models'
import { activeProvider } from './api-keys-store'
import { providerOfModel } from '../../../../shared/poe2/api-keys/providers'
import { modelName } from './key-words'

/** The few models worth offering beside the conversation; the settings search all of them. */
export function keySnapshot(
  snapshot: SessionOptionDescriptor[],
  usual: string
): SessionOptionDescriptor[] {
  return snapshot.map((option) => {
    if (option.kind.type !== 'select') {
      return option
    }
    const { choices, currentValue } = option.kind
    const provider = providerOfModel(currentValue) ?? activeProvider()
    const shown =
      option.category === 'model'
        ? provider
          ? keyModels(provider, choices, currentValue).short.map((choice) => ({
              ...choice,
              label: modelName(choice.label)
            }))
          : []
        : choices.map((choice) =>
            choice.value === 'default' ? { ...choice, label: usual } : choice
          )
    return { ...option, kind: { ...option.kind, choices: shown } }
  })
}
