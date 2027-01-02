import { expect, it } from 'vitest'
import { isPanelKeyNew, readSavedPanel } from './panel-saved'

const SECOND = { x: 1920, y: 0, width: 2560 }
const at = (place: { x: number }) => (place.x >= 1920 ? SECOND : { x: 0, y: 0, width: 1920 })
const read = (raw: object) => readSavedPanel(raw, at)
const FIRST = { panel: { on: true, shortcut: 'F8', opacity: 100 }, panelPlace: null }

/** As 0.16 wrote them. */
const MINI = { on: false, shortcut: 'F8', opacity: 90, clicksPass: false }
const PANEL = { on: true, shortcut: 'F6', corner: 'left-top' }
const MOVED = { x: 2000, y: 100, width: 460, height: 600 }

it('who changed nothing, and who is new, has it on F8', () => {
  expect(read({})).toEqual(FIRST)
  expect(read({ mini: MINI, panel: PANEL })).toEqual(FIRST)
  expect(read({ mini: 7, panel: 'F6', miniBounds: [] })).toEqual(FIRST)
})

it('with both on, what was changed in the one of F8 wins, and the other fills what was not', () => {
  const both = {
    mini: { ...MINI, on: true, opacity: 70 },
    miniBounds: MOVED,
    panel: { ...PANEL, shortcut: 'Alt+J', corner: 'right-top' }
  }
  expect(read(both)).toEqual({
    panel: { on: true, shortcut: 'Alt+J', opacity: 70 },
    panelPlace: { x: 80, y: 100, width: 460, height: 600 }
  })
  expect(read({ ...both, mini: { ...both.mini, shortcut: 'F7' } }).panel.shortcut).toBe('F7')
})

it('with only the one of F8 on, it keeps its keys, its place, its size and how it is seen through', () => {
  expect(
    read({
      mini: { ...MINI, on: true, shortcut: 'Ctrl+Alt+J', opacity: 55 },
      miniBounds: MOVED,
      panel: { ...PANEL, on: false, shortcut: 'F7', corner: 'left-bottom' }
    })
  ).toEqual({
    panel: { on: true, shortcut: 'Ctrl+Alt+J', opacity: 55 },
    panelPlace: { x: 80, y: 100, width: 460, height: 600 }
  })
})

it('with only the one of F6 on, its keys and its corner win over those of the one that was off', () => {
  expect(
    read({
      mini: { ...MINI, shortcut: 'F7' },
      miniBounds: MOVED,
      panel: { ...PANEL, shortcut: 'Alt+J', corner: 'right-bottom' }
    })
  ).toEqual({
    panel: { on: true, shortcut: 'Alt+J', opacity: 100 },
    panelPlace: { corner: 'right-bottom' }
  })
})

it('with both off it stays off, and still knows the keys', () => {
  expect(read({ mini: { ...MINI, shortcut: 'F7' }, panel: { ...PANEL, on: false } }).panel).toEqual(
    {
      on: false,
      shortcut: 'F7',
      opacity: 100
    }
  )
})

it('who only moved the small window gets the new size there', () => {
  const miniBounds = { x: 300, y: 200, width: 380, height: 340 }
  expect(read({ mini: { ...MINI, on: true }, miniBounds, panel: PANEL }).panelPlace).toEqual({
    x: 300,
    y: 200,
    width: 400,
    height: 560
  })
})

it('never takes the keys of the whole search', () => {
  const mini = { ...MINI, on: true, shortcut: 'F9' }
  expect(read({ mini, panel: PANEL }).panel.shortcut).toBe('F8')
  expect(
    read({ mini, panel: PANEL, whole: { opens: 'card', shortcut: 'Alt+K' } }).panel.shortcut
  ).toBe('F9')
})

it('leaves the search on F8 to who has it there, and the panel where it was', () => {
  const whole = { opens: 'card', shortcut: 'F8' }
  expect(read({ mini: MINI, panel: PANEL, whole }).panel.shortcut).toBe('F6')
})

it('once saved as one, the old ones are not looked at again', () => {
  const one = {
    panel: { on: true, shortcut: 'F7', opacity: 80 },
    panelPlace: { x: 10, y: 20, width: 400, height: 560 }
  }
  expect(read({ ...one, mini: { ...MINI, on: true, shortcut: 'Alt+J' } })).toEqual(one)
  expect(read({ ...one, panelPlace: null, miniBounds: MOVED }).panelPlace).toBeNull()
  expect(read({ ...one, panelPlace: { corner: 'right-top' } }).panelPlace).toEqual({
    corner: 'right-top'
  })
})

it('only who had another key for the panel has to be told of the new one, until it was told', () => {
  const isNew = (raw: object): boolean => isPanelKeyNew(raw, read(raw).panel)
  expect(isNew({ mini: MINI, panel: PANEL })).toBe(true)
  // 0.16 wrote nothing for who changed nothing.
  expect(isNew({})).toBe(true)
  expect(isNew({ panel: { ...PANEL, shortcut: 'Alt+J' } })).toBe(false)
  expect(isNew({ panel: { ...PANEL, on: false } })).toBe(false)
  expect(isNew({ mini: { ...MINI, on: true }, panel: { ...PANEL, on: false } })).toBe(false)
  expect(isNew({ panel: PANEL, whole: { opens: 'card', shortcut: 'F8' } })).toBe(false)
  const now = { panel: { on: true, shortcut: 'F8', opacity: 100 }, panelPlace: null }
  expect(isNew(now)).toBe(false)
  expect(isNew({ ...now, isPanelKeyNew: true })).toBe(true)
})
