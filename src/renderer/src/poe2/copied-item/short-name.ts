/** Its own name is enough, and the base follows it. Files brought from a site often call every piece
 *  just “Item”. */
export function shortName(name: string): string {
  const [own, base] = name.split(', ')
  return own === 'Item' && base ? base : own
}
