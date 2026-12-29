import { create } from 'zustand'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type {
  Poe2ReportKind,
  Poe2ReportPreview,
  Poe2ReportScreen,
  Poe2ReportSent
} from '../../../../shared/poe2/report'

export type ShownReport = Extract<Poe2ReportPreview, { ok: true }>
export type NotSent = Exclude<Poe2ReportSent, 'sent' | 'queued' | 'expired'>

/** What the person tells. Any change makes it another report, with another number. */
export type ReportWords = {
  kind: Poe2ReportKind
  /** Null while it is the one under the window. */
  screen: Poe2ReportScreen | null
  happened: string
  photos: readonly File[]
  facts: boolean
  /** Null while the person did not say: it goes only with a wrong number. */
  item: boolean | null
  build: boolean
  conversation: boolean
  /** The error the window was opened beside, in the program's own words. */
  problem: string | undefined
}

export type ReportDraft = ReportWords & {
  number: string
  /** As it will go, with what the person erased in it; null until it is written. */
  shown: ShownReport | null
  /** The copied item that is in it. */
  itemId: string | null
  /** Erased by hand in one that is no longer the one to go: the new one is shown before it leaves. */
  mustSee: boolean
  hasEdits: boolean
  isSeeing: boolean
  isBusy: boolean
  /** It arrived, or it waits in the queue. */
  done: 'sent' | 'queued' | null
  isSaved: boolean
  /** Why the last try did not arrive. */
  notSent: NotSent | null
}

const empty = (): ReportDraft => ({
  kind: 'broken',
  screen: null,
  happened: '',
  photos: [],
  facts: true,
  item: null,
  build: false,
  conversation: false,
  problem: undefined,
  number: createNonSecureContextUuid(),
  shown: null,
  itemId: null,
  mustSee: false,
  hasEdits: false,
  isSeeing: false,
  isBusy: false,
  done: null,
  isSaved: false,
  notSent: null
})

/** Outlives the dialog: closing it loses nothing, and one that is leaving goes on. */
export const useReportDraft = create<ReportDraft>(empty)

export const takesItem = ({ item, kind }: Pick<ReportWords, 'item' | 'kind'>): boolean =>
  item ?? kind === 'number'

export function changeDraft(change: Partial<ReportWords>): void {
  useReportDraft.setState(({ mustSee, hasEdits }) => ({
    ...change,
    number: createNonSecureContextUuid(),
    shown: null,
    mustSee: mustSee || hasEdits,
    hasEdits: false,
    isSaved: false,
    notSent: null
  }))
}

export function editShown(edited: Partial<Pick<ShownReport, 'summary' | 'extras'>>): void {
  useReportDraft.setState(({ shown }) =>
    shown
      ? {
          shown: { ...shown, ...edited },
          number: createNonSecureContextUuid(),
          hasEdits: true,
          isSaved: false,
          notSent: null
        }
      : {}
  )
}

export function startNewDraft(): void {
  useReportDraft.setState(empty())
}

/** On the way out of the dialog: what arrived or was saved is done with. */
export function forgetDoneDraft(): void {
  const { done, isSaved } = useReportDraft.getState()
  if (done || isSaved) {
    startNewDraft()
  }
}

/** The window opens beside this error. One that arrived while it was closed is done with. */
export function openDraftFor(problem: string | undefined): void {
  const draft = useReportDraft.getState()
  if (problem === undefined || problem === draft.problem || draft.isBusy) {
    return
  }
  forgetDoneDraft()
  changeDraft({ problem })
}

/** The app closed by itself the last time. What the person was already writing stays theirs. */
export function openDraftForCrash(words: string): void {
  forgetDoneDraft()
  if (useReportDraft.getState().happened.trim() === '') {
    changeDraft({ kind: 'broken', happened: words })
  }
}
