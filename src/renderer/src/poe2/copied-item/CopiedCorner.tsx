import { toggleChat } from '../shell/shell-place'
import { useBothSides, useChatVisible } from '../shell/use-chat-visible'
import { useCopiedItem } from './copied-item-store'
import { CopiedHere } from './CopiedHere'
import { useItemToSee } from './use-item-here'
import { useRoomInHead } from './use-room-in-head'
import { useWholeBeside } from './whole-beside'
import '../styles/poe2-copied-corner.css'

function openWhole(id: string): void {
  useCopiedItem.setState({ asked: id })
  toggleChat()
}

/** With the conversation closed, the item just copied is told over whatever tab is open, in one
 *  corner. Playing tells of it by itself, and a narrow window in the button to the conversation. */
export function CopiedCorner(): React.JSX.Element | null {
  const card = useItemToSee()
  const isSaid = useWholeBeside(card?.id ?? null)
  const isTalking = useChatVisible()
  const hasRoom = useBothSides()
  const shown = hasRoom && !isTalking && !isSaid ? card : null
  const corner = useRoomInHead(shown)
  return shown ? (
    <div ref={corner} className="copied-corner">
      <CopiedHere card={shown} isBrief onWhole={() => openWhole(shown.id)} />
    </div>
  ) : null
}
