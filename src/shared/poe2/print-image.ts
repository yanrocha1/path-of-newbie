/** Pictures a person may pick. The window turns WebP, which main cannot open, into PNG. */
export const PRINT_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp']
export const PRINT_MAX_BYTES = 20 * 1024 * 1024

const startsWith = (bytes: Uint8Array, at: number, head: readonly number[]): boolean =>
  head.every((byte, index) => bytes[at + index] === byte)

/** By the file's first bytes: the name and the declared type can lie. PNG and JPEG only. */
export function isPrintImage(bytes: Uint8Array): boolean {
  return (
    startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
    startsWith(bytes, 0, [0xff, 0xd8, 0xff])
  )
}
