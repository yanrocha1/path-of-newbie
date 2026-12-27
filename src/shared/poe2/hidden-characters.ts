/** Characters no one sees on the screen, which can carry an order the person would never notice. */
const HIDDEN = /\p{Default_Ignorable_Code_Point}|\p{Bidi_Control}|[\u{E0000}-\u{E0FFF}]/gu
// oxlint-disable-next-line no-control-regex -- control characters are exactly what is removed.
const CONTROLS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g

export function withoutHiddenCharacters(text: string): string {
  return text.replace(HIDDEN, '').replace(CONTROLS, '')
}
