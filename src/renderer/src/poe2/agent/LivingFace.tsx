import { useEffect, useRef } from 'react'
import type { AgentFaceId } from '../../../../shared/poe2/player'
import { moveOnce, playMoment } from '../motion/motion'
import { Bot } from '../system/Bot'
import { BOT_OF_FACE } from './bot-look'
import { gestureOf, type FaceMood } from './face-gestures'
import '../styles/poe2-motion.css'

/** The agent's face with a little life: it breathes at rest, sways while the AI works, and answers
 *  once, in its own way, to what happens. */
export function LivingFace(props: {
  face: AgentFaceId
  size: number
  mood?: 'rest' | 'think'
  /** What has just happened to it, asked as the face appears; null for nothing. */
  feels?: () => FaceMood | null
  className?: string
}): React.JSX.Element {
  const { face, size, mood, feels, className = '' } = props
  const root = useRef<HTMLSpanElement>(null)
  // After the whole page: what failed is told by the notice under this line.
  useEffect(() => {
    const feeling = feels?.()
    if (!feeling) {
      return
    }
    const [glow, head] = root.current?.children ?? []
    const { head: way, lasts, glows } = gestureOf(face, feeling)
    playMoment(feeling === 'hello' ? 'welcome' : 'face', () => [
      moveOnce(head, way, { duration: lasts, easing: 'ease-in-out' }),
      glows
        ? moveOnce(
            glow,
            [
              { opacity: 0, transform: 'scale(0.6)' },
              { opacity: 1, transform: 'scale(1)', offset: 0.35 },
              { opacity: 0, transform: 'scale(1.35)' }
            ],
            { duration: 900, easing: 'ease-out' }
          )
        : null
    ])
    // Another face chosen meanwhile has nothing to answer.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [feels])
  return (
    <span ref={root} className={`living-face ${className}`} data-mood={mood} aria-hidden="true">
      <i />
      <span>
        <Bot look={BOT_OF_FACE[face]} size={size} moving={mood === 'think'} silent />
      </span>
    </span>
  )
}
