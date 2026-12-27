import { useLayoutEffect, useRef, useState } from 'react'
import type { Poe2Texts } from '../i18n/texts'
import type { TreePoint } from './tree-scene'
import '../styles/poe2-point-clicks.css'

/** What a click on a point does: the person takes it, lets it go, or opens a socket of theirs. */
export type PointClick = 'take' | 'drop' | 'socket'

export type PointClicks = {
  /** Null where a click marks nothing. */
  readonly on: (point: TreePoint) => PointClick | null
  /** `hand`: null from the keyboard. */
  readonly press: (point: TreePoint, click: PointClick, hand: HandPress | null) => void
}

/** When and where on the screen, from the event itself: a slow computer gets to it late. */
export type HandPress = { readonly when: number; readonly x: number; readonly y: number }

export const handPress = (event: {
  timeStamp: number
  clientX: number
  clientY: number
}): HandPress => ({ when: event.timeStamp, x: event.clientX, y: event.clientY })

const CLICK_WORDS = {
  take: 'pointMark',
  drop: 'pointUnmark',
  socket: 'pointSocket'
} as const
export const clickWords = ({ t }: Pick<Poe2Texts, 't'>, click: PointClick): string =>
  t(CLICK_WORDS[click])

/** What Windows itself calls a double click. */
const DOUBLE_MS = 500
const DOUBLE_SLACK = 8
let last: HandPress | null = null
/** The second half of a double click: the map moves after the first, and it would fall on another
 *  point. */
export function isPressedTwice(hand: HandPress | null): boolean {
  const isTwice =
    hand !== null &&
    last !== null &&
    hand.when >= last.when &&
    hand.when - last.when < DOUBLE_MS &&
    Math.hypot(hand.x - last.x, hand.y - last.y) <= DOUBLE_SLACK
  last = isTwice ? last : hand
  return isTwice
}

/** The light of a point that can be clicked, under the mouse or the keyboard. */
export const CLICK_TONE = '#ffb37d'

/** The points of a drawing as buttons, for the keyboard and for who hears the page: one stop of the
 *  Tab key, and the arrows go from point to point. */
export function PointKeys(props: {
  points: readonly TreePoint[]
  clicks: PointClicks
  nameOf: (point: TreePoint) => string
  /** The map shows where that point is; null once the keyboard leaves. */
  onFocus: (point: TreePoint | null) => void
  texts: Poe2Texts
}): React.JSX.Element | null {
  const { points, clicks, onFocus, texts } = props
  const list = useRef<HTMLDivElement>(null)
  const pressed = useRef<number | null>(null)
  const [current, setCurrent] = useState<number | null>(null)
  const stop = points.find(({ node }) => node.id === current) ?? points[0]
  useLayoutEffect(() => {
    // A pressed point goes to another place in the list, and moving it takes the keyboard away.
    if (pressed.current !== null && document.activeElement === document.body) {
      const map = list.current?.parentElement
      const same = map?.querySelector<HTMLElement>(`[data-point="${pressed.current}"]`)
      if (same) {
        // As the next point it has a number of its own, hidden until the map puts it in its place.
        same.style.visibility = 'visible'
        same.focus({ preventScroll: true })
      }
      if (document.activeElement === document.body) {
        list.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
      }
      if (!list.current?.contains(document.activeElement)) {
        // Out of the list no blur tells when it leaves, and a later click would bring the map back.
        pressed.current = null
      }
    }
  }, [points])
  const go = (event: React.KeyboardEvent): void => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      // Held down, it would mark and unmark over and over.
      event.preventDefault()
      return
    }
    const all = [...(list.current?.querySelectorAll('button') ?? [])]
    const at = all.indexOf(event.target as HTMLButtonElement)
    const to = {
      ArrowRight: at + 1,
      ArrowDown: at + 1,
      ArrowLeft: at - 1,
      ArrowUp: at - 1,
      Home: 0,
      End: all.length - 1
    }[event.key]
    if (to !== undefined) {
      event.preventDefault()
      all[Math.min(all.length - 1, Math.max(0, to))]?.focus()
    }
  }
  return points.length === 0 ? null : (
    <div
      ref={list}
      className="point-keys"
      role="group"
      aria-label={texts.t('pointKeys')}
      onKeyDown={go}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          pressed.current = null
          onFocus(null)
        }
      }}
    >
      {points.map((point) => {
        const { id, stats } = point.node
        const click = clicks.on(point)
        return (
          <button
            key={id}
            type="button"
            data-point={id}
            tabIndex={point === stop ? 0 : -1}
            aria-pressed={click === 'socket' ? undefined : click === 'drop'}
            aria-label={props.nameOf(point)}
            aria-description={stats.join('. ')}
            onFocus={() => {
              setCurrent(id)
              onFocus(point)
            }}
            onClick={() => {
              if (click) {
                pressed.current = id
                clicks.press(point, click, null)
              }
            }}
          />
        )
      })}
    </div>
  )
}

/** A click changed more than its own point: how many, for a moment, and the way back. */
export function ClickedNews(props: {
  clicked: { readonly n: number; readonly taken: boolean } | null | undefined
  onUndo: () => void
  texts: Poe2Texts
}): React.JSX.Element {
  const { clicked, texts } = props
  const { t } = texts
  const words = clicked?.taken
    ? clicked.n === 1
      ? 'pointClickedOne'
      : 'pointClicked'
    : clicked?.n === 1
      ? 'pointUnclickedOne'
      : 'pointUnclicked'
  return (
    <div className="point-clicked" role="status">
      {clicked ? (
        <p>
          {t(words, { n: clicked.n })}
          <button type="button" onClick={props.onUndo}>
            {t('undo')}
          </button>
        </p>
      ) : null}
    </div>
  )
}
