import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import type { TextKey } from '../i18n/use-text'

export const ACCESS_WORDS: Readonly<Record<AiAccessMode, { name: TextKey; text: TextKey }>> = {
  ask: { name: 'accessAsk', text: 'accessAskText' },
  'accept-edits': { name: 'accessEdits', text: 'accessEditsText' },
  auto: { name: 'accessAuto', text: 'accessAutoText' },
  'full-access': { name: 'accessFull', text: 'accessFullText' }
}
