import { nativeImage } from 'electron'
import { acceptedImageSize } from './report-image'

const MAX_WIDTH = 1920
const QUALITY = 85

/** Drawn again from its pixels: where and with what it was taken stays behind. */
export function redrawImage(bytes: Uint8Array): string | null {
  if (!acceptedImageSize(bytes)) {
    return null
  }
  const picture = nativeImage.createFromBuffer(Buffer.from(bytes))
  if (picture.isEmpty()) {
    return null
  }
  const fitted =
    picture.getSize().width > MAX_WIDTH ? picture.resize({ width: MAX_WIDTH }) : picture
  return `data:image/jpeg;base64,${fitted.toJPEG(QUALITY).toString('base64')}`
}
