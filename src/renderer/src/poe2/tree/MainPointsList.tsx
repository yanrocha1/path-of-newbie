import { useLayoutEffect, useRef, useState } from 'react'
import type { TipSubject } from '../game-tip/tip-view'
import { AuthorMark } from '../game-tip/AuthorMark'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { HighlightMark } from '../highlight/HighlightMark'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import type { TreeLight } from './draw-tree'
import { labelsIn } from './fit-labels'
import type { MainGroup, MainPoint, MainPoints, PointKind } from './main-points'
import { POINT_KINDS } from './point-kinds'
import type { TreePoint } from './tree-scene'
import './main-points.css'

type ListProps = {
  chosen: TreePoint | null
  /** The chosen point's number in the conversation. */
  number: number | null
  tipOf: (point: TreePoint) => TipSubject | null
  onChoose: (point: TreePoint) => void
  /** The point under the mouse or the keyboard, to light it on the map. */
  onSpot: (light: TreeLight | null) => void
  /** The kind held lit on the map, and the one only passed over. */
  held: PointKind | null
  onHold: (kind: PointKind | null) => void
  onOver: (kind: PointKind | null) => void
  marksNew: boolean
}

const toned = (kind: PointKind): React.CSSProperties =>
  ({ '--kind': POINT_KINDS[kind].tone }) as React.CSSProperties

/** What is written in a label: the same where it is only measured. */
function LabelWords(props: { row: MainPoint; marked: boolean; noted: boolean }): React.JSX.Element {
  const { t } = useText()
  return (
    <>
      {props.marked ? <i className="new-dot" /> : null}
      {props.row.point.node.name}
      {props.noted ? <AuthorMark label={t('authorTip')} /> : null}
    </>
  )
}

function KindName({ kind, count }: { kind: PointKind; count: number }): React.JSX.Element {
  const { t } = useText()
  const { name, icon } = POINT_KINDS[kind]
  return (
    <>
      <Icon name={icon} inherit />
      {t(name)} <span>{count}</span>
    </>
  )
}

const isNoted = (subject: TipSubject | null): boolean =>
  subject?.kind === 'point' && (subject.author?.length ?? 0) > 0

function PointLabel(props: ListProps & { row: MainPoint; kind: PointKind }): React.JSX.Element {
  const { t } = useText()
  const { row, kind } = props
  const { point } = row
  const subject = props.tipOf(point)
  const { onClick, onFocus, onBlur, ...tip } = useTipAnchor(subject, {}, '.mr-side')
  const spot = (): void => props.onSpot({ points: [point], tone: POINT_KINDS[kind].tone })
  const isMarked = row.isNew && props.marksNew
  return (
    <button
      type="button"
      className="point-label"
      aria-label={isMarked ? `${point.node.name}, ${t('pointNew')}` : undefined}
      aria-pressed={point === props.chosen}
      onClick={(event) => {
        props.onChoose(point)
        // A finger has no hover: its touch is also what opens the hint.
        if ((event.nativeEvent as PointerEvent).pointerType === 'touch') {
          onClick?.(event)
        }
      }}
      onPointerEnter={spot}
      onPointerLeave={() => props.onSpot(null)}
      onFocus={(event) => {
        spot()
        onFocus?.(event)
      }}
      onBlur={(event) => {
        props.onSpot(null)
        onBlur?.(event)
      }}
      {...tip}
    >
      <LabelWords row={row} marked={isMarked} noted={isNoted(subject)} />
      {point === props.chosen ? <HighlightMark number={props.number} /> : null}
    </button>
  )
}

function Group(props: ListProps & { group: MainGroup; fit: number }): React.JSX.Element {
  const { t } = useText()
  const { group, fit, ...list } = props
  const { kind, points } = group
  const { held, chosen } = list
  const [isOpen, setOpen] = useState(false)
  const first = isOpen ? points : points.slice(0, fit)
  // The point the person or the conversation is at is never behind the button.
  const apart = points.find((row) => row.point === chosen && !first.includes(row))
  const shown = apart ? [...first, apart] : first
  const hidden = points.length - shown.length
  const more =
    hidden > 0 || isOpen ? (
      <button
        type="button"
        className="more-points"
        aria-expanded={isOpen}
        aria-label={isOpen ? undefined : t('pointsMore', { n: hidden })}
        onClick={() => setOpen(!isOpen)}
      >
        {isOpen ? t('seeLess') : `+${hidden}`}
      </button>
    ) : null
  return (
    <section className="point-group" style={toned(kind)}>
      <h4>
        <button
          type="button"
          aria-pressed={held === kind}
          onClick={() => list.onHold(held === kind ? null : kind)}
          onPointerEnter={() => list.onOver(kind)}
          onPointerLeave={() => list.onOver(null)}
          onFocus={(event) =>
            event.currentTarget.matches(':focus-visible') ? list.onOver(kind) : undefined
          }
          onBlur={() => list.onOver(null)}
        >
          <KindName kind={kind} count={points.length} />
        </button>
      </h4>
      <div className="point-labels">
        {shown.map((row) => (
          <PointLabel key={row.point.node.id} row={row} kind={kind} {...list} />
        ))}
        {more}
      </div>
    </section>
  )
}

/** How many labels of each group show before the button that opens the rest. */
function useFit(props: {
  main: MainPoints
  list: React.RefObject<HTMLElement | null>
  ruler: React.RefObject<HTMLElement | null>
}): readonly number[] {
  const { main, list, ruler } = props
  const [fits, setFits] = useState<readonly number[]>([])
  useLayoutEffect(() => {
    const [box, rule] = [list.current, ruler.current]
    if (!box || !rule) {
      return
    }
    const measure = (): void => {
      const [[more = 0] = [], ...groups] = [...rule.children].map((row) =>
        [...row.children].map((label) => Math.ceil(label.getBoundingClientRect().width))
      )
      const gap =
        Number.parseFloat(getComputedStyle(box.querySelector('.point-labels') ?? box).columnGap) ||
        0
      const sizes = { width: box.clientWidth, gap, more }
      setFits(groups.map(([, ...labels]) => labelsIn(labels, sizes)))
    }
    measure()
    const watch = new ResizeObserver(measure)
    ;[box, rule].forEach((one) => watch.observe(one))
    return () => watch.disconnect()
  }, [main, list, ruler])
  return fits
}

/** The named points of a build by what they are for: only their names. What each does is in its hint. */
export function MainPointsList(
  props: Omit<ListProps, 'marksNew'> & { main: MainPoints }
): React.JSX.Element {
  const { t } = useText()
  const { main, ...given } = props
  const { groups, marksNew } = main
  const list = { ...given, marksNew }
  const box = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const fits = useFit({ main, list: box, ruler })
  if (groups.length === 0) {
    return <p className="mr-quiet">{t('pointsNone')}</p>
  }
  return (
    <>
      <div className="main-points" role="group" aria-label={t('namedPoints')} ref={box}>
        {groups.map((group, at) => (
          <Group {...list} key={group.kind} group={group} fit={fits[at] ?? 0} />
        ))}
      </div>
      <div className="label-ruler" ref={ruler} aria-hidden inert>
        <div>
          <span className="more-points">+88</span>
        </div>
        {groups.map(({ kind, points }) => (
          <div key={kind}>
            <h4>
              <KindName kind={kind} count={points.length} />
            </h4>
            {points.map((row) => (
              <span key={row.point.node.id} className="point-label">
                <LabelWords
                  row={row}
                  marked={row.isNew && marksNew}
                  noted={isNoted(props.tipOf(row.point))}
                />
              </span>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
