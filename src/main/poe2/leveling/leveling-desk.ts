import {
  choiceOf,
  type CampaignNow,
  guideActs,
  guideBegins,
  keysOf,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  NO_POINT,
  type GameOfGuide,
  type LevelingEdits,
  type LevelingMarks,
  type LevelingPerson,
  type LevelingPlan,
  type LevelingStep,
  type SaidCampaign,
  whereOf,
  withAllTaken,
  withMark,
  withoutAllTaken,
  withoutYesOf
} from '../../../shared/poe2/leveling'
import type { Poe2Build, Poe2TreeVersion } from '../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { BuildPlace } from '../build/kept-shelf'
import { answerFor, nameOf, withAnswer, type CampaignOwner } from './campaign-answers'
import type { LevelingFiles } from './leveling-files'
import {
  marksOfPerson,
  withEachMarks,
  withMarksOf,
  withOwner,
  type MarksFile
} from './marks-by-person'

export type LevelingOutside = {
  /** The app's own folder. */
  readonly root: string
  /** The build on the screens and all its places, as they are at one moment. */
  readonly place: () => Promise<BuildPlace | null>
  readonly files: LevelingFiles
  readonly game: () => Promise<GameOfGuide>
  /** The drawing of a tree, to name its points; null when it did not open. */
  readonly tree?: (version: Poe2TreeVersion) => Promise<Poe2CompactTree | null>
  /** Whoever plays the build on the screens; nobody when it is of another. */
  readonly person: () => Promise<LevelingPerson>
  /** Whose answer about the campaign is asked and kept. */
  readonly owner: () => Promise<CampaignOwner>
  readonly changed: () => void
}

