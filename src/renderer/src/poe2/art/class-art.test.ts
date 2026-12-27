import { describe, expect, it } from 'vitest'
import {
  ART_BY_CLASS,
  artFor,
  artName,
  artUrl,
  classOfLine,
  isArtChoice,
  isArtId,
  symbolUrl
} from './class-art'

describe('class art', () => {
  it('has a painting and a symbol for each of the 37 classes and ascendancies', () => {
    const ids = Object.entries(ART_BY_CLASS).flatMap(([id, others]) => [id, ...others])
    expect(ids).toHaveLength(37)
    expect(ids.filter((id) => !isArtId(id) || !artUrl(id) || !symbolUrl(id))).toEqual([])
  })

  it('follows the ascendancy, then the class, and shows nothing for an unknown one', () => {
    expect(artFor('class', { className: 'Witch', ascendancy: 'Abyssal Lich' })).toBe('abyssal-lich')
    expect(artFor('class', { className: 'Witch', ascendancy: 'Something New' })).toBe('witch')
    expect(artFor('class', { className: 'Something New' })).toBeNull()
    expect(artFor('class', null)).toBeNull()
  })

  it('knows who a kept line is about', () => {
    expect(classOfLine('Smith of Kitava · Nível 90 · Exemplo')).toEqual({
      className: 'Smith of Kitava'
    })
    expect(classOfLine('Sem personagem')).toBeNull()
    expect(classOfLine(undefined)).toBeNull()
  })

  it('keeps the player’s own choice', () => {
    expect(artFor('off', { className: 'Witch' })).toBeNull()
    expect(artFor('knight', { className: 'Witch' })).toBe('knight')
    expect(isArtChoice('removed')).toBe(false)
    expect(artName('smith-of-kitava')).toBe('Smith of Kitava')
  })
})
