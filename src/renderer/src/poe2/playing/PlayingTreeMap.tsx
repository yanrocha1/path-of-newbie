import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PlayingTree, PlayingView } from '../../../../shared/poe2/windows/playing'
import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'
import type { PlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import { useGameArt } from '../art/game-art/GameArtImage'
import { withAuthor } from '../game-tip/author-tip'
import { pointTip } from '../game-tip/point-tip'
import { closeTip } from '../game-tip/tip-store'
import type { TipSubject } from '../game-tip/tip-view'
import { useTreeTip } from '../game-tip/use-tree-tip'
import type { Poe2Texts } from '../i18n/texts'
import { canMove } from '../motion/motion'
import { drawTree } from '../tree/draw-tree'
import {
  ClickedNews,
  clickWords,
  CLICK_TONE,
  handPress,
  isPressedTwice,
  PointKeys,
  type PointClick,
  type PointClicks
} from '../tree/PointClicks'
import { putBeside, SocketBox, SocketNews } from '../tree/SocketBox'
import { MovingCamera } from '../tree/moving-camera'
import { fit, pointAt } from '../tree/tree-camera'
import type { TreePoint } from '../tree/tree-scene'
import { trialAbout } from '../tree/trials'
import { useCanvasSize } from '../tree/use-canvas-size'
import { useMapFrames } from '../tree/use-map-frames'
import { useMapHand, ZOOM_STEP } from '../tree/use-map-hand'
import { isCountToAsk } from './count-to-ask'
import { drawLeads, type Lead } from './draw-leads'
import { lightPoint } from './light-point'
import { MapTool } from './MapTool'
import { PlayingSpot } from './PlayingSpot'
import { placeSetSpots } from './set-spots'
import { SetsKey } from './SetsKey'
import { NUMBERED, useSceneOf, type PlayingTreeData } from './playing-scene'
import { pointName } from './point-name'
import { NO_JEWELS, socketsOn, useSocketView } from './use-socket-view'
import { around, boundsBeside, UNDER_THE_WORDS, useUncovered } from './uncovered'
import type { PointAhead } from './use-point-ahead'

/** Around the whole tree. */
const EDGE = 56
/** Closer than this, in pixels, one number would cover another. */
const SPOTS_APART = 22

/** What the map last showed, to know what changed and who asked for it. */
type Shown = {
  version: string
  asked: number
  home: number | null
}

/** The tree itself around the next point, with the ones after it numbered in the order to take. The
 *  person walks it freely, and it goes to the next point only while they are not elsewhere. */
export function PlayingTreeMap(props: {
  data: PlayingTreeData
  path: PlayingTree
  who: string
  ahead: PointAhead
  isResting?: boolean
  onClick: (id: number, click: PointClick) => void
  clicked?: PlayingView['clicked']
  onUndo: () => void
  jewels?: PlayingJewels
  act: (act: PlayingAct) => void
  texts: Poe2Texts
  /** The other rarely used buttons of its corner. */
  tools: React.ReactNode
  /** What is over the map, which the next point keeps out of. */
  notice?: HTMLElement | null
}): React.JSX.Element {
  const { data, path, ahead, texts } = props
  const { look, asked } = ahead
  const { t } = texts
  const jewels = props.jewels ?? NO_JEWELS
  const isChoosing = jewels.choosing !== undefined
  const openId = jewels.open?.socket
  const box = useRef<HTMLElement | null>(null)
  const scene = useSceneOf(data, path, props.who, props.jewels)
  const map = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const spots = useRef(new Map<number, HTMLElement>())
  const key = useRef<HTMLElement>(null)
  const lit = useRef<HTMLSpanElement>(null)
  const litPoint = useRef<TreePoint | null>(null)
  const size = useCanvasSize(canvas)
  const free = useUncovered(map, props.notice ?? null)
  const drawings = useGameArt()
  const [camera] = useState(() => new MovingCamera())
  const [under, setUnder] = useState<TreePoint | null>(null)
  const [isAway, setAway] = useState(false)
  /** The next point changed while the person was looking elsewhere. */
  const [isCalled, setCalled] = useState(false)
  const numbered = path.ahead.slice(0, NUMBERED).flatMap((id) => scene.byId.get(id) ?? [])
  /** The point the person clicked, until the drawing has it. */
  const pressed = useRef<number | null>(null)
  const isAsking = isCountToAsk(path)
  const hasSets = path.sets !== undefined
  const setName = ({ set }: TreePoint): string | null =>
    set ? t(set === 'both' ? 'setInBoth' : 'setOnlyInBuild', { n: set === 'both' ? 0 : set }) : null
  const clicks: PointClicks = {
    on: ({ node, marked, planned }) => {
      if (jewels.sockets.includes(node.id) && (marked || isChoosing)) {
        return 'socket'
      }
      if (isChoosing) {
        return null
      }
      if (!path.clickable || node.kind.endsWith('start')) {
        return null
      }
      return marked && !isAsking ? 'drop' : marked || planned ? 'take' : null
    },
    press: ({ node }, click, hand) => {
      closeTip()
      if (isPressedTwice(hand)) {
        return
      }
      pressed.current = click === 'take' ? node.id : null
      if (click === 'socket') {
        props.act({ name: 'playing-socket', id: node.id })
        return
      }
      props.onClick(node.id, click)
    }
  }

  const subjectOf = (point: TreePoint): TipSubject | null => {
    const jewel = point.marked ? jewels.mine.find((one) => one.socket === point.node.id) : undefined
    if (jewel?.tip) {
      return { kind: 'ready', view: jewel.tip }
    }
    const node = data.english.nodes[String(point.node.id)]
    if (!node) {
      return null
    }
    const place = path.ahead.indexOf(node.id)
    const click = clicks.on(point)
    const state = point.leaving
      ? t('treeGiveBackThis')
      : point.marked
        ? t(path.estimated ? 'playPointGuessed' : 'playPointTaken')
        : place === 0
          ? t('playNextPoint')
          : place > 0
            ? t('playPointAt', { n: place + 1 })
            : t('playPointOff')
    return {
      kind: 'ready',
      view: withAuthor(
        pointTip(
          {
            kind: 'point',
            node,
            marked: point.marked,
            // The build on the screen says nothing of who plays another one.
            attribute: path.elsewhere ? undefined : (point.attribute ?? null),
            ...trialAbout(point, data.english),
            state,
            ...(click && { act: clickWords(texts, click) })
          },
          { t, words: data.words }
        ),
        path.tips?.find((tip) => tip.point === node.id)?.texts,
        { t }
      )
    }
  }
  const tip = useTreeTip({ canvas, size, cameraNow: () => camera.now, tipOf: subjectOf })

  /** Straight on the page: drawing the panel again at each frame would make the map stutter. */
  const placeSpots = (): readonly Lead[] => {
    const { now } = camera
    if (lit.current && litPoint.current && now && size) {
      const x = (litPoint.current.x - now.x) * now.scale + size.width / 2
      const y = (litPoint.current.y - now.y) * now.scale + size.height / 2
      lit.current.style.transform = `translate(${x}px, ${y}px)`
    }
    if (hasSets) {
      return now && size
        ? placeSetSpots(numbered, spots.current, { now, size, map: map.current, key: key.current })
        : []
    }
    const placed: { x: number; y: number }[] = []
    for (const { node, x: atX, y: atY } of numbered) {
      const spot = spots.current.get(node.id)
      if (!spot || !now || !size) {
        continue
      }
      const x = (atX - now.x) * now.scale + size.width / 2
      const y = (atY - now.y) * now.scale + size.height / 2
      const isSeen = x > 0 && y > UNDER_THE_WORDS && x < size.width && y < size.height
      // From afar they would pile up: the first of them stands for the others.
      const isApart = placed.every((other) => Math.hypot(other.x - x, other.y - y) > SPOTS_APART)
      if (isSeen && isApart) {
        placed.push({ x, y })
      }
      // Hidden, it would lose the keyboard.
      const isKept = (isSeen && isApart) || document.activeElement === spot
      spot.style.visibility = isKept ? 'visible' : 'hidden'
      spot.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`
    }
    return []
  }
  useLayoutEffect(() => {
    placeSpots()
  })

  const redraw = useMapFrames(camera, () => {
    const context = canvas.current?.getContext('2d')
    if (context && size && camera.now) {
      const spot = under && clicks.on(under) ? { points: [under], tone: CLICK_TONE } : null
      drawTree(context, scene, camera.now, size, {
        chosen: scene.byId.get(openId ?? -1) ?? null,
        under,
        names: false,
        spot,
        light: isChoosing ? { points: socketsOn(scene, jewels), tone: CLICK_TONE } : null
      })
      putBeside(box.current, scene.byId.get(openId ?? -1), camera.now, size, free)
      drawLeads(context, placeSpots())
      setAway(camera.isMoved)
    }
  })
  const home = numbered[0]?.node.id ?? null
  const shown = useRef<Shown | null>(null)
  useEffect(() => {
    if (!size) {
      return
    }
    camera.frame(free ? boundsBeside(scene.all) : scene.all, size)
    const before = shown.current
    shown.current = { version: path.version, asked, home }
    const isNew = before?.version !== path.version || before.asked !== asked
    const isSame = !isNew && before.home === home
    const isElsewhere = camera.isMoved || (!isSame && camera.isHeld)
    if (isNew || !isElsewhere) {
      camera.lookAt(around(numbered, size, free) ?? fit(scene.used, size, EDGE / 2))
      if (!canMove()) {
        camera.step(Infinity)
      }
      setCalled(false)
    } else if (!isSame) {
      camera.isMoved = true
      setCalled(true)
    }
    const left =
      before?.version !== path.version
        ? null
        : pressed.current !== null && path.taken.includes(pressed.current)
          ? pressed.current
          : isSame
            ? null
            : before.home
    if (left !== null && path.taken.includes(left)) {
      pressed.current = null
      litPoint.current = scene.byId.get(left) ?? null
      lightPoint(lit.current)
    }
    if (before && before.asked !== asked) {
      // In one column the title may be far above the map.
      map.current?.scrollIntoView({ block: 'nearest' })
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, scene, size, free, home, asked])
  useEffect(redraw, [redraw, scene, size, free, home, asked, under, drawings, jewels])
  useSocketView({ map, camera, scene, size, free, jewels, redraw })

  const move = (): void => {
    closeTip()
    setUnder(null)
    redraw()
  }
  const found = (spot: { x: number; y: number }): TreePoint | null =>
    camera.now && size ? pointAt(scene.points, camera.now, spot, size) : null
  const hand = useMapHand({
    canvas,
    camera,
    onMove: move,
    onHome: look,
    onHover: (spot, isTouch) => {
      if (!isTouch) {
        const point = spot && found(spot)
        setUnder(point)
        tip.over(point)
      }
    },
    onPress: (spot, { isLong, hand }) => {
      const point = found(spot)
      const click = point && !isLong && clicks.on(point)
      if (point && click) {
        clicks.press(point, click, hand)
      } else if (point) {
        tip.hold(point)
      }
    }
  })
  const zoom = (factor: number): void => {
    // Around the middle of what is seen, or the next point would go under what covers the rest.
    camera.zoom(
      factor,
      free ? { x: (free.left + free.right) / 2, y: (free.top + free.bottom) / 2 } : undefined
    )
    move()
  }
  const others = [...path.ahead.slice(NUMBERED), ...(path.inner ?? []), ...path.taken]
    .flatMap((id) => scene.byId.get(id) ?? [])
    .filter((point) => clicks.on(point) !== null)
  return (
    <>
      <div
        className={['pl-map', hasSets && 'with-sets', isChoosing && 'choosing']
          .filter(Boolean)
          .join(' ')}
        ref={map}
      >
        <canvas
          ref={canvas}
          role="img"
          tabIndex={0}
          aria-label={t('playTreeLabel')}
          aria-description={t('playTreeKeys')}
          className={under && (!path.clickable || clicks.on(under)) ? 'over-point' : ''}
          {...hand}
        />
        <span ref={lit} className="pl-lit" aria-hidden="true">
          <i />
          <b />
        </span>
        {numbered.toReversed().map((point) => {
          const { id } = point.node
          const place = path.ahead.indexOf(id)
          const values = { n: place + 1, name: pointName(texts, point.node, path.attributes) }
          return (
            <PlayingSpot
              key={id}
              className={
                place === 0 ? (props.isResting ? 'pl-spot now resting' : 'pl-spot now') : 'pl-spot'
              }
              id={id}
              number={place + 1}
              set={point.set}
              said={[t('playMarkTake', values), setName(point)].filter(Boolean).join('. ')}
              tip={subjectOf(point)}
              canvas={canvas}
              keep={(element) => {
                if (element) {
                  spots.current.set(id, element)
                } else {
                  spots.current.delete(id)
                }
              }}
              onPress={(event) => {
                const isKey = event.detail === 0
                clicks.press(point, 'take', isKey ? null : handPress(event))
                if (isKey) {
                  // Once taken it goes away, and the keyboard with it.
                  canvas.current?.focus({ preventScroll: true })
                }
              }}
            />
          )
        })}
        <PointKeys
          points={others}
          clicks={clicks}
          nameOf={({ node }) => pointName(texts, node, path.attributes)}
          onFocus={(point) => {
            setUnder(point)
            if (point && camera.now) {
              camera.goTo({ x: point.x, y: point.y, scale: camera.now.scale })
            }
          }}
          texts={texts}
        />
        <SocketBox
          jewels={jewels}
          act={props.act}
          texts={texts}
          keep={(element) => {
            box.current = element
          }}
          onUnmark={
            path.clickable
              ? (id) => {
                  props.act({ name: 'playing-socket-close' })
                  props.onClick(id, 'drop')
                }
              : undefined
          }
        />
        <SocketNews jewels={jewels} act={props.act} texts={texts}>
          <ClickedNews clicked={props.clicked} onUndo={props.onUndo} texts={texts} />
        </SocketNews>
      </div>
      <div className="pl-tools">
        {props.tools}
        <span className="pl-zoom">
          <MapTool icon="less" label={t('zoomOut')} onPress={() => zoom(1 / ZOOM_STEP)} />
          <MapTool icon="new" label={t('zoomIn')} onPress={() => zoom(ZOOM_STEP)} />
          {isAway ? (
            <MapTool
              icon="target"
              label={t('playNow')}
              isCalling={isCalled}
              onPress={({ detail }) => {
                look()
                if (detail === 0) {
                  // It goes away once pressed, and the keyboard must not be left nowhere.
                  canvas.current?.focus({ preventScroll: true })
                }
              }}
            />
          ) : null}
        </span>
        {hasSets ? <SetsKey place={key} texts={texts} /> : null}
      </div>
    </>
  )
}
