import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import type { AtlasBuildFit, AtlasWhy } from './atlas-build-types'

/** Words from outside. With spoilers off only `safe` text shows; other text shows its `neutral`. */
export type AtlasText = {
  readonly text: string
  /** Says the same without naming a boss, faction, place or story. */
  readonly neutral?: string
  /** Someone read it and it names none of those. */
  readonly safe?: true
  /** Kept on this PC as this number, with `text` empty, until the Atlas file says it again. */
  readonly number?: number
}

export type AtlasPointKind = 'start' | 'free' | 'choice' | 'notable' | 'small'
export type AtlasTreeKind = 'main' | 'mechanic'

/** What the paths, the point count and the plan checks need of a tree. */
export type AtlasGraph = {
  readonly id: string
  /** The most points a person can place in it. */
  readonly points: number
  /** The file does not say how many the game gives: `points` is then every point there is. */
  readonly pointsUnknown?: true
  readonly starts: readonly number[]
  readonly nodes: Readonly<
    Record<
      string,
      {
        readonly id: number
        readonly point: AtlasPointKind
        /** Each edge is listed on both of its points. */
        readonly edges: readonly number[]
        readonly options: readonly { readonly id: string }[]
      }
    >
  >
}

export type AtlasStep = {
  readonly point: number
  /** The option to choose in a point that has some. */
  readonly option?: string
  /** One sentence. */
  readonly reason?: AtlasText
  /** A question to answer yes before this step, as "were the last maps calm?". */
  readonly gate?: AtlasText
  /** Only there because the path goes through it. */
  readonly onTheWay?: true
}

export type AtlasPart = {
  readonly title?: AtlasText
  readonly goal?: AtlasText
  readonly warning?: AtlasText
  /** Why the rules chose it for the person's build. */
  readonly why?: readonly AtlasWhy[]
  /** The AI proposed it and the person accepted. */
  readonly opinion?: true
  readonly steps: readonly AtlasStep[]
}

export type AtlasPackagePoint = {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly point: AtlasPointKind
  readonly name: AtlasText
  readonly effects: readonly AtlasText[]
  readonly edges: readonly number[]
  readonly options: readonly {
    readonly id: string
    readonly name: AtlasText
    readonly effects: readonly AtlasText[]
  }[]
  readonly requires?: AtlasText
  readonly level?: number
  /** A key into the app's own drawings, never an address. */
  readonly icon?: string
  /** The drawing is someone's portrait: it stays hidden together with the name. */
  readonly iconTells?: true
  /** What the game calls it in its log. It can tell of the story, so no screen and no AI gets it. */
  readonly log?: string
}

/** A curved line between two neighbours: the circle's radius, negative on the other side. */
export type AtlasBend = readonly [from: number, to: number, radius: number]

export type AtlasPackageTree = Omit<AtlasGraph, 'nodes'> & {
  readonly kind: AtlasTreeKind
  readonly name: AtlasText
  /** A key into the app's own drawings: what stands for the whole tree. */
  readonly icon?: string
  readonly bends?: readonly AtlasBend[]
  readonly nodes: Readonly<Record<string, AtlasPackagePoint>>
}

/** A ready route, as its author made it. */
export type AtlasRoute = {
  readonly id: string
  readonly tree: string
  readonly name: AtlasText
  readonly parts: readonly AtlasPart[]
}

/** A stretch the rules can choose. Without `fit` they do not know whom it is for. */
export type AtlasSegment = AtlasPart & {
  readonly id: string
  readonly tree: string
  readonly fit?: AtlasBuildFit
}

/** The checked file of the app's data folder (`readAtlasPackage`). */
export type AtlasPackage = {
  readonly version: string
  /** The game's language, not the app's: `en`, `pt-BR`. */
  readonly language: string
  /** Of what the points do, when it is another. */
  readonly textLanguage?: string
  readonly source: string
  readonly trees: readonly AtlasPackageTree[]
  readonly routes: readonly AtlasRoute[]
  readonly segments: readonly AtlasSegment[]
}

export type AtlasOption = {
  readonly id: string
  /** The game's own name is not shown, so its code, which can say the same, must not be either. */
  readonly codeHidden?: true
  readonly name: string
  readonly stats: readonly string[]
  /** Not all it does is in `stats`. */
  readonly hides?: true
}

/** A point as the screen may show it: a hidden text is empty, and `hides` says there was one. */
export type AtlasNode = Poe2TreeNode & {
  readonly point: AtlasPointKind
  readonly options: readonly AtlasOption[]
  readonly requires?: string
  /** `requires` is only the part that may show. */
  readonly requiresMore?: true
  readonly level?: number
  readonly icon?: string
  readonly hides?: true
}

/** One tree in the passive tree's own shape, so the same map draws it. */
export type AtlasTree = Omit<Poe2CompactTree, 'nodes'> &
  Omit<AtlasGraph, 'nodes'> & {
    readonly kind: AtlasTreeKind
    readonly name: string
    /** As in `AtlasOption`. */
    readonly codeHidden?: true
    readonly language: string
    /** Of all but the names of points and trees. */
    readonly textLanguage: string
    readonly icon?: string
    readonly bends?: readonly AtlasBend[]
    readonly nodes: Readonly<Record<string, AtlasNode>>
  }

export type AtlasPlanOrigin = 'own' | 'imported' | 'chat' | 'package' | 'build'

export type AtlasPlan = {
  readonly tree: string
  readonly name: AtlasText
  readonly origin: AtlasPlanOrigin
  readonly parts: readonly AtlasPart[]
}

/** The most steps the conversation can propose at once. */
export const ATLAS_SUGGESTION_STEPS = 8

/** What the conversation hands over. `readSuggestedSteps` checks it; the person accepts it there.
 *  A number in `option` is its place in the point's list, from 1. */
export type AtlasSuggestion = {
  readonly tree: string
  readonly title: string
  readonly steps: readonly {
    readonly point: number
    readonly option?: string | number
    readonly reason?: string
  }[]
}

export type AtlasPlanProblem =
  | {
      readonly code: 'unreadable' | 'too-large' | 'empty' | 'not-connected' | 'other-tree'
    }
  | {
      readonly code: 'unknown-points' | 'repeated-points' | 'too-many-points'
      readonly count: number
    }

export type AtlasPlanResult =
  | { readonly ok: true; readonly plan: AtlasPlan }
  | { readonly ok: false; readonly problem: AtlasPlanProblem }

/** A suggested step that changes nothing, and why: the person is told instead of it vanishing. */
export type AtlasAside = {
  readonly step: AtlasStep
  /** `in-route`: the route already asks for it. `other-option`: it asks for the point, but not so. */
  readonly why: 'in-route' | 'other-option'
}

export type AtlasSuggestionResult =
  | {
      readonly ok: true
      /** The plan after a yes; the person's own when nothing is new. */
      readonly plan: AtlasPlan | null
      /** What a yes adds; null when the suggestion only follows the route. */
      readonly part: AtlasPart | null
      readonly aside: readonly AtlasAside[]
    }
  | { readonly ok: false; readonly problem: AtlasPlanProblem }
