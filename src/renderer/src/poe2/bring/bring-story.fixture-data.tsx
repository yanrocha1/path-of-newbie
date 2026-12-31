// An invented guide, and the app as it is while its phases are brought.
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

export const PAGE = 'maxroll.gg/poe2/build-guides/bruxa-do-brejo'
export const PHASES = [
  ['Campanha: besta', 1, 24],
  ['Campanha: lacaios (nível 20)', 20, 47],
  ['Primeiros mapas', 55, 88],
  ['Meio do caminho', 82, 109],
  ['Final', 90, 122]
] as const

export type Of = 'pt' | 'en'
/** The guide of the approved picture: one of its five phases was not downloaded yet. */
export const APPROVED_PAGE = 'maxroll.gg/poe2/build-guides/voidbound-lich'
/** From which level to which, and its name when it came. */
export type GuidePhase = readonly [
  from: number,
  to: number,
  name: Readonly<Record<Of, string>> | null
]
export const APPROVED_PHASES: readonly GuidePhase[] = [
  [1, 30, { pt: 'Começo', en: 'Start' }],
  [31, 52, { pt: 'Meio da campanha', en: 'Mid campaign' }],
  [53, 67, null],
  [68, 84, { pt: 'Primeiros mapas', en: 'First maps' }],
  [85, 100, { pt: 'Build pronta', en: 'Finished build' }]
]
const line = (width: string, height = 10): string =>
  `<i style="display:block;width:${width};height:${height}px;margin:10px 0;background:#cfc9c4"></i>`
/** A guide whose four phases all came. */
export const FOUR_PHASES: readonly GuidePhase[] = [
  [1, 30, { pt: 'Começo', en: 'Start' }],
  [31, 64, { pt: 'Campanha', en: 'Campaign' }],
  [65, 84, { pt: 'Primeiros mapas', en: 'First maps' }],
  [85, 100, { pt: 'Build pronta', en: 'Finished build' }]
]
export const approvedGuide = (of: Of, phases: readonly GuidePhase[] = APPROVED_PHASES): string => {
  const say = of === 'pt' ? ['Baixe cada fase', 'Nível', 'a'] : ['Get each phase', 'Level', 'to']
  return `<div style="height:100%;box-sizing:border-box;padding:24px 28px;overflow:hidden;font:600 14px/1.5 sans-serif;color:#2a2522;background:#e8e4dc">
<b style="font-size:23px">Voidbound Lich</b>${line('92%')}${line('84%')}${line('60%')}${line('100%', 120)}${line('88%')}<p style="font-size:16px">${say[0]}</p>
${phases.map(([from, to]) => `<p style="margin:6px 0;padding:10px 14px;background:#dad5cb">${say[1]} ${from} ${say[2]} ${to}</p>`).join('')}</div>`
}
let shownGuide = ''
export const showGuide = (page: string): void => {
  shownGuide = page
}

const GUIDE = `<div style="height:100%;font:16px/1.6 sans-serif;color:#d8dde6;background:#1c2430">
<div style="padding:26px 34px"><h1>Bruxa do Brejo</h1><p>Guia inventado, só para esta foto.</p>
${PHASES.map(([name, level]) => `<p><button style="padding:10px 16px;min-width:340px;text-align:left">${name}<br><small>Lv. ${level}+</small></button></p>`).join('')}
</div></div>`

export const facts = (at: number, more: Partial<PartFacts> = {}): PartFacts => {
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

export const BIG = bigBuild as unknown as Poe2Build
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

export const scene = (story: Scene): ReturnType<typeof defineFixture> =>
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
