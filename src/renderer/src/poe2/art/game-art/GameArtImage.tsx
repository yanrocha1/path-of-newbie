import { useEffect, useRef, useSyncExternalStore } from 'react'
import { gameArt, gameArtVersion, hasGameArt, onGameArt, type ArtRequest } from './game-art'

/** Changes each time more of the game's drawings are ready. */
export function useGameArt(): number {
  return useSyncExternalStore(onGameArt, gameArtVersion)
}

/** Drawings of the game one over the other in a square, such as an icon and its frame. A missing
 *  one is left out; without any there is nothing on the page. */
export function GameArtImage(props: {
  /** `fill`: how much of the square it takes, 1 when left out. */
  layers: readonly { art: ArtRequest; fill?: number }[]
  size: number
}): React.JSX.Element | null {
  const { layers, size } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const version = useGameArt()
  const shown = layers.filter(({ art }) => hasGameArt(art))
  const wanted = JSON.stringify(shown)
  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) {
      return
    }
    const pixels = Math.round(size * (window.devicePixelRatio || 1))
    element.width = pixels
    element.height = pixels
    context.imageSmoothingQuality = 'high'
    for (const { art, fill = 1 } of JSON.parse(wanted) as typeof shown) {
      const piece = gameArt(art, pixels * fill)
      if (piece) {
        const width = pixels * fill
        const height = (width * piece.height) / piece.width
        const { image, x, y } = piece
        const left = (pixels - width) / 2
        const top = (pixels - height) / 2
        context.drawImage(image, x, y, piece.width, piece.height, left, top, width, height)
      }
    }
  }, [wanted, size, version])
  return shown.length === 0 ? null : (
    <canvas ref={canvas} aria-hidden="true" style={{ width: size, height: size, flex: 'none' }} />
  )
}
