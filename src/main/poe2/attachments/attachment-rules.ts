import { withoutHiddenCharacters } from '../../../shared/poe2/hidden-characters'
import { PRIVATE_NAMES } from '../access/protected-list'
import { mayShowText } from '../game-files/file-rules'

/** Names people and programs give to logins, whatever the ending. */
const LOGIN_NAMES = [
  /(^|[^a-z])(passwords?|passwd|senhas?|credentials?|credenciais|cookies?|private.?key|chave.?privada|recovery.?codes?|backup.?codes?|codigos? de (?:recuperacao|backup)|seed.?phrase|bitwarden|1password|lastpass|keepass(?:xc)?|2fa|poesessid)([^a-z]|$)/i,
  /^settings.*\.xml$/i,
  /(account|login|token|secret|segredo|session|wallet).*\.(txt|xml|json|csv|ini|cfg|conf|ya?ml)$/i
]

/** A line such as "senha: …", in notes with any name. */
const PASSWORD_LINE =
  /^[^\S\n]{0,9}(?:[-*•][^\S\n]{0,9})?(?:minha |my )?(?:senha|password|passwd|pwd)(?: [^\s:=]{1,20}){0,3}[^\S\n]{0,9}[:=][^\S\n]{0,9}\S/im

export function isPrivateAttachment(name: string): boolean {
  const plain = withoutHiddenCharacters(name)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase()
  return [...PRIVATE_NAMES, ...LOGIN_NAMES].some((rule) => rule.test(plain))
}

export const isPdf = (bytes: Uint8Array): boolean =>
  Buffer.from(bytes.subarray(0, 1024)).includes('%PDF-')

export const isPage = (name: string): boolean => /\.x?html?$/i.test(name)

/** A few of these in a page of text are noise; more, and it is not text. */
// oxlint-disable-next-line no-control-regex -- the marks of a file that is not text.
const NOT_TEXT = /[\u0000-\u0008\u000E-\u001A\u001C-\u001F]/

/** The words of a text file as Windows may have saved it; null for anything else. */
export function textIn(bytes: Uint8Array): string | null {
  const [first, second] = bytes
  const wide =
    first === 0xff && second === 0xfe
      ? 'utf-16le'
      : first === 0xfe && second === 0xff
        ? 'utf-16be'
        : null
  let text: string
  if (wide) {
    text = new TextDecoder(wide).decode(bytes)
  } else {
    if (NOT_TEXT.test(Buffer.from(bytes.subarray(0, 64 * 1024)).toString('latin1'))) {
      return null
    }
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      // Notepad's "ANSI", still common in Portuguese.
      text = new TextDecoder('windows-1252').decode(bytes)
    }
  }
  return NOT_TEXT.test(text) ? null : text
}

/** Text as the AI gets it, so that invisible characters cannot split a private word. */
export const shownText = (text: string): string =>
  withoutHiddenCharacters(text.replace(/\r\n?/g, '\n'))

export const isPrivateText = (name: string, text: string): boolean =>
  !mayShowText([name], shownText(text)) || PASSWORD_LINE.test(shownText(text))
