import { REPORT_LIMITS } from '../../../../shared/poe2/report'

const MAX_WIDTH = 1920
/** More than any screen gives; what is larger would only stop the window for a while. */
const MOST_BYTES = 80 * 1024 * 1024

/** Main opens only PNG and JPEG up to its limit: another kind, or a larger one, is drawn here first.
 *  Null when it is no picture this window knows. */
export async function usablePhoto(file: File): Promise<File | null> {
  if (['image/png', 'image/jpeg'].includes(file.type) && file.size <= REPORT_LIMITS.imageBytes) {
    return file
  }
  if (!file.type.startsWith('image/') || file.size > MOST_BYTES) {
    return null
  }
  try {
    const picture = await createImageBitmap(file)
    const scale = Math.min(1, MAX_WIDTH / picture.width)
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(picture.width * scale)),
      Math.max(1, Math.round(picture.height * scale))
    )
    canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height)
    picture.close()
    const drawn = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
    return drawn.size <= REPORT_LIMITS.imageBytes
      ? new File([drawn], 'foto.jpg', { type: 'image/jpeg' })
      : null
  } catch {
    return null
  }
}
