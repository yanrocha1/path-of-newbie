import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import face from '../assets/brand/pequena.svg'
import logo from '../assets/brand/logo.svg'

/** The logo and the app's name. The name is text, so the drawing beside it stays silent. */
export function Brand(): React.JSX.Element {
  const [first, last] = POE2_APP_IDENTITY.displayName.split(' of ')
  return (
    <strong className="brand">
      <img src={logo} width={64} height={64} alt="" />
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
    <img
      className="brand-face"
      src={face}
      width={36}
      height={36}
      alt={POE2_APP_IDENTITY.displayName}
    />
  )
}
