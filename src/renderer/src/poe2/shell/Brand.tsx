import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import mascot from '../assets/brand/mascote.webp'
import { Drawing, type Art } from '../system/Drawing'

/** Behind its map: under the mouse it looks up and blinks. */
const LOGO: Art = { image: mascot, moves: true }

/** The logo and the app's name. The name is text, so the drawing beside it stays silent. */
export function Brand(): React.JSX.Element {
  const [first, last] = POE2_APP_IDENTITY.displayName.split(' of ')
  return (
    <strong className="brand">
      <Drawing art={LOGO} />
      <span>
        {first}
        {last ? (
          <>
            {' '}
            <i>of</i> {last}
          </>
        ) : null}
      </span>
    </strong>
  )
}

/** Where the name does not fit, the face says it. */
export function BrandFace(): React.JSX.Element {
  return (
    <span className="brand-face">
      <Drawing art={LOGO} size={36} said={POE2_APP_IDENTITY.displayName} />
    </span>
  )
}
