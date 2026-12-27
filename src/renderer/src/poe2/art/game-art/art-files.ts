import index from '../../assets/game-art/index.json'

const ADDRESSES = import.meta.glob<string>('../../assets/game-art/*.webp', {
  eager: true,
  query: '?url',
  import: 'default'
})

/** One drawing inside a file: the image and the place to cut it from. */
export type ArtPiece = {
  image: CanvasImageSource
  x: number
  y: number
  width: number
  height: number
}

type Place = readonly [file: number, x: number, y: number, width: number, height: number]
/** A file once read. Whole, the large ones take some thirty megabytes each on the page and as many on
 *  the graphics card, in every window: of those only the halves stay, and the pieces in use. */
type Sheet = {
  width: number
  height: number
  /** At half its size, at a quarter and so on: shrinking in one go would flicker. */
  halves: ImageBitmap[]
  /** At its own size: always there for a small file, for a large one only while cutting. */
  whole: ImageBitmap | null
}
type Cut = { image: ImageBitmap; usedAt: number }

const PLACES = index.art as unknown as Readonly<Record<string, Place | undefined>>
const SMALLEST = 4
/** In pixels. Up to here a file stays whole. */
const SMALL_FILE = 1_300_000
/** In pixels, for all the pieces cut from the large files: thirty-two megabytes. */
const CUTS_ROOM = 8_000_000
/** A piece drawn this recently is on the screen, whatever the room. */
const STILL_SEEN_MS = 2000
/** Whoever walks the map asks for more pieces of the same file right away. */
const OPEN_MS = 5000
/** A file that was not read, for want of memory say, may be asked for again after this. */
const AGAIN_MS = 10_000

const sheets = new Map<number, Sheet>()
const reading = new Set<number>()
/** The pieces each file still owes at their own size. */
const owed = new Map<number, Set<string>>()
/** Pieces of the large files, by their name, and by the half they are of. The one drawn longest ago
 *  comes first. */
const cuts = new Map<string, Cut>()
const closing = new Map<number, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()
let version = 0

