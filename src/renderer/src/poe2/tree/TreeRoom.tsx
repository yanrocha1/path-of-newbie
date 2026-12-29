import { useEffect, useMemo, useRef, useState } from 'react'
import { forgetAskedPoint, useAskedPoint } from '../check-up/go-to-checked'
import { useHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { MapRoom } from '../map-room/MapRoom'
import { Button, IconButton } from '../system/Button'
import { Field } from '../system/Field'
import { findPoints } from './find-points'
import type { MainPoints, PointKind } from './main-points'
import { MainPointsList } from './MainPointsList'
import { POINT_KINDS } from './point-kinds'
import { CLICK_TONE } from './PointClicks'
import { PointPart, PointRows, type StepTo } from './PointPart'
import { TreeKey } from './TreeKey'
import { TreeMap, type TreeMapControls, type TreeMapProps } from './TreeMap'
import type { TreePoint } from './tree-scene'
import { MapNames, useNamesOf } from './words/MapNames'
import { useNameWay } from './words/name-way'
import { useMapWords, type SetCount } from './words/use-map-words'

const FOUND = 12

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

/** A tree as big as the window, with its title over it and the point of now beside it. */
export function TreeRoom(
  props: Pick<
    TreeMapProps,
    'scene' | 'view' | 'tipOf' | 'states' | 'clicks' | 'news' | 'beside' | 'light'
  > & {
    /** The names of the looks in the strip under the map. */
    keys?: TreeMapProps['states']
    title: React.ReactNode
    /** Under the title, before the button of all the rest. */
    control?: React.ReactNode
    wordsOf: (point: TreePoint) => string
    /** The one to take now, and what goes under it. */
    next: { readonly point: TreePoint; readonly words?: React.ReactNode } | null
    /** The named ones that come after it. */
    then?: readonly StepTo[]
    /** In the place of the next one, when there is none. */
    notes?: React.ReactNode
    foot?: React.ReactNode
    /** How full each set of weapons is. */
    sets?: readonly SetCount[]
    /** The build's named points. */
    main?: MainPoints | null
    /** What is not asked for all the time: it takes the column while it is open. */
    more?: React.ReactNode
  }
): React.JSX.Element {
  const { t } = useText()
  const { scene, main, next, then = [], more } = props
  const way = useNameWay((all) => all.way)
  const names = useNamesOf(scene)
  const mapWords = useMapWords(scene, props.sets)
  const [under, setUnder] = useState<TreePoint | null>(null)
  const tipOf: typeof props.tipOf = (point) => {
    const subject = props.tipOf(point)
    return way === 'next' && subject?.kind === 'point'
      ? { kind: 'words', title: point.node.name, lines: point.node.stats }
      : way === 'column' && names.includes(point)
        ? null
        : subject
  }
  const [words, setAsked] = useState('')
  const [isMore, setMore] = useState(false)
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
    setAsked('')
    setMore(false)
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
  const found = useMemo(() => findPoints(scene, words), [scene, words])
  const isSearching = words.trim() !== ''
  const opened = chosen && chosen !== next?.point ? chosen : null
  const numberOf = (point: TreePoint): number | null => (point === litPoint ? lit.number : null)
  const list = main ? (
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
  ) : null
  const point = opened ? (
    <PointPart point={opened} above={props.wordsOf(opened)} number={numberOf(opened)}>
      <p className="mr-line">
        <Button symbol="target" onClick={() => map.current?.center(opened)}>
          {t('centerPoint')}
        </Button>
        <Button kind="word" onClick={() => setChosenId(null)}>
          {t(next ? 'treeBackToNext' : 'close')}
        </Button>
      </p>
    </PointPart>
  ) : next ? (
    <PointPart point={next.point} above={t('liveNext')} isNext number={numberOf(next.point)}>
      {next.words}
    </PointPart>
  ) : null
  return (
    <MapRoom
      words={
        <>
          {props.title}
          <div className="mr-line">
            {props.control}
            {more ? (
              <IconButton
                raised
                symbol="dots"
                name={t('atlasMore')}
                aria-expanded={isMore}
                onClick={() => {
                  setAsked('')
                  setMore(!isMore)
                }}
              />
            ) : null}
          </div>
        </>
      }
      map={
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
          words={mapWords}
          onUnder={way === 'column' ? setUnder : undefined}
        />
      }
      side={
        <>
          <div className="mr-search">
            <Field
              type="search"
              label={t('treeSearch')}
              labelHidden
              symbol="find"
              placeholder={t('treeSearch')}
              value={words}
              onChange={(event) => setAsked(event.target.value)}
              onKeyDown={(event) => event.key === 'Escape' && setAsked('')}
            />
          </div>
          {isSearching ? (
            <section className="mr-part">
              <PointRows
                label={t('treeSearch')}
                points={found.slice(0, FOUND).map((one) => ({ point: one }))}
                onOpen={goTo}
              />
              <p className="mr-quiet" role="status">
                {found.length === 0
                  ? t('atlasSearchNone')
                  : found.length > FOUND
                    ? t('atlasSearchMore', { n: found.length - FOUND })
                    : null}
              </p>
            </section>
          ) : isMore ? (
            <div className="tree-more">
              {more}
              {next ? list : null}
              <Button symbol="close" onClick={() => setMore(false)}>
                {t('close')}
              </Button>
            </div>
          ) : (
            <>
              {point}
              {next ? null : <div className="tree-more">{props.notes}</div>}
              {next && !opened && then.length > 0 ? (
                <section className="mr-part">
                  <h3>{t('treeThen')}</h3>
                  <PointRows label={t('treeThen')} points={then} onOpen={goTo} />
                </section>
              ) : null}
              {next ? null : list}
              {way === 'column' && next && !opened ? (
                <MapNames
                  points={names}
                  lit={under}
                  onSpot={(one) => map.current?.spot(one && { points: [one], tone: CLICK_TONE })}
                  onOpen={goTo}
                />
              ) : null}
            </>
          )}
        </>
      }
      sideFoot={isMore || isSearching ? null : props.foot}
      foot={<TreeKey scene={scene} states={props.keys ?? props.states} />}
    />
  )
}
