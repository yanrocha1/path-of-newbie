import { create } from 'zustand'
import { EXAMPLE_ATLAS } from '../data/example-paths'

type ExampleSession = { treeView: 'now' | 'goal'; atlasStep: number }

/** What the person tried on the example character; survives tab changes, not restarts. */
export const useExampleSession = create<ExampleSession>(() => ({
  treeView: 'now',
  atlasStep: EXAMPLE_ATLAS.firstStep
}))
