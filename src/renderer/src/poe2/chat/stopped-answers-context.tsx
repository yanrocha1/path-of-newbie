import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { rowsBesideStreamedText } from '../../../../shared/agent-session/view/structured-agent-session-streamed-text-rows'
import type { DocumentReceipt } from '../../../../shared/poe2/documents'
import {
  documentPlaces,
  type DocumentPlaces
} from '../../../../shared/poe2/documents/documents-under-answers'
import {
  newestAtlasAnswer,
  type NewestAtlasAnswer
} from '../../../../shared/poe2/newest-atlas-answer'
import type { TradeOffer } from '../../../../shared/poe2/trade-tools/link-receipt'
import {
  offersUnderAnswers,
  type OffersUnderAnswer
} from '../../../../shared/poe2/trade-tools/offers-under-answers'
import { stoppedAnswers } from '../../../../shared/poe2/stopped-answers'

const NO_ITEMS: readonly AgentJournalRenderItem[] = []
const StoppedAnswers = createContext<ReadonlySet<string>>(new Set())
const TradeLinks = createContext<ReadonlyMap<string, readonly TradeOffer[]>>(new Map())
const Pages = createContext<DocumentPlaces>({ under: [], loose: [] })
const NewestAtlasSteps = createContext<NewestAtlasAnswer | null>(null)

/** Around a conversation: which of its answers were interrupted, what each links to on the
 *  trade site, and the last with Atlas steps. */
export function StoppedAnswersProvider(props: {
  items: readonly AgentJournalRenderItem[] | undefined
  children: ReactNode
}): React.JSX.Element {
  const rows = rowsBesideStreamedText(props.items ?? NO_ITEMS)
  // As text, so a new row in the conversation does not draw every answer again.
  const ids = useMemo(() => JSON.stringify([...stoppedAnswers(rows)]), [rows])
  const stopped = useMemo(() => new Set<string>(JSON.parse(ids)), [ids])
  const links = useMemo(() => JSON.stringify(offersUnderAnswers(rows)), [rows])
  const linked = useMemo(() => new Map(JSON.parse(links) as OffersUnderAnswer[]), [links])
  const places = useMemo(() => JSON.stringify(documentPlaces(rows)), [rows])
  const pages = useMemo<DocumentPlaces>(() => JSON.parse(places), [places])
  const { id = null, at = 0 } =
    useMemo(() => newestAtlasAnswer(rows, stopped), [rows, stopped]) ?? {}
  const newest = useMemo(() => (id === null ? null : { id, at }), [id, at])
  return (
    <StoppedAnswers value={stopped}>
      <TradeLinks value={linked}>
        <NewestAtlasSteps value={newest}>
          <Pages value={pages}>{props.children}</Pages>
        </NewestAtlasSteps>
      </TradeLinks>
    </StoppedAnswers>
  )
}

export function useStoppedAnswers(): ReadonlySet<string> {
  return useContext(StoppedAnswers)
}

export function useAnswerStopped(answerId: string): boolean {
  return useStoppedAnswers().has(answerId)
}

const NO_OFFERS: readonly TradeOffer[] = []

export function useOffersUnder(answerId: string): readonly TradeOffer[] {
  return useContext(TradeLinks).get(answerId) ?? NO_OFFERS
}

/** Those that already show under an answer. */
export function useOffersTold(): ReadonlySet<string> {
  const links = useContext(TradeLinks)
  return useMemo(
    () => new Set([...links.values()].flatMap((offers) => offers.map(({ link }) => link))),
    [links]
  )
}

const NO_PAGES: readonly DocumentReceipt[] = []

export function useDocumentsUnder(answerId: string): readonly DocumentReceipt[] {
  return useContext(Pages).under.find(([id]) => id === answerId)?.[1] ?? NO_PAGES
}

/** Of those a run of steps made, the ones with no words after them to show under. */
export function useLooseDocuments(made: readonly DocumentReceipt[]): readonly DocumentReceipt[] {
  const { loose } = useContext(Pages)
  return made.filter(({ stamp }) => loose.includes(stamp))
}

export function useNewestAtlasAnswer(): NewestAtlasAnswer | null {
  return useContext(NewestAtlasSteps)
}
