import type { ptToGame } from './pt-to-game'

export const enToGame: Record<keyof typeof ptToGame, string> = {
  toGame: 'Take to the game',
  toGameUpdate: 'Update in the game',
  toGameReading: 'Reading the build…',
  toGameGoes: 'What goes, by stage',
  toGameStage: 'Level {from} to {to}',
  toGameHolds: 'points {points} · skills {gems} · pieces {items}',
  toGameAsWords:
    'The ordinary pieces go in the text of each one. So do the level and quality of the skills, when they do not change between stages.',
  toGameLeft: 'What the file has no place for',
  toGameJewels: 'Jewels: {n}',
  toGameMeta: 'Meta gems: {list}. The skills inside them go on their own.',
  toGameSupportsAlone: 'Supports of a skill that does not go: {list}',
  toGameRunes: 'Runes: {n}',
  toGameGemsOff: 'Gems turned off in the build: {n}',
  toGameGemsUnknown: 'Gems the app did not recognise: {n}',
  toGamePointsLost: 'Points of another ascendancy or not in the game’s present tree: {n}',
  toGameItemsLost: 'Pieces in places the file does not have: {n}',
  toGameStagesLost: 'Stages with no level, or with the same one as another: {list}',
  toGameNoAscendancy: 'The class: the file only tells the ascendancy, and this build has none.',
  toGameFolder: 'Choose the folder',
  toGameOtherFolder: 'Another folder',
  toGameUpdateFile: 'Update {name}',
  toGameAgain: 'Write {name} again',
  toGameSaved:
    'Done: {name}. The game reads the folder Documents, My Games, Path of Exile 2, BuildPlanner. It is only a plan: your character does not change.',
  toGameAsks:
    '{name} is already in that folder and is not the file the app left for this build. Replacing it erases what it has.',
  toGameBeside: 'Keep under another name',
  toGameReplace: 'Replace',
  toGameBuildChanged: 'The build has just changed. Nothing was written. Check it and try again.',
  toGameFailed: 'It could not be written in that folder. Nothing there changed. Try another one.',
  toGameWhySwap: 'From a swap accepted in the app. {gains}',
  toGameLevel: 'Level {n} in the build',
  toGameLevelQuality: 'Level {n} in the build, quality {quality}%'
}
