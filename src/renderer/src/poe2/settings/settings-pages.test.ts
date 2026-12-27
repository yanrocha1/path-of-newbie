import { describe, expect, it } from 'vitest'
import { en } from '../i18n/en'
import { pt } from '../i18n/pt'
import { findSettings } from './settings-pages'

const inPortuguese = (typed: string) => findSettings(typed, (key) => pt[key])

describe('findSettings', () => {
  it('finds a row without its accents and names its page', () => {
    expect(inPortuguese('licenca').some(({ page }) => page.id === 'about')).toBe(true)
    expect(inPortuguese('SPOILER').some(({ row }) => row === 'setHideSpoilers')).toBe(true)
  })

  it('searches in the language of the app', () => {
    expect(findSettings('language', (key) => en[key])[0]?.page.id).toBe('general')
  })

  it('knows the other words people type, in both languages', () => {
    const first = (typed: string, words: typeof pt | typeof en = pt) => {
      const found = findSettings(typed, (key) => words[key])[0]
      return found && [found.page.id, found.row]
    }
    expect(first('zoom')).toEqual(['look', 'setZoom'])
    expect(first('senha')).toEqual(['accounts', null])
    expect(first('fechar')).toEqual(['shortcuts', 'keyClose'])
    expect(first('exalted')).toEqual(['general', 'setAsksSite'])
    expect(first('zoom', en)).toEqual(['look', 'setZoom'])
    expect(first('password', en)).toEqual(['accounts', null])
    expect(first('close', en)).toEqual(['shortcuts', 'keyClose'])
  })

  it('leads to the usage limits only when the page has them', () => {
    const rows = (absent: Parameters<typeof findSettings>[2]) =>
      findSettings('limites', (key) => pt[key], absent).map(({ row }) => row)
    expect(rows(['usageLimits'])).toEqual([])
    expect(rows([])).toEqual(['usageLimits'])
  })

  it('finds nothing for nothing', () => {
    expect(inPortuguese('   ')).toEqual([])
    expect(inPortuguese('zzz')).toEqual([])
  })
})
