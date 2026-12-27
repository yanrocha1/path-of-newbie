import type { PlayingAhead } from '../../../../shared/poe2/windows/playing-ahead'
import type { Poe2Texts } from '../i18n/texts'
import { Icon, type IconName } from '../shell/Icon'

export const AHEAD_ICONS = {
  str: 'strength',
  dex: 'dexterity',
  int: 'intelligence',
  spirit: 'spirit'
} as const satisfies Record<PlayingAhead['what'], IconName>

/** What the next gem or stage will ask, in one line. `onWhere`: the person wants to know where to get it. */
export function AheadLine(props: {
  ahead: PlayingAhead
  texts: Poe2Texts
  onWhere: () => void
}): React.JSX.Element {
  const { ahead, texts, onWhere } = props
  return (
    <button type="button" className="pl-ahead" title={texts.t('aheadShow')} onClick={onWhere}>
      <Icon name={AHEAD_ICONS[ahead.what]} size={18} />
      <span>{ahead.line}</span>
    </button>
  )
}
