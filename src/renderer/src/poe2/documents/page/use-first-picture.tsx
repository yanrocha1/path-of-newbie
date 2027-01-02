import { useEffect, useRef, useState } from 'react'
import { PICTURE_AGAIN_MS, type PictureKey } from '../../../../../shared/poe2/game-pictures'
import { askPicture, pictureAtHand, usePictures, whenSeen } from '../../pictures/picture-door'

export type Came = { readonly key: PictureKey; readonly address: string }

const atHand = (keys: readonly PictureKey[]): Came | null => {
  for (const key of keys) {
    const address = pictureAtHand(key)
    if (address) {
      return { key, address }
    }
  }
  return null
}

/** The first of them that comes, asked for when its place is in front of the person. `mark` goes into
 *  that place while there is none. */
export function useFirstPicture(keys: readonly PictureKey[]): {
  readonly came: Came | null
  readonly mark: React.JSX.Element | null
  /** Its place was not seen yet, or the site did not answer for the first time. */
  readonly isAsking: boolean
} {
  const on = usePictures((state) => state.on)
  const place = useRef<HTMLTemplateElement>(null)
  const [found, setFound] = useState<(Came & { readonly of: string }) | null>(null)
  const of = keys.join('\n')
  const [answered, setAnswered] = useState<string | null>(null)
  const came = on ? (found?.of === of ? found : atHand(keys)) : null
  const isWanted = on && of !== '' && came === null
  useEffect(() => {
    const element = place.current?.parentElement
    if (!isWanted || !element) {
      return undefined
    }
    let isHere = true
    let timer: number | undefined
    let stop = (): void => {}
    const ask = async (): Promise<Came | null> => {
      for (const key of of.split('\n') as PictureKey[]) {
        const address = isHere ? await askPicture(key) : null
        if (address) {
          return { key, address }
        }
      }
      return null
    }
    const look = (tries: number): void => {
      stop = whenSeen(element, () => {
        void ask().then((next) => {
          if (!isHere) {
            return
          }
          if (next) {
            setFound({ ...next, of })
            return
          }
          setAnswered(of)
          if (tries < PICTURE_AGAIN_MS.length) {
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
  return {
    came,
    mark: isWanted ? <template ref={place} /> : null,
    isAsking: isWanted && answered !== of
  }
}
