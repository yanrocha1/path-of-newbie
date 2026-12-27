import type { ptUseBuild } from './pt-use-build'

export const enUseBuild: Record<keyof typeof ptUseBuild, string> = {
  useTitle: 'Change build',
  useWho: '{who}, level {level}',
  useStages: '{count} stages',
  useNow: 'In use now',
  useNext: 'Becomes',
  useWas: 'Before',
  useIs: 'In use now',
  useKeeps: 'This conversation goes on with the new build. {before} stays in My builds as it is.',
  useFirst: 'This conversation goes on with it.',
  useAlong: 'Same class and ascendancy: your Leveling marks, pieces and character go along.',
  useThis: 'Use this build',
  useDone: 'Build changed. {before} is still in My builds.',
  useDoneFirst: 'This is the build in use.',
  useDoneLine: 'Build in use: {name}. Before: {before}.',
  useBack: 'Back to the previous one',
  useUndone: 'You went back to {before}. This one is still in My builds.',
  useReplaced: 'Another build is in use now. This one is still in My builds.',
  useGone: 'This card is from before the app reopened. Ask the AI again if you still want it.',
  useRemoved: 'This build is no longer in My builds.',
  useNotDone: 'It could not be changed now. The build in use is the same.'
}
