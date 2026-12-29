import { useBothSides, useChatVisible } from '../shell/use-chat-visible'
import { CopiedHere } from './CopiedHere'
import { useItemToSee } from './use-item-here'
import { useWholeBeside } from './whole-beside'
import '../styles/poe2-copied-corner.css'

/** With the conversation closed, the item just copied is told over whatever tab is open, in one
 *  corner. Playing tells of it by itself, and a narrow window in the button to the conversation. */
export function CopiedCorner(): React.JSX.Element | null {
  const card = useItemToSee()
  const isSaid = useWholeBeside(card?.id ?? null)
  const isTalking = useChatVisible()
  const hasRoom = useBothSides()
  return card && hasRoom && !isTalking && !isSaid ? (
    <div className="copied-corner">
      <CopiedHere card={card} isBrief />
    </div>
  ) : null
}
