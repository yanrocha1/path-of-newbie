import { useEffect, useRef, useState } from 'react'
import {
  PICTURE_AGAIN_MS,
  SKILL_DRAWING,
  type PictureKey
} from '../../../../shared/poe2/game-pictures'
import { OWN_SIZE } from './own-size'
import { askPicture, pictureAtHand, usePictures, whenSeen } from './picture-door'

/** Our own symbol, until the game's picture takes its place. The place around it has the size, so
 *  nothing moves. Decorative: the name goes beside it. */
export function GamePicture(props: {
  of: PictureKey | null
  children: React.ReactNode
}): React.JSX.Element {
  const { of, children } = props
  const on = usePictures((state) => state.on)
  const mark = useRef<HTMLTemplateElement>(null)
  const [came, setCame] = useState<{ of: PictureKey; address: string } | null>(null)
  const address = on && of ? (came?.of === of ? came.address : pictureAtHand(of)) : null
  const isWanted = on && of !== null && address === null
  useEffect(() => {
    const place = mark.current?.parentElement
    if (!isWanted || !place) {
      return undefined
    }
    let isHere = true
    let timer: number | undefined
    let stop = (): void => {}
    const look = (tries: number): void => {
      stop = whenSeen(place, () => {
        void askPicture(of).then((next) => {
          if (!isHere) {
            return
          }
          if (next) {
            setCame({ of, address: next })
          } else if (tries < PICTURE_AGAIN_MS.length) {
            timer = window.setTimeout(look, PICTURE_AGAIN_MS[tries], tries + 1)
          }
        })
      })
    }
    look(0)
    return () => {
      isHere = false
      window.clearTimeout(timer)
      stop()
    }
  }, [isWanted, of])
  return address ? (
    <img
      alt=""
      src={address}
      style={OWN_SIZE}
      data-game-picture={address.endsWith(SKILL_DRAWING) ? 'skill' : ''}
    />
  ) : (
    <>
      {children}
      {isWanted ? <template ref={mark} /> : null}
    </>
  )
}
