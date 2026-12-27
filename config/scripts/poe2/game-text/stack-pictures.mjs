const LEVEL = / \((?:Level|Tier) \d+\)$/

/** Where the picture of each is, by its English name. Without its level too, when every level of it has
 *  the same one. `pack`: null for an address that is not of the site of the pictures. */
export function stackPictures(listed, pack) {
  const pictures = {}
  const anyLevel = new Map()
  for (const { en: name, image } of listed) {
    const packed = pack(image)
    if (!packed) {
      throw new Error(`${name} has no address the app can write.`)
    }
    if (Object.hasOwn(pictures, name) && pictures[name] !== packed) {
      throw new Error(`Two of the list are called ${name}.`)
    }
    pictures[name] = packed
    const bare = name.replace(LEVEL, '')
    if (bare !== name) {
      anyLevel.set(bare, (anyLevel.get(bare) ?? new Set()).add(packed))
    }
  }
  for (const [bare, [first, another]] of anyLevel) {
    if (!another && !Object.hasOwn(pictures, bare)) {
      pictures[bare] = first
    }
  }
  return pictures
}
