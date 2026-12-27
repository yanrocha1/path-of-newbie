const SLASHES = String.raw`[\\/]+`
/** Any letter of a path: spaces belong to it, and so does the apostrophe of O'Brien. */
const IN_PATH = /^(?:[^"'\x60<>|\r\n:*?]|'(?=\p{L}))*/u
/** After the last slash: a file with its ending, or a word and the capitalised ones that follow it. */
const LAST_PART =
  /^(?:[^"'\x60<>|\r\n:*?\\/]*?\.[\p{L}\p{N}]{1,8}(?![\p{L}\p{N}.])|[^\s"'\x60<>|:*?\\/()\],;]*(?:'\p{L}+)?(?:[ \t](?:d[aeo]s?[ \t])?\p{Lu}[\p{L}'’-]*)*)/u
const ENDS_IN_A_FILE = /\.[\p{L}\p{N}]{1,8}$/u
const NEXT_LINE = /^[ \t]*\r?\n[ \t>|]*/

/** `e/ou` and `23/12` are no folders. */
const SLASH_OF_A_SENTENCE = /^[^\\/]*(?:(?<![\p{L}\p{N}])(?:e|and)[/](?:ou|or)|\d[/]\d)/iu
const SENTENCE_START = String.raw`(?:[AO]s?|E|Eu|Um|Uma|N[ao]s?|Em|Se|S[oó]|J[aá]|A[ií]|Mas|Ele|Ela|Isso|Isto|Essa?|Est[ae]|Ent[aã]o|Quando|Depois|Agora|Tamb[eé]m|N[aã]o|Abri|Uso|Tenho|Meu|Minha|The|It|I|My|When|Then|And|But|This|That|After|Now|If|In|On|No|Not|\p{L}+(?:ei|ou|iu))(?![\p{L}\p{N}])`
/** A folder's name goes on in capitals, unless that is how the next sentence starts. */
const REST_OF_A_NAME = new RegExp(String.raw`^(?:d[aeo]s?[ \t]+)?(?!${SENTENCE_START})\p{Lu}`, 'u')
const FILE_FIRST = /^[^\s"'<>|:*?\\/]+\.[\p{L}\p{N}]{1,8}(?![\p{L}\p{N}.])/u
/** `Joana Prado.pdf`, `da joana.pdf`. */
const LONG_FILE_FIRST = new RegExp(
  String.raw`^(?!${SENTENCE_START})(?:[^\s"'<>|:*?\\/]+[ \t]+){1,8}[^\s"'<>|:*?\\/]+\.(?=\p{N}*\p{L})[\p{L}\p{N}]{1,8}(?![\p{L}\p{N}.])`,
  'u'
)
/** Words that tell what happened, and hardly ever name a file. */
const PROSE =
  /(?<![\p{L}\p{N}])(?:n[aã]o|nada|nunca|eu|ele|ela|é|est[aá]|tem|abre|abri|fecha|trava|some|sumiu|fica|aparece|mostra|funciona|falha|existe|uso|deu|quando|at|not|is|was|does|has|fails?|failed|when|\p{L}+(?:ei|ou|iu))(?![\p{L}\p{N}])/iu
const ENDS_HALFWAY = /[ \t]d[aeo]s?[ \t]*$/iu

const ROOTS = [
  // C:\, \\?\C:\, file:///C:/
  String.raw`(?<![\p{L}\p{N}\\])(?:file:/{2,8})?(?:\\{2,8}[?.]\\+)?\p{L}:${SLASHES}`,
  String.raw`(?<!\p{L})(?:file|smb|s?ftp|ssh|nfs|afp|cifs|webdav|davs?):/{2,8}`,
  // \\server\share and //server/share
  String.raw`(?<![\p{L}\p{N}:\\/])(?:\\{2,8}[\p{L}\p{N}_?.$-]+\\+|//[\p{L}\p{N}_.$-]+/+)`,
  // /Users/somebody/
  String.raw`(?<![\p{L}\p{N}._~\])/\\:-])/(?=[^\s/"'<>]+/)`,
  String.raw`(?<![\p{L}\p{N}])~${SLASHES}`,
  String.raw`(?<![\p{L}\p{N}._~\])/\\:-])\.{1,2}${SLASHES}`,
  String.raw`%\w{1,40}%${SLASHES}`,
  String.raw`\$(?:env:)?\{?(?:env:)?\w{1,40}\}?${SLASHES}`,
  // The start may have been lost on the way.
  String.raw`(?<![\p{L}\p{N}])(?:Users|Usu[aá]rios|Documents and Settings|home|OneDrive|AppData|Desktop|Documents|Documentos|Downloads|Pictures|Imagens|[AÁ]rea de Trabalho)${SLASHES}(?=[\p{L}\p{N}])`,
  // Maria\Documentos\x, but not the app's own app\out\main
  String.raw`(?<![\p{L}\p{N}_.$~\\/-])(?!app[\\/])[\p{L}\p{N}_.$~-]+\\+[\p{L}\p{N}_.$~-]+\\+`
]

export function literally(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
}

/** Finds these folders however they are written: either slash, doubled, any case, as a file address. */
export function pathMatcher(folders: readonly string[]): string | null {
  const written = folders
    .map((folder) =>
      folder
        .normalize('NFC')
        .split(/[\\/]+/)
        .filter(Boolean)
    )
    // A whole disk is not a folder that says anything.
    .filter((segments) => segments.length >= 2)
    .sort((a, b) => b.length - a.length)
    .map((segments) => segments.map(literally).join(SLASHES))
  return written.length > 0
    ? String.raw`(?:file:/{2,8})?(?:\\{2,8}[?.]\\+)?[\\/]*(?:${written.join('|')})(?![\p{L}\p{N}])`
    : null
}

function lineFrom(text: string, start: number): string {
  const end = text.indexOf('\n', start)
  return text.slice(start, end === -1 ? text.length : end)
}

/** Where this line's piece of the path ends: up to its last slash, so no folder stays half-way. */
function endInLine(text: string, start: number): number {
  const line = lineFrom(text, start)
  const reach = IN_PATH.exec(line)![0]
  const folders = Math.max(reach.lastIndexOf('\\'), reach.lastIndexOf('/')) + 1
  return start + folders + LAST_PART.exec(line.slice(folders))![0].length
}

type Piece = { end: number; isLast: boolean }

/** The next line's piece of the path, or null when the path ends in this one. */
function nextPiece(text: string, start: number, end: number): Piece | null {
  const isWhole = ENDS_IN_A_FILE.test(text.slice(Math.max(start, end - 12), end))
  const left = lineFrom(text, end)
  const isLeft = left.trim() !== ''
  // `Contrato da` leaves "da": it is still the path only if the next line goes on with it.
  if (isLeft && (isWhole || IN_PATH.exec(left)![0].length < left.length || PROSE.test(left))) {
    return null
  }
  const lineEnd = end + (isLeft ? left.length : 0)
  const gap = NEXT_LINE.exec(text.slice(lineEnd, lineEnd + 200))?.[0]
  if (!gap) {
    return null
  }
  const next = lineEnd + gap.length
  const line = lineFrom(text, next)
  const reach = IN_PATH.exec(line)![0]
  if (
    reach.includes('\\') ||
    (!isWhole && reach.includes('/') && !SLASH_OF_A_SENTENCE.test(reach))
  ) {
    return !isLeft || !PROSE.test(/^[^\\/]*/.exec(reach)![0])
      ? { end: endInLine(text, next), isLast: false }
      : null
  }
  if (isWhole) {
    return null
  }
  const longFile = LONG_FILE_FIRST.exec(line)?.[0]
  const goesOn =
    FILE_FIRST.test(line) ||
    (longFile !== undefined && !PROSE.test(longFile)) ||
    (isLeft ? ENDS_HALFWAY.test(left) : REST_OF_A_NAME.test(line))
  return goesOn ? { end: next + LAST_PART.exec(line)![0].length, isLast: true } : null
}

/** A path goes on through line breaks: long ones are wrapped by whoever wrote or pasted them. */
function endOfPath(text: string, start: number): number {
  let end = endInLine(text, start)
  for (;;) {
    const piece = nextPiece(text, start, end)
    if (!piece) {
      return end
    }
    end = piece.end
    if (piece.isLast) {
      return end
    }
  }
}

function cutFrom(text: string, roots: RegExp, cut: string): string {
  let clean = ''
  let kept = 0
  roots.lastIndex = 0
  for (let root = roots.exec(text); root; root = roots.exec(text)) {
    clean += text.slice(kept, root.index) + cut
    kept = endOfPath(text, roots.lastIndex)
    roots.lastIndex = kept
  }
  return clean + text.slice(kept)
}

export type PathCutter = (text: string) => string

/** The app's own files keep `app/…:line:column`; every other path goes whole. */
export function createPathCutter(
  known: { appFolders: readonly string[]; folders: readonly string[] },
  cut: string
): PathCutter {
  const app = pathMatcher(known.appFolders)
  const folders = pathMatcher(known.folders)
  const appFolder = app ? new RegExp(app, 'giu') : null
  const inFolders = folders ? new RegExp(`${folders}${SLASHES}`, 'giu') : null
  const alone = folders ? new RegExp(folders, 'giu') : null
  const anywhere = new RegExp(ROOTS.join('|'), 'giu')
  return (text) => {
    let clean = appFolder ? text.replace(appFolder, 'app') : text
    clean = inFolders ? cutFrom(clean, inFolders, cut) : clean
    clean = alone ? clean.replace(alone, cut) : clean
    return cutFrom(clean, anywhere, cut)
  }
}
