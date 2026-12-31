// The phases of an invented guide, from the first one that arrives to the build made of them.
import { pickOnly, type PartFacts } from '../../../../shared/poe2/build'
import type { defineFixture } from '../../component-fixtures/component-fixture'
import { keptBuild } from '../build/kept-build.test-support'
import { pause } from '../playing/pretend-app.fixture-data'
import { openTab } from '../shell/shell-place'
import { arrived } from './bring-flow'
import { confirmOrder, finishParts, joinGuides, pickPart, trayTakes } from './bring-parts'
import { editParts, joinKept } from './kept-parts'
import { useBring } from './bring-state'
import { answerBring, bringFiles, startBring } from './bring-store'
import {
  APPROVED_PAGE,
  APPROVED_PHASES,
  BIG,
  FOUR_PHASES,
  type GuidePhase,
  type Of,
  PAGE,
  PHASES,
  approvedGuide,
  facts,
  scene,
  showGuide
} from './bring-story.fixture-data'

const approvedParts = (of: Of, phases: readonly GuidePhase[]): PartFacts[] =>
  phases.flatMap(([from, to, name], at) =>
    name
      ? [
          facts(0, {
            id: `phase-${at}`,
            name: name[of],
            file: `${of === 'pt' ? 'fase' : 'phase'}-${at + 1}.build`,
            guide: APPROVED_PAGE,
            ascendancy: 'Lich',
            points: 20 + at * 24,
            nameLevel: from,
            lastLevel: to
          })
        ]
      : []
  )
const approvedBring = (
  language: Of,
  phases: readonly GuidePhase[] = APPROVED_PHASES
): ReturnType<typeof defineFixture> =>
  scene({
    tab: 'build',
    language,
    withoutAi: true,
    came: approvedParts(language, phases),
    run: async () => {
      showGuide(approvedGuide(language, phases))
      startBring()
      await answerBring(`https://${APPROVED_PAGE}`)
      await trayTakes({ ids: approvedParts(language, phases).map(({ id }) => id), out: [] })
    }
  })
export const bringBuild = approvedBring('pt')
export const bringBuildEnglish = approvedBring('en')
export const bringWhole = approvedBring('pt', FOUR_PHASES)
export const bringWholeEnglish = approvedBring('en', FOUR_PHASES)
/** The Build tab before there is one, and the same screen in the first run. */
export const noBuild = scene({ tab: 'build', withoutAi: true })
export const noBuildEnglish = scene({ tab: 'build', language: 'en' })
/** The same tab, with phases that came and were left for later. */
const left = { came: [facts(0), facts(1), facts(2)], tab: 'build', withoutAi: true } as const
const leave = async (): Promise<void> => {
  await arriving([0, 1, 2])
  openTab('build')
}
export const noBuildWaiting = scene({ ...left, run: leave })
export const noBuildWaitingEnglish = scene({ ...left, language: 'en', run: leave })

async function guideOpen(): Promise<void> {
  startBring()
  await answerBring(`https://${PAGE}`)
}
async function arriving(ids: readonly number[]): Promise<void> {
  await guideOpen()
  await trayTakes({ ids: ids.map((at) => `phase-${at}`), out: [] })
}

/** The notices fold what they have to say into one line. */
const openNotice = async (): Promise<void> => {
  await pause()
  const lines = [...document.querySelectorAll('button')]
  lines.find(({ textContent }) => /(?:Ver|View)$/.test(textContent?.trim() ?? ''))?.click()
}

const three = { came: [facts(0), facts(1), facts(2)], run: () => arriving([0, 1, 2]) }
/** Three of the five phases of the list, with the guide beside. */
export const threeOfFive = scene({ ...three, tab: 'build' })
export const threeOfFiveEnglish = scene({ ...three, tab: 'build', language: 'en' })
export const threeOfFiveFirstRun = scene({
  ...three,
  over: 'first-use',
  run: async () => {
    document.querySelector<HTMLElement>('.setup-two > button:last-child')?.click()
    await pause()
    await arriving([0, 1, 2])
  }
})
/** The whole list in a low window: what goes on stays in sight. */
export const fiveFirstRun = scene({
  over: 'first-use',
  came: [facts(0), facts(1), facts(2), facts(3), facts(4)],
  run: async () => {
    document.querySelector<HTMLElement>('.setup-two > button:last-child')?.click()
    await pause()
    await arriving([0, 1, 2, 3, 4])
  }
})
export const orderFirstRun = scene({
  over: 'first-use',
  came: [facts(0), facts(1), facts(2, { nameLevel: null }), facts(3), facts(4)],
  run: async () => {
    document.querySelector<HTMLElement>('.setup-two > button:last-child')?.click()
    await pause()
    await arriving([0, 1, 2, 3, 4])
    await finishParts()
  }
})
/** What the conversation teaches, before the first one. */
export const teaching = scene({ tab: 'build', run: guideOpen })

