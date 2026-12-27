import { tmpdir } from 'node:os'
import path from 'node:path'
import { withoutVariables, type ProtectedPlaces } from './protected-places'
import { putTogether, withPlainVariables } from './spelled-out'

const ASSIGNS =
  /(^|[\s;&|({])((?:export\s+|local\s+|readonly\s+|set\s+)?\$?(?:script:|global:|local:)?([a-z_]\w*)\s*=\s*)(\$\((?:[^()]|\([^()]*\))*\)|`[^`]*`|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|join-path\s+[^;\n|]+|new-temporaryfile\b|\[(?:system\.)?io\.path\]::get\w+\(\)|"[^"]*"|'[^']*'|[^\s;&|()]+)/gi

const quoteless = (text: string): string => text.replace(/^["']|["']$/g, '')

/** A new folder or file the shell itself makes, whose name nobody can choose. */
function isTemporary(made: string): boolean {
  const inner = made.replace(/^"?(?:\$\(|`|\()|(?:\)|`)"?$/g, '').trim()
  return (
    /^mktemp(?:\s+(?:-[dqtu]+|--directory|--quiet|(?:\/tmp\/)?[\w.-]+))*$/i.test(inner) ||
    /^new-temporaryfile$/i.test(inner) ||
    /^\[(?:system\.)?io\.path\]::get(?:temppath|tempfilename)(?:\(\))?$/i.test(inner)
  )
}

/** `$d = ~/x; cat $d/y` told as `cat ~/x/y`, in the order it is written. What cannot be worked out
 *  stays with its own name. */
export function withValues(
  command: string,
  places: ProtectedPlaces
): { readonly text: string; readonly temporary: string } {
  const temporary = path.join(places.env?.TEMP ?? tmpdir(), 'made-now')
  const values = new Map<string, string>()
  const put = (text: string): string =>
    text.replace(
      /\$\{(\w+)\}|\$([a-z_]\w*)|%(\w+)%/gi,
      (all, a?: string, b?: string, c?: string) =>
        values.get((a ?? b ?? c ?? '').toLowerCase()) ?? all
    )
  const direct = withPlainVariables(command)
    .replace(/"?\$\(mktemp(?:\s+(?:-[dqtu]+|--directory|--quiet))*\)"?/gi, () => `"${temporary}"`)
    .replace(/\(\[(?:system\.)?io\.path\]::gettemppath\(\)\)/gi, () => `"${temporary}"`)
  let text = ''
  let begins = 0
  for (const found of direct.matchAll(ASSIGNS)) {
    const [all, before = '', head = '', name = '', made = ''] = found
    text += put(direct.slice(begins, found.index))
    begins = found.index + all.length
    const joined = /^\(?join-path\s+(?:-path\s+)?("[^"]*"|\S+)/i.exec(made)?.[1]
    const isPlain = !/^[$`(]|^join-path/i.test(made) || /^\$(?:env:)?[\w{}]+/i.test(made)
    const value = isTemporary(made) ? temporary : isPlain ? quoteless(put(made)) : null
    const whole =
      joined && /^"([^"$`%]*)"$/.exec(putTogether(withoutVariables(put(made), places)))?.[1]
    const folder = joined && (whole || `${quoteless(put(joined))}/made-now`)
    if (value !== null || folder) {
      values.set(name.toLowerCase(), value ?? folder ?? '')
    } else {
      values.delete(name.toLowerCase())
    }
    text += `${before}${head}${value === null ? put(made) : `"${value}"`}`
  }
  return { text: text + put(direct.slice(begins)), temporary }
}

const LETTERS = /(?<![\w+/=])[a-z0-9+/]{12,}={0,2}(?![\w+/=])/gi
const UNDOES = /frombase64string|b64decode|base64['"\s)]|\batob\b|\bcertutil\b/i

/** What a command wrote in letters nobody reads, told in words. A build's code is not words. */
export function hiddenTexts(command: string): string[] {
  if (!UNDOES.test(command)) {
    return []
  }
  return (command.match(LETTERS) ?? []).flatMap((code) => {
    const bytes = Buffer.from(code, 'base64')
    return [bytes.toString('utf8'), bytes.toString('utf16le')].filter(
      // oxlint-disable-next-line no-control-regex -- readable text has none of these
      (text) => text.length > 3 && /^[^\0-\x08\x0E-\x1F\uFFFD]+$/.test(text)
    )
  })
}

/** Whether these letters are a script: PowerShell takes it in two bytes each, one of them empty. */
const isScript = (code: string): boolean =>
  Buffer.from(code, 'base64').some((byte, at) => at % 2 === 1 && byte === 0)

/** A command whose words are hidden from the person who has to allow it. */
export function hidesItsWords(command: string): boolean {
  const coded = [
    ...command.matchAll(/["']?[-/]["']?e["'a-z^`]*\s+["']?([a-z0-9+/]{8,}={0,2})/gi)
  ].some(([, code = '']) => isScript(code))
  return (
    (/\b(powershell|pwsh)\b/i.test(command) && coded) ||
    // To read a build's code is one thing; to run what comes out of it is another.
    (/frombase64string|\bcertutil\b.*-decode|base64\s+(-d|--decode)|b64decode/i.test(command) &&
      /\biex\b|invoke-expression|scriptblock|\[(system\.)?reflection|assembly\]|start-process|\|\s*(ba|z)?sh\b|\beval\b|\bexec\s*\(|os\.system|subprocess/i.test(
        command
      ))
  )
}
