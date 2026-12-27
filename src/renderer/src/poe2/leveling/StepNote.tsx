import { useRef } from 'react'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { useMoveOnChange } from '../motion/use-motion'
import '../styles/poe2-step-note.css'

const ARRIVES = [{ opacity: 0.1 }, { opacity: 1 }]

/** Under the title of a step: where it is, or a clue of it and the way to be told. */
export function StepNote(props: {
  /** Of the step. */
  id: string
  note: string | null
  hides: boolean
  /** In its hint: a small window has no room for it. */
  how?: string | null
  /** The words of the button that shows the place. */
  where: string
  onWhere: () => void
}): React.JSX.Element | null {
  const { id, note, hides } = props
  const { onClick: _pins, ...tip } = useTipAnchor(
    note && props.how ? { kind: 'words', title: note, lines: [props.how] } : null
  )
  const line = useRef<HTMLParagraphElement>(null)
  useMoveOnChange(line, `${id} ${note}`, ARRIVES, { duration: 240 })
  return note || hides ? (
    <p ref={line} className="lv-note" {...tip}>
      {note ? `${note} ` : null}
      {hides ? (
        <button type="button" className="lv-reveal" onClick={props.onWhere}>
          {props.where}
        </button>
      ) : null}
    </p>
  ) : null
}
