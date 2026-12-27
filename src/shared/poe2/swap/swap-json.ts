/** The JSON object that begins the text, as far as it goes, and the answer's words after it. */
export function objectIn(text: string): { readonly json: string; readonly words: string } {
  let depth = 0
  let inText = false
  let isValue = false
  let at = 0
  for (; at < text.length; at += 1) {
    const letter = text[at]!
    if (inText) {
      if (letter === '\\' && text[at + 1] !== '\n') {
        at += 1
      } else if (letter === '"' || letter === '\n') {
        // A text cut short ends with its line.
        inText = false
      }
      continue
    }
    if (/[\d.-]/.test(letter) ? !isValue : !/[\s{}[\],:"]/.test(letter)) {
      break
    }
    isValue = letter === ':' || (isValue && /[\s\d.-]/.test(letter))
    inText = letter === '"'
    if (letter === '{' || letter === '[') {
      depth += 1
    } else if (letter === '}' || letter === ']') {
      depth -= 1
      if (depth === 0) {
        at += 1
        break
      }
    }
  }
  const words = text.slice(at).replace(/^[ \t]*\n/, '')
  // The block's own end, cut short.
  return { json: text.slice(0, at), words: /^\s*(?:`+|~+)\s*$/.test(words) ? '' : words }
}

export function isJson(text: string): boolean {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}
