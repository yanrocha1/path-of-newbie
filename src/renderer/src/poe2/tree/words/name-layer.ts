import { letGo } from '../let-go'
import type { Camera, Size } from '../tree-camera'
import { drawName, type Named } from './draw-name'

export type LayerName = Named & { readonly id: number }

/** Around a name, for its shadow. */
const ROOM = 12

/** The common names, over the map: one small picture for each, for one as large as the map would be
 *  painted again with every frame. Dragged, they go along as they are. */
export class NameLayer {
  private readonly pictures: HTMLCanvasElement[] = []
  private readonly shown = new Map<number, HTMLCanvasElement>()
  private last: { camera: Camera; size: Size } | null = null

  constructor(readonly place: HTMLElement) {}

  stop(): void {
    this.last = null
    this.shown.clear()
    this.pictures.forEach(letGo)
  }

  show(names: readonly LayerName[], camera: Camera, size: Size, isDragged: boolean): void {
    const { last, shown, place } = this
    const density = window.devicePixelRatio || 1
    const whole = (one: number): number => Math.round(one * density) / density
    const isSame =
      isDragged &&
      last?.size === size &&
      last.camera.scale === camera.scale &&
      names.every(({ id }) => shown.has(id))
    if (isSame) {
      const x = whole((last.camera.x - camera.x) * camera.scale)
      const y = whole((last.camera.y - camera.y) * camera.scale)
      place.style.transform = `translate(${x}px, ${y}px)`
      const kept = new Set(names.map(({ id }) => id))
      shown.forEach((picture, id) => {
        picture.style.display = kept.has(id) ? 'block' : 'none'
      })
      return
    }
    this.last = { camera: { ...camera }, size }
    place.style.transform = ''
    shown.clear()
    names.forEach((named, at) => {
      const picture = (this.pictures[at] ??= place.appendChild(document.createElement('canvas')))
      const { box } = named.place
      const { x, y } = named.from
      // With the thin line to its point.
      const left = whole(Math.min(box.x - box.halfWide, x) - ROOM)
      const top = whole(Math.min(box.y - box.halfTall, y) - ROOM)
      const width = Math.ceil(Math.max(box.x + box.halfWide, x) + ROOM - left)
      const height = Math.ceil(Math.max(box.y + box.halfTall, y) + ROOM - top)
      picture.width = Math.round(width * density)
      picture.height = Math.round(height * density)
      picture.style.width = `${width}px`
      picture.style.height = `${height}px`
      picture.style.transform = `translate(${left}px, ${top}px)`
      picture.style.display = 'block'
      const context = picture.getContext('2d')
      if (context) {
        context.setTransform(density, 0, 0, density, -left * density, -top * density)
        drawName(context, named)
      }
      shown.set(named.id, picture)
    })
    this.pictures.slice(names.length).forEach((picture) => {
      picture.style.display = 'none'
    })
  }
}
