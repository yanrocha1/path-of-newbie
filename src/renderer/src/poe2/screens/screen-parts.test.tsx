// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { ScreenTitle } from './screen-parts'

const shown = vi.hoisted(() => ({
  name: 'Gemling Legionnaire · Lightning Arrow',
  className: 'Mercenary',
  ascendancy: 'Gemling Legionnaire',
  level: 80 as number | null,
  example: false
}))
vi.mock('../build/shown-character', () => ({ useShownCharacter: () => shown }))
afterEach(cleanup)

it('says the class once and the level in one format, on every tab', () => {
  usePoe2Preferences.setState({ language: 'pt' })
  const said = (name?: string): (string | null | undefined)[] => {
    const { container } = render(<ScreenTitle name={name} />)
    return ['.eyebrow', 'h1'].map((part) => container.querySelector(part)?.textContent)
  }
  expect(said('Compras')).toEqual(['Gemling Legionnaire · Nível 80', 'Compras'])
  cleanup()
  expect(said()).toEqual(['Gemling Legionnaire · Nível 80', shown.name])
})
