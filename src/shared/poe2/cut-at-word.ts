/** The beginning of a text, with no word broken in half unless one alone is longer than all the room. */
export function cutAtWord(text: string, most: number, ending = ''): string {
  if (text.length <= most) {
    return text
  }
  const room = most - ending.length
  const whole = /^[\s\S]*(?=\s)/.exec(text.slice(0, room + 1))?.[0].replace(/[^\p{L}\p{N})]+$/u, '')
  return `${whole || text.slice(0, room)}${ending}`
}
