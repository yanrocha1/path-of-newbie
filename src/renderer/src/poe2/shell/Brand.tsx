import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import face from '../assets/brand/pequena.svg'
import logo from '../assets/brand/logo.svg'
import { Drawing, type Art } from '../system/Drawing'

/** To be drawn again: an image, with its frames, or an SVG. Only these two lines change. */
const LOGO: Art = { image: logo }
const FACE: Art = { image: face }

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
      <Drawing art={FACE} size={36} said={POE2_APP_IDENTITY.displayName} />
    </span>
  )
}