/** Runs when more drawings are ready; until then `gameArt` answers null for them. */
export function onGameArt(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const gameArtVersion = (): number => version

function addressOf(file: number): string | undefined {
  return ADDRESSES[`../../assets/game-art/${index.files[file]}`]
}

function tell(): void {
  version += 1
  listeners.forEach((listener) => listener())
}

async function halvesOf(whole: ImageBitmap): Promise<ImageBitmap[]> {
  const halves: ImageBitmap[] = []
  let from = whole
  while (halves.length < SMALLEST) {
    from = await createImageBitmap(from, {
      resizeWidth: Math.max(1, from.width >> 1),
      resizeHeight: Math.max(1, from.height >> 1),
      resizeQuality: 'high'
    })
    halves.push(from)
  }
  return halves
}

function closeLater(file: number, sheet: Sheet): void {
  clearTimeout(closing.get(file))
  closing.set(
    file,
    setTimeout(() => {
      sheet.whole?.close()
      sheet.whole = null
    }, OPEN_MS)
  )
}

function makeRoom(): void {
  const now = performance.now()
  let pixels = 0
  cuts.forEach(({ image }) => (pixels += image.width * image.height))
  for (const [name, { image, usedAt }] of cuts) {
    if (pixels <= CUTS_ROOM || now - usedAt < STILL_SEEN_MS) {
      return
    }
    pixels -= image.width * image.height
    cuts.delete(name)
    image.close()
  }
}

/** Reads the file, or opens it again, and cuts from it what is owed. */
async function read(file: number, address: string): Promise<void> {
  let sheet = sheets.get(file)
  const whole = sheet?.whole ?? (await createImageBitmap(await (await fetch(address)).blob()))
  sheet ??= {
    width: whole.width,
    height: whole.height,
    halves: await halvesOf(whole),
    whole
  }
  sheet.whole = whole
  sheets.set(file, sheet)
  if (whole.width * whole.height <= SMALL_FILE) {
    owed.delete(file)
    return
  }
  // Before the cuts, which take their time too.
  closeLater(file, sheet)
  const keys = [...(owed.get(file) ?? [])]
  owed.delete(file)
  const images = await Promise.all(
    keys.map((key) => {
      const [, x, y, width, height] = PLACES[key]!
      return createImageBitmap(whole, x, y, width, height)
    })
  )
  const usedAt = performance.now()
  keys.forEach((key, at) => cuts.set(key, { image: images[at]!, usedAt }))
  makeRoom()
}

/** With a key, for that piece at its own size too. */
function ask(file: number, key?: string): void {
  const address = addressOf(file)
  if (!address || typeof createImageBitmap === 'undefined') {
    return
  }
  if (key !== undefined) {
    owed.set(file, (owed.get(file) ?? new Set()).add(key))
  }
  if (reading.has(file)) {
    return
  }
  reading.add(file)
  // A turn later, so that one drawing of the map asks for all its pieces at once.
  void Promise.resolve()
    .then(() => read(file, address))
    .then(
      () => {
        reading.delete(file)
        tell()
      },
      (error: unknown) => {
        console.error('[poe2] a game drawing was not read', index.files[file], error)
        // Until then it stays among those being read: asking at each frame would not mend it.
        setTimeout(() => {
          reading.delete(file)
          tell()
        }, AGAIN_MS)
      }
    )
}

export const hasArt = (key: string): boolean => PLACES[key] !== undefined

/** To the end of the line of those that may leave. */
function inUse(name: string): ImageBitmap | null {
  const cut = cuts.get(name)
  if (!cut) {
    return null
  }
  cuts.delete(name)
  cuts.set(name, { image: cut.image, usedAt: performance.now() })
  return cut.image
}

/** `pixels`: how wide it will be on the screen, to take the nearest size. */
export function pieceOf(key: string, pixels: number): ArtPiece | null {
  const place = PLACES[key]
  if (!place) {
    return null
  }
  const [file, x, y, width, height] = place
  const isSharp = width / 2 < pixels
  const cut = isSharp ? inUse(key) : null
  if (cut) {
    return { image: cut, x: 0, y: 0, width, height }
  }
  const sheet = sheets.get(file)
  if (!sheet) {
    ask(file, isSharp ? key : undefined)
    return null
  }
  const isWhole = sheet.width * sheet.height <= SMALL_FILE
  if (isSharp && !isWhole) {
    // Until it is cut, its half stands for it.
    ask(file, key)
  }
  let level = isSharp && isWhole ? 0 : 1
  while (level > 0 && level < SMALLEST && width / 2 ** (level + 1) >= pixels) {
    level += 1
  }
  const image = level === 0 ? sheet.whole! : sheet.halves[level - 1]!
  const across = image.width / sheet.width
  const down = image.height / sheet.height
  const piece = {
    image,
    x: x * across,
    y: y * down,
    width: width * across,
    height: height * down
  }
  return isWhole || width === sheet.width ? piece : cutNow(`${key} ${level}`, piece)
}

/** Drawing from a half would take all of it to the graphics card for a few icons. */
function cutNow(name: string, piece: ArtPiece & { image: ImageBitmap }): ArtPiece {
  const left = Math.floor(piece.x)
  const top = Math.floor(piece.y)
  const kept = inUse(name)
  if (!kept && typeof OffscreenCanvas === 'undefined') {
    return piece
  }
  const image = kept ?? cutFrom(piece, left, top)
  if (!kept) {
    cuts.set(name, { image, usedAt: performance.now() })
    makeRoom()
  }
  return { ...piece, image, x: piece.x - left, y: piece.y - top }
}

function cutFrom(piece: ArtPiece, left: number, top: number): ImageBitmap {
  const canvas = new OffscreenCanvas(
    Math.ceil(piece.x + piece.width) - left,
    Math.ceil(piece.y + piece.height) - top
  )
  // Read often means kept off the graphics card, where making hundreds of them would take long.
  canvas.getContext('2d', { willReadFrequently: true })?.drawImage(piece.image, -left, -top)
  return canvas.transferToImageBitmap()
}

/** The same drawing for the page itself: the file and where in it. */
export function placeOf(
  key: string
): { address: string; x: number; y: number; width: number; height: number; file: number } | null {
  const place = PLACES[key]
  const address = place && addressOf(place[0])
  return place && address
    ? { file: place[0], address, x: place[1], y: place[2], width: place[3], height: place[4] }
    : null
}