const unsure = {
  came: [
    facts(0),
    facts(1),
    facts(2, { nameLevel: null }),
    facts(3, { nameLevel: null }),
    facts(4)
  ],
  run: async () => {
    await arriving([0, 1, 2, 3, 4])
    await finishParts()
  }
}
export const order = scene({ ...unsure, tab: 'build' })
export const orderEnglish = scene({ ...unsure, tab: 'build', language: 'en' })

const finals = [
  facts(0),
  facts(4, { id: 'phase-4', name: 'Final barato' }),
  facts(4, { id: 'phase-5', name: 'Final caro', points: 124 })
]
export const either = scene({
  tab: 'build',
  came: finals,
  run: async () => {
    await arriving([0, 4, 5])
    await finishParts()
  }
})

const came = async (): Promise<void> => {
  startBring()
  useBring.setState({ lines: [] })
  await arrived()
}
export const joined = scene({ tab: 'build', has: [0, 1, 2, 3, 4], run: came })
const start = { has: [0], reach: { level: 20, isSure: true } } as const
export const onlyPart = scene({ ...start, tab: 'build', run: came })
export const onlyPartEnglish = scene({
  ...start,
  tab: 'build',
  chatting: true,
  language: 'en',
  run: came
})
export const nearTheEnd = scene({
  ...start,
  tab: 'playing',
  chatting: true,
  gameLevel: 18,
  run: openNotice
})
const coming = {
  tab: 'playing',
  chatting: true,
  has: [0, 1, 2, 3, 4],
  gameLevel: 53,
  run: openNotice
} as const
export const phaseComing = scene(coming)
export const phaseComingEnglish = scene({ ...coming, language: 'en' })
export const edit = scene({ tab: 'build', has: [0, 1, 2, 3, 4], run: editParts })

const site = { kind: 'guide', from: 'maxroll.gg' } as const
const apart = PHASES.slice(0, 3).map(([name], at) =>
  keptBuild(at === 0 ? BIG.source.importedAt : `2026-01-0${at + 1}T12:00:00.000Z`, {
    id: `apart-${at}`,
    current: at === 0,
    name,
    origin: site,
    reach: at === 2 ? null : { level: PHASES[at + 1]![1], isSure: false },
    level: null
  })
)
export const apartBuilds = scene({ tab: 'builds', has: [0], kept: apart })
export const apartBuildsEnglish = scene({ tab: 'builds', has: [0], kept: apart, language: 'en' })
export const apartJoined = scene({
  tab: 'builds',
  chatting: true,
  has: [0],
  kept: apart,
  run: () => joinKept(apart)
})

/** The campaign of one guide, and the rest of another. */
const OTHER_PAGE = 'maxroll.gg/poe2/build-guides/lich-da-neblina'
const twoGuides = [
  facts(0, {
    id: 'phase-0',
    name: 'Bruxa do Brejo - Campanha',
    file: 'Bruxa do Brejo - Campanha',
    points: 40,
    nameLevel: null
  }),
  ...(
    [
      ['Lich da Neblina - Campanha', 44],
      ['Lich da Neblina - Ato 4 em diante', 62],
      ['Lich da Neblina - Primeiros mapas', 92],
      ['Lich da Neblina - Final', 121]
    ] as const
  ).map(([name, points], at) =>
    facts(1, {
      id: `phase-${at + 1}`,
      name,
      file: name,
      points,
      guide: OTHER_PAGE,
      nameLevel: null
    })
  )
]
const mixed = {
  tab: 'build',
  came: twoGuides,
  run: () => arriving([0, 1, 2, 3, 4]).then(finishParts)
} as const
export const twoGuidesAsked = scene(mixed)
const mixedOrder = { ...mixed, run: () => mixed.run().then(() => joinGuides()) }
export const twoGuidesOrder = scene(mixedOrder)
export const twoGuidesOrderEnglish = scene({ ...mixedOrder, language: 'en' })
export const twoGuidesEither = scene({ ...mixed, run: () => mixedOrder.run().then(confirmOrder) })
/** The question comes before anything is mixed, and the guide left out stays a press away. */
export const twoGuidesFirst = scene({ ...mixed, run: () => arriving([0, 1, 2, 3, 4]) })
export const twoGuidesFirstEnglish = scene({
  ...mixed,
  language: 'en',
  run: () => arriving([0, 1, 2, 3, 4])
})
/** The files of both dropped at once, with no guide open beside. */
const bothDropped = {
  ...mixed,
  withoutAi: true,
  run: () => {
    startBring()
    return trayTakes({ ids: twoGuides.map(({ id }) => id), out: [] })
  }
} as const
export const twoGuidesDropped = scene(bothDropped)
export const twoGuidesDroppedEnglish = scene({ ...bothDropped, language: 'en' })
const oneOfTwo = { ...mixed, run: () => arriving([0, 1, 2, 3, 4]).then(() => pickPart('phase-1')) }
export const twoGuidesPicked = scene(oneOfTwo)
export const twoGuidesPickedEnglish = scene({ ...oneOfTwo, language: 'en' })