/** The leveling of the build on the screens, by the path in use. */
export function levelingDesk({
  root,
  place: placeNow,
  files,
  game: gameNow,
  tree,
  person,
  owner,
  changed
}: LevelingOutside) {
  /** What the person keeps on the disk and does not open now is not a reason to show no plan. */
  const orNone = <T>(reading: Promise<T | null>): Promise<T | null> =>
    reading.catch((error: unknown) => {
      console.error('[poe2] a file of the leveling did not open', (error as { code?: string }).code)
      return null
    })
  const game = async ({ sets }: Poe2Build): Promise<GameOfGuide> => {
    const version = sets.trees.find(({ index }) => index === sets.activeTreeIndex)?.treeVersion
    const [known, drawn] = await Promise.all([gameNow(), version ? tree?.(version) : null])
    return { ...known, tree: drawn }
  }
  /** A path with nothing of its own goes by what was written for the build. */
  const editsOf = async ({ folder, ownFolder }: BuildPlace): Promise<LevelingEdits | null> =>
    (await files.edits.read(folder)) ?? (folder === ownFolder ? null : files.edits.read(ownFolder))

  const said = async (): Promise<CampaignNow> => {
    const [file, whose, who] = await Promise.all([files.campaign.read(root), owner(), person()])
    return { answer: answerFor(file, whose, who), whose: nameOf(whose), isNew: file === null }
  }

  /** Who plays the build on the screens has their own marks in it. */
  async function changeMarks(
    { ownFolder }: BuildPlace,
    alter: (marks: LevelingMarks) => LevelingMarks
  ): Promise<void> {
    const [{ character, rival }, who] = await Promise.all([owner(), person()])
    await files.marks.change(ownFolder, (file) =>
      withMarksOf(file, character, { ...who, rival }, alter)
    )
  }

  async function planOf(place: BuildPlace, edits?: LevelingEdits): Promise<LevelingPlan> {
    const { build } = place.saved
    const [known, file, written, who, answer, whose] = await Promise.all([
      game(build),
      orNone(files.marks.read(place.ownFolder)),
      edits ?? orNone(editsOf(place)),
      person(),
      orNone(said()),
      owner()
    ])
    const marks = marksOfPerson(file, whose.character, { ...who, rival: whose.rival })
    return makePlan({
      build: place.id,
      path: place.path,
      guide: guideActs(build, known),
      begins: guideBegins(build),
      edits: written ?? NO_EDITS,
      marks: marks ?? NO_MARKS,
      person: who,
      isFree: known.isFree,
      said: answer?.answer ?? null
    })
  }

  async function mark(
    step: string,
    alter: (marks: LevelingMarks, step: LevelingStep) => LevelingMarks
  ): Promise<boolean> {
    const place = await placeNow()
    if (!place) {
      return false
    }
    const { acts } = await planOf(place)
    const found = acts.flatMap(({ steps }) => steps).find(({ id }) => id === step)
    if (!found) {
      return false
    }
    await changeMarks(place, (marks) => alter(marks, found))
    changed()
    return true
  }

  return {
    said,
    get: async (): Promise<LevelingPlan | null> => {
      const place = await placeNow()
      return place && planOf(place)
    },
    /** Gives the marks an older version kept to one character, once it is known who plays. */
    nameMarks: async (): Promise<void> => {
      const [place, { character, rival }, who] = await Promise.all([placeNow(), owner(), person()])
      if (!place || character === null) {
        return
      }
      const named = (file: MarksFile | null) => withOwner(file, character, { ...who, rival })
      if (named(await files.marks.read(place.ownFolder))) {
        await files.marks.change(place.ownFolder, (file) => named(file) ?? file!)
      }
    },
    mark: (step: string, done: boolean): Promise<boolean> =>
      mark(step, (marks, found) => withMark(marks, found, done)),
    choose: async (step: string, option: string | null): Promise<boolean> => {
      if (option !== null && !choiceOf(step)?.options.some(({ id }) => id === option)) {
        return false
      }
      return mark(step, (saved) => {
        const marks = withoutYesOf(saved, step)
        const { [step]: _, ...others } = marks.options
        return option === null
          ? { ...marks, options: others }
          : {
              ...marks,
              steps: { ...marks.steps, [step]: true },
              options: { ...others, [step]: option }
            }
      })
    },
    tookAll: async (all: boolean | null): Promise<boolean> => {
      const [place, who] = await Promise.all([placeNow(), person()])
      const { level } = who
      if (!place || level === null) {
        return false
      }
      await changeMarks(place, (marks) =>
        all === null
          ? withoutAllTaken(marks)
          : withAllTaken(marks, level, all, whereOf(who, null).now)
      )
      changed()
      return true
    },
    /** The app's own, from the build, or back to the one the AI wrote, which is never erased. */
    useOwn: async (own: boolean): Promise<boolean> => {
      const place = await placeNow()
      if (!place) {
        return false
      }
      const holder = (await files.edits.read(place.folder)) ? place.folder : place.ownFolder
      if (!(await files.edits.read(holder))) {
        return false
      }
      await files.edits.change(holder, (edits) => {
        const { aside: _, ...whole } = edits ?? NO_EDITS
        return own ? { ...whole, aside: keysOf(whole) } : whole
      })
      changed()
      return true
    },
    say: async (answer: Exclude<SaidCampaign, null>, whose: string | null): Promise<boolean> => {
      const now = await owner()
      if (whose !== null && whose !== nameOf(now)) {
        return false
      }
      await files.campaign.change(root, (file) =>
        whose === null
          ? (file ?? { version: 1, answer, at: new Date().toISOString() })
          : withAnswer(file, now, answer)
      )
      changed()
      return true
    },
    /** What the AI wrote in an older version of a build, and the marks that still have a step in this one,
     *  which is new here. */
    carryMarks: async (from: string, to: { build: Poe2Build; folder: string }): Promise<void> => {
      const [marks, edits] = await Promise.all([
        orNone(files.marks.read(from)),
        orNone(files.edits.read(from))
      ])
      if (edits) {
        await files.edits.change(to.folder, () => edits)
      }
      if (!marks) {
        return
      }
      const known = await game(to.build)
      const stillOf = (one: LevelingMarks): LevelingMarks => {
        const { acts } = makePlan({
          build: '',
          path: '',
          guide: guideActs(to.build, known),
          edits: edits ?? NO_EDITS,
          marks: one,
          person: NOBODY,
          said: null
        })
        const steps = new Set(acts.flatMap((act) => act.steps.map(({ id }) => id)))
        const still = <T>(all: Readonly<Record<string, T>>): Record<string, T> =>
          Object.fromEntries(
            Object.entries(all).filter(([id]) => steps.has(id) || id.startsWith(NO_POINT))
          )
        return {
          ...one,
          steps: still(one.steps),
          options: still(one.options),
          ...(one.points && { points: still(one.points) })
        }
      }
      await files.marks.change(to.folder, () => withEachMarks(marks, stillOf))
    },
    /** For the AI's tool: `alter` may refuse by throwing, and then nothing is written. The plan is the
     *  one that build and path have after it. */
    write: async (
      alter: (edits: LevelingEdits, place: BuildPlace) => Promise<LevelingEdits>
    ): Promise<LevelingPlan | null> => {
      const place = await placeNow()
      if (!place) {
        return null
      }
      const own = place.folder === place.ownFolder ? null : files.edits.read(place.ownFolder)
      const after = await files.edits.change(place.folder, async (edits) =>
        alter(edits ?? (await own) ?? NO_EDITS, place)
      )
      changed()
      return planOf(place, after)
    }
  }
}
export type LevelingDesk = ReturnType<typeof levelingDesk>
