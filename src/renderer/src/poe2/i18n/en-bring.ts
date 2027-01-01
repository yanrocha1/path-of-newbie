import { enParts } from './en-parts'
import type { ptBring } from './pt-bring'

export const enBring: Record<keyof typeof ptBring, string> = {
  bringBegun: 'You already started importing a build',
  bringArrived: 'Your build is here',
  bringTalk: 'Import a build',
  bringChoose: 'Choose',
  bringDropPageText: 'It is the file Ctrl+S saved.',
  bringDropPage: 'Drop the saved page here',
  bringDropAll: 'You can drop them all at once.',
  bringDropFiles: 'Or drop the .build files here',
  bringTake: 'Import',
  bringBeside: 'Open beside',
  ...enParts,
  bringField: 'Paste a link or code of the build',
  bringFieldLevel: 'Type the level',
  bringNotYet: 'I have not chosen yet',
  bringLater:
    'No rush. Sites like Maxroll and Mobalytics have build guides. Once you choose one, paste the link in the field above. Until then, you can get to know the app with an example character.',
  bringExampleOn: 'Done, the example character is in the app.',
  bringHere: 'I opened the {site} guide here in the app.',
  bringOffline:
    'The {site} guide did not open, because the computer has no internet. Once it is back, just try again.',
  bringOutside: 'I opened the {site} guide in your browser.',
  bringMaxroll:
    'On the side of the page, press “Build File Export” (or a similar name) and download the file of each stage.',
  bringMobalytics:
    'Look in the page for the button that exports to the game’s planner (“Build Planner Export” or a similar name) and download the build file.',
  bringDrag: 'Then drag the downloaded files onto this window. All at once is fine.',
  bringNoButton: 'I did not find the button',
  bringNoButtonEnd:
    'The saved page does not have the build either. If the guide shows a Path of Building code, paste it here. If not, paste the link of another guide.',
  bringVideo:
    'I cannot get the build from a video. Look at its description: the author often leaves the guide’s link there. Copy that link and paste it here.',
  bringCutShort:
    'The file did not arrive whole. Check your internet and press the guide’s button again.',
  bringWithoutButton: 'It happens: not every guide has one. You can import it from the saved page:',
  bringOtherSite: 'I cannot get the build from this site by myself. The shortest way:',
  bringOtherSite1: 'Open the page in your browser and press Ctrl+S to save it.',
  bringOtherSite2: 'Drag the saved file onto this window.',
  bringOtherSiteLink:
    'If the page shows a Path of Building code or a pobb.in link, paste it here: that is quicker.',
  bringOpenPage: 'Open the page',
  bringPageNone:
    'I read the saved page and did not find the build in it. Look in the guide for an export button, or for a pobb.in link to paste here.',
  bringPageMany: 'I found {n} builds in this page. Which one do you want to play?',
  bringPageOne:
    'I found 1 build in this page, in a link to {site}. Press it and I get it from the internet.',
  bringPagesFirst: 'Of the saved pages, only the first one counted: {name}.',
  bringPageUnnamed: 'Build {n} of the page',
  bringPageLarge: 'That file is too large to be a guide page. Check that it is the right file.',
  bringKeep: 'Keep mine',
  bringPoint: '1 point',
  bringPoints: '{n} points',
  bringFactPoints: '{n} points in the tree',
  bringFactPoint: '1 point in the tree',
  bringFactGem: '1 skill gem',
  bringFactItem: '1 item',
  bringFactGems: '{n} skill gems',
  bringFactItems: '{n} items',
  bringFactPhases: '{n} stages, as you level up',
  bringNoPoints: 'The file brought no tree points.',
  bringNoGems: 'The file brought no gems.',
  bringNoItems:
    'Ordinary items do not come in the file. That is fine: you can copy yours from the game later.',
  bringLevel: 'What level is your character today?',
  bringNotStarted: 'I have not started yet',
  bringLevelOdd: 'Type only the level number, from 1 to 100.',
  bringNext: 'All set. Now go play, and the app shows you the next step.',
  bringNextFollows:
    'The app is already following the game: your level and points update by themselves.',
  bringNextCopy:
    'Found an item? Point at it in the game and press Ctrl+C: the app says if it is worth swapping.',
  bringPresent: 'Introduce me to the build',
  bringPresentNote: 'Uses one message of your AI.',
  bringSee: 'See the build',
  bringReopen: 'Reopen the guide',
  bringOther: 'Change version',
  bringPageNoList: 'The saved page has no stages. The files are enough.',
  bringPageNoPhases:
    'This page has no stages: it is a single build. Download its file from the guide and drop it here.',
  bringPageCut:
    'The saved page did not come whole, so I cannot tell if a stage is missing. Save it again with Ctrl+S once the page has fully loaded. The files you downloaded from the guide work just the same.',
  bringPageUnread:
    'I could not read the stages of this page, so I cannot tell if one is missing. The files you downloaded from the guide work just the same.',
  bringOdd:
    'I did not find a link there. Open the guide in your browser, copy the address at the top of the window and paste it here.',
  bringOddAsk: 'Have a question? Keep it for the conversation with the AI, right after this part.',
  bringKept: 'From guides',
  bringKeptRow: 'Kept versions',
  bringKeptText: 'Builds you exported on a site. Press one to use it.',
  bringQuestion:
    'I just imported this build. Introduce it in a few lines: how it plays, what to do first and what I still need to decide.',
  bringQuestionLevel: 'I am level {n}.',
  bringQuestionStart: 'I have not started the character yet.'
}
