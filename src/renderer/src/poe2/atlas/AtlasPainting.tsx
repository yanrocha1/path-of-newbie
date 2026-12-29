import painting from '../assets/paintings/atlas.webp'
import './atlas-room.css'

/** Behind every map of the Atlas. */
export function AtlasPainting(): React.JSX.Element {
  return <img className="ar-picture" src={painting} alt="" />
}
