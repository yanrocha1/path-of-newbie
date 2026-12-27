import { filterReceipt } from '../../../../shared/poe2/session-help/filter-receipt'
import {
  neverSinkReceipt,
  NO_CLEANING,
  NO_NEVER_SINK,
  NO_SESSION_HELP
} from '../../../../shared/poe2/session-help'
import { NO_PIECES, type OwnPieces } from '../../../../shared/poe2/live'
import { jewelReceipt } from '../../../../shared/poe2/live/jewel-receipt'
import { toUseReceipt } from '../../../../shared/poe2/use-build'
import type { Poe2Language } from '../preferences/saved-preferences'
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { scene } from './ChatPanel.fixture'

// What the AI changed at once, each in its line. Everything here is invented.

const FILTER = '33333333-3333-4333-8333-333333333333'
const BUILD = '22222222-2222-4222-8222-222222222222'
const SAID = {
  pt: ['Dá pra enxugar o filtro? E usa a build corrigida.', 'Pronto, mudei os dois.'],
  en: ['Can you trim the filter? And use the fixed build.', 'Done, I changed both.']
} as const

const changed = (language: Poe2Language, isUndone = false) => {
  const state = {
    ...NO_SESSION_HELP,
    filter: {
      ...NO_SESSION_HELP.filter,
      on: true,
      cleaning: { ...NO_CLEANING, step: 4 as const, byAi: { id: FILTER, isUndone } }
    }
  }
  return scene({
    language,
    after: (frame) => frame.querySelector('.change-line')?.scrollIntoView({ block: 'nearest' }),
    talk: [
      ['person', SAID[language][0]],
      ['tool', toUseReceipt(BUILD, true)],
      [
        'filter',
        filterReceipt(FILTER, { step: 3, keep: [] }, { step: 4, keep: ['Rings', 'Belts'] })
      ],
      ['ai', SAID[language][1]]
    ],
    main: {
      poe2SessionHelp: { get: async () => state },
      poe2UseBuild: {
        get: async () => ({
          id: BUILD,
          state: isUndone ? 'undone' : 'used',
          name: language === 'pt' ? 'Bruxa de Fogo corrigida' : 'Fire Witch, fixed',
          character: 'Infernalist',
          level: 42,
          stages: 5,
          before: language === 'pt' ? 'Bruxa de Fogo' : 'Fire Witch',
          isNewer: true
        })
      }
    }
  })
}

const sink = (isUndone = false) =>
  scene({
    language: 'pt',
    after: (frame) => frame.querySelector('.change-line')?.scrollIntoView({ block: 'nearest' }),
    talk: [
      ['person', 'Passa o filtro para o NeverSink novo.'],
      ['sink', neverSinkReceipt(FILTER, { to: 'newest', version: '1.0.4' })],
      ['ai', 'Pronto. Falta recarregar o filtro no jogo.']
    ],
    main: {
      poe2SessionHelp: {
        get: async () => ({
          ...NO_SESSION_HELP,
          filter: {
            ...NO_SESSION_HELP.filter,
            on: true,
            neverSink: { ...NO_NEVER_SINK, using: '1.0.4', byAi: { id: FILTER, isUndone } }
          }
        })
      }
    }
  })

const jewelLine = (more: Partial<OwnPieces>, isDone = true) =>
  scene({
    language: 'pt',
    after: (frame) => frame.querySelector('.change-line')?.scrollIntoView({ block: 'nearest' }),
    talk: [
      ['person', 'Encaixei a joia que copiei agora.'],
      ['jewel', jewelReceipt({ id: FILTER, to: 'place', name: 'Emerald', isDone })],
      ['ai', isDone ? 'Certo, já conto com ela.' : 'Falta só o seu sim.']
    ],
    main: { poe2Live: { getPieces: async () => ({ ...NO_PIECES, ...more }) } }
  })

export const jewel = jewelLine({ byAi: { id: FILTER, isUndone: false } })
export const jewelUndone = jewelLine({ byAi: { id: FILTER, isUndone: true } })
export const jewelAsked = jewelLine(
  { asked: { id: FILTER, slot: 'Jewel 1', text: 'Emerald' } },
  false
)
export const jewelOver = jewelLine({}, false)
export const newVersion = sink()
export const newVersionUndone = sink(true)
export const done = changed('pt')
export const doneEnglish = changed('en')
export const undone = changed('pt', true)
