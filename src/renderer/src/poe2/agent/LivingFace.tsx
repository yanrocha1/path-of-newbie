import { useEffect, useRef } from 'react'
import type { AgentFaceId } from '../../../../shared/poe2/player'
import chest from '../assets/faces/closed/chest.svg'
import ember from '../assets/faces/closed/ember.svg'
import flask from '../assets/faces/closed/flask.svg'
import helmet from '../assets/faces/closed/helmet.svg'
import newbie from '../assets/faces/closed/newbie.svg'
import skull from '../assets/faces/closed/skull.svg'
import toad from '../assets/faces/closed/toad.svg'
import { moveOnce, playMoment } from '../motion/motion'
import { AgentFace } from './AgentFace'
import { gestureOf, type FaceMood } from './face-gestures'
import '../styles/poe2-motion.css'

/** Over the face, only its eyes closed. */
const CLOSED: Record<AgentFaceId, string> = { newbie, ember, chest, flask, skull, helmet, toad }

/** The agent's face with a little life: it breathes at rest, sways while the AI works, and answers
 *  once, in its own way, to what happens. Still, it is exactly `AgentFace`. */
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
    const { head: way, eyes, lasts, glows } = gestureOf(face, feeling)
    playMoment(feeling === 'hello' ? 'welcome' : 'face', () => [
      moveOnce(head, way, { duration: lasts, easing: 'ease-in-out' }),
      moveOnce(head?.lastElementChild, eyes, { duration: lasts, easing: 'linear' }),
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
    <span
      ref={root}
      className={`living-face ${className}`}
      data-mood={mood}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <i />
      <span>
        <AgentFace face={face} size={size} />
        <img src={CLOSED[face]} className="closed" width={size} height={size} alt="" />
      </span>
    </span>
  )
}
