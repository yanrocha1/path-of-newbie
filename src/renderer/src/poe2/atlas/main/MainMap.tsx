import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useGameArt } from '../../art/game-art/GameArtImage'
import { useText } from '../../i18n/use-text'
import { MovingCamera } from '../../tree/moving-camera'
import { fit, pointAt } from '../../tree/tree-camera'
import { useCanvasSize } from '../../tree/use-canvas-size'
import { useMapFrames } from '../../tree/use-map-frames'
import { useMapHand, ZOOM_STEP } from '../../tree/use-map-hand'
import { MAP_AREA } from '../../tree/use-map-wheel'
import { drawMain } from './draw-main'
import { nearCamera, type MainScene } from './main-scene'

export type MainMapControls = {
  /** Brings a point the person asked for elsewhere to the middle. */
  center: (id: number) => void
}

/** The whole main tree in one map, moved by hand as the build's tree is. */
export function MainMap(props: {
  scene: MainScene
  nextId: number | undefined
  openId: number | null
  onPress: (id: number) => void
  /** Asked to go to the next one. */
  onNext: () => void
  label: string
  controls: Ref<MainMapControls>
}): React.JSX.Element {
  const { t } = useText()
  const { scene, nextId, openId } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(canvas)
  const [camera] = useState(() => new MovingCamera())
  const [under, setUnder] = useState<number | null>(null)
  const art = useGameArt()
  const redraw = useMapFrames(camera, () => {
    const context = canvas.current?.getContext('2d')
    if (context && size && camera.now) {
      const marks = { open: openId, under, namesNext: true, lit: null }
      drawMain(context, scene, camera.now, size, marks)
    }
  })

  const next = scene.byId.get(nextId ?? -1)
  const shown = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!size || size.height === 0) {
      return
    }
    camera.frame(scene.all, size)
    // It goes along with the next point only until the person moves it.
    if (!camera.isMoved && !camera.isHeld) {
      if (shown.current === nextId) {
        camera.now = null
      }
      camera.lookAt(next ? nearCamera(scene, size, next) : fit(scene.all, size))
    }
    shown.current = nextId
  }, [camera, scene, size, next, nextId])
  useEffect(redraw, [redraw, scene, size, under, openId, art])
  // The letters of the numbers and names may come after the first drawing.
  useEffect(() => void document.fonts?.ready.then(redraw), [redraw])

  const center = (id: number | undefined): void => {
    const point = scene.byId.get(id ?? -1)
    if (point && size) {
      const near = nearCamera(scene, size, point)
      camera.goTo({ ...near, scale: Math.max(near.scale, camera.now?.scale ?? 0) })
      setUnder(null)
      redraw()
    }
  }
  useImperativeHandle(props.controls, () => ({ center }))
  const goNext = (): void => {
    props.onNext()
    center(nextId)
  }
  const found = (at: { x: number; y: number }): number | null => {
    const point = camera.now && size ? pointAt(scene.points, camera.now, at, size) : null
    return point && scene.byId.get(point.node.id)?.point !== 'start' ? point.node.id : null
  }
  const move = (): void => {
    setUnder(null)
    redraw()
  }
  const hand = useMapHand({
    canvas,
    camera,
    onMove: move,
    onHome: goNext,
    onHover: (at, isTouch) => {
      if (!isTouch) {
        setUnder(at && found(at))
      }
    },
    onPress: (at) => {
      const id = found(at)
      if (id !== null) {
        // What it changes must not take the map from under the mouse.
        camera.isMoved = true
        props.onPress(id)
      }
    }
  })
  const zoom = (factor: number): void => {
    camera.zoom(factor)
    move()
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
      <div className="main-foot">
        <div className="tools">
          {next ? (
            <button type="button" className="fit" onClick={goNext}>
              {t('atlasToNext')}
            </button>
          ) : null}
          <button
            type="button"
            className="fit"
            onClick={() => {
              if (size) {
                camera.goTo(fit(scene.all, size))
                move()
              }
            }}
          >
            {t('atlasWholeTree')}
          </button>
        </div>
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
            aria-label={t('zoomIn')}
            title={t('zoomIn')}
            onClick={() => zoom(ZOOM_STEP)}
          >
            +
          </button>
        </div>
      </div>
    </div>
  )
}
