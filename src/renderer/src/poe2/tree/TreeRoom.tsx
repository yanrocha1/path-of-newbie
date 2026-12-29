import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import { forgetAskedPoint, useAskedPoint } from '../check-up/go-to-checked'
import { useWordsIn } from '../game-tip/game-texts'
import { useHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { MapRoom } from '../map-room/MapRoom'
import { ThenList } from '../map-room/ThenList'
import { useEscape } from '../map-room/use-escape'
import { useKeptFocus } from '../map-room/use-kept-focus'
import { Icon } from '../shell/Icon'
import { Button, IconButton } from '../system/Button'
import { Field } from '../system/Field'
import { nameOf } from './draw-names'
import { findPoints } from './find-points'
import type { TreeLight } from './draw-tree'
import type { MainPoints, PointKind } from './main-points'
import { MainPointsList } from './MainPointsList'
import { POINT_KINDS } from './point-kinds'
import { PointPart, PointRows, type StepTo } from './PointPart'
import { TreeKey } from './TreeKey'
import { TreeMap, type TreeMapControls, type TreeMapProps } from './TreeMap'
import type { TreePoint } from './tree-scene'
import { useMapWords } from './words/use-map-words'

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
    /** Why the points may be wrong, under the title; what to do about it is in `more`. */
    doubt?: string | null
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
    /** The build's named points. */
    main?: MainPoints | null
    /** What is not asked for all the time: it takes the column while it is open. */
    more?: React.ReactNode
  }
): React.JSX.Element {
  const { t } = useText()
  const { scene, main, next, then = [], more } = props
  const mapWords = useMapWords(scene)
  /** Small over the map: the name and what it gives. The column has the rest. */
  const smallTip: typeof props.tipOf = (point) => {
    const subject = props.tipOf(point)
    return subject?.kind === 'point'
      ? { kind: 'words', title: nameOf(point), lines: point.node.stats }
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
  const openMore = (): void => {
    setAsked('')
    setMore(true)
  }
  const goTo = (point: TreePoint): void => {
    choose(point)
    map.current?.center(point)
  }
  const spot = (light: TreeLight | null): void => map.current?.spot(light)
  const litPoint = lit.id === null ? undefined : scene.byId.get(lit.id)
  useEffect(() => {
    setChosenId(null)
    if (!litPoint) {
      return
    }
    // What the conversation points at is never behind the list, nor behind a search.
    setMore(false)
    setAsked('')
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
    setMore(false)
    setAsked('')
    setChosenId(asked.node.id)
    // Asked again by each new drawing: the first ones come before the whole tree is known.
    const frame = requestAnimationFrame(() => map.current?.center(asked))
    return () => cancelAnimationFrame(frame)
  }, [asked])
  const isSearching = words.trim() !== ''
  const portuguese = useWordsIn(isSearching ? 'pt' : 'en')
  const found = useMemo(
    () => findPoints(scene, words, [ENGLISH_WORDS, portuguese]),
    [scene, words, portuguese]
  )
  useEscape(chosenId !== null, () => setChosenId(null))
  useEscape(isMore, () => setMore(false))
  useEscape(isSearching, () => setAsked(''))
  const column = useRef<HTMLDivElement>(null)
  const kept = useKeptFocus(column)
  const opened = chosen && chosen !== next?.point ? chosen : null
  const numberOf = (point: TreePoint): number | null => (point === litPoint ? lit.number : null)
  const list = main ? (
    <MainPointsList
      main={main}
      chosen={chosen}
      number={chosen === litPoint ? lit.number : null}
      tipOf={props.tipOf}
      onChoose={(point) => {
        goTo(point)
        map.current?.reveal()
      }}
      onSpot={spot}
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
          {props.doubt ? (
            <p className="mr-doubt" role="status">
              <Icon name="alert" inherit size={18} />
              <span>
                {props.doubt}{' '}
                {more && !isMore ? (
                  <Button
                    kind="word"
                    onClick={() => {
                      flushSync(openMore)
                      column.current?.querySelector<HTMLElement>('.count button')?.focus()
                    }}
                  >
                    {t('liveFix')}
                  </Button>
                ) : null}
              </span>
            </p>
          ) : null}
          <div className="mr-line">
            {props.control}
            {more ? (
              <IconButton
                raised
                symbol="dots"
                name={t('atlasMore')}
                aria-expanded={isMore}
                onClick={() => (isMore ? setMore(false) : openMore())}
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
          tipOf={smallTip}
          states={props.states}
          light={props.light ?? light}
          beside={props.beside}
          clicks={props.clicks}
          news={props.news}
          words={mapWords}
        />
      }
      side={
        <div className="mr-column" ref={column} {...kept}>
          <div className="mr-search">
            <Field
              type="search"
              label={t('treeSearch')}
              labelHidden
              symbol="find"
              placeholder={t('treeSearch')}
              value={words}
              onChange={(event) => setAsked(event.target.value)}
            />
          </div>
          {isSearching ? (
            <section className="mr-part">
              <PointRows
                label={t('treeSearch')}
                points={found.slice(0, FOUND).map((one) => ({ point: one }))}
                onOpen={goTo}
                onSpot={spot}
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
              {next && then.length > 0 ? (
                <ThenList title={t('treeThen')}>
                  <PointRows
                    label={t('treeThen')}
                    points={then}
                    chosen={opened}
                    onOpen={goTo}
                    onSpot={spot}
                  />
                </ThenList>
              ) : null}
              {next ? null : list}
            </>
          )}
        </div>
      }
      sideFoot={isMore || isSearching ? null : props.foot}
      foot={<TreeKey scene={scene} states={props.keys ?? props.states} />}
    />
  )
}
