import type { CSSProperties } from 'react'
import { Icon } from '../shell/Icon'
import { artFor, symbolUrl, type CharacterClass } from './class-art'
import '../styles/poe2-class-symbol.css'

/**
 * The symbol of a class or ascendancy, for the small places, in the colour of the text around it.
 * Decorative: the name goes beside it. Nobody, or a class the game has not named yet, gets the build icon.
 */
export function ClassSymbol(props: {
  character: CharacterClass | null
  size?: number
}): React.JSX.Element {
  const { character, size = 20 } = props
  const id = artFor('class', character)
  const url = id && symbolUrl(id)
  const style = {
    width: size,
    height: size,
    ...(url ? { '--symbol': `url("${url}")` } : null)
  } as CSSProperties
  return (
    <i className="class-symbol" data-symbol={url ? id : undefined} style={style} aria-hidden="true">
      {url ? null : <Icon name="build" size={size} inherit />}
    </i>
  )
}
