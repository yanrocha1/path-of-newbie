import { SENT_PHOTO_LIMITS } from '../../../../shared/poe2/report/sent-report'

/** More than any screen gives; what is larger would only stop the window for a while. */
const MOST_BYTES = 80 * 1024 * 1024
const AIM_BYTES = 250 * 1024
const WIDTH = SENT_PHOTO_LIMITS.width
/** The first that is small enough goes. A screen's words are still read in all but the last two. */
const TRIES: readonly (readonly [width: number, quality: number])[] = [
  [WIDTH, 0.85],
  [WIDTH, 0.75],
  [WIDTH, 0.6],
  [1280, 0.6],
  [960, 0.5],
  [640, 0.4]
]

/** Drawn again, small, before it goes anywhere: where and with what it was taken stays behind.
 *  Null when it is no picture this window knows. */
export async function usablePhoto(file: File): Promise<File | null> {
  if (!file.type.startsWith('image/') || file.size > MOST_BYTES) {
    return null
  }
  try {
    const picture = await createImageBitmap(file)
    for (const [width, quality] of TRIES) {
      const scale = Math.min(1, width / picture.width, SENT_PHOTO_LIMITS.height / picture.height)
      const canvas = new OffscreenCanvas(
        Math.max(1, Math.round(picture.width * scale)),
        Math.max(1, Math.round(picture.height * scale))
      )
      // Without see-through parts, which would be kept apart from the picture.
      const pen = canvas.getContext('2d', { alpha: false })
      if (!pen) {
        break
      }
      pen.imageSmoothingQuality = 'high'
      pen.drawImage(picture, 0, 0, canvas.width, canvas.height)
      const drawn = await canvas.convertToBlob({ type: 'image/webp', quality })
      if (drawn.type === 'image/webp' && drawn.size <= AIM_BYTES) {
        picture.close()
        return new File([drawn], 'foto.webp', { type: 'image/webp' })
      }
    }
    picture.close()
    return null
  } catch {
    return null
  }
}
