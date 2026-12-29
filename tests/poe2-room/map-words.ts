import type { Page } from '@playwright/test'

type Box = { x: number; y: number; wide: number; tall: number }
export type Word = Box & {
  text: string
  /** `next`: on the map itself; `common`: on the layer that steps back; or a number, or a mark. */
  kind: 'next' | 'common' | 'number' | 'seal'
  seen: number
}
export type Dot = { x: number; y: number; reach: number }
export type Frame = {
  at: number
  isMoving: boolean
  words: readonly Word[]
  /** The points of the person and of the plan. */
  dots: readonly Dot[]
  /** The next one, where it is known. */
  next: Dot | null
}
type Drawn = { words: Word[]; dots: Dot[]; isCopy: boolean; direct: Dot[] }
declare global {
  // oxlint-disable-next-line typescript-eslint/consistent-type-definitions -- declaration merging requires interface
  interface Window {
    mapFrames: Frame[]
  }
}

/** Keeps, for each frame, what is written and drawn on a map and where, from the canvas itself. */
export async function watchMap(page: Page): Promise<void> {
  await page.addInitScript(() => {
    /** Of the drawing Playing has of the whole tree. */
    const WHOLE = 1600
    const kept = new WeakMap<HTMLCanvasElement, Drawn>()
    const of = (canvas: HTMLCanvasElement): Drawn => {
      const old = kept.get(canvas)
      if (old) {
        return old
      }
      const drawn: Drawn = { words: [], dots: [], isCopy: false, direct: [] }
      kept.set(canvas, drawn)
      return drawn
    }
    const pen = CanvasRenderingContext2D.prototype
    const place = (context: CanvasRenderingContext2D, x: number, y: number) => {
      const { a, d, e, f } = context.getTransform()
      return {
        x: (a * x + e) / devicePixelRatio,
        y: (d * y + f) / devicePixelRatio,
        by: a / devicePixelRatio
      }
    }
    const { clearRect, fillText, drawImage } = pen
    const wide = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width')!
    Object.defineProperty(HTMLCanvasElement.prototype, 'width', {
      ...wide,
      set(this: HTMLCanvasElement, value: number) {
        // Nothing is left on it.
        kept.delete(this)
        wide.set!.call(this, value)
      }
    })
    pen.clearRect = function (...box) {
      const [from, to] = [
        place(this, box[0], box[1]),
        place(this, box[0] + box[2], box[1] + box[3])
      ]
      const { width, height } = this.canvas
      const isAll =
        from.x <= 0 &&
        from.y <= 0 &&
        to.x >= width / devicePixelRatio - 1 &&
        to.y >= height / devicePixelRatio - 1
      const drawn = kept.get(this.canvas)
      if (isAll || !drawn) {
        kept.delete(this.canvas)
      } else {
        const stays = ({ x, y }: { x: number; y: number }): boolean =>
          x < from.x || x >= to.x || y < from.y || y >= to.y
        drawn.words = drawn.words.filter(stays)
        drawn.dots = drawn.dots.filter(stays)
      }
      clearRect.apply(this, box)
    }
    pen.fillText = function (text, x, y, ...rest) {
      const tall = Number(/([\d.]+)px/.exec(this.font)?.[1]) / 2
      const isNumber = /^\d+$/.test(text)
      // The option written inside a point belongs to it.
      if (!isNumber || this.textBaseline === 'middle') {
        const at = place(this, x, y)
        const isLayer = this.canvas.closest('.map-seals') !== null
        of(this.canvas).words.push({
          text,
          kind: isNumber ? 'number' : isLayer ? 'common' : 'next',
          x: at.x,
          y: at.y,
          wide: this.measureText(text).width / 2,
          tall: tall * (isNumber ? 0.72 : 0.9),
          seen: 1
        })
      }
      fillText.apply(this, [text, x, y, ...rest])
    }
    pen.drawImage = function (this: CanvasRenderingContext2D, ...all: never) {
      const [source, ...numbers] = all as unknown as [CanvasImageSource, ...number[]]
      const own = of(this.canvas)
      if (numbers.length === 8) {
        const [, , , , x, y, wide, tall] = numbers as [
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number
        ]
        const at = place(this, x + wide / 2, y + tall / 2)
        const reach = (wide * at.by) / 2
        // Those nobody has are drawn faint.
        if (
          reach > 5 &&
          reach < 60 &&
          this.globalAlpha > 0.5 &&
          Math.abs(this.globalAlpha - 0.6) > 0.01
        ) {
          own.dots.push({ x: at.x, y: at.y, reach })
          own.direct.push({ x: at.x, y: at.y, reach })
        }
      } else if (
        numbers.length === 4 &&
        source instanceof HTMLCanvasElement &&
        !source.isConnected &&
        // Not a small drawing made once.
        source.width >= Math.min(this.canvas.width, WHOLE)
      ) {
        const copied = kept.get(source)
        const [x, y, wide] = numbers as [number, number, number, number]
        const grown = (wide * devicePixelRatio) / source.width
        // Playing puts its sharp drawing where it was made.
        own.isCopy ||= x !== 0 || y !== 0 || Math.abs(grown - 1) > 0.001
        copied?.words.forEach((word) =>
          own.words.push({
            ...word,
            x: x + word.x * grown,
            y: y + word.y * grown,
            wide: word.wide * grown,
            tall: word.tall * grown
          })
        )
        copied?.dots.forEach((dot) =>
          own.dots.push({ x: x + dot.x * grown, y: y + dot.y * grown, reach: dot.reach * grown })
        )
      }
      if (numbers.length === 2 && source instanceof HTMLCanvasElement && !source.isConnected) {
        // A strip of the drawing of Playing.
        const [x, y] = numbers as [number, number]
        kept
          .get(source)
          ?.dots.forEach((dot) => own.dots.push({ ...dot, x: x + dot.x, y: y + dot.y }))
      }
      drawImage.apply(this, all)
    }
    window.mapFrames = []
    const look = (): void => {
      const map = document.querySelector<HTMLCanvasElement>(':is(.mr-map, .pl-map) > canvas')
      const over = document.querySelector<HTMLElement>('.map-seals')
      if (map && over) {
        const [drawn, seen] = [of(map), Number(getComputedStyle(over).opacity)]
        const box = map.getBoundingClientRect()
        const seals = [
          ...document.querySelectorAll<HTMLElement>(
            '.map-seals > [data-seal], .pl-sets > :is(button, span)'
          )
        ]
          .filter((seal) => seal.style.visibility === 'visible')
          .map((seal): Word => {
            const own = seal.getBoundingClientRect()
            return {
              text: seal.textContent ?? '',
              kind: 'seal',
              x: own.x + own.width / 2 - box.x,
              y: own.y + own.height / 2 - box.y,
              wide: own.width / 2,
              tall: own.height / 2,
              seen: seen * Number(getComputedStyle(seal).opacity)
            }
          })
        const onLayer = [...over.querySelectorAll('canvas')].flatMap((picture) => {
          const moved = picture.getBoundingClientRect()
          return (
            moved.width > 0 && getComputedStyle(picture).maskImage === 'none'
              ? of(picture).words
              : []
          ).map((word) => ({
            ...word,
            x: word.x + moved.x - box.x,
            y: word.y + moved.y - box.y,
            seen
          }))
        })
        window.mapFrames.push({
          at: performance.now(),
          isMoving: drawn.isCopy,
          words: [...drawn.words, ...onLayer, ...seals],
          dots: drawn.dots,
          next: drawn.isCopy ? (drawn.direct[0] ?? null) : null
        })
      }
      requestAnimationFrame(() => setTimeout(look))
    }
    requestAnimationFrame(look)
  })
}

