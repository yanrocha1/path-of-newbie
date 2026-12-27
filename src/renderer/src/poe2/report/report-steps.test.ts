// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import type { Poe2ReportSent, Poe2ReportToSend } from '../../../../shared/poe2/report'
import {
  changeDraft,
  editShown,
  forgetDoneDraft,
  openDraftFor,
  startNewDraft,
  useReportDraft
} from './report-draft'
import { saveReport, seeReport, sendReport } from './report-steps'
import { REPORT_TEXT } from './report-words'

const preview = vi.fn()
const send = vi.fn<(report: Poe2ReportToSend) => Promise<Poe2ReportSent>>()
const save = vi.fn()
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
  vi.stubGlobal('api', { poe2Report: { preview, send, save } })
  startNewDraft()
  changeDraft({ happened: 'sumiu', photos: [photo] })
})

it.each<Poe2ReportSent>(['offline', 'slow', 'refused', 'full', 'hour'])(
  'keeps all of a report that was not sent (%s), and tries again with the same number and words',
  async (outcome) => {
    send.mockResolvedValueOnce(outcome)
    await sendReport()
    expect(draft()).toMatchObject({ notSent: outcome, happened: 'sumiu', photos: [photo] })
    forgetDoneDraft()
    expect(draft()).toMatchObject({ notSent: outcome, happened: 'sumiu', photos: [photo] })
    await sendReport()
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0])
    expect(draft()).toMatchObject({ isSent: true, notSent: null })
  }
)

it('is another report, with another number, once anything in it changes', async () => {
  send.mockResolvedValue('slow')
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
  answer('offline')
  await going
  expect(draft()).toMatchObject({ isBusy: false, notSent: 'offline', happened: 'sumiu' })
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
  expect(draft()).toMatchObject({ happened: '', photos: [], name: '' })
})

it('begins anew beside another error, after one that arrived with the window closed', async () => {
  await sendReport()
  expect(draft().isSent).toBe(true)
  const sent = draft().number
  openDraftFor('TypeError: x')
  expect(draft()).toMatchObject({ isSent: false, problem: 'TypeError: x', happened: '' })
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
