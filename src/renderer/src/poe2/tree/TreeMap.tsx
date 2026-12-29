import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { ArtState } from '../art/game-art/game-art'
import { useGameArt } from '../art/game-art/GameArtImage'
import { closeTip as closeAnyTip } from '../game-tip/tip-store'
import type { TipSubject } from '../game-tip/tip-view'
import { useTreeTip } from '../game-tip/use-tree-tip'
import { useText } from '../i18n/use-text'
import { nameOf } from './draw-names'
import { drawNextPoint, drawTree, type TreeLight } from './draw-tree'
import { clickWords, CLICK_TONE, PointKeys, type PointClicks } from './PointClicks'
import { MovingCamera } from './moving-camera'
import { MovingCopy } from './moving-copy'
import { putBeside } from './SocketBox'
import { stateOf } from './scene-cells'
import { pointAt, seenBy } from './tree-camera'
import type { TreePoint, TreeScene } from './tree-scene'
import { useFree } from '../map-room/use-free'
import { MapZoom } from '../map-room/MapZoom'
import { aroundAll } from '../playing/uncovered'
import { useCanvasSize } from './use-canvas-size'
import { useMapFrames } from './use-map-frames'
import { useMapHand, ZOOM_STEP } from './use-map-hand'
import { MAP_AREA } from './use-map-wheel'
import type { MapWords } from './words/use-map-words'

export type TreeMapControls = {
  center: (point: TreePoint) => void
  /** Lights points named elsewhere; null puts them out. */
  spot: (light: TreeLight | null) => void
  /** Steps back only when some of them are out of sight. */
  showAll: (points: readonly TreePoint[]) => void
  /** Brings the map itself back into sight, when the column is under it. */
  reveal: () => void
}

/** Close enough to read the names. */
const NAMED_SCALE = 0.2
/** How much closer than the whole of the person's points the map opens, at most. */
const OPENS = 1.3

export type TreeMapProps = {
  scene: TreeScene
  chosen: TreePoint | null
  onChoose: (point: TreePoint) => void
  controls?: Ref<TreeMapControls>
  /** One kind of point, lit while the others step back. */
  light?: TreeLight | null
  /** Another map than the character's: what it is. */
  label?: string
  /** What the hint over a point is about. */
  tipOf: (point: TreePoint) => TipSubject | null
  /** The name of each state, for the hint. */
  states: Partial<Record<ArtState, string>>
  /** Where a click marks a point as taken, or takes the mark back. */
  clicks?: PointClicks
  /** Beside one point of the map. */
  beside?: {
    readonly id: number
    readonly box: (keep: (box: HTMLElement | null) => void) => React.ReactNode
  }
  /** The names, and the marks of the sets. */
  words: MapWords
  /** Over the map. */
  news?: React.ReactNode
  /** What the button of the whole map says. */
  all?: string
  /** Drawings with the same key keep the place where the person left the map. */
  view?: string
}

