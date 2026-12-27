import { describe, expect, it } from 'vitest'
import { companionChoices, companionInstructions } from '../../../../shared/poe2/companion-choices'
import { splitNextStep } from './next-step'

describe('the next step', () => {
  it('is the line the AI wrote as such, taken out of the answer', () => {
    expect(splitNextStep('Boa.\n\n**Próximo passo:** trocar o *anel*.\nFim.')).toEqual({
      step: 'Trocar o anel.',
      rest: 'Boa.\n\n\nFim.'
    })
    expect(splitNextStep('- Next step: buy a ring')).toEqual({ step: 'Buy a ring', rest: '' })
    expect(splitNextStep('## Proximo passo: subir ao nível 70').step).toBe('Subir ao nível 70')
  })

  it('stays whole in the answer when it is too long to be shown apart', () => {
    const long = `Boa.\n\nPróximo passo: ${'trocar o anel '.repeat(30)}`
    expect(splitNextStep(long)).toEqual({ step: null, rest: long })
  })

  it('is not taken from an example in code', () => {
    for (const code of [
      '```\nPróximo passo: um\n```\nFim.',
      '> ~~~\n> Próximo passo: um\n> ~~~',
      '```text\nPróximo passo: um',
      '    Próximo passo: um',
      '\tPróximo passo: um'
    ]) {
      expect(splitNextStep(code)).toEqual({ step: null, rest: code })
    }
    expect(splitNextStep('```\nPróximo passo: um\n```\nPróximo passo: dois').step).toBe('Dois')
  })

  it('keeps addresses and names as they were written', () => {
    const address = 'https://www.poe2db.tw/us/Ring_of_*_x?a_b=_c_'
    expect(splitNextStep(`Próximo passo: ver **${address}** e _isto_`).step).toBe(
      `Ver ${address} e isto`
    )
    expect(splitNextStep(`Próximo passo: ${address}`).step).toBe(address)
    expect(splitNextStep('Próximo passo: abrir meu_filtro.txt').step).toBe('Abrir meu_filtro.txt')
  })

  it('is never guessed from the rest', () => {
    for (const plain of ['O próximo passo: depende de você.', 'Troque o anel.']) {
      expect(splitNextStep(plain)).toEqual({ step: null, rest: plain })
    }
  })
})

it('finds the line the AI is told to write', () => {
  for (const [language, line] of [
    ['pt', 'Próximo passo: ...'],
    ['en', 'Next step: ...']
  ] as const) {
    expect(companionInstructions(companionChoices({ language }))).toContain(`"${line}"`)
    expect(splitNextStep(`Troque o anel.\n\n${line}`)).toEqual({
      step: '...',
      rest: 'Troque o anel.'
    })
  }
})
