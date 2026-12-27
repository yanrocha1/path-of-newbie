import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { ArtState } from '../art/game-art/game-art'
import { useGameArt } from '../art/game-art/GameArtImage'
import { closeTip as closeAnyTip } from '../game-tip/tip-store'
import type { TipSubject } from '../game-tip/tip-view'
import { useTreeTip } from '../game-tip/use-tree-tip'
import { useText } from '../i18n/use-text'
import { nameOf } from './draw-names'
import { drawTree, type TreeLight } from './draw-tree'
import { clickWords, CLICK_TONE, PointKeys, type PointClicks } from './PointClicks'
import { MovingCamera } from './moving-camera'
import { putBeside } from './SocketBox'
import { stateOf } from './scene-cells'
import { pointAt, seenBy } from './tree-camera'
import type { TreePoint, TreeScene } from './tree-scene'
import '../styles/poe2-sets.css'
import { useCanvasSize } from './use-canvas-size'
import { useMapFrames } from './use-map-frames'
import { useMapHand, ZOOM_STEP } from './use-map-hand'

export type TreeMapControls = {
  center: (point: TreePoint) => void
  /** Lights points named elsewhere; null puts them out. */
  spot: (light: TreeLight | null) => void
  /** Steps back only when some of them are out of sight. */
  showAll: (points: readonly TreePoint[]) => void
  /** Brings the map itself back into sight, when the notes are under it. */
  reveal: () => void
}

/** Close enough to read the names. */
const NAMED_SCALE = 0.2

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
  /** The name of each state, for the legend and the hint. Without one it is in neither. */
  states: Partial<Record<ArtState, string>>
  /** Where a click marks a point as taken, or takes the mark back. */
  clicks?: PointClicks
  /** Beside one point of the map. */
  beside?: {
    readonly id: number
    readonly box: (keep: (box: HTMLElement | null) => void) => React.ReactNode
  }
  /** Over the map. */
  news?: React.ReactNode
  /** Drawings with the same key keep the place where the person left the map. */
  view?: string
}

/** The tree itself: drag to move, wheel or buttons to come closer, click a point to read it. */
export function TreeMap(props: TreeMapProps): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { scene, chosen, onChoose, states, light = null, clicks } = props
  const view = props.view ?? scene
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(canvas)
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
      return told?.kind === 'point' && click ? { ...told, act: clickWords(texts, click) } : told
    }
  })
  const closeTip = useRef(tip.close)

  const redraw = useMapFrames(camera, () => {
    const context = canvas.current?.getContext('2d')
    if (context && size && camera.now) {
      const lit = under && clicks?.on(under) ? { points: [under], tone: CLICK_TONE } : null
      drawTree(context, scene, camera.now, size, {
        chosen: scene.byId.get(besideId ?? -1) ?? chosen,
        under,
        names: true,
        light,
        spot: spot ?? lit
      })
      putBeside(besideBox.current, scene.byId.get(besideId ?? -1), camera.now, size)
    }
  })

  const shownView = useRef<TreeScene | string | null>(null)
  useEffect(() => {
    if (!size) {
      return
    }
    camera.frame(scene.all, size)
    // Another stage shows its own part of the tree; the same one stays where the person left it.
    if (shownView.current !== view || !camera.isMoved) {
      camera.rest(scene.used)
      closeTip.current()
    }
    shownView.current = view
  }, [camera, scene, size, view])
  useEffect(redraw, [redraw, scene, size, chosen, under, light, spot, art, props.beside])

  useEffect(() => {
    const point = scene.byId.get(besideId ?? -1)
    const seen = camera.now && size && seenBy(camera.now, size)
    if (point && seen) {
      const isSeen =
        point.x > seen.minX && point.x < seen.maxX && point.y > seen.minY && point.y < seen.maxY
      if (!isSeen) {
        camera.goTo({ x: point.x, y: point.y, scale: camera.now!.scale })
        redraw()
      }
    }
    // Only when another socket has its turn.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [besideId])

  useImperativeHandle(props.controls, () => ({
    center: ({ x, y }) => {
      tip.close()
      camera.goTo({ x, y, scale: Math.max(camera.now?.scale ?? 0, NAMED_SCALE) })
      redraw()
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
  const hasSets = [...scene.marked, ...scene.planned].some(({ set }) => set !== undefined)
  return (
    <div className="tree-map">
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
              camera.goTo({
                x: point.x,
                y: point.y,
                scale: Math.max(camera.now?.scale ?? 0, NAMED_SCALE)
              })
            }
          }}
          texts={texts}
        />
      ) : null}
      {props.beside?.box((box) => {
        besideBox.current = box
      })}
      {props.news}
      <small className="tree-legend">
        {(['on', 'next', 'later'] as const).map((state) =>
          states[state] ? (
            <span key={state} className={state}>
              {states[state]}
            </span>
          ) : null
        )}
        {scene.marked.some(({ leaving }) => leaving) ? (
          <span className={hasSets ? 'leaving in-sets' : 'leaving'}>{t('treeGiveBack')}</span>
        ) : null}
        {hasSets ? (
          <>
            <span className="set one">{t('setOnly', { n: 1 })}</span>
            <span className="set two">{t('setOnly', { n: 2 })}</span>
          </>
        ) : null}
      </small>
      <div className="tools">
        <button
          type="button"
          aria-label={t('zoomOut')}
          title={t('zoomOut')}
          onClick={() => zoom(1 / ZOOM_STEP)}
        >
          −
        </button>
        <button
          type="button"
          className="fit"
          title={t('showMyPoints')}
          onClick={() => {
            camera.goHome(scene.used)
            move()
          }}
        >
          {t('showMyPoints')}
        </button>
        <button
          type="button"
          aria-label={t('zoomIn')}
          title={t('zoomIn')}
          onClick={() => zoom(ZOOM_STEP)}
        >
          +
        </button>
      </div>
    </div>
  )
}
