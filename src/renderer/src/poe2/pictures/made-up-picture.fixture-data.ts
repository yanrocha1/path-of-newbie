// Invented drawings in place of the game's: none of its pictures is in the repository.
const HUES = 360

/** In squares of the inventory, 47 dots each, as the site's own pictures are. */
const SQUARES = [
  [/Ring|Amulet|Charm/, 1, 1],
  [/Belt|Sash/, 2, 1],
  [/Flask/, 1, 2],
  [/Robe|Plate|Coat|Vest|Garb|Armour|Raiment/, 2, 3],
  [/Wand/, 1, 3],
  [/Bow|Staff|Quiver|Spear/, 2, 4]
] as const
function sizeOf(key: string): readonly [number, number] {
  if (key.startsWith('gem:')) {
    return [78, 78]
  }
  const [, wide, tall] = SQUARES.find(([name]) => name.test(key)) ?? [null, 2, 2]
  return [wide * 47, tall * 47]
}

/** A stone or a plate, in a colour that comes from the name. `isNamed`: with the name on it, to see which one was
 *  asked for. */
export function madeUp(key: string, isNamed = false): string {
  const hue = [...key].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % HUES, 7)
  const shape = key.startsWith('gem:')
    ? '<circle cx="50" cy="50" r="46" fill="url(#a)"/><path d="M50 12L78 50 50 88 22 50Z" fill="#fff5"/>'
    : '<path d="M50 4L90 24 82 74 50 97 18 74 10 24Z" fill="url(#a)"/><path d="M50 16L78 30 72 68 50 85Z" fill="#fff3"/>'
  const words = key.slice(key.indexOf(':') + 1).split(' ')
  const name = words
    .map((word, at) => {
      const y = 54 + (at - (words.length - 1) / 2) * 15
      return `<text x="50" y="${y}" font-size="13" font-weight="700" font-family="sans-serif" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${word.replace(/[<&]/g, '')}</text>`
    })
    .join('')
  const [width, height] = sizeOf(key)
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 100 100"><defs><radialGradient id="a"><stop stop-color="hsl(${hue} 80% 72%)"/><stop offset="1" stop-color="hsl(${hue} 65% 28%)"/></radialGradient></defs>${shape}${isNamed ? name : ''}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(drawing)}`
}
