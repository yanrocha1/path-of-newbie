import { useEffect, useRef, useState } from 'react'
import { isMotionOff } from '../motion/motion'
import { Icon } from '../shell/Icon'
import { usePage } from './page/page-context'
import { partWord, type PagePart } from './page/page-parts'

/** How far down the window a part has to come to be the one being read. */
const READING_LINE = 0.35
const LONGEST_TRIP_MS = 1500

/** Which of them the person is in, by where each begins. At the very end it is the last one, which may
 *  be too short to ever come up to the line. */
export function partInSight(
  tops: readonly number[],
  room: { readonly top: number; readonly height: number; readonly left: number }
): number | null {
  const line = room.top + room.height * READING_LINE
  const at = tops.findLastIndex((top) => top <= line)
  return at === -1 ? null : room.left <= 2 ? tops.length - 1 : at
}

/** Stays on top while the page scrolls: a press goes to the part, and the part lights its name. */
export function DocumentMenu(props: {
  parts: readonly PagePart[]
  prefix: string
  label: string
}): React.JSX.Element {
  const { parts, prefix } = props
  const context = usePage()
  const menu = useRef<HTMLElement>(null)
  const going = useRef<AbortController | null>(null)
  /** The one the person went to by the menu, until their own hand moves the page. */
  const pressed = useRef<string | null>(null)
  const isMoving = useRef(false)
  const [here, setHere] = useState<string | null>(null)
  const ids = parts.map(({ id }) => id).join(' ')
  const roomOf = (): HTMLElement | null => menu.current?.closest('.docs-room') ?? null

  useEffect(() => {
    const room = menu.current?.closest('.docs-room')
    if (!room) {
      return undefined
    }
    let frame = 0
    const look = (): void => {
      frame = 0
      const all = ids.split(' ')
      const tops = all.map(
        (id) => document.getElementById(`${prefix}${id}`)?.getBoundingClientRect().top ?? Infinity
      )
      const { top, height } = room.getBoundingClientRect()
      const left = room.scrollHeight - room.clientHeight - room.scrollTop
      const at = partInSight(tops, { top, height, left })
      // The end of a short page may leave the part that was pressed under the line.
      setHere(pressed.current ?? (at === null ? null : all[at]!))
    }
    const soon = (): void => {
      frame ||= requestAnimationFrame(look)
    }
    look()
    room.addEventListener('scroll', soon, { passive: true })
    // A picture that arrives moves what is under it.
    const sizes = new ResizeObserver(() => {
      if (pressed.current && !isMoving.current) {
        document.getElementById(`${prefix}${pressed.current}`)?.scrollIntoView({ block: 'start' })
      }
      soon()
    })
    sizes.observe(menu.current!.parentElement!)
    return () => {
      cancelAnimationFrame(frame)
      going.current?.abort()
      pressed.current = null
      room.removeEventListener('scroll', soon)
      sizes.disconnect()
    }
  }, [ids, prefix])

  useEffect(() => {
    const list = menu.current
    const one = list?.querySelector<HTMLElement>('[aria-current]')
    if (list && one) {
      // Not scrollIntoView: it would move the page too.
      list.scrollTo({ left: one.offsetLeft - (list.clientWidth - one.offsetWidth) / 2 })
    }
  }, [here])

  const go = (id: string): void => {
    const part = document.getElementById(`${prefix}${id}`)
    const room = roomOf()
    if (!part || !room) {
      return
    }
    going.current?.abort()
    const trip = new AbortController()
    going.current = trip
    pressed.current = id
    setHere(id)
    part.focus({ preventScroll: true })
    const isInstant = isMotionOff()
    isMoving.current = !isInstant
    // What arrived on the way pushed it from where it was.
    const arrive = (): void => {
      if (isMoving.current && !trip.signal.aborted) {
        isMoving.current = false
        part.scrollIntoView({ block: 'start' })
      }
    }
    room.addEventListener('scrollend', arrive, { once: true, signal: trip.signal })
    // Already there, nothing scrolls and nothing ends.
    window.setTimeout(arrive, LONGEST_TRIP_MS)
    const end = (): void => {
      pressed.current = null
      trip.abort()
    }
    for (const own of ['wheel', 'pointerdown', 'keydown']) {
      window.addEventListener(own, end, { once: true, signal: trip.signal })
    }
    part.scrollIntoView({ block: 'start', behavior: isInstant ? 'instant' : 'smooth' })
  }
  return (
    <nav ref={menu} className="doc-menu" aria-label={props.label}>
      {parts.map((part) => (
        <button
          key={part.id}
          type="button"
          aria-current={part.id === here ? 'location' : undefined}
          onClick={() => go(part.id)}
        >
          {part.isHidden ? <Icon name="locked" size={14} inherit /> : null}
          <span>{partWord(part, context)}</span>
        </button>
      ))}
    </nav>
  )
}
