import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { AtlasTree } from '../../../../../shared/poe2/atlas'
import { useGameArt } from '../../art/game-art/GameArtImage'
import { useTreeTip } from '../../game-tip/use-tree-tip'
import { useText } from '../../i18n/use-text'
import { MapZoom } from '../../map-room/MapZoom'
import { useFree } from '../../map-room/use-free'
import { MovingCamera } from '../../tree/moving-camera'
import { MovingCopy } from '../../tree/moving-copy'
import { pointAt } from '../../tree/tree-camera'
import { useCanvasSize } from '../../tree/use-canvas-size'
import { useMapFrames } from '../../tree/use-map-frames'
import { useMapHand, ZOOM_STEP } from '../../tree/use-map-hand'
import { MAP_AREA } from '../../tree/use-map-wheel'
import { useMapWords } from '../../tree/words/use-map-words'
import { useAtlasWords } from '../use-atlas-words'
import { ATLAS_WORDS } from './atlas-words-look'
import { drawMain } from './draw-main'
import { nearCamera, type MainPoint, type MainScene } from './main-scene'

export type MainMapControls = {
  /** Brings a point the person asked for elsewhere to the middle. */
  center: (id: number) => void
}

/** One whole tree of the Atlas in one map, moved by hand as the build's tree is. */
export function MainMap(props: {
  tree: AtlasTree
  scene: MainScene
  numbers: ReadonlyMap<number, number>
  nextId: number | undefined
  openId: number | null
  onPress: (id: number) => void
  /** Asked to go to the next one. */
  onNext: () => void
  label: string
  controls: Ref<MainMapControls>
}): React.JSX.Element {
  const { t } = useText()
  const { effectLines } = useAtlasWords()
  const { tree, scene, numbers, nextId, openId } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(canvas)
  const over = useFree(canvas, size)
  const free = over?.free ?? null
  const [camera] = useState(() => new MovingCamera())
  const [under, setUnder] = useState<number | null>(null)
  const art = useGameArt()
  const [copy] = useState(() => new MovingCopy())
  const words = useMapWords(scene, undefined, ATLAS_WORDS)
  useEffect(() => () => copy.stop(), [copy])
  const redraw = useMapFrames(camera, () => {
    const context = canvas.current?.getContext('2d')
    const { now, isMoved } = camera
    if (!context || !size || !now) {
      return
    }
    const isMoving = copy.isMoving(now, redraw)
    const marks = { open: openId, under }
    let taken: ReturnType<typeof drawMain> = []
    if (isMoving) {
      copy.draw(context, now, { size, scene }, (on, from, whole) => {
        drawMain(on, scene, from, whole, marks, size)
      })
    } else {
      taken = drawMain(context, scene, now, size, marks)
    }
    words.draw(context, { scene, camera: now, size, over, taken, isMoved, isMoving })
  })
  const tip = useTreeTip({
    canvas,
    size,
    cameraNow: () => camera.now,
    tipOf: ({ node: { id } }) => {
      const point = tree.nodes[String(id)]
      const number = numbers.get(id)
      return point
        ? {
            kind: 'words',
            title: scene.byId.get(id)?.title ?? '',
            lines: [
              ...effectLines(point),
              ...(number === undefined ? [] : [t('atlasInPlan', { n: number })])
            ],
            ...(point.name ? { lang: tree.language } : {})
          }
        : null
    }
  })

  const next = scene.byId.get(nextId ?? -1)
  const shown = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!size || size.height === 0) {
      return
    }
    camera.frame(scene.all, size, free)
    // It goes along with the next point only until the person moves it.
    if (!camera.isMoved && !camera.isHeld) {
      if (shown.current === nextId) {
        camera.now = null
      }
      const there = next ? nearCamera(scene, size, next, free) : camera.whole(scene.all)
      if (there) {
        camera.lookAt(there)
      }
    }
    shown.current = nextId
  }, [camera, scene, size, free, next, nextId])
  useEffect(redraw, [redraw, scene, size, free, under, openId, art])
  // The letters of the numbers may come after the first drawing.
  useEffect(() => void document.fonts?.ready.then(redraw), [redraw])

  const move = (): void => {
    tip.close()
    setUnder(null)
    redraw()
  }
  const center = (id: number): void => {
    const point = scene.byId.get(id)
    if (point && size) {
      const near = nearCamera(scene, size, point, free)
      const scale = Math.max(near.scale, camera.now?.scale ?? 0)
      camera.goTo(scale > near.scale ? (camera.around(point, scale) ?? near) : near)
      move()
    }
  }
  useImperativeHandle(props.controls, () => ({ center }))
  const found = (at: { x: number; y: number }): MainPoint | null => {
    const point = camera.now && size ? pointAt(scene.points, camera.now, at, size) : null
    const one = point && scene.byId.get(point.node.id)
    return one && one.point !== 'start' ? one : null
  }
  const hand = useMapHand({
    canvas,
    camera,
    onMove: move,
    onHome: props.onNext,
    onHover: (at, isTouch) => {
      if (!isTouch) {
        const point = at && found(at)
        setUnder(point?.node.id ?? null)
        tip.over(point)
      }
    },
    onPress: (at) => {
      const point = found(at)
      if (point) {
        // What it changes must not take the map from under the mouse.
        camera.isMoved = true
        tip.close()
        props.onPress(point.node.id)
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
        aria-label={props.label}
        className={under === null ? '' : 'over-point'}
        {...hand}
      />
      <MapZoom
        onCloser={() => zoom(ZOOM_STEP)}
        onFarther={() => zoom(1 / ZOOM_STEP)}
        onAll={() => {
          const whole = camera.whole(scene.all)
          if (whole) {
            camera.goTo(whole)
            move()
          }
        }}
        all={t('atlasWholeTree')}
      />
    </div>
  )
}
