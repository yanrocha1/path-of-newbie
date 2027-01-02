import { nativeImage } from 'electron'
import { plainWebp } from '../../../shared/poe2/report/sent-report'
import { acceptedImageSize } from './report-image'

const MAX_WIDTH = 1920
const QUALITY = 85

export const WEBP_START = 'data:image/webp;base64,'

/** The window already drew it again, small. Here only the picture of the file stays. */
export function smallPicture(bytes: Uint8Array): string | null {
  const plain = plainWebp(bytes)
  return plain && `${WEBP_START}${Buffer.from(plain).toString('base64')}`
}

/** Drawn again from its pixels: where and with what it was taken stays behind. Only for the page of the
 *  app that did not open, which saves a file and never sends. */
export function redrawImage(bytes: Uint8Array, widest = MAX_WIDTH): string | null {
  if (!acceptedImageSize(bytes)) {
    return null
  }
  const picture = nativeImage.createFromBuffer(Buffer.from(bytes))
  if (picture.isEmpty()) {
    return null
  }
  const fitted = picture.getSize().width > widest ? picture.resize({ width: widest }) : picture
  return `data:image/jpeg;base64,${fitted.toJPEG(QUALITY).toString('base64')}`
}
