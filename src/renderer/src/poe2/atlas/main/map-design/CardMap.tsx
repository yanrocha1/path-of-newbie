import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useGameArt } from '../../../art/game-art/GameArtImage'
import { useText } from '../../../i18n/use-text'
import { MovingCamera } from '../../../tree/moving-camera'
import { pointAt, seenBy, type Size } from '../../../tree/tree-camera'
import type { Box } from '../../../tree/tree-scene'
import { useCanvasSize } from '../../../tree/use-canvas-size'
import { useMapFrames } from '../../../tree/use-map-frames'
import { useMapHand, ZOOM_STEP } from '../../../tree/use-map-hand'
import { MAP_AREA } from '../../../tree/use-map-wheel'
import { placeCard } from './card-place'
import { drawMain, screenOf } from '../draw-main'
import { halfOf, type MainPoint, type MainScene } from '../main-scene'
import { homeCamera, LOW_FRAME, underTop, wideCamera, type Home } from './wide-camera'

export type MainMapControls = {
  /** Looks at a height of the tree, or at one of its points. */
  lookAt: (at: { x: number; y: number }) => void
  home: () => void
}

type Place = { x: number; y: number }

/** How much it matters that a point is not under a card. */
const weightOf = (point: MainPoint): number =>
  point.planned === 'next'
    ? 20
    : point.order !== undefined
      ? 4
      : point.point === 'start'
        ? 3
        : point.marked
          ? 0.6
          : 1

/** The main tree of the Atlas, as wide as its frame, one stretch at a time. */
export function CardMap(props: {
  scene: MainScene
  /** What it opens on and comes back to. */
  home: Home
  /** Another one takes the map there, also when the person had moved it. */
  homeKey: string
  openId: number | null
  onOpen: (id: number | null) => void
  /** Beside the open point; left out when it is said elsewhere. */
  card?: React.ReactNode
  lit?: ReadonlySet<number> | null
  label: string
  /** Asked to go back to the next one. */
  onHome: () => void
  controls: Ref<MainMapControls>
  /** At each frame: what is in sight. */
  onSeen?: (seen: Box) => void
  /** Over the map, with no point of its own. */
  over?: React.ReactNode
  /** At the foot, beside the map's own buttons. */
  children?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { scene, home, homeKey, openId, onOpen, lit = null } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const card = useRef<HTMLDivElement>(null)
  /** From the point to the card's corner, kept while the person moves the map. */
  const cardOff = useRef<{ key: string; x: number; y: number } | null>(null)
  const size = useCanvasSize(canvas)
  const [camera] = useState(() => new MovingCamera())
  const [under, setUnder] = useState<number | null>(null)
  const art = useGameArt()

  const putCard = (frame: Size): void => {
    const box = card.current
    const point = scene.byId.get(openId ?? -1)
    if (!box || !point || !camera.now) {
      return
    }
    const toScreen = screenOf(camera.now, frame)
    const at = toScreen(point)
    const { offsetWidth: width, offsetHeight: height } = box
    const key = [openId, width, height, frame.width, frame.height].join()
    if (cardOff.current?.key !== key || !camera.isMoved) {
      const others = scene.points
        .filter((other) => other !== point)
        .map((other) => ({
          ...toScreen(other),
          half: halfOf(other, camera.now!.scale),
          weight: weightOf(other)
        }))
      const half = halfOf(point, camera.now.scale) + 6
      const corner = placeCard(frame, { width, height }, { ...at, half }, others)
      cardOff.current = { key, x: corner.x - at.x, y: corner.y - at.y }
    }
    const { x, y } = cardOff.current
    const isSeen = at.x > 0 && at.y > 0 && at.x < frame.width && at.y < frame.height
    box.style.visibility = isSeen ? 'visible' : 'hidden'
    box.style.transform = `translate(${Math.round(at.x + x)}px, ${Math.round(at.y + y)}px)`
  }
  const redraw = useMapFrames(camera, () => {
    const context = canvas.current?.getContext('2d')
    if (context && size && camera.now) {
      drawMain(context, scene, camera.now, size, { open: openId, under, namesNext: true, lit })
      putCard(size)
      props.onSeen?.(seenBy(camera.now, size))
    }
  })
  const look = (at: Place | null): void => {
    if (size) {
      camera.goTo(at ? wideCamera(scene, size, at) : homeCamera(scene, size, home))
      camera.isMoved = at !== null
      cardOff.current = null
      redraw()
    }
  }

  const shown = useRef<string | null>(null)
  useEffect(() => {
    if (!size || size.height === 0) {
      return
    }
    camera.frame(scene.all, size)
    if (camera.now && shown.current !== homeKey) {
      look(null)
    } else if (!camera.now || !camera.isMoved) {
      camera.now = null
      camera.lookAt(homeCamera(scene, size, home))
    }
    shown.current = homeKey
    // Only another place or frame takes the map with it.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, scene, size, homeKey])
  useEffect(redraw, [redraw, scene, size, under, openId, lit, art, props.card])
  useEffect(() => {
    const box = card.current
    if (!box) {
      return
    }
    const observer = new ResizeObserver(redraw)
    observer.observe(box)
    return () => observer.disconnect()
  }, [redraw, openId])
  // The letters of the numbers and names may come after the first drawing.
  useEffect(() => void document.fonts.ready.then(redraw), [redraw])
  useImperativeHandle(props.controls, () => ({
    lookAt: look,
    home: () => look(null)
  }))

  const goHome = (): void => {
    props.onHome()
    look(null)
  }
  const found = (at: Place): number | null => {
    const point = camera.now && size ? pointAt(scene.points, camera.now, at, size) : null
    return point && scene.byId.get(point.node.id)?.point !== 'start' ? point.node.id : null
  }
  const hand = useMapHand({
    canvas,
    camera,
    onMove: () => {
      setUnder(null)
      redraw()
    },
    onHome: goHome,
    onHover: (at, isTouch) => {
      if (!isTouch) {
        setUnder(at && found(at))
      }
    },
    onPress: (at) => {
      const id = found(at)
      const point = scene.byId.get(id ?? -1)
      cardOff.current = null
      if (
        props.card !== undefined &&
        point &&
        id !== openId &&
        size &&
        size.height < LOW_FRAME &&
        camera.now
      ) {
        camera.goTo(underTop(camera.now, size, point))
        camera.isMoved = false
        redraw()
      }
      onOpen(id === openId ? null : id)
    }
  })
  const zoom = (factor: number): void => {
    camera.zoom(factor)
    redraw()
  }
  return (
    <div className="tree-map main-tree" {...MAP_AREA}>
      <canvas
        ref={canvas}
        role="img"
        tabIndex={0}
        aria-label={props.label}
        className={under === null ? '' : 'over-point'}
        {...hand}
      />
      <div className="main-cards">
        {props.card ? (
          <div ref={card} className="main-card">
            {props.card}
          </div>
        ) : null}
        {props.over ? <div className="main-over">{props.over}</div> : null}
      </div>
      <div className="main-foot">
        {props.children}
        <div className="tools">
          <button type="button" aria-label={t('zoomOut')} onClick={() => zoom(1 / ZOOM_STEP)}>
            −
          </button>
          <button type="button" className="fit" onClick={goHome}>
            {t('atlasToNext')}
          </button>
          <button type="button" aria-label={t('zoomIn')} onClick={() => zoom(ZOOM_STEP)}>
            +
          </button>
        </div>
      </div>
    </div>
  )
}
