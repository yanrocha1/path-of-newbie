import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'
import { buildSummary } from '../../../shared/poe2/build/build-summary'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { getCrashBreadcrumbSnapshot } from '../../crash-reporting/breadcrumbs/crash-breadcrumb-store'
import { CrashReportStore } from '../../crash-reporting/reports/crash-report-store'
import { collectDiagnosticBundle } from '../../observability/index'
import type { Poe2BuildStore } from '../build/build-store'
import { readNickname } from '../companion-folder'
import { readAvailableMemoryBytes } from '../engine/pob-engine-guard'
import { errorsInCrashes, errorsInDiagnostics, type ReportError } from './report-errors'
import type { ReportIdentity } from './report-redaction'
import type { ReportFacts } from './report-text'

/** Where the app keeps the player's choices, the nickname among them. */
const COMPANION_FOLDER_NAME = 'floating-workspace'
const LOOKBACK_MINUTES = 24 * 60
/** Reading a long record stops the app for a moment, so asking again right away reads nothing. */
const ERRORS_STAY_FRESH_MS = 15_000

function systemName(): string {
  const name = process.platform === 'darwin' ? 'macOS' : os.version()
  const version = process.platform === 'darwin' ? process.getSystemVersion() : os.release()
  return `${name} (${version}, ${process.arch})`
}

let lastRead: { at: number; errors: Promise<ReportError[]> } | null = null

function recentErrors(): Promise<ReportError[]> {
  const now = performance.now()
  if (!lastRead || now - lastRead.at > ERRORS_STAY_FRESH_MS) {
    lastRead = { at: now, errors: localErrors() }
  }
  return lastRead.errors
}

/** Reads Orca's local diagnostics. Its upload is another function, which this app never calls. */
async function localErrors(): Promise<ReportError[]> {
  const fromFile = await collectDiagnosticBundle({
    appVersion: POE2_APP_IDENTITY.version,
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    orcaChannel: 'stable',
    lookbackMinutes: LOOKBACK_MINUTES
  }).then(
    ({ payload }) => errorsInDiagnostics(payload),
    () => null
  )
  if (fromFile) {
    return fromFile
  }
  const kept = getCrashBreadcrumbSnapshot().map((crumb) =>
    JSON.stringify({
      endTimeUnixNano: String(Date.parse(crumb.createdAt) * 1e6),
      attributes: { 'breadcrumb.name': crumb.name, 'breadcrumb.data': crumb.data }
    })
  )
  return errorsInDiagnostics(kept.join('\n'))
}

/** A report that lacks one of its parts still helps, so no part may stop the others. */
export async function collectReportFacts(
  builds: Pick<Poe2BuildStore, 'getCurrent'> | null
): Promise<ReportFacts> {
  const [errors, crashes, build] = await Promise.all([
    recentErrors(),
    CrashReportStore.fromUserData()
      .listRecent()
      .catch(() => []),
    Promise.resolve(builds?.getCurrent() ?? null).catch(() => null)
  ])
  const usedKilobytes = app
    .getAppMetrics()
    .reduce((total, { memory }) => total + memory.workingSetSize, 0)
  return {
    now: new Date(),
    version: POE2_APP_IDENTITY.version,
    system: systemName(),
    memoryBytes: {
      total: os.totalmem(),
      free: readAvailableMemoryBytes(),
      app: usedKilobytes * 1024
    },
    errors: [...errors, ...errorsInCrashes(crashes)],
    build: build ? buildSummary(build) : null
  }
}

/** What people call an account by its use or its AI. Cutting these would eat the report. */
const SAYS_NOTHING = new Set(
  'account ai backup casa chatgpt claude codex conta free gratis grátis home ia main max nova old openai outra pago paid pessoal personal plano plus principal pro reserva secundaria secundária segunda test teste trabalho velha work'.split(
    ' '
  )
)

function personIn(accountNickname: string): string {
  return accountNickname
    .split(/\s+/)
    .filter((word) => !SAYS_NOTHING.has(word.normalize('NFC').toLowerCase()))
    .join(' ')
}

/** `accountNicknames` are the names the person gave the saved accounts. */
export async function readReportIdentity(
  accountNicknames: readonly string[] = []
): Promise<ReportIdentity> {
  const home = app.getPath('home')
  const nickname = await readNickname(path.join(app.getPath('userData'), COMPANION_FOLDER_NAME))
  const folders = [
    home,
    os.homedir(),
    process.env.USERPROFILE,
    process.env.HOME,
    app.getPath('userData'),
    app.getPath('temp'),
    os.tmpdir()
  ]
  const names = [
    path.basename(home),
    path.basename(os.homedir()),
    process.env.USERNAME,
    process.env.USER,
    process.env.LOGNAME,
    os.hostname(),
    process.env.COMPUTERNAME,
    process.env.USERDOMAIN
  ]
  const known = (value: string | undefined): value is string => Boolean(value)
  return {
    appFolders: [app.getAppPath()],
    folders: folders.filter(known),
    names: [...names, accountName(), nickname, ...accountNicknames.map(personIn)].filter(known)
  }
}

function accountName(): string | undefined {
  try {
    return os.userInfo().username
  } catch {
    return undefined
  }
}
