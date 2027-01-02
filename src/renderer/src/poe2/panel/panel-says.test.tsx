// @vitest-environment happy-dom
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readPlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import { useCampaign } from '../atlas/campaign'
import { useLive } from '../live/live-store'
import { usePanelReport } from './use-panel-report'
import { PanelWindow } from './PanelWindow'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { PanelKeyTaken } from '../windows/PanelKeyTaken'
import { useWindows } from '../windows/windows-store'
import { usePoe2Preferences } from '../preferences/preferences-store'

const act = vi.fn()
const REPORT = {
  isEndgame: false,
  asksCampaign: false,
  hasPoint: false,
  must: null,
  step: null,
  act: null,
  atlas: null,
  better: null,
  soon: null
}
const card = copiedCard({ answer: 'alone', place: null, needs: [], reasons: [] })
const show = (snapshot: object, last: object | null = null): void =>
  void render(
    <PanelWindow
      {...({
        snapshot: {
          chat: { status: 'idle' },
          build: null,
          playing: null,
          panel: REPORT,
          ...snapshot
        },
        language: 'pt',
        opacity: 100,
        shortcut: 'F8',
        copied: card,
        lastCopied: null,
        panel: { copies: true, last, before: [], rates: null, unsought: null }
      } as never as React.ComponentProps<typeof PanelWindow>)}
    />
  )
beforeEach(() => {
  act.mockClear()
  vi.stubGlobal('poe2Glance', { act, look: async () => null, tree: async () => null })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('a jewel that waits for its socket has a button, and it lands on that choice', () => {
  show(
    {
      playing: {
        copied: { id: card.id, worn: null },
        example: false,
        jewels: { sockets: [1, 2], mine: [], choosing: 'Joia' }
      }
    },
    { card, at: null }
  )
  fireEvent.click(screen.getByRole('button', { name: 'Itens' }))
  fireEvent.click(screen.getByRole('button', { name: 'Abrir o app' }))
  const asked = { name: 'playing-open', place: 'sockets' }
  expect(act).toHaveBeenCalledWith(asked)
  expect(readPlayingAct(asked)).toEqual(asked)
})

it('in the maps without a build, the Atlas comes first and the invitation under it', async () => {
  await import('./PanelAtlasMap')
  const atlasNear = {
    name: 'Ponto',
    line: null,
    next: 2,
    left: 3,
    language: 'pt',
    points: [],
    placed: [],
    ahead: []
  }
  show({ panel: { ...REPORT, isEndgame: true, atlas: atlasNear } })
  const invite = await screen.findByRole('button', { name: /Traga sua build/ })
  const atlas = screen.getByText('Próximo ponto do Atlas')
  expect(atlas.compareDocumentPosition(invite)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
})

it('asks about the campaign only at 60 with no answer, and takes only the two answers', () => {
  Object.assign(window, { api: { poe2Engine: { getTreeData: async () => null } } })
  const asks = (level: number | null, answer: 'done' | 'not-yet' | null): boolean => {
    useCampaign.setState({ answer })
    useLive.setState({ state: { character: level && { level } } as never })
    return renderHook(() => usePanelReport(null as never)).result.current.asksCampaign
  }
  expect([asks(59, null), asks(60, null), asks(69, null)]).toEqual([false, true, true])
  expect([asks(65, 'not-yet'), asks(65, 'done'), asks(null, null)]).toEqual([false, false, false])

  show({ panel: { ...REPORT, asksCampaign: true } })
  fireEvent.click(screen.getByRole('button', { name: 'Ainda não' }))
  const asked = { name: 'playing-campaign', answer: 'not-yet' }
  expect(act).toHaveBeenCalledWith(asked)
  expect(readPlayingAct(asked)).toEqual(asked)
  expect(() => readPlayingAct({ ...asked, answer: 'maybe' })).toThrow()
})

it('says in any place of the app that the key of the panel was taken, until it is read or works', () => {
  usePoe2Preferences.setState({ language: 'pt' })
  const taken = (shortcut: string, panelKeyTaken = true, on = true): void =>
    useWindows.setState({ state: { panelKeyTaken, panel: { on, shortcut } } as never })
  const title = (): string | null => screen.queryByRole('heading')?.textContent ?? null
  taken('F8')
  const { rerender } = render(<PanelKeyTaken />)
  expect(title()).toBe('O painel não abre: F8 é de outro programa')
  fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
  expect(title()).toBeNull()
  const now = (...given: Parameters<typeof taken>): string | null => {
    taken(...given)
    rerender(<PanelKeyTaken key={JSON.stringify(given)} />)
    return title()
  }
  expect(now('F9')).toContain('F9')
  expect([now('F9', false), now('F9', true, false)]).toEqual([null, null])
})
