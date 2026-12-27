import { enParts } from './en-parts'
import type { ptBring } from './pt-bring'

export const enBring: Record<keyof typeof ptBring, string> = {
  ...enParts,
  bringTalk: 'Talk about your build',
  bringAsk: 'Which build do you want to play? Paste the guide’s link.',
  bringAskNamed: '{name}, which build do you want to play? Paste the guide’s link.',
  bringField: 'Paste the guide’s link',
  bringFieldLevel: 'Type the level',
  bringFieldOther: 'Paste another link, if you want',
  bringHaveFile: 'I already have the file',
  bringNotYet: 'I have not chosen yet',
  bringLater:
    'No rush. Sites like Maxroll and Mobalytics have build guides. Once you choose one, paste the link in the chat. Until then, you can get to know the app with an example character.',
  bringExampleOn: 'Done, the example character is in the app.',
  bringHere: 'I opened the {site} guide here in the app.',
  bringOffline:
    'The {site} guide did not open, because the computer has no internet. Once it is back, just try again.',
  bringOutside: 'I opened the {site} guide in your browser.',
  bringMaxroll:
    'In the items or gems box, press the icon at the top right corner. In the planner that opens, press the button that exports to the game (“Export Build Planner” or a similar name).',
  bringMobalytics:
    'Look in the page for the button that exports to the game’s planner (“Build Planner Export” or a similar name) and download the build file.',
  bringDrag: 'Then drag the downloaded files onto this window. All at once is fine.',
  bringTrouble: 'Did not work? Open in my browser',
  bringNoButton: 'I did not find the button',
  bringNoButtonEnd:
    'The saved page does not have the build either. If the guide shows a Path of Building code, paste it here. If not, paste the link of another guide.',
  bringVideo:
    'I cannot get the build from a video. Look at its description: the author often leaves the guide’s link there. Copy that link and paste it here.',
  bringCutShort:
    'The file did not arrive whole. Check your internet and press the guide’s button again.',
  bringWithoutButton: 'It happens: not every guide has one. You can bring it from the saved page:',
  bringOtherSite: 'I cannot get the build from this site by myself. The shortest way:',
  bringOtherSite1: 'Open the page in your browser and press Ctrl+S to save it.',
  bringOtherSite2: 'Drag the saved file onto this window.',
  bringOtherSiteLink:
    'If the page shows a Path of Building code or a pobb.in link, paste it here: that is quicker.',
  bringOpenPage: 'Open the page',
  bringChoosePage: 'Choose the saved file',
  bringPageNone:
    'I read the saved page and did not find the build in it. Look in the guide for an export button, or for a pobb.in link to paste here.',
  bringPageMany: 'I found {n} builds in this page. Which one do you want to play?',
  bringPageUnnamed: 'Build {n} of the page',
  bringPageLarge: 'That file is too large to be a guide page. Check that it is the right file.',
  bringKeep: 'Keep mine',
  bringPoint: '1 point',
  bringPoints: '{n} points',
  bringArrived: 'Your build is here:',
  bringFactPoints: '{n} points in the tree',
  bringFactPoint: '1 point in the tree',
  bringFactGem: '1 skill gem',
  bringFactItem: '1 item',
  bringFactGems: '{n} skill gems',
  bringFactItems: '{n} items',
  bringFactPhases: '{n} stages, as you level up',
  bringNoPoints: 'The file brought no tree points.',
  bringNoGems: 'The file brought no gems.',
  bringNoItems: 'Ordinary items do not come in the file. That is fine: you can bring yours later.',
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
  bringOdd:
    'I did not find a link there. Open the guide in your browser, copy the address at the top of the window and paste it here.',
  bringOddAsk: 'Have a question? Keep it for the chat with the AI, right after this part.',
  bringBack: 'Back to the chat',
  bringKept: 'From guides',
  bringKeptRow: 'Kept versions',
  bringKeptText: 'Builds you exported on a site. Press one to use it.',
  bringQuestion:
    'I just brought this build. Introduce it in a few lines: how it plays, what to do first and what I still need to decide.',
  bringQuestionLevel: 'I am level {n}.',
  bringQuestionStart: 'I have not started the character yet.'
}
