import type { ptPlanner } from './pt-planner'

export const enPlanner: Record<keyof typeof ptPlanner, string> = {
  levelUnsaid: 'level not given',
  buildReadyNoLevel: 'Ready: {name}. Your level is missing.',
  buildBadFile:
    'The app could not read this file. It opens .build files, from the game’s planner, and .xml files, from Path of Building. If it came from a guide, download it again.',
  pieceUnsaid: 'Not given',
  authorTip: 'Tip from the build’s author',
  ownPieceHere: 'Your item, copied from the game',
  plannerTitle: 'What is still missing',
  unsaidBoth: 'Your level and your items are missing.',
  unsaidLevel: 'Your level is missing.',
  unsaidPieces: 'Your items are missing.',
  unsaidLevelHow: 'For the level, let the app follow the game.',
  unsaidPiecesHow:
    'For the items, press “Bring my items” and then, in the game, Ctrl+C with the mouse over each one.',
  unsaidPiecesBring: 'Bring my items',
  plannerEstimate: 'Finished build at level {n}: the goal, not you.',
  plannerNotes: 'More tips from whoever made this build',
  plannerNotesMore: 'See {n} more tips',
  plannerNotesMoreOne: 'See 1 more tip',
  phaseLevels: 'Lv {n}–{to}',
  winPhaseLevels: 'Build stage: level {n} to {to}',
  plannerFile: 'game planner',
  plannerMore: 'See more',
  plannerHow:
    'Estimated numbers: they use the gems at the highest level possible and only the unique items named, at average values. With your own gems and items they may be very different. Resistances depend on the missing items.',
  plannerUnknown: 'The app did not recognise: {what}.',
  plannerUnknownPoints: 'tree points ({n})',
  plannerUnknownGems: 'gems ({n})',
  plannerUnknownItems: 'items ({n})',
  plannerAttributes:
    'Points with no attribute marked in the build: {n}. They are left out of the numbers. Choose what your gems and items need.',
  plannerClass: 'The build did not mark the class.',
  plannerAscendancy: 'The app did not recognise the ascendancy of this build.',
  plannerApart: 'Points not connected to where the class begins: {n}.',
  plannerLeftOut: 'Did not fit in the 10 stages: {what}.',
  dropHere: 'Drop the build file or the saved guide page here',
  guideTitle: 'Found a build on the internet?',
  guideSites: 'Where the build comes from',
  guideNotOpened: 'The app does not open guide pages. Download the build file and bring it here:',
  guideOpen: 'Open the guide on {site}',
  guideProgram: 'Path of Building',
  guideMaxroll1:
    'In the guide, go to the items or gems box and press the icon at its top right corner. It opens the planner.',
  guideMaxroll2:
    'In the planner, press “Export Build Planner (GGG)”. The .build file is downloaded.',
  guideMobalytics1: 'In the guide, look for the “Build Planner Export” section.',
  guideMobalytics2: 'Press “Download Build File”. The .build file is downloaded.',
  guideBring: 'Drag the file onto this window, or press “Choose file”.',
  guideProgram1: 'Open the build in the program and go to “Import/Export Build”.',
  guideProgram2: 'Press “Generate”, then “Copy”.',
  guidePaste: 'Paste it in the app’s field and press “Read build”.',
  guidePobbin1: 'Look in the guide for the pobb.in link and copy its address.',
  guideFolder:
    'If you save the file in Documents, My Games, Path of Exile 2, BuildPlanner, the app finds it by itself and the game shows it too.',
  guideOld: 'A downloaded file does not change when the guide does. To update, download it again.'
}
