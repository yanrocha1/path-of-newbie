import { sanitizeCrashReportString } from '../../../shared/crash-reporting/crash-report-redaction'
import { redactString } from '../../../shared/observability/redactor'
import { cutGameNames, gameNames } from './report-accounts'
import { cutEmails, cutNetworkAddresses, hostsOnly } from './report-addresses'
import { createBuildKeeper, withoutMarks } from './report-builds'
import { createNameCutter } from './report-names'
import { cutPersonalNumbers } from './report-numbers'
import { createPathCutter } from './report-paths'
import { cutSecrets } from './report-secrets'

/** What identifies this person on this computer, so it can be found and cut. */
export type ReportIdentity = {
  /** Where the app is installed: its own files keep their name and line. */
  appFolders: readonly string[]
  /** The person's folders. */
  folders: readonly string[]
  /** User name, home folder name, computer name, and the nickname they gave the app. */
  names: readonly string[]
}

export type ReportRedactor = (text: string) => string

export const CUT = '[***]'
const LONG = Number.MAX_SAFE_INTEGER

const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g
// oxlint-disable-next-line no-control-regex -- terminal colours and control bytes can split a name
const CONTROL = /\u001b\[[0-9;?]*[A-Za-z]|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g
/** Endless runs mean nothing and cost the most to search. */
const ENDLESS = /([\\/\s._:@'"-])\1{8,}/g

/** `Jo%C3%A3o` and `Jo\u00e3o` are João too. */
function decoded(text: string): string {
  return text
    .replace(/(?:%[0-9a-f]{2})+/gi, (bytes) => {
      try {
        return decodeURIComponent(bytes)
      } catch {
        return bytes
      }
    })
    .replace(/\\u00([a-f][0-9a-f])/gi, (_match, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16))
    )
    .replace(/&#(?:x([0-9a-f]{2,4})|(\d{2,5}));/gi, (_match, hex?: string, decimal?: string) =>
      String.fromCharCode(hex ? Number.parseInt(hex, 16) : Number(decimal))
    )
}

function plain(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL, '')
    .replace(INVISIBLE, '')
    .replace(ENDLESS, (run) => run.slice(0, 8))
}

/** One redactor for the whole report: `texts` is everything it will hold, and `buildCode` what is
 *  written where a build's code was. */
export function createReportRedactor(
  identity: ReportIdentity,
  texts: readonly string[] = [],
  buildCode = '[código de build]'
): ReportRedactor {
  const cutPaths = createPathCutter(identity, CUT)
  const cutPerson = createNameCutter(identity.names, CUT)
  const players = new Set(texts.flatMap((text) => gameNames(plain(decoded(decoded(plain(text)))))))
  const cutPlayers = createNameCutter([...players], CUT)
  return (text) => {
    const builds = createBuildKeeper(buildCode)
    // Addresses go first: decoded, their spaces would hide where they end.
    let clean = hostsOnly(builds.hide(withoutMarks(plain(text))))
    clean = hostsOnly(builds.hide(plain(decoded(decoded(clean)))))
    clean = cutGameNames(cutPersonalNumbers(cutSecrets(cutPaths(clean), CUT), CUT), CUT)
    clean = redactString(sanitizeCrashReportString(clean, LONG), 'client')
    clean = cutNetworkAddresses(cutEmails(clean, CUT), CUT)
    const cutNames = (named: string): string => cutPlayers(cutPerson(named))
    return builds.show(cutNames(clean).replace(/\[redacted[^\]\r\n]*\]/g, CUT), cutNames)
  }
}
