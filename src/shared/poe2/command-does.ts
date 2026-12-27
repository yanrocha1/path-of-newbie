/** What a command does, read from its own words and never from what the AI says of it. */
export type CommandAct =
  | 'list'
  | 'read'
  | 'make'
  | 'change'
  | 'copy'
  | 'move'
  | 'erase'
  | 'open'
  | 'download'

export type CommandStep = {
  readonly act: CommandAct
  /** The files, folders, programs or site it names. Empty: the folder it runs in. */
  readonly what: readonly string[]
  /** Where a copy, a move or a download ends up. */
  readonly to: string | null
}

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '))

const PROGRAMS: readonly (readonly [CommandAct, ReadonlySet<string>])[] = [
  ['list', words('ls dir get-childitem gci get-item gi test-path')],
  ['read', words('cat type get-content gc head tail select-string sls findstr grep')],
  ['make', words('mkdir md touch')],
  ['change', words('set-content add-content out-file')],
  ['copy', words('cp copy copy-item cpi')],
  ['move', words('mv move move-item mi ren rename-item rni')],
  ['erase', words('rm del erase rd rmdir remove-item ri')],
  ['open', words('start-process invoke-item ii')],
  ['download', words('curl curl.exe wget invoke-webrequest iwr')]
]
/** These only shape what the one before them showed. */
const SHAPES = words(
  'sort-object select-object measure-object format-table ft format-list fl out-string'
)
/** Of these the first word is what to look for, and not a place. */
const LOOKS_FOR = words('select-string sls findstr grep')

/** Options followed by a value that is no place. Any option in none of these lists is not known. */
const WITH_VALUE = words(
  '-filter -include -exclude -encoding -pattern -context -first -last -tail -totalcount -depth -property -value'
)
const WITH_PLACE = words('-path -literalpath -filepath -uri')
const WITH_END = words('-destination -outfile -o --output')
const ALONE = words(
  '-recurse -force -file -directory -name -raw -hidden -descending -unique -line -append -simplematch -casesensitive -usebasicparsing -nonewline -expandproperty'
)
/** Short ones of Linux, letter by letter. */
const LETTERS: Partial<Record<CommandAct, RegExp>> = {
  list: /^-[1aAhlrRStF]+$/,
  read: /^-[bcEFhHiIlnorRvwx]+$/,
  make: /^-p$/,
  copy: /^-[aprRfv]+$/,
  move: /^-[fv]+$/,
  erase: /^-[rRfdv]+$/,
  download: /^-[fLsS]+$/
}
const OF_CMD = /^\/[a-z](?::[a-z-]+)?$/i
/** To the others, `/c` is the whole disk and not an option. */
const TAKES_OF_CMD = words('dir del erase rd copy move ren findstr')

/** With any of these a command works something out, writes elsewhere or runs what is not in sight. */
const HIDES = /[`$^&<>(){}%#@!⟨⟩“”„‘’‚‛–—―]|[^\S \t]/
const KNOWN_FOLDER = /\$(?:env:(?:USERPROFILE|APPDATA|LOCALAPPDATA|PUBLIC)|HOME)(?=[\\/"\s]|$)/gi

/** These run whatever they are given. */
const RUNS_ANYTHING =
  /(?:^|[\\/])(?:cmd|powershell|pwsh|bash|sh|wsl|wscript|cscript|mshta|rundll32|regsvr32|msiexec|python\w*|node|java\w*)(?:\.exe)?$|\.(?:bat|cmd|ps1|vbs|js|jse|wsf|hta|msi|reg|scr|lnk|py|sh)$/i

/** Null when a quote is glued to something or left open. */
function split(part: string): readonly { text: string; isQuoted: boolean }[] | null {
  const found: { text: string; isQuoted: boolean }[] = []
  const word = /\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))(?=\s|$)/y
  let end = 0
  while (end < part.length) {
    word.lastIndex = end
    const [all, double, single, bare] = word.exec(part) ?? []
    if (all === undefined) {
      return null
    }
    found.push({ text: double ?? single ?? bare ?? '', isQuoted: bare === undefined })
    end = word.lastIndex
  }
  return found
}

function stepOf(part: string): CommandStep | 'shape' | null {
  const [program, ...rest] = split(part) ?? []
  if (!program || program.isQuoted) {
    return null
  }
  const name = program.text.toLowerCase()
  const isShape = SHAPES.has(name)
  const act = PROGRAMS.find(([, names]) => names.has(name))?.[0]
  if (!act && !isShape) {
    return null
  }
  const what: string[] = []
  let to: string | null = null
  let looksFor = LOOKS_FOR.has(name)
  for (let at = 0; at < rest.length; at += 1) {
    const { text, isQuoted } = rest[at]!
    const option = text.toLowerCase()
    if (isQuoted || !text.startsWith('-')) {
      if (!isQuoted && OF_CMD.test(text)) {
        if (!TAKES_OF_CMD.has(name)) {
          return null
        }
        continue
      }
      if (looksFor) {
        looksFor = false
      } else {
        what.push(text)
      }
      continue
    }
    const isCount = option === '-n' && (name === 'head' || name === 'tail')
    if (ALONE.has(option) || (act && LETTERS[act]?.test(text) && !isCount)) {
      continue
    }
    const next = rest[at + 1]?.text
    if (next === undefined) {
      return null
    }
    if (WITH_VALUE.has(option) || isCount) {
      looksFor &&= option !== '-pattern'
    } else if (WITH_PLACE.has(option)) {
      what.push(next)
    } else if (WITH_END.has(option)) {
      to = next
    } else {
      return null
    }
    at += 1
  }
  if (isShape || !act) {
    return 'shape'
  }
  return whole({ act, what, to })
}

/** What a step must name to be told, each in its place. */
function whole(step: CommandStep): CommandStep | null {
  const { act, what, to } = step
  switch (act) {
    case 'list':
    case 'read':
      return to === null ? step : null
    case 'copy':
    case 'move':
      return to === null
        ? what.length === 2
          ? { act, what: what.slice(0, 1), to: what[1]! }
          : null
        : what.length > 0
          ? step
          : null
    case 'change':
      // The words to write may come without an option of their own.
      return what.length > 0 && to === null ? { act, what: what.slice(0, 1), to } : null
    case 'open':
      return what.length === 1 && to === null && !RUNS_ANYTHING.test(what[0]!) ? step : null
    case 'download':
      return what.length === 1 && /^https?:\/\/[^\s@]+$/i.test(what[0]!) ? step : null
    case 'make':
    case 'erase':
      return what.length > 0 && to === null ? step : null
  }
}

const MOST_STEPS = 3

/** The steps of a command, in order, or null when any part of it is not surely known: half of the
 *  truth about a command would be worse than none. */
export function commandDoes(command: string): readonly CommandStep[] | null {
  const text = command.trim().replace(/\s*&&\s*/g, ' ; ')
  if (text.length > 1000 || HIDES.test(text.replace(KNOWN_FOLDER, '~'))) {
    return null
  }
  const steps: CommandStep[] = []
  for (const line of text.split(';')) {
    const [first, ...piped] = line.split('|').map((part) => stepOf(part.trim()))
    if (!first || first === 'shape') {
      return null
    }
    steps.push(first)
    for (const each of piped) {
      if (each === null) {
        return null
      }
      // What comes through the pipe names the places, so only what looks through it is known.
      if (each !== 'shape') {
        if (each.act !== 'read' || each.what.length > 0 || first.act !== 'read') {
          return null
        }
      }
    }
  }
  return steps.length <= MOST_STEPS ? steps : null
}
