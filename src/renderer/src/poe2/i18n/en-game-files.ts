import { enAccess } from './en-access'
import type { ptGameFiles } from './pt-game-files'

/** What the AI may read on this PC. */
export const enGameFiles: typeof ptGameFiles = {
  ...enAccess,
  setFolders: 'Folders and permissions',
  setFoldersAbout: 'What the AI may do on this PC. Only you change this.',
  gameFilesFolders: 'Open folders',
  gameFilesNone: 'No folder chosen. The AI asks before it reads.',
  gameFilesNever: 'Good to know',
  gameFilesNeverLabel: 'Who gets what was read',
  gameFilesTitle: 'Folders the AI reads without asking',
  gameFilesHint:
    'This is for reading. To change something, the permission of the conversation counts.',
  gameFilesSentTo: 'Whatever is read goes to the company of the AI you chose.',
  gameFilesLasts:
    'It covers every conversation and AI, even after you reopen the app, until you turn it off in Settings, Folders and permissions.',
  gameFilesLastsHere:
    'It covers every conversation and AI, even after you reopen the app. To turn it off, choose “None”.',
  gameFilesOff: 'None',
  gameFilesOffHint: 'Only the permission of each conversation counts.',
  gameFilesGame: 'Only the game folders',
  gameFilesGameHint:
    'Filters, builds, language and filter in use. Never your login or conversations.',
  gameFilesNotFound: 'I could not find the Path of Exile 2 folder on this PC.',
  gameFilesChosen: 'Choose folders',
  gameFilesChosenHint: 'The AI reads what is inside the folders you choose, without asking.',
  gameFilesAdd: 'Choose folder…',
  gameFilesRemove: 'Remove {folder}',
  gameFilesFailed: 'Your choice could not be saved. The AI will ask before it reads.',
  gameFilesTooWide: 'That folder is too broad. Choose a smaller one inside it.',
  gameFilesSystem: 'That folder belongs to Windows or to programs. Choose another.',
  gameFilesPrivate: 'That folder may hold logins. Choose another.',
  gameFilesNetwork: 'That folder is on another computer. Choose one on this PC.',
  gameFilesMissing: 'I could not open that folder. Choose another.',
  gameFilesTooMany: 'You already chose 8 folders. Remove one first.',
  gameFilesAsk: 'The AI wants to read the game folders on this PC without asking for each file.',
  gameFilesAllow: 'Allow only the game folders',
  gameFilesNotNow: 'Not now',
  gameFilesGoOn: 'Done, you can read the game files now.',
  gameFilesRead: 'Read: {files}',
  gameFilesListed: 'Looked at the list of game files'
}
