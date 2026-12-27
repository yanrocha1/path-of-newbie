import {
  isToolCallBlock,
  type NativeChatBlock,
  type NativeChatToolCallBlock,
  type NativeChatToolResultBlock
} from '../native-chat/native-chat-types'
import {
  atlasTool,
  attachmentTool,
  buildTool,
  documentTool,
  filterTool,
  givesTradeLinks,
  jewelTool,
  notebookTool,
  tradeTool
} from './app-tools'
import { isSaidShown, offerIn, shownNumbersIn, type NumbersTable } from './build-tools'
import { filesRead, gameFileTool } from './game-files'
import { documentIn, type DocumentReceipt } from './documents/kept-document'
import { filterChangeIn, type FilterReceipt } from './session-help/filter-receipt'
import { neverSinkChangeIn, type NeverSinkReceipt } from './session-help/never-sink'
import { jewelChangeIn, type JewelReceipt } from './live/jewel-receipt'
import { routeIn } from './atlas-tools/route-receipt'
import { isDoneIn, toUseIn } from './use-build'
import { tradeOffersIn, type TradeOffer } from './trade-tools/link-receipt'

const isOurs = (call: NativeChatToolCallBlock): boolean =>
  gameFileTool(call.name) !== null ||
  attachmentTool(call.name) !== null ||
  buildTool(call.name) !== null ||
  atlasTool(call.name) !== null ||
  filterTool(call.name) !== null ||
  jewelTool(call.name) !== null ||
  documentTool(call.name) !== null ||
  notebookTool(call.name) !== null ||
  tradeTool(call.name) !== null

const isResult = (block: NativeChatBlock): block is NativeChatToolResultBlock =>
  block.type === 'tool-result'

export type FilesReadInRun = {
  files: string[]
  listed: boolean
  /** What the app calculated and the person asked to see, in order. */
  tables: NumbersTable[]
  /** The builds it offers the person to keep. */
  offers: string[]
  /** The builds to put in use, or put in use, from here. */
  uses: string[]
  /** The Atlas routes made here. */
  routes: string[]
  /** The pages made or changed here, each once. */
  documents: DocumentReceipt[]
  /** What was changed in the filter from here, at once. */
  filters: FilterReceipt[]
  /** The same, of the version under it. */
  versions: NeverSinkReceipt[]
  /** What was done with their jewels, or waits for their yes. */
  jewels: JewelReceipt[]
  /** Of `uses` and `routes`, those put in use at once. */
  done: string[]
  /** The links to the trade site, in order. */
  trade: TradeOffer[]
  /** The AI is looking for items on sale and has no answer yet. */
  searching: boolean
  /** The steps left for Orca's own row, such as a web search. */
  rest: NativeChatBlock[]
}

/** Sorts one run of steps: what was read in our tools' answers, and every other step. */
export function filesReadIn(blocks: readonly NativeChatBlock[]): FilesReadInRun {
  const files = new Set<string>()
  let listed = false
  const tables: NumbersTable[] = []
  const offers: string[] = []
  const uses: string[] = []
  const routes: string[] = []
  const filters: FilterReceipt[] = []
  const versions: NeverSinkReceipt[] = []
  const jewels: JewelReceipt[] = []
  const done: string[] = []
  const documents = new Map<string, DocumentReceipt>()
  const trade = new Map<string, TradeOffer>()
  let unanswered = 0
  const rest: NativeChatBlock[] = []
  let last: NativeChatToolCallBlock | null = null
  for (const block of blocks) {
    if (isToolCallBlock(block)) {
      last = block
      unanswered += tradeTool(block.name) === null ? 0 : 1
      if (!isOurs(block)) {
        rest.push(block)
      }
      continue
    }
    const { callId } = isResult(block) ? block : {}
    const call = isResult(block)
      ? callId === undefined
        ? last
        : blocks.filter(isToolCallBlock).find((each) => each.callId === callId)
      : null
    if (!isResult(block) || !call || !isOurs(call)) {
      rest.push(block)
      continue
    }
    // What it notes is only seen in the notebook.
    if (notebookTool(call.name) !== null) {
      continue
    }
    if (filterTool(call.name) !== null) {
      const change = filterChangeIn(block.output)
      filters.push(...(change ? [change] : []))
      const version = neverSinkChangeIn(block.output)
      versions.push(...(version ? [version] : []))
      continue
    }
    if (jewelTool(call.name) !== null) {
      const change = jewelChangeIn(block.output)
      jewels.push(...(change ? [change] : []))
      continue
    }
    if (documentTool(call.name) !== null) {
      const made = documentIn(block.output)
      if (made) {
        // The place is of the first writing, the name of the last.
        documents.set(made.id, { ...made, stamp: documents.get(made.id)?.stamp ?? made.stamp })
      }
      continue
    }
    if (atlasTool(call.name) !== null) {
      const route = routeIn(block.output)
      routes.push(...(route ? [route] : []))
      done.push(...(route && isDoneIn(block.output, route) ? [route] : []))
      continue
    }
    if (buildTool(call.name) !== null || tradeTool(call.name) !== null) {
      const offer = offerIn(block.output)
      const toUse = offer ? null : toUseIn(block.output)
      const table = offer || toUse ? null : shownNumbersIn(block.output)
      uses.push(...(toUse ? [toUse] : []))
      done.push(...(toUse && isDoneIn(block.output, toUse) ? [toUse] : []))
      offers.push(...(offer ? [offer] : []))
      tables.push(...(table ? [table] : []))
      // What goes to the shopping list comes with its link too.
      if (givesTradeLinks(call.name)) {
        tradeOffersIn(block.output).forEach((one) => trade.set(one.link, one))
      }
      unanswered -= tradeTool(call.name) === null ? 0 : 1
      continue
    }
    const names = filesRead(block.output)
    listed ||= names?.length === 0
    names?.forEach((name) => files.add(name))
  }
  return {
    files: [...files],
    listed,
    tables,
    offers,
    uses,
    routes,
    documents: [...documents.values()],
    filters,
    versions,
    jewels,
    done,
    trade: [...trade.values()],
    searching: unanswered > 0,
    rest
  }
}

/** Whether a row must stay in sight when its turn folds: the person always sees what was read, what was
 *  compared, what they may keep, and the links to what they may buy. */
export function tellsFilesRead(blocks: readonly NativeChatBlock[]): boolean {
  const {
    files,
    listed,
    tables,
    offers,
    uses,
    routes,
    documents,
    filters,
    versions,
    jewels,
    trade
  } = filesReadIn(blocks)
  return (
    files.length > 0 ||
    listed ||
    offers.length > 0 ||
    uses.length > 0 ||
    routes.length > 0 ||
    documents.length > 0 ||
    filters.length > 0 ||
    versions.length > 0 ||
    jewels.length > 0 ||
    trade.length > 0 ||
    tables.some(({ options }) => options.length > 0) ||
    // The numbers of one build alone are drawn now only for who is to see them.
    (tables.length > 0 && blocks.some((block) => isResult(block) && isSaidShown(block.output)))
  )
}