/** The tree itself: drag to move, wheel or buttons to come closer, click a point to read it. */
export function TreeMap(props: TreeMapProps): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { scene, chosen, onChoose, states, light = null, clicks, words } = props
  const view = props.view ?? scene
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(canvas)
  const over = useFree(canvas, size)
  const setName = ({ set }: TreePoint): string | null =>
    set ? t(set === 'both' ? 'setInBoth' : 'setOnlyInBuild', { n: set === 'both' ? 0 : set }) : null
  const [camera] = useState(() => new MovingCamera())
  const [under, setUnder] = useState<TreePoint | null>(null)
  const [spot, setSpot] = useState<TreeLight | null>(null)
  const art = useGameArt()
  const besideBox = useRef<HTMLElement | null>(null)
  const besideId = props.beside?.id

  const tip = useTreeTip({
    canvas,
    size,
    cameraNow: () => camera.now,
    tipOf: (point) => {
      const subject = props.tipOf(point)
      const state = point.leaving ? t('treeGiveBackThis') : states[stateOf(point)]
      const click = clicks?.on(point)
      const said = [state, setName(point)].filter(Boolean).join(' · ')
      const told = subject && said ? { ...subject, state: said } : subject
      const act = click && clickWords(texts, click)
      return act && told?.kind === 'point'
        ? { ...told, act }
        : act && told?.kind === 'words'
          ? { ...told, lines: [...told.lines, act] }
          : told
    }
  })
  const closeTip = useRef(tip.close)

  // Quick while it moves, and sharp once it stops.
  const [copy] = useState(() => new MovingCopy())
  useEffect(() => () => copy.stop(), [copy])
  const redraw = useMapFrames(camera, () => {
    const context = canvas.current?.getContext('2d')
    if (context && size && camera.now) {
      const lit = under && clicks?.on(under) ? { points: [under], tone: CLICK_TONE } : null
      const isMoving = copy.isMoving(camera.now, redraw)
      const next = scene.planned.find((one) => one.planned === 'next' && one.order === undefined)
      const view = {
        scene,
        camera: camera.now,
        size,
        over,
        next,
        isMoved: camera.isMoved,
        isMoving,
        redraw
      }
      const only = light?.points
      const marks = {
        chosen: scene.byId.get(besideId ?? -1) ?? chosen,
        under,
        next,
        light,
        spot: spot ?? lit
      }
      if (isMoving) {
        copy.draw(context, camera.now, { size, scene }, (own, from, whole) => {
          drawTree(own, scene, from, whole, {
            ...marks,
            words: () => [],
            isRough: true,
            isNextApart: !light,
            frame: size
          })
        })
        if (next && !light) {
          drawNextPoint(context, next, camera.now, size)
        }
        words.draw(context, { ...view, only, copied: copy.scale })
      } else {
        drawTree(context, scene, camera.now, size, {
          ...marks,
          words: () => words.draw(context, { ...view, only })
        })
      }
      putBeside(besideBox.current, scene.byId.get(besideId ?? -1), camera.now, size, over?.free)
    }
  })

  const goAround = (point: TreePoint, least = 0): void => {
    const there = camera.around(point, least)
    if (there) {
      camera.goTo(there)
      redraw()
    }
  }
  const shownView = useRef<TreeScene | string | null>(null)
  useEffect(() => {
    if (!size) {
      return
    }
    camera.frame(scene.all, size, over?.free)
    // Another stage shows its own part of the tree; the same one stays where the person left it.
    if (shownView.current !== view || !camera.isMoved) {
      camera.rest(scene.used)
      const inSets = scene.marked.filter(({ set }) => set !== undefined)
      const next = scene.planned.find(({ planned }) => planned === 'next')
      const near =
        over &&
        aroundAll(next, inSets, size, {
          ...over,
          seen: over.free,
          tools: null,
          pieces: null,
          painting: null,
          isBeside: false
        })
      const whole = camera.now
      if (near && whole) {
        // The way there is in sight too: farther, with what is at the top kept in its place.
        const scale = Math.min(near.scale, whole.scale * OPENS)
        const back = 1 / near.scale - 1 / scale
        const { left, right, top } = over.free
        camera.now = {
          scale,
          x: near.x + ((left + right - size.width) / 2) * back,
          y: near.y + (top - size.height / 2) * back
        }
      }
      closeTip.current()
    }
    shownView.current = view
  }, [camera, scene, size, over, view])
  useEffect(redraw, [
    redraw,
    scene,
    size,
    over,
    chosen,
    under,
    light,
    spot,
    art,
    words,
    props.beside
  ])

  useEffect(() => {
    const point = scene.byId.get(besideId ?? -1)
    const seen = camera.now && size && seenBy(camera.now, size)
    if (point && seen) {
      const isSeen =
        point.x > seen.minX && point.x < seen.maxX && point.y > seen.minY && point.y < seen.maxY
      if (!isSeen) {
        goAround(point)
      }
    }
    // Only when another socket has its turn.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [besideId])

  useImperativeHandle(props.controls, () => ({
    center: (point) => {
      tip.close()
      goAround(point, NAMED_SCALE)
    },
    spot: setSpot,
    showAll: (points) => {
      const seen = camera.now && size && seenBy(camera.now, size)
      const isOut = ({ x, y }: TreePoint): boolean =>
        !seen || x < seen.minX || x > seen.maxX || y < seen.minY || y > seen.maxY
      if (points.some(isOut)) {
        tip.close()
        camera.goHome(scene.used)
        redraw()
      }
    },
    reveal: () => canvas.current?.scrollIntoView({ block: 'nearest' })
  }))

  const found = (at: { x: number; y: number }): TreePoint | null =>
    camera.now && size ? pointAt(scene.points, camera.now, at, size) : null
  const move = (): void => {
    tip.close()
    setUnder(null)
    redraw()
  }
  const hand = useMapHand({
    canvas,
    camera,
    onMove: move,
    onHome: () => {
      camera.goHome(scene.used)
      move()
    },
    onHover: (at, isTouch) => {
      if (isTouch) {
        return
      }
      const point = at && found(at)
      setUnder(point)
      tip.over(point)
    },
    onPress: (at, { isLong, hand }) => {
      const point = found(at)
      if (!point) {
        return
      }
      // It can change the drawing, and the map must not jump under the mouse.
      camera.isMoved = true
      const click = isLong ? null : clicks?.on(point)
      if (click) {
        closeAnyTip()
        clicks?.press(point, click, hand)
      } else {
        onChoose(point)
        tip.hold(point)
      }
    }
  })
  const zoom = (factor: number): void => {
    camera.zoom(factor)
    move()
  }
  return (
    <div className="mr-map" {...MAP_AREA}>
      <canvas
        ref={canvas}
        role="img"
        tabIndex={0}
        aria-label={props.label ?? t('treeMapLabel', { n: scene.marked.length })}
        className={under && (!clicks || clicks.on(under)) ? 'over-point' : ''}
        {...hand}
      />
      {clicks ? (
        <PointKeys
          points={[...scene.marked, ...scene.planned].filter((point) => clicks.on(point) !== null)}
          clicks={{
            on: clicks.on,
            press: (point, click, hand) => {
              camera.isMoved = true
              clicks.press(point, click, hand)
            }
          }}
          nameOf={(point) => [nameOf(point), setName(point)].filter(Boolean).join(', ')}
          onFocus={(point) => {
            setUnder(point)
            if (point) {
              goAround(point, NAMED_SCALE)
            }
          }}
          texts={texts}
        />
      ) : null}
      {props.beside?.box((box) => {
        besideBox.current = box
      })}
      {props.news}
      {words.seals}
      <MapZoom
        onCloser={() => zoom(ZOOM_STEP)}
        onFarther={() => zoom(1 / ZOOM_STEP)}
        onAll={() => {
          camera.goHome(scene.used)
          move()
        }}
        all={props.all ?? t('showMyPoints')}
      />
    </div>
  )
}
