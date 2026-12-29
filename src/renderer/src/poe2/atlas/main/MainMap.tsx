import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { AtlasTree } from '../../../../../shared/poe2/atlas'
import { useGameArt } from '../../art/game-art/GameArtImage'
import { useTreeTip } from '../../game-tip/use-tree-tip'
import { useText } from '../../i18n/use-text'
import { MapZoom } from '../../map-room/MapZoom'
import { useFree } from '../../map-room/use-free'
import { MovingCamera } from '../../tree/moving-camera'
import { MovingCopy } from '../../tree/moving-copy'
import { pointAt, type Camera, type Size } from '../../tree/tree-camera'
import { useCanvasSize } from '../../tree/use-canvas-size'
import { useMapFrames } from '../../tree/use-map-frames'
import { useMapHand, ZOOM_STEP } from '../../tree/use-map-hand'
import { MAP_AREA } from '../../tree/use-map-wheel'
import { useMapWords } from '../../tree/words/use-map-words'
import type { WordBox } from '../../tree/words/word-room'
import { useAtlasWords } from '../use-atlas-words'
import { ATLAS_WORDS } from './atlas-words-look'
import { drawMain, drawNextMain } from './draw-main'
import { nearCamera, type MainPoint, type MainScene } from './main-scene'

export type MainMapControls = {
  /** Brings a point the person asked for elsewhere to the middle. */
  center: (id: number) => void
  /** Lights a point named elsewhere; null puts it out. */
  spot: (id: number | null) => void
}

type Copied = { from: Camera; whole: Size; boxes: readonly WordBox[] }

/** Where the numbers of a picture of the map are, once it was moved and grew. */
function movedWith(copied: Copied | null, now: Camera, size: Size): readonly WordBox[] {
  if (!copied) {
    return []
  }
  const { from, whole, boxes } = copied
  const grown = now.scale / from.scale
  return boxes.map(({ x, y, halfWide, halfTall }) => ({
    x: (x - whole.width / 2) * grown + (from.x - now.x) * now.scale + size.width / 2,
    y: (y - whole.height / 2) * grown + (from.y - now.y) * now.scale + size.height / 2,
    halfWide: halfWide * grown,
    halfTall: halfTall * grown
  }))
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
  const [spotted, setSpotted] = useState<number | null>(null)
  const art = useGameArt()
  const [copy] = useState(() => new MovingCopy())
  const numbersInCopy = useRef<Copied | null>(null)
  const words = useMapWords(scene, ATLAS_WORDS)
  useEffect(() => () => copy.stop(), [copy])
  const redraw = useMapFrames(camera, () => {
    const context = canvas.current?.getContext('2d')
    const { now, isMoved } = camera
    if (!context || !size || !now) {
      return
    }
    const isMoving = copy.isMoving(now, redraw)
    const marks = { open: openId, under, spotted }
    const next = scene.points.find((point) => point.planned === 'next')
    let taken: readonly WordBox[]
    if (isMoving) {
      copy.draw(context, now, { size, scene }, (on, from, whole) => {
        const boxes = drawMain(on, scene, from, whole, { ...marks, isNextApart: true }, size)
        numbersInCopy.current = { from, whole, boxes }
      })
      taken = [
        ...movedWith(numbersInCopy.current, now, size),
        ...(next ? drawNextMain(context, next, now, size, marks) : [])
      ]
    } else {
      taken = drawMain(context, scene, now, size, marks)
    }
    words.draw(context, {
      scene,
      camera: now,
      size,
      over,
      next,
      taken,
      isMoved,
      isMoving,
      copied: copy.scale,
      redraw
    })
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
  useEffect(redraw, [redraw, scene, size, free, under, spotted, openId, art])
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
  useImperativeHandle(props.controls, () => ({ center, spot: setSpotted }))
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
      {words.layer}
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