const apartOf = (a: Box, b: Box): number =>
  Math.max(Math.abs(a.x - b.x) - a.wide - b.wide, Math.abs(a.y - b.y) - a.tall - b.tall)

/** Every word over another, or over a point of the person or of the plan, that can be seen. */
export function clashesIn({ words, dots }: Frame): readonly string[] {
  // Its shadow writes the same twice.
  const seen = words.filter(
    (word, at) =>
      word.seen > 0.02 &&
      !words.slice(0, at).some((one) => one.text === word.text && apartOf(one, word) < -4)
  )
  return seen.flatMap((word, at) => [
    ...seen
      .slice(at + 1)
      .filter((one) => !(word.kind === 'number' && one.kind === 'number') && apartOf(word, one) < 0)
      .map((one) => `${word.text} x ${one.text}`),
    ...(word.kind === 'number'
      ? []
      : dots
          .filter(({ x, y, reach }) => {
            const dx = Math.max(0, Math.abs(x - word.x) - word.wide)
            const dy = Math.max(0, Math.abs(y - word.y) - word.tall)
            return Math.hypot(dx, dy) < reach - 2
          })
          .map(({ x, y }) => `${word.text} over a point at ${Math.round(x)},${Math.round(y)}`))
  ])
}

export const nextWord = ({ words }: Frame): Word | undefined =>
  words.find(({ kind }) => kind === 'next')
