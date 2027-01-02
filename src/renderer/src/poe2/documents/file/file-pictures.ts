import type { PictureKey } from '../../../../../shared/poe2/game-pictures'
import { gemImage } from '../../build/gem-look'
import { askPicture } from '../../pictures/picture-door'
import type { FileParts, FileWants } from './document-file'

/** Main refuses a file larger than 40 million letters; the fonts and paintings take a few. */
const MOST_PICTURE_LETTERS = 24_000_000
/** What the site does not give in this time stays out, and the person gets the file. */
const LONGEST_WAIT_MS = 15_000
/** The largest place a page has for a picture: a wiki photo has up to four times that on each side. */
export const WIDEST_SHOWN = 960
const TALLEST_SHOWN = 540

/** Ours, of the gems: each is only read by the file that takes it. */
const GEMS = import.meta.glob<string>('../../assets/[A-Z]*.webp', {
  query: '?inline',
  import: 'default'
})

type Sized = { readonly address: string; readonly size: readonly [number, number] }

async function opened(address: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = address
  await image.decode()
  return image
}

/** Drawn again at the size it shows, when it is larger. */
async function fitted(address: string): Promise<Sized> {
  const image = await opened(address)
  const { naturalWidth: width, naturalHeight: height } = image
  const scale = Math.min(1, WIDEST_SHOWN / width, TALLEST_SHOWN / height)
  if (scale === 1) {
    return { address, size: [width, height] }
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const brush = canvas.getContext('2d')
  if (!brush) {
    return { address, size: [width, height] }
  }
  brush.imageSmoothingQuality = 'high'
  brush.drawImage(image, 0, 0, canvas.width, canvas.height)
  const small = canvas.toDataURL('image/webp', 0.85)
  return small.length < address.length
    ? { address: small, size: [canvas.width, canvas.height] }
    : { address, size: [width, height] }
}

async function bring(key: PictureKey): Promise<Sized | null> {
  const gem = key.startsWith('gem:') ? gemImage(key.slice('gem:'.length)) : null
  const address = (await GEMS[`../../assets/${gem}.webp`]?.()) ?? (await askPicture(key))
  return address ? fitted(address).catch(() => null) : null
}

/** Most are already at hand: the page was on the screen. */
export async function picturesFor(
  wants: FileWants,
  own: FileParts['own']
): Promise<Required<Pick<FileParts, 'pictures' | 'sizes'>>> {
  const pictures: Partial<Record<PictureKey, string>> = {}
  const sizes = new Map<string, readonly [number, number]>()
  const coming = new Map<PictureKey, Promise<Sized | null>>()
  let letters = 0
  let isOver = false
  const once = (key: PictureKey): Promise<Sized | null> => {
    const asked = coming.get(key) ?? bring(key)
    coming.set(key, asked)
    return asked
  }
  const all = Promise.all([
    ...wants.pictures.map(async (keys) => {
      for (const key of keys) {
        const found = isOver ? null : await once(key)
        if (!found || isOver) {
          continue
        }
        const { address, size } = found
        // Two names may have the same picture, and it goes once.
        const added = sizes.has(address) ? 0 : address.length
        if (letters + added <= MOST_PICTURE_LETTERS) {
          letters += added
          pictures[key] = address
          sizes.set(address, size)
        }
        return
      }
    }),
    ...Object.values(own).map(async (address) => {
      const image = await opened(address).catch(() => null)
      if (image && !isOver) {
        sizes.set(address, [image.naturalWidth, image.naturalHeight])
      }
    })
  ])
  await Promise.race([all, new Promise((done) => setTimeout(done, LONGEST_WAIT_MS))])
  isOver = true
  return { pictures: { ...pictures }, sizes }
}
