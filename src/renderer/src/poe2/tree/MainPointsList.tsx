import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { TipSubject } from '../game-tip/tip-view'
import { AuthorMark } from '../game-tip/AuthorMark'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { HighlightMark } from '../highlight/HighlightMark'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import type { TreeLight } from './draw-tree'
import { fitLabels, type LabelFit, type LabelGroup, type LabelSizes } from './fit-labels'
import type { MainGroup, MainPoint, MainPoints, PointKind } from './main-points'
import { POINT_KINDS } from './point-kinds'
import type { TreePoint } from './tree-scene'
import '../styles/poe2-main-points.css'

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
  const { onClick, onFocus, onBlur, ...tip } = useTipAnchor(subject, {}, '.tree-notes')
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

function Group(props: ListProps & { group: MainGroup; fit: LabelFit }): React.JSX.Element {
  const { t } = useText()
  const { group, fit, ...list } = props
  const { kind, points } = group
  const { held, chosen } = list
  const [isOpen, setOpen] = useState(false)
  const first = isOpen ? points : points.slice(0, fit.shown)
  // The point the person or the conversation is at is never behind the button.
  const apart = points.find((row) => row.point === chosen && !first.includes(row))
  const shown = apart ? [...first, apart] : first
  const hidden = points.length - shown.length
  const isPaired = fit.paired && !isOpen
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
    <section className={`point-group ${isPaired ? 'paired' : kind}`} style={toned(kind)}>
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
      {isPaired ? more : null}
      <div className="point-labels">
        {shown.map((row) => (
          <PointLabel key={row.point.node.id} row={row} kind={kind} {...list} />
        ))}
        {isPaired ? null : more}
      </div>
    </section>
  )
}

function useFit(props: {
  main: MainPoints
  list: React.RefObject<HTMLElement | null>
  ruler: React.RefObject<HTMLElement | null>
}): readonly LabelFit[] {
  const { main, list, ruler } = props
  const [seen, setSeen] = useState<{ sizes: LabelSizes; groups: readonly LabelGroup[] } | null>(
    null
  )
  useLayoutEffect(() => {
    const [box, rule] = [list.current, ruler.current]
    const notes = box?.closest('.tree-notes')
    const map = notes?.parentElement?.querySelector('.tree-map')
    if (!box || !rule || !notes || !map) {
      return
    }
    const measure = (): void => {
      const labels = [...rule.children].map((row) =>
        [...row.children].map((label) => Math.ceil(label.getBoundingClientRect().width))
      )
      const [[more = 0] = [], ...groups] = labels
      const beside = notes.getBoundingClientRect()
      const frame = map.getBoundingClientRect()
      const isBeside = beside.left >= frame.right
      setSeen({
        groups: groups.map(([name = 0, ...rest]) => ({ name, labels: rest })),
        sizes: {
          // Under the map a group has only its part of the line.
          width: (isBeside ? box : (box.lastElementChild ?? box)).clientWidth,
          height: isBeside ? frame.height - (box.getBoundingClientRect().top - beside.top) : null,
          title: 26,
          row: 26,
          gap: 8,
          between: 24,
          more
        }
      })
    }
    measure()
    const watch = new ResizeObserver(measure)
    ;[box, map, rule].forEach((one) => watch.observe(one))
    return () => watch.disconnect()
  }, [main, list, ruler])
  return useMemo(
    () =>
      seen
        ? fitLabels(seen.groups, seen.sizes)
        : main.groups.map(() => ({ shown: 0, paired: false })),
    [seen, main]
  )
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
    return <p className="muted">{t('pointsNone')}</p>
  }
  return (
    <>
      <div className="main-points" role="group" aria-label={t('namedPoints')} ref={box}>
        {groups.map((group, at) => (
          <Group
            {...list}
            key={group.kind}
            group={group}
            fit={fits[at] ?? { shown: 0, paired: false }}
          />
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
