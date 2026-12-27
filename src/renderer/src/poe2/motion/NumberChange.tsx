import { useLayoutEffect, useRef } from 'react'
import { useBuild } from '../build/current-build'
import type { Poe2Texts } from '../i18n/texts'
import { ownerOf } from '../playing/live-owner'
import { isWideMoment, moveOnce } from './motion'
import '../styles/poe2-number-change.css'

/** For an instant, how much a number of the build went up or down. The number itself is written
 *  outside, already the new one. Null while it is worked out: then the one before is remembered. */
export function NumberChange(props: {
  value: number | null | undefined
  /** What it counts, when that can change: the damage of another one is no change either. */
  of?: string
  n: Poe2Texts['n']
}): React.JSX.Element {
  const { value, of = '', n } = props
  const words = useRef<HTMLSpanElement>(null)
  // Another character's number is no change of this one.
  const owner = useBuild(({ build }) => (build ? ownerOf(build) : ''))
  const last = useRef({ value, owner, of })
  useLayoutEffect(() => {
    const before = last.current
    if (before.owner !== owner) {
      last.current = { value, owner, of }
      return
    }
    if (value == null) {
      return
    }
    last.current = { value, owner, of }
    const change = before.value == null || before.of !== of ? 0 : value - before.value
    const element = words.current
    if (!element || change === 0 || isWideMoment()) {
      return
    }
    // Written here and not drawn by React: it is over in a moment and nobody else needs it.
    element.textContent = `${change > 0 ? '+' : '−'}${n(Math.abs(change))}`
    element.dataset.change = change > 0 ? 'gain' : 'loss'
    const from = change > 0 ? '35%' : '-35%'
    moveOnce(
      element,
      [
        { opacity: 0, transform: `translateY(${from})` },
        { opacity: 1, transform: 'none', offset: 0.16 },
        { opacity: 1, transform: 'none', offset: 0.78 },
        { opacity: 0, transform: 'none' }
      ],
      { duration: 960, easing: 'ease-out' }
    )
  }, [value, owner, of, n])
  return <span ref={words} className="number-change" aria-hidden="true" />
}
