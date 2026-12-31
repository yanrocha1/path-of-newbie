// Bringing a build with files alone, and what is said of the ones that are no use.
import type { PartFacts } from '../../../../shared/poe2/build'
import type { defineFixture } from '../../component-fixtures/component-fixture'
import { trayTakes } from './bring-parts'
import { useBring } from './bring-state'
import { bringFiles, startBring } from './bring-store'
import { APPROVED_PAGE, type Of, facts, scene } from './bring-story.fixture-data'

/** The same with no guide beside: files the person dropped, and one of each thing that may be wrong. */
const DROPPED: Record<Of, readonly string[]> = {
  pt: ['Começo', 'Ato 2', 'Ato 4', 'Primeiros mapas', 'Build pronta', 'Outra build'],
  en: ['Start', 'Act 2', 'Act 4', 'First maps', 'Finished build', 'Another build']
}
const droppedParts = (of: Of): PartFacts[] => {
  const one = (at: number, from: number, to: number | null, more = {}): PartFacts =>
    facts(0, {
      id: `phase-${at}`,
      name: DROPPED[of][at]!,
      file: `fase-${at + 1}.build`,
      guide: '',
      ascendancy: from > 30 ? 'Lich' : null,
      points: 12 + from,
      nameLevel: from,
      lastLevel: to,
      ...more
    })
  return [
    one(3, 65, 84),
    one(0, 1, 15),
    one(1, 16, 30, { id: 'phase-again', file: 'fase-2 (1).build' }),
    one(5, 1, null, { className: 'Warrior', ascendancy: 'Titan', file: 'martelo.build' }),
    one(1, 16, 30),
    one(4, 85, 100)
  ]
}
const dropAll = async (of: Of): Promise<void> => {
  startBring()
  await trayTakes({
    ids: droppedParts(of).map(({ id }) => id),
    out: [{ name: 'fase-3.build', why: 'broken' }]
  })
  useBring.setState({ page: APPROVED_PAGE, listed: DROPPED[of].slice(0, 5) })
}
const dropped = (language: Of): ReturnType<typeof defineFixture> =>
  scene({
    tab: 'build',
    language,
    withoutAi: true,
    came: droppedParts(language),
    run: () => dropAll(language)
  })
export const droppedFiles = dropped('pt')
export const droppedFilesEnglish = dropped('en')
/** Every phase of a guide of seven, and nothing to correct. */
const SEVEN = [1, 16, 31, 46, 61, 76, 91]
const seven = SEVEN.map((from, at) =>
  facts(0, {
    id: `phase-${at}`,
    name: `Fase ${at + 1}`,
    file: `fase-${at + 1}.build`,
    guide: '',
    ascendancy: at > 1 ? 'Lich' : null,
    points: 12 + from,
    nameLevel: from,
    lastLevel: (SEVEN[at + 1] ?? 101) - 1
  })
)
export const sevenPhases = scene({
  tab: 'build',
  withoutAi: true,
  came: seven,
  run: async () => {
    startBring()
    await trayTakes({ ids: seven.map(({ id }) => id), out: [] })
  }
})
/** The last file stops a little before the end. */
const short = seven.slice(0, 6).map((one, at) => (at === 5 ? { ...one, lastLevel: 90 } : one))
export const stopsShort = scene({
  tab: 'build',
  withoutAi: true,
  came: short,
  run: async () => {
    startBring()
    await trayTakes({ ids: short.map(({ id }) => id), out: [] })
  }
})
/** Two saved pages at once, and the first has one link. */
const pages = (language: Of): ReturnType<typeof defineFixture> =>
  scene({
    tab: 'build',
    language,
    withoutAi: true,
    run: async () => {
      startBring()
      const page = '<h2>Voidbound Lich</h2>https://pobb.in/Invented1 '
      await bringFiles(['lich.html', 'titan.html'].map((name) => new File([page], name)))
    }
  })
export const twoPages = pages('pt')
export const twoPagesEnglish = pages('en')
/** Before any file, with the steps to get them. */
const empty = { tab: 'build', withoutAi: true, run: () => startBring() } as const
export const noFiles = scene(empty)
export const noFilesEnglish = scene({ ...empty, language: 'en' })
/** A new build, beside the one they had. */
const second = (wait: 'place' | 'kept', language: Of): ReturnType<typeof defineFixture> =>
  scene({
    tab: 'build',
    language,
    withoutAi: true,
    has: [0, 1, 2],
    run: () => {
      startBring()
      const build = 'Voidbound Lich'
      const key = wait === 'place' ? 'placeAsk' : 'placeKept'
      useBring.setState({
        wait,
        lines: [{ who: 'build' }, { who: 'app', says: [{ key, params: { build } }] }]
      })
    }
  })
export const placeAsked = second('place', 'pt')
export const placeAskedEnglish = second('place', 'en')
export const keptAside = second('kept', 'pt')
export const keptAsideEnglish = second('kept', 'en')
