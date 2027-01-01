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

  it('still leads to a setting by the name it had before', () => {
    const before = {
      pt: [
        ['Deixar pronto para jogar', 'readyOpen'],
        ['Mostrar a resposta por cima do jogo', 'overOn'],
        ['Buscar o valor no site de trocas', 'setAsksSite'],
        ['Seu agente', null],
        ['Boneco', 'agentFace'],
        ['O que ele deve saber de mim', 'aboutMe'],
        ['Caderno', null],
        ['O que a IA aprendeu sobre você', 'notebookTitle'],
        ['Anotar sozinho', 'notesAlone'],
        ['Meus pedidos', 'asksTitle'],
        ['Trazer outra build', 'bringAnother'],
        ['Tirar a build atual', 'removeBuild'],
        ['Contar quantos usam o app', 'setCount']
      ],
      en: [
        ['Get set to play', 'readyOpen'],
        ['Judge copied items', 'setCopied'],
        ['Show the answer over the game', 'overOn'],
        ['Look up the value on the trade site', 'setAsksSite'],
        ['Your agent', null],
        ['Way of talking', 'agentStyle'],
        ['What it should know about me', 'aboutMe'],
        ['New chats start with', 'accessNewChats'],
        ['Notebook', null],
        ['What the AI learned about you', 'notebookTitle'],
        ['Note by itself', 'notesAlone'],
        ['My requests', 'asksTitle'],
        ['Bring another build', 'bringAnother'],
        ['Count how many people use the app', 'setCount']
      ]
    } as const
    for (const [words, names] of [
      [pt, before.pt],
      [en, before.en]
    ] as const) {
      for (const [name, row] of names) {
        expect([name, findSettings(name, (key) => words[key])[0]?.row]).toEqual([name, row])
      }
    }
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
