import { useEffect, useMemo, useRef, useState } from 'react'
import { forgetAskedPoint, useAskedPoint } from '../check-up/go-to-checked'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { nameOf } from './draw-names'
import type { MainPoints, PointKind } from './main-points'
import { MainPointsList } from './MainPointsList'
import { POINT_KINDS } from './point-kinds'
import { TreeMap, type TreeMapControls, type TreeMapProps } from './TreeMap'
import type { TreePoint } from './tree-scene'

function ChosenPoint(props: {
  point: TreePoint
  /** Its number in the conversation. */
  number: number | null
  /** Whether it is the person's, in the words of the tree on the screen. */
  words: string
  onCenter: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { point } = props
  return (
    <div className="chosen-point" aria-live="polite">
      <h2>
        {nameOf(point)}
        <HighlightMark number={props.number} />
      </h2>
      {/* The effects are the game's own words, in the game's language. */}
      {point.node.stats.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
      <p className="muted">{props.words}</p>
      <button type="button" className="primary" onClick={props.onCenter}>
        {t('centerPoint')}
        <Icon name="overview" inherit />
      </button>
    </div>
  )
}

const isListed = ({ groups }: MainPoints, point: TreePoint): boolean =>
  groups.some(({ points }) => points.some((row) => row.point === point))

/** The point the conversation talks about, and its number there. */
function useLitPoint(): { id: number | null; number: number | null } {
  const index = useHighlights(({ targets }) =>
    targets.findIndex((target) => target.startsWith('tree:'))
  )
  const target = useHighlights(({ targets }) => targets[index])
  return target
    ? { id: Number(target.slice('tree:'.length)), number: index + 1 }
    : { id: null, number: null }
}

/** The tree with its notes beside it, whichever tree it is. */
export function TreeAndNotes(
  props: Pick<
    TreeMapProps,
    'scene' | 'view' | 'tipOf' | 'states' | 'clicks' | 'news' | 'beside' | 'light'
  > & {
    wordsOf: (point: TreePoint) => string
    /** The build's named points. */
    main?: MainPoints | null
    /** Given how to go to a point. */
    notes: (goTo: (point: TreePoint) => void) => React.ReactNode
  }
): React.JSX.Element {
  const { scene, tipOf, main } = props
  const map = useRef<TreeMapControls>(null)
  const [chosenId, setChosenId] = useState<number | null>(null)
  // The kind the person holds lit with a click, and the one under the mouse or the keyboard.
  const [heldKind, setHeldKind] = useState<PointKind | null>(null)
  const [overKind, setOverKind] = useState<PointKind | null>(null)
  const light = useMemo(() => {
    const group = main?.groups.find(({ kind }) => kind === (overKind ?? heldKind))
    return group
      ? { points: group.points.map(({ point }) => point), tone: POINT_KINDS[group.kind].tone }
      : null
  }, [main, overKind, heldKind])
  // By its id: another stage is another drawing of the same points.
  const lit = useLitPoint()
  const chosen = scene.byId.get(chosenId ?? lit.id ?? -1) ?? null
  const choose = (point: TreePoint): void => {
    forgetAskedPoint()
    setChosenId(point.node.id)
  }
  const goTo = (point: TreePoint): void => {
    choose(point)
    map.current?.center(point)
  }
  const litPoint = lit.id === null ? undefined : scene.byId.get(lit.id)
  useEffect(() => {
    setChosenId(null)
    if (!litPoint) {
      return
    }
    // The map knows its size only after its first drawing.
    const frame = requestAnimationFrame(() => map.current?.center(litPoint))
    return () => cancelAnimationFrame(frame)
  }, [litPoint])
  const askedId = useAskedPoint((state) => state.id)
  const asked = askedId === null ? undefined : scene.byId.get(askedId)
  useEffect(() => {
    if (!asked) {
      return
    }
    setChosenId(asked.node.id)
    // Asked again by each new drawing: the first ones come before the whole tree is known.
    const frame = requestAnimationFrame(() => map.current?.center(asked))
    return () => cancelAnimationFrame(frame)
  }, [asked])
  return (
    <div className="tree-and-notes">
      <TreeMap
        scene={scene}
        chosen={chosen}
        onChoose={choose}
        controls={map}
        view={props.view}
        tipOf={tipOf}
        states={props.states}
        light={props.light ?? light}
        beside={props.beside}
        clicks={props.clicks}
        news={props.news}
      />
      <section className="tree-notes">
        {props.notes(goTo)}
        {/* A named point has its label in the list, and the hint says what each one does. */}
        {main && chosen && chosen === litPoint && !isListed(main, chosen) ? (
          <p>
            <b>{nameOf(chosen)}</b> <HighlightMark number={lit.number} />
          </p>
        ) : null}
        {chosen && !main ? (
          <ChosenPoint
            point={chosen}
            words={props.wordsOf(chosen)}
            number={chosen === litPoint ? lit.number : null}
            onCenter={() => map.current?.center(chosen)}
          />
        ) : null}
        {main ? (
          <MainPointsList
            main={main}
            chosen={chosen}
            number={chosen === litPoint ? lit.number : null}
            tipOf={tipOf}
            onChoose={(point) => {
              goTo(point)
              map.current?.reveal()
            }}
            onSpot={(spot) => map.current?.spot(spot)}
            held={heldKind}
            onHold={(kind) => {
              setHeldKind(kind)
              // Let go with the mouse still over the name, it goes out at once.
              setOverKind(null)
              const group = main.groups.find((one) => one.kind === kind)
              if (group) {
                map.current?.showAll(group.points.map(({ point }) => point))
                map.current?.reveal()
              }
            }}
            onOver={setOverKind}
          />
        ) : null}
      </section>
    </div>
  )
}
