import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ClassSymbol } from './ClassSymbol'

const drawn = (className: string | null, ascendancy: string | null = null): string =>
  renderToStaticMarkup(<ClassSymbol character={{ className, ascendancy }} size={16} />)

describe('ClassSymbol', () => {
  it('shows the ascendancy’s symbol, then the class’s', () => {
    expect(drawn('Witch', 'Lich')).toContain('data-symbol="lich"')
    expect(drawn('Witch', 'Something New')).toContain('data-symbol="witch"')
  })

  it('shows the build icon for nobody and for a class it does not know', () => {
    for (const markup of [
      drawn('Something New'),
      renderToStaticMarkup(<ClassSymbol character={null} />)
    ]) {
      expect(markup).toContain('<svg')
      expect(markup).not.toContain('data-symbol')
    }
  })

  it('is decorative: the name goes beside it', () => {
    expect(drawn('Monk')).toContain('aria-hidden="true"')
  })
})
