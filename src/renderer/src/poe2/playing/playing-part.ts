import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import type { PlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import type { Poe2Texts } from '../i18n/texts'

export type PlayingPart = {
  view: PlayingView
  texts: Poe2Texts
  act: (act: PlayingAct) => void
}
