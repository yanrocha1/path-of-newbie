import { nativeImage, type NativeImage } from 'electron'
import windowsIcon from '../../../resources/poe2/path-of-newbie.ico?asset'
import logo from '../../../resources/poe2/logo-512.png?asset'
import face16 from '../../../resources/poe2/pequena-16.png?asset'
import face24 from '../../../resources/poe2/pequena-24.png?asset'
import face32 from '../../../resources/poe2/pequena-32.png?asset'
import face48 from '../../../resources/poe2/pequena-48.png?asset'

/** Windows picks the drawing made for each size out of the .ico. */
export const BRAND_ICON_PATH = process.platform === 'win32' ? windowsIcon : logo

const DENSER_FACES = [
  [1.5, face24],
  [2, face32],
  [3, face48]
] as const

/** The face alone, drawn for each screen scale instead of shrunk from the full logo. */
export function createBrandTrayImage(): NativeImage {
  if (process.platform === 'linux') {
    return nativeImage.createFromPath(face32)
  }
  const image = nativeImage.createFromPath(face16)
  for (const [scaleFactor, path] of DENSER_FACES) {
    image.addRepresentation({
      scaleFactor,
      dataURL: nativeImage.createFromPath(path).toDataURL()
    })
  }
  return image
}
