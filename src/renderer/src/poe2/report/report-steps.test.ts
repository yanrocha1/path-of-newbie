// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import type { Poe2ReportSent, Poe2ReportToSend } from '../../../../shared/poe2/report'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { useLastCopied } from '../copied-item/last-copied'
import {
  changeDraft,
  editShown,
  forgetDoneDraft,
  openDraftFor,
  openDraftForCrash,
  startNewDraft,
  useReportDraft
} from './report-draft'
import { giveUpSending, saveReport, seeReport, sendReport } from './report-steps'
import { REPORT_TEXT } from './report-words'

const preview = vi.fn()
const send = vi.fn<(report: Poe2ReportToSend) => Promise<Poe2ReportSent>>()
const save = vi.fn()
const cancel = vi.fn()
const photo = new File(['x'], 'print.png', { type: 'image/png' })
const draft = useReportDraft.getState
const numbers = (): string[] => send.mock.calls.map(([report]) => report.number)

beforeEach(() => {
  let written = 0
  preview.mockReset().mockImplementation(async ({ happened }) => ({
    ok: true,
    id: String(++written),
    summary: `automatic + ${happened}`,
    extras: null,
    images: []
  }))
  send.mockReset().mockResolvedValue('sent')
  save.mockReset().mockResolvedValue('saved')
  cancel.mockReset().mockResolvedValue(true)
  vi.stubGlobal('api', { poe2Report: { preview, send, save, cancel } })
  useLastCopied.setState({ card: null, build: null })
  startNewDraft()
  changeDraft({ happened: 'sumiu', photos: [photo] })
})

it.each<Poe2ReportSent>(['refused', 'big', 'crowded', 'unkept'])(
  'keeps all of a report that was not sent (%s), and tries again with the same number and words',
  async (outcome) => {
    send.mockResolvedValueOnce(outcome)
    await sendReport()
    expect(draft()).toMatchObject({ notSent: outcome, happened: 'sumiu', photos: [photo] })
    forgetDoneDraft()
    expect(draft()).toMatchObject({ notSent: outcome, happened: 'sumiu', photos: [photo] })
    await sendReport()
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0])
    expect(draft()).toMatchObject({ done: 'sent', notSent: null })
  }
)

it('is another report, with another number, once anything in it changes', async () => {
  send.mockResolvedValue('refused')
  await sendReport()
  changeDraft({ happened: 'sumiu de novo' })
  await sendReport()
  editShown({ summary: 'só isto' })
  await sendReport()
  expect(new Set(numbers()).size).toBe(3)
  expect(send.mock.calls[2]![0].summary).toBe('só isto')
})

it('goes on when the window closes in the middle, and waits there with what happened', async () => {
  let answer: (outcome: Poe2ReportSent) => void = () => undefined
  send.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  const going = sendReport()
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))
  forgetDoneDraft()
  // Opened again and pressed again meanwhile.
  await sendReport()
  await saveReport()
  expect(send).toHaveBeenCalledTimes(1)
  expect(save).not.toHaveBeenCalled()
  answer('unkept')
  await going
  expect(draft()).toMatchObject({ isBusy: false, notSent: 'unkept', happened: 'sumiu' })
})

it('never brings back what the person erased without showing it first', async () => {
  await seeReport()
  editShown({ summary: 'sumiu' })
  useReportDraft.setState({ isSeeing: false })
  changeDraft({ build: true })
  expect(await sendReport()).toBe(REPORT_TEXT.seeAgain)
  expect(draft().isSeeing).toBe(true)
  expect(send).not.toHaveBeenCalled()
  await sendReport()
  expect(send).toHaveBeenCalledTimes(1)
})

it('sends nothing by only being seen or saved', async () => {
  await seeReport()
  await saveReport()
  expect(send).not.toHaveBeenCalled()
  forgetDoneDraft()
  expect(draft()).toMatchObject({ happened: '', photos: [] })
})

it('begins anew beside another error, after one that arrived with the window closed', async () => {
  await sendReport()
  expect(draft().done).toBe('sent')
  const sent = draft().number
  openDraftFor('TypeError: x')
  expect(draft()).toMatchObject({ done: null, problem: 'TypeError: x', happened: '' })
  expect(draft().number).not.toBe(sent)
})

it('keeps what was being written when opened beside an error', () => {
  openDraftFor('TypeError: x')
  expect(draft()).toMatchObject({ problem: 'TypeError: x', happened: 'sumiu', photos: [photo] })
  const { number } = draft()
  openDraftFor('TypeError: x')
  openDraftFor(undefined)
  expect(draft()).toMatchObject({ problem: 'TypeError: x', number })
})

const copied = (id: string): CopiedItemCard => ({
  id,
  head: { name: id, base: null, kind: 'ring', rarity: 'rare', unusable: false },
  text: `the text of ${id}`,
  result: null,
  missed: []
})
const itemsAsked = (): unknown[] => preview.mock.calls.map(([request]) => request.item)

it('takes the copied item by itself only with a wrong number, and otherwise by the tick', async () => {
  useLastCopied.setState({ card: copied('Doom Loop'), build: null })
  await seeReport()
  changeDraft({ kind: 'idea' })
  await seeReport()
  changeDraft({ kind: 'number' })
  await seeReport()
  changeDraft({ item: false })
  await seeReport()
  changeDraft({ kind: 'broken', item: true })
  await seeReport()
  expect(itemsAsked()).toEqual([null, null, 'the text of Doom Loop', null, 'the text of Doom Loop'])
  // The build and the conversation are of the person's own tick, whatever the kind.
  expect(preview.mock.calls.every(([request]) => !request.includeBuild)).toBe(true)
  expect(preview.mock.calls.every(([request]) => request.conversation === null)).toBe(true)
})

it('sends the item copied last, and not one that was only seen before', async () => {
  useLastCopied.setState({ card: copied('Doom Loop'), build: null })
  changeDraft({ kind: 'number' })
  await seeReport()
  useLastCopied.setState({ card: copied('Grim Coil'), build: null })
  await sendReport()
  expect(itemsAsked()).toEqual(['the text of Doom Loop', 'the text of Grim Coil'])
  expect(send).toHaveBeenCalledTimes(1)
})

it('is done with once it is in the queue, and comes back as a draft when the person gives up', async () => {
  send.mockResolvedValueOnce('queued')
  await sendReport()
  const { number } = draft()
  expect(draft()).toMatchObject({ done: 'queued', notSent: null })
  expect(await giveUpSending()).toBeNull()
  expect(cancel).toHaveBeenCalledWith(number)
  expect(draft()).toMatchObject({ done: null, happened: 'sumiu', photos: [photo] })
  expect(draft().number).not.toBe(number)
  send.mockResolvedValueOnce('queued')
  await sendReport()
  cancel.mockResolvedValueOnce(false)
  expect(await giveUpSending()).toBe(REPORT_TEXT.tooLate)
  expect(draft().done).toBe('queued')
  forgetDoneDraft()
  expect(draft().happened).toBe('')
})

it('offers the crash in words the person may change, and never over what they were writing', () => {
  openDraftForCrash('O app fechou sozinho.')
  expect(draft().happened).toBe('sumiu')
  startNewDraft()
  openDraftForCrash('O app fechou sozinho.')
  expect(draft()).toMatchObject({ kind: 'broken', happened: 'O app fechou sozinho.', done: null })
  expect(send).not.toHaveBeenCalled()
})
