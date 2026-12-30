// The phases of an invented guide, from the first one that arrives to the build made of them.
import type {
  PartFacts,
  PartReach,
  Poe2BroughtBuild,
  Poe2Build,
  Poe2BuildPart,
  Poe2KeptBuild,
  Poe2KeptPart
} from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { defineFixture } from '../../component-fixtures/component-fixture'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { useBuild } from '../build/current-build'
import { keptBuild } from '../build/kept-build.test-support'
import { tellKept } from '../build/kept-builds'
import { useLive } from '../playing/live-character'
import { Full, pause, prepare, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { openTab } from '../shell/shell-place'
import { arrived } from './bring-flow'
import { confirmOrder, finishParts, joinGuides, trayTakes } from './bring-parts'
import { editParts, joinKept } from './kept-parts'
import { useBring } from './bring-state'
import { answerBring, startBring } from './bring-store'

const PAGE = 'maxroll.gg/poe2/build-guides/bruxa-do-brejo'
const PHASES = [
  ['Campanha: besta', 1, 24],
  ['Campanha: lacaios (nível 20)', 20, 47],
  ['Primeiros mapas', 55, 88],
  ['Meio do caminho', 82, 109],
  ['Final', 90, 122]
] as const

type Of = 'pt' | 'en'
/** The guide of the approved picture: one of its five phases was not downloaded yet. */
const APPROVED_PAGE = 'maxroll.gg/poe2/build-guides/voidbound-lich'
const APPROVED_PHASES = [
  [1, 30, { pt: 'Começo', en: 'Start' }],
  [31, 52, { pt: 'Meio da campanha', en: 'Mid campaign' }],
  [53, 67, null],
  [68, 84, { pt: 'Primeiros mapas', en: 'First maps' }],
  [85, 100, { pt: 'Build pronta', en: 'Finished build' }]
] as const
const line = (width: string, height = 10): string =>
  `<i style="display:block;width:${width};height:${height}px;margin:10px 0;background:#cfc9c4"></i>`
const approvedGuide = (of: Of): string => {
  const say = of === 'pt' ? ['Baixe cada fase', 'Nível', 'a'] : ['Get each phase', 'Level', 'to']
  return `<div style="height:100%;box-sizing:border-box;padding:24px 28px;overflow:hidden;font:600 14px/1.5 sans-serif;color:#2a2522;background:#e8e4dc">
<b style="font-size:23px">Voidbound Lich</b>${line('92%')}${line('84%')}${line('60%')}${line('100%', 120)}${line('88%')}<p style="font-size:16px">${say[0]}</p>
${APPROVED_PHASES.map(([from, to]) => `<p style="margin:6px 0;padding:10px 14px;background:#dad5cb">${say[1]} ${from} ${say[2]} ${to}</p>`).join('')}</div>`
}
let shownGuide = ''

const GUIDE = `<div style="height:100%;font:16px/1.6 sans-serif;color:#d8dde6;background:#1c2430">
<div style="padding:26px 34px"><h1>Bruxa do Brejo</h1><p>Guia inventado, só para esta foto.</p>
${PHASES.map(([name, level]) => `<p><button style="padding:10px 16px;min-width:340px;text-align:left">${name}<br><small>Lv. ${level}+</small></button></p>`).join('')}
</div></div>`

const facts = (at: number, more: Partial<PartFacts> = {}): PartFacts => {
  const [name, level, points] = PHASES[at]!
  return {
    id: `phase-${at}`,
    name,
    file: name,
    guide: PAGE,
    className: 'Witch',
    ascendancy: at === 0 ? null : 'Lich',
    points,
    fileLevel: null,
    nameLevel: level,
    lastLevel: null,
    ...more
  }
}
const brought = (all: readonly PartFacts[]): Poe2BroughtBuild[] =>
  all.map((one, at) => ({ ...one, at, site: 'maxroll.gg', gems: 5 })).toReversed()
const partIn = (at: number): Poe2BuildPart & Poe2KeptPart => ({
  ...facts(at),
  level: PHASES[at]![1],
  by: 'name',
  used: true
})

const BIG = bigBuild as unknown as Poe2Build
const WHOLE = BIG.sets.trees.at(-1)!
const LAST_GEMS = BIG.sets.skills.at(-1)!
/** One stage for each phase, as the main process makes them of the files. */
function buildOf(parts: readonly Poe2BuildPart[], reach: PartReach | null = null): Poe2Build {
  const source = { ...BIG.source, title: 'Bruxa do Brejo', guide: PAGE, parts, reach }
  const titles = parts.map(
    ({ level }, at) => `Level ${level}-${(parts[at + 1]?.level ?? (reach?.level ?? 100) + 1) - 1}`
  )
  const last = parts.length
  return {
    ...BIG,
    source: source as Poe2Build['source'],
    sets: {
      ...BIG.sets,
      trees: parts.map(({ points }, at) => ({
        ...WHOLE,
        index: at + 1,
        title: titles[at]!,
        // A few of the campaign's points are given back when the maps begin.
        nodes: WHOLE.nodes.slice(at > 1 ? 4 : 0, points + (at > 1 ? 4 : 0)),
        // And some count with one set of weapons from there on.
        weaponSet1Nodes: at > 1 ? WHOLE.nodes.slice(20, 26) : []
      })),
      activeTreeIndex: last,
      skills: titles.map((title, at) => ({
        ...LAST_GEMS,
        id: String(at + 1),
        title,
        groups: LAST_GEMS.groups.slice(0, 2 + at)
      })),
      activeSkillSetId: String(last),
      items: titles.map((title, at) => ({
        ...BIG.sets.items.at(-1)!,
        id: String(at + 1),
        title
      })),
      activeItemSetId: String(last)
    }
  }
}
const keptOf = (parts: readonly Poe2BuildPart[], reach: PartReach | null): Poe2KeptBuild =>
  keptBuild(BIG.source.importedAt, {
    current: true,
    name: 'Bruxa do Brejo',
    guide: PAGE,
    parts,
    reach
  })

type Scene = Story & {
  /** What came by the guide's button. */
  came?: readonly PartFacts[]
  /** The phases of the build in use. */
  has?: readonly number[]
  reach?: PartReach | null
  kept?: readonly Poe2KeptBuild[]
  run?: () => Promise<void> | void
}

function show(scene: Scene): void {
  const { came = [], has, reach = null, kept } = scene
  const parts = (has ?? []).map(partIn)
  const build = has ? buildOf(parts, reach) : null
  prepare({ card: null, canFollow: true, character: build ? 'build' : 'none', ...scene })
  const list = kept ?? (build ? [keptOf(parts, reach)] : [])
  pretendAlso({
    poe2Build: {
      getCurrent: async () => build,
      importLink: async () => ({ ok: false, error: { code: 'link-not-accepted', details: {} } }),
      listKept: async () => list,
      listBrought: async () => brought(came),
      partsOf: async (id) =>
        kept ? [{ ...partIn(kept.findIndex((one) => one.id === id)), id }] : parts,
      joinParts: async () => {
        const all = (kept ?? PHASES).map((_, at) => partIn(at))
        tellKept([keptOf(all, null)])
        return { ok: true, build: buildOf(all) }
      }
    }
  })
  tellKept(list)
  if (build) {
    const told = summariseBuild(build)
    usePoe2Preferences.setState({ build: told.key })
    useBuild.setState({ build, told, selection: savedSelection(build), loaded: true })
  }
  if (scene.gameLevel) {
    useLive.setState({
      game: {
        level: scene.gameLevel,
        taken: null,
        source: 'game-log',
        at: '2026-01-01T00:00:00Z'
      }
    })
  }
}

/** Outside Electron a `<webview>` is an empty box: the made-up guide goes inside it. */
function showGuideInPages(): void {
  new MutationObserver(() => {
    for (const page of document.querySelectorAll('webview:empty')) {
      // No iframe: one taken out while it loads leaves the check waiting for ever.
      const site = document.createElement('div')
      site.attachShadow({ mode: 'open' }).innerHTML = shownGuide || GUIDE
      site.style.cssText = 'width:100%;height:100%'
      page.append(site)
      setTimeout(() => page.dispatchEvent(new Event('did-stop-loading')), 60)
    }
  }).observe(document.body, { childList: true, subtree: true })
}

const scene = (story: Scene): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => {
      showGuideInPages()
      show(story)
    },
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show(story)
      await pause()
      await story.run?.()
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })

