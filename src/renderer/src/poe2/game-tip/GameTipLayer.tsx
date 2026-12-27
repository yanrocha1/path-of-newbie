import { useEffect } from 'react'
import { useText } from '../i18n/use-text'
import { loadGameRecords } from './game-texts'
import { TipFrame } from './TipFrame'
import { useTip } from './tip-store'
import { useTipView } from './use-tip-view'

/** The app's own hint, which knows the game's records and the person's build. */
export function GameTipLayer(): React.JSX.Element | null {
  const texts = useText()
  const subject = useTip((state) => state.tip?.subject ?? null)
  const view = useTipView(subject)
  // Read ahead, so the first hint opens as fast as the others.
  useEffect(() => void loadGameRecords(), [])
  return <TipFrame view={view} texts={texts} />
}
