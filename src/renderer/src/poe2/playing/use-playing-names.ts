import { useEffect, useMemo, useState } from 'react'
import type { Free } from '../map-room/use-free'
import { MapMoves } from '../tree/map-moves'
import type { MovingCamera } from '../tree/moving-camera'
import type { Camera, Size } from '../tree/tree-camera'
import type { TreePoint, TreeScene } from '../tree/tree-scene'
import type { WordLook } from '../tree/words/draw-words'
import { treeWords } from '../tree/words/tree-words-look'
import { useMapWords } from '../tree/words/use-map-words'
import type { WordBox } from '../tree/words/word-room'
import type { Lead } from './draw-leads'
import { SetNames } from './set-names'
import type { Part, Room } from './uncovered'

/** Where the map fades there is nothing to read. */
const FADES = 0.05

const boxOf = ({ left, top, right, bottom }: Part): WordBox => ({
  x: (left + right) / 2,
  y: (top + bottom) / 2,
  halfWide: (right - left) / 2,
  halfTall: (bottom - top) / 2
})

/** Of the points to take next, only the first is drawn large and named from any distance. */
const usePlayingLook = (next: number | undefined): WordLook =>
  useMemo(() => treeWords(({ node }) => node.id === next), [next])

/** Where the names of the map can be, among all that lies over it. */
function useWordsPlace(
  size: Size | null,
  room: Room,
  hasNotice: boolean
): { over: Free; taken: readonly WordBox[] } {
  return useMemo(() => {
    const seen = hasNotice ? room.free : room.seen
    const { width, height } = size ?? { width: 0, height: 0 }
    const free = seen ?? {
      left: width * FADES,
      top: height * FADES,
      right: width * (1 - FADES),
      bottom: height * (1 - FADES)
    }
    return {
      over: { free, words: room.words },
      taken: [room.tools, room.pieces].flatMap((part) => (part ? [boxOf(part)] : []))
    }
  }, [size, room, hasNotice])
}

/** Half of a number that stepped aside. */
const NUMBER = 12
const NOTHING: readonly TreePoint[] = []
/** The ring around a point is no part of what a name of a set keeps away from. */
const RING = 9

export type PlayingNames = {
  /** Draws them over the map, and puts the numbers in their places among them. */
  draw: (
    context: CanvasRenderingContext2D,
    camera: MovingCamera,
    copied: number | undefined,
    how: { isChoosing: boolean; redraw: () => void; placeSpots: () => readonly Lead[] }
  ) => readonly Lead[]
  /** After the page changed, with the map where it was. */
  again: (now: Camera | null) => void
  /** What lies over the canvas. */
  layer: React.ReactNode
}

/** The names of the Tree on the map of Playing. The marks of the sets are the ones it has, which take
 *  the number the person reads in the game. */
export function usePlayingNames(props: {
  scene: TreeScene
  next: TreePoint | undefined
  size: Size | null
  room: Room
  key: React.RefObject<HTMLElement | null>
  hasNotice: boolean
}): PlayingNames {
  const { scene, next, size, room, key, hasNotice } = props
  const look = usePlayingLook(next?.node.id)
  const words = useMapWords(scene, null, look)
  const place = useWordsPlace(size, room, hasNotice)
  const [moves] = useState(() => new MapMoves())
  const [sets] = useState(() => new SetNames())
  useEffect(() => () => moves.stop(), [moves])
  return useMemo(() => {
    const viewOf = (now: Camera, seen: Size) => ({
      now,
      size: seen,
      room,
      next,
      halfOf: (point: TreePoint) => look.reachOf(point, { camera: now, size: seen }) - RING
    })
    return {
      draw: (context, { now, isMoved }, copied, { isChoosing, redraw, placeSpots }) => {
        if (!now || !size) {
          return []
        }
        const isMoving = moves.isMoving(now, redraw)
        let leads: readonly Lead[] = []
        words.draw(context, {
          scene,
          camera: now,
          size,
          ...place,
          next,
          ...(isChoosing && { only: NOTHING }),
          isMoved,
          isMoving,
          copied: isMoving ? copied : undefined,
          redraw,
          marks: (taken, away) => {
            const named = sets.place(key.current, scene, { ...viewOf(now, size), taken, away })
            leads = placeSpots()
            const aside = leads.map(({ to }) => ({ ...to, halfWide: NUMBER, halfTall: NUMBER }))
            return [...named, ...aside]
          }
        })
        return leads
      },
      again: (now) => {
        if (now && size) {
          sets.again(key.current, scene, viewOf(now, size))
        }
      },
      layer: words.seals
    }
  }, [scene, next, size, room, key, look, words, place, moves, sets])
}
