import { useEffect, useRef } from 'react'
import { Thinking } from './Thinking'
import { wordsAlone, type AttachedFile } from './compose/attached-files'
import { AttachedFiles } from './compose/AttachedFiles'
import type { Print } from './compose/prints'

export type OpeningMessage = {
  text: string
  prints: readonly Print[]
  files?: readonly AttachedFile[]
}

const GIVE_UP_MS = 20_000
const ANSWERING = '.poe2-chat :is([data-native-chat-turn-status], [role="alert"])'
/** A message that reached nobody has its own notice and never gets as far as an answer. */
const NO_ANSWER_MS = 4_000

/** The first message, already where the conversation will show it, until the conversation does. */
export function Opening(props: {
  message: OpeningMessage
  onShown: () => void
}): React.JSX.Element {
  const { message, onShown } = props
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const stage = root.current?.closest('.chat-stage')
    if (!stage) {
      return
    }
    let waiting: ReturnType<typeof setTimeout> | undefined
    const look = (): void => {
      if (stage.querySelector(ANSWERING)) {
        onShown()
      } else if (stage.querySelector('.poe2-chat [data-native-chat-prompt-row]')) {
        waiting ??= setTimeout(onShown, NO_ANSWER_MS)
      }
    }
    const observer = new MutationObserver(look)
    observer.observe(stage, { childList: true, subtree: true })
    const timer = setTimeout(onShown, GIVE_UP_MS)
    look()
    return () => {
      observer.disconnect()
      clearTimeout(timer)
      clearTimeout(waiting)
    }
  }, [onShown])
  return (
    <div ref={root} className="opening">
      <div className="opening-message">
        {message.prints.length > 0 ? (
          <div className="opening-prints">
            {message.prints.map((print) => (
              <img key={print.id} src={print.previewUrl} alt="" />
            ))}
          </div>
        ) : null}
        {wordsAlone(message.text)}
        {message.files?.length ? (
          <div className="attached-files">
            <AttachedFiles files={message.files} />
          </div>
        ) : null}
      </div>
      <div className="opening-thinking">
        <Thinking startedAt={null} />
      </div>
    </div>
  )
}
