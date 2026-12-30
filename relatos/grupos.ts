// Puts together the reports that tell the same thing. All it reads was written by strangers: it is
// compared and counted, never obeyed.
import { createHash } from 'node:crypto'
import { REPORT_WORDS } from '../src/main/poe2/report/report-words.ts'
import { LONGEST_ERROR, type SentAbout } from '../src/shared/poe2/report/sent-report.ts'

export type About = Omit<SentAbout, 'lock' | 'kind'> & { kind: SentAbout['kind'] | null }
export type Read = { id: string; at: number; about: About }
export type Group = { code: string; about: About; reports: Read[] }

const lineOf = (text: string, label: string): string | null =>
  text
    .split('\n')
    .find((line) => line.startsWith(`${label}: `))
    ?.slice(label.length + 2)
    .trim() ?? null

/** The apps up to 0.12.1 send only the text. */
export function aboutOfText(text: string): About {
  const words = Object.values(REPORT_WORDS).find((one) => lineOf(text, one.version))
  if (!words) {
    return { kind: null, screen: null, version: null, error: null }
  }
  const screen = lineOf(text, words.screen)
  const failures = text.split(`\n${words.errors.toUpperCase()}\n`).at(1)?.split('\n')[0] ?? ''
  const error = /^\[[^\]]*\] (.+)$/.exec(failures)?.[1]?.slice(0, LONGEST_ERROR) ?? null
  return {
    kind: null,
    screen: Object.entries(words.screens).find(([, name]) => name === screen)?.[0] ?? null,
    version: lineOf(text, words.version),
    error
  }
}

/** The same failure tells other numbers each time. Without an error, the kind keeps ideas apart. */
function keyOf({ kind, screen, version, error }: About): string {
  const same = error?.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim() ?? null
  return JSON.stringify([same ?? `(${kind})`, version, screen])
}

export function grouped(reports: readonly Read[]): Group[] {
  const groups = new Map<string, Group>()
  for (const report of reports.toSorted((a, b) => b.at - a.at)) {
    const key = keyOf(report.about)
    const code = `g${createHash('sha256').update(key).digest('hex').slice(0, 8)}`
    const group = groups.get(code) ?? { code, about: report.about, reports: [] }
    group.reports.push(report)
    groups.set(code, group)
  }
  return [...groups.values()].toSorted((a, b) => b.reports.length - a.reports.length)
}
