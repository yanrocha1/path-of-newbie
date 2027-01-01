import { randomUUID } from 'node:crypto'
import { FILTER_NAME, neverSinkReceipt } from '../../../shared/poe2/session-help'
import type { Turn } from '../access/once-per-request'
import { movedLines } from '../neversink/moved-tiers'
import type { LeftBehind } from '../neversink/own-blocks'
import type { NeverSinkWish, Renewed } from '../neversink/carrying'
import { versionIn } from '../neversink/versions'
import { asData } from '../game-files/file-tools'
import type { SessionHelpDesk } from '../session-help/session-help-desk'
import type { FilterToolRunner } from './filter-tools-door'

const WAITS =
  'NOT CHANGED YET. When your answer ends, the player sees a notice above the conversation with a button to accept. Say in one short sentence that it waits there for their yes.'
const WHY_NOT: Readonly<Record<Exclude<Renewed['is'], 'done' | 'waiting' | 'none-sure'>, string>> =
  {
    nothing: 'Nothing was changed: there is no later version known, or nothing to go back to.',
    'not-gotten':
      'Nothing was changed: the new files did not come, or were not whole. It can be tried again later.',
    'no-such-filter': 'Nothing was made: no filter of the player has that name.',
    'not-never-sink':
      "Nothing was made: that filter is not made from NeverSink's, or lost the marks that tell its blocks apart.",
    'no-folder': "Nothing was changed: the game's folder was not found on this PC.",
    taken:
      "Nothing was changed: the app's filter file was changed by hand, and the app leaves it alone.",
    'base-gone': 'Nothing was changed: the filter to go under is gone or did not open.',
    failed: 'Nothing was changed: the file could not be written now.'
  }
const LEFT: Readonly<Record<LeftBehind['why'], string>> = {
  'no-note': 'no note of theirs says it is theirs',
  'no-place': 'its place no longer exists in the new version',
  'too-wide': 'it fits everything',
  'unknown-word': 'the new version does not know'
}
const MOST_LEFT = 6

export function readNeverSinkWish(args: unknown): NeverSinkWish | 'tell' | null {
  if (typeof args !== 'object' || args === null) {
    return null
  }
  const { do: what, filter, ...more } = args as Record<string, unknown>
  if (Object.keys(more).length > 0 || !(filter === undefined || typeof filter === 'string')) {
    return null
  }
  switch (what) {
    case undefined:
    case 'tell':
      return 'tell'
    case 'use_newest':
      return { to: 'newest' }
    case 'go_back':
      return { to: 'back' }
    case 'carry_own_blocks':
      return { to: 'carry', from: filter?.slice(0, 200) ?? null }
    default:
      return null
  }
}

/** Names from the player's file are words of a stranger: one line, and short. */
const quoted = (what: string): string => JSON.stringify(what.slice(0, 60))
const versionOrName = (what: string): string => versionIn(what) ?? quoted(what)

function leftLines(left: readonly LeftBehind[]): string {
  if (left.length === 0) {
    return ''
  }
  const said = left
    .slice(0, MOST_LEFT)
    .map(({ what, why, word }) => `${quoted(what)} (${LEFT[why]}${word ? ` ${quoted(word)}` : ''})`)
  const more = left.length > MOST_LEFT ? ` and ${left.length - MOST_LEFT} more` : ''
  return ` Not taken, tell the player: ${said.join('; ')}${more}.`
}
const RULES_CHANGED =
  " What they changed inside NeverSink's own rules cannot be told apart and does not go along: say so."

export function neverSinkTool(of: {
  readonly desk: Pick<SessionHelpDesk, 'get' | 'aboutNeverSink' | 'wishNeverSink'>
  /** Null when the person has to click. */
  readonly takeTurn: (sessionId: string) => Turn | null
}): FilterToolRunner {
  const { desk } = of

  async function toldInGame(): Promise<string> {
    const { todo, inGame } = (await desk.get()).filter
    return todo === 'choose' || inGame === 'other'
      ? `The game is on another filter: remind them to choose "${FILTER_NAME}" in Options > Game > Item Filter.`
      : 'Remind them, in one sentence, to press reload in the game (Options > Game > Item Filter), or nothing changes there.'
  }

  async function howItIs(): Promise<string> {
    const about = await desk.aboutNeverSink()
    if (!about) {
      return 'The app cannot tell now.'
    }
    const { using, label, newest, offer, before, hasOwnBlocks, moved } = about
    const lines = moved ? movedLines(moved.all) : []
    return [
      using
        ? `Under the app's filter: NeverSink ${using} (${quoted(label)}).`
        : `Under the app's filter: ${label ? quoted(label) : "the app's simple one"}, not a known version of NeverSink's.`,
      newest === null
        ? 'The app does not know the last version yet: it asks once a day.'
        : offer
          ? `The last version is ${newest}: the player can take it with use_newest, only if they ask.`
          : `The last version is ${newest}: nothing later.`,
      ...(moved
        ? [
            `What changed of tier from ${versionOrName(moved.from)} to ${versionOrName(moved.to)}, at the player's level, by the files themselves:`,
            ...(lines.length > 0 ? [asData(lines)] : ['Nothing with a name changed of tier.'])
          ]
        : []),
      ...(hasOwnBlocks
        ? [
            "That filter has blocks of the player's own: the new version comes without them, unless they ask for carry_own_blocks."
          ]
        : []),
      ...(before ? [`go_back returns to ${quoted(before)}.`] : [])
    ].join('\n')
  }

  return async (args, sessionId) => {
    const wish = readNeverSinkWish(args ?? {})
    if (!wish) {
      return { text: 'Nothing was changed: use only the words this tool lists.', ok: false }
    }
    if (!(await desk.get()).filter.on) {
      return {
        text: `The app's item filter is off. The player turns it on in "Ajustes" > "Filtro de itens" ("Settings" > "Item filter").`,
        ok: false
      }
    }
    if (wish === 'tell') {
      return { text: await howItIs(), ok: true }
    }
    const turn = of.takeTurn(sessionId)
    const id = randomUUID()
    const done = await desk.wishNeverSink(wish, turn && id).catch((error: unknown) => {
      turn?.giveBack()
      throw error
    })
    if (done.is !== 'done') {
      turn?.giveBack()
    }
    if (done.is === 'none-sure') {
      return {
        text: `Nothing was made: no block is surely the player's.${leftLines(done.left)}${RULES_CHANGED}`,
        ok: false
      }
    }
    if (done.is !== 'done' && done.is !== 'waiting') {
      return { text: `${WHY_NOT[done.is]} Say it in one short sentence.`, ok: false }
    }
    const { carried } = done
    const blocks = carried
      ? ` ${carried.sure} blocks of theirs go to a new file, and the old file stays as it is.${leftLines(carried.left)}${RULES_CHANGED}`
      : ''
    if (done.is === 'waiting') {
      return { text: `${WAITS}${blocks}`, ok: true }
    }
    const receipt = done.what ? `${neverSinkReceipt(id, done.what)}\n` : ''
    return {
      text: `${receipt}DONE.${blocks} The player sees one line of it here, with a "Desfazer" ("Undo") button. ${await toldInGame()}`,
      ok: true
    }
  }
}
