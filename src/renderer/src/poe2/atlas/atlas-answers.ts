import type { AtlasAnswers } from './atlas-saved'
import { changeKept, useCurrentAtlas } from './atlas-store'

/** What the person said of the build on the screen, kept with its Atlas. */
export function useAtlasAnswers(): AtlasAnswers {
  return useCurrentAtlas().answers
}

export function answerAtlas(answers: AtlasAnswers): void {
  changeKept((atlas) => ({ ...atlas, answers }))
}
