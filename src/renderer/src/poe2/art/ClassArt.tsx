import { usePoe2Preferences } from '../preferences/preferences-store'
import { artFor, artUrl, type CharacterClass } from './class-art'

/**
 * The painting in the corner of a screen. All 37 share one frame, with the left half dark and the
 * face and the weapon on the right, so one place in the styles serves them all and nothing is cut.
 */
export function ClassArt(props: { character: CharacterClass | null }): React.JSX.Element | null {
  const choice = usePoe2Preferences((state) => state.art)
  const id = artFor(choice, props.character)
  const url = id && artUrl(id)
  if (!url) {
    return null
  }
  const style = { '--art': `url("${url}")` } as React.CSSProperties
  return <div className="class-art" style={style} aria-hidden="true" />
}