const approvedParts = (of: Of): PartFacts[] =>
  APPROVED_PHASES.flatMap(([from, to, name], at) =>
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
const approvedBring = (language: Of): ReturnType<typeof defineFixture> =>
  scene({
    tab: 'build',
    language,
    withoutAi: true,
    came: approvedParts(language),
    run: async () => {
      shownGuide = approvedGuide(language)
      startBring()
      await answerBring(`https://${APPROVED_PAGE}`)
      await trayTakes({ ids: approvedParts(language).map(({ id }) => id), out: [] })
    }
  })
export const bringBuild = approvedBring('pt')
export const bringBuildEnglish = approvedBring('en')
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
  facts(0, { id: 'phase-0', name: 'Bruxa do Brejo - Campanha', points: 40, nameLevel: null }),
  ...(
    [
      ['Lich da Neblina - Campanha', 44],
      ['Lich da Neblina - Ato 4 em diante', 62],
      ['Lich da Neblina - Primeiros mapas', 92],
      ['Lich da Neblina - Final', 121]
    ] as const
  ).map(([name, points], at) =>
    facts(1, { id: `phase-${at + 1}`, name, points, guide: OTHER_PAGE, nameLevel: null })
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
const begun = { ...coming, gameLevel: 55 }
export const phaseBegun = scene(begun)
export const phaseBegunEnglish = scene({ ...begun, language: 'en' })
