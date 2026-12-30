import type { ReactNode } from 'react'
import { useCheckedClass, type CheckTarget } from '../check-up/check-light'
import type { ResistanceId } from '../build/more-numbers'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlightNumber } from '../highlight/highlight-store'
import type { HighlightTarget } from '../../../../shared/poe2/highlight-targets'
import { useText } from '../i18n/use-text'
import { NumberChange } from '../motion/NumberChange'
import type { Gesture } from '../motion/symbol-gestures'
import { LivingIcon } from '../shell/LivingIcon'

/** One of the numbers of the row: its name, the number and one short line about it. */
export function BuildNumber(props: {
  icon: Exclude<Gesture, 'heat' | 'unique'> | ResistanceId
  label: string
  target: CheckTarget
  /** The bare number, to tell how much it changes. */
  value?: number | null | undefined
  /** What it counts and whose it is, when that can change. */
  of?: string
  /** False for the person's: the conversation and the check-up speak of the build's. */
  ofBuild: boolean
  note?: ReactNode
  /** What there is to know of it, for who points at it. */
  hint?: string | undefined
  /** Not enough of it, or below zero. */
  state?: 'short' | 'below-zero' | 'full'
  children: ReactNode
}): React.JSX.Element {
  const { n } = useText()
  const { target, ofBuild, state, icon } = props
  const pointedAt = useHighlightNumber(target as HighlightTarget)
  const lit = useCheckedClass(target)
  const number = ofBuild ? pointedAt : null
  const checked = ofBuild ? lit : ''
  return (
    <div
      className={`bd-number ${number === null ? checked : 'lit'}`.trim()}
      data-gesture={state === 'short' || state === 'below-zero' ? 'heat' : icon}
      data-state={state}
      title={props.hint}
    >
      <dt>
        <LivingIcon name={icon} size={16} />
        {props.label}
        <NumberChange value={props.value} of={props.of} n={n} />
        <HighlightMark number={number} />
      </dt>
      <dd>
        <b>{props.children}</b>
        {props.note}
      </dd>
    </div>
  )
}
