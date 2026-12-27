import type { ptGear } from './pt-gear'

/** The items, always said whose they are: the person's, or those the build asks for. */
export const enGear: Record<keyof typeof ptGear, string> = {
  gearOwn: 'You wear',
  gearGoal: 'Build goal',
  gearGoalShort: 'Goal',
  gearWhose: 'Whose items',
  gearSeeGoal: 'See the goal',
  gearSeeOwn: 'See what you wear',
  gearCopyIt: 'I do not know this item yet. In the game, hover it and press Ctrl+C.',
  gearCopyMore: 'Empty place? In the game, hover the item and press Ctrl+C.',
  gearHandTaken: 'Your weapon takes both hands.',
  gearNothing: 'You have not copied any of your items yet. These are the ones the build asks for.',
  gearNothingYours: 'Your items show up here',
  gearNothingHow: 'In the game, hover each item you wear and press Ctrl+C.',
  gearAsks: 'The build asks for: {name}',
  gearNotYet: 'The build asks for another item here',
  gearToChange: 'not the build’s yet',
  gearYours: 'Yours',
  gearAsked: 'The build asks for',
  gearUnknown: 'Not known yet',
  gearNoLines: 'Copy it again in the game to see its bonuses.',
  gearUnsaid: 'The build does not say which item',
  gearNone: 'The build has no item here',
  gearNumbersBuild: 'Build numbers',
  gearNumbersYours: 'Your numbers',
  numbersNeedGame: 'To see your numbers, let the app follow the game.',
  numbersUpdating: 'updating',
  numbersNotUpdated: 'Could not update now. These are the last ones worked out.'
}
