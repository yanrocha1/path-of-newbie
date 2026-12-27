import { expect, it } from 'vitest'
import { termsOfUse } from './terms-of-use'

it('reads each language of the real file, whole and without the other', () => {
  const words = (language: 'pt' | 'en'): string =>
    termsOfUse(language)
      .map(({ heading, text }) => `${heading ?? ''}\n${text}`)
      .join('\n')
  for (const language of ['pt', 'en'] as const) {
    const numbers = termsOfUse(language).flatMap(({ heading }) => heading?.[0] ?? [])
    expect(numbers).toEqual(['1', '2', '3', '4', '5'])
  }
  expect(words('pt')).toContain('qualquer um pode')
  expect(words('pt')).not.toContain('anyone can')
  expect(words('en')).toContain('anyone can')
  expect(words('en')).not.toContain('qualquer um pode')
})
