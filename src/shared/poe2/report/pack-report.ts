import { SIZE_BYTES, type SentReport } from './sent-report'

const joined = (parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const all = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.byteLength
  }
  return all
}

/** A report as it goes on the wire: `sent-report.ts` says how that is, and opens it. */
export function packReport(report: SentReport): Uint8Array<ArrayBuffer> {
  const { id, text, extras, photos, about } = report
  const asBytes = (words: string): Uint8Array => new TextEncoder().encode(words)
  const sizes = photos.map((photo) => photo.byteLength)
  const [words, more] = [asBytes(text), extras === null ? null : asBytes(extras)]
  const head = asBytes(
    JSON.stringify(
      about
        ? {
            v: 2,
            id,
            text: words.byteLength,
            extras: more && more.byteLength,
            photos: sizes,
            about
          }
        : { v: 1, id, text, extras, photos: sizes }
    )
  )
  const size = new Uint8Array(SIZE_BYTES)
  new DataView(size.buffer).setUint32(0, head.byteLength)
  return joined([size, head, ...(about ? [words, ...(more ? [more] : [])] : []), ...photos])
}