/** A guide that writes its own name in every file, and nothing of the phase. */
const oneName = {
  tab: 'build',
  came: [40, 80, 118].map((points, at) =>
    facts(1, {
      id: `phase-${at}`,
      name: 'Lich da Neblina',
      file: 'Lich da Neblina',
      mark: String(at),
      points,
      nameLevel: null
    })
  ),
  run: () => arriving([0, 1, 2])
} as const
export const sameName = scene(oneName)
export const sameNameEnglish = scene({ ...oneName, language: 'en' })
export const sameNameOnly = scene({
  ...oneName,
  run: () => arriving([0, 1, 2]).then(() => pickPart(pickOnly('phase-1')))
})

/** Of one class and no link: only the names say there are two guides. */
const byName = {
  tab: 'build',
  came: twoGuides.map((one) => ({ ...one, guide: '' })),
  run: () => arriving([0, 1, 2, 3, 4])
} as const
export const guidesByName = scene(byName)
export const guidesByNameEnglish = scene({ ...byName, language: 'en' })
const byNamePicked = {
  ...byName,
  run: () => arriving([0, 1, 2, 3, 4]).then(() => pickPart('phase-1'))
}
export const guidesByNamePicked = scene(byNamePicked)
export const guidesByNamePickedEnglish = scene({ ...byNamePicked, language: 'en' })

const DAY = Date.UTC(2026, 11, 20, 15, 30)
/** Two versions of one phase, and two endings that ask for the same. */
const twins = {
  tab: 'build',
  came: [
    facts(0, { mark: 'a' }),
    facts(2, { id: 'phase-1', mark: 'old', made: DAY }),
    facts(2, { id: 'phase-2', mark: 'new', made: DAY + 86_400_000 }),
    facts(4, { id: 'phase-3', name: 'Final de fogo', file: 'Final de fogo', mark: 'b' }),
    facts(4, { id: 'phase-4', name: 'Final de gelo', file: 'Final de gelo', mark: 'c' })
  ],
  run: () => arriving([0, 1, 2, 3, 4])
} as const
export const versions = scene(twins)
export const versionsEnglish = scene({ ...twins, language: 'en' })
/** A file of none of the names in the list of the guide. */
const odd = {
  tab: 'build',
  came: [facts(0), facts(1, { name: 'Lich v3', file: 'Lich v3' })],
  run: async () => {
    await arriving([0, 1])
    useBring.setState({ listed: PHASES.map(([name]) => name) })
  }
} as const
export const listUnsure = scene(odd)
export const listUnsureEnglish = scene({ ...odd, language: 'en' })
const pageOf = (inside: string): File =>
  new File([`<link rel="canonical" href="https://${PAGE}">${inside}</body></html>`], 'guia.html')
const cutPage = async (): Promise<void> => {
  await guideOpen()
  await bringFiles([
    new File(
      [`<link rel="canonical" href="https://${PAGE}"><button role="radio">Ato 4`],
      'guia.html'
    )
  ])
}
export const pageCut = scene({ tab: 'build', run: cutPage })
export const pageCutEnglish = scene({ tab: 'build', language: 'en', run: cutPage })
const savedPage = (inside: string) => async (): Promise<void> => {
  await guideOpen()
  await bringFiles([pageOf(inside)])
}
const UNREAD = '<button role="radio">Ato 4</button><button role="radio"></button>'
export const pageUnread = scene({ tab: 'build', run: savedPage(UNREAD) })
export const pageUnreadEnglish = scene({ tab: 'build', language: 'en', run: savedPage(UNREAD) })
export const pageNoPhases = scene({ tab: 'build', run: savedPage('') })
export const pageNoPhasesEnglish = scene({ tab: 'build', language: 'en', run: savedPage('') })
const begun = { ...coming, gameLevel: 55 }
export const phaseBegun = scene(begun)
export const phaseBegunEnglish = scene({ ...begun, language: 'en' })
