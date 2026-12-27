/** Said to the AI, which tells the player in its own words. Each names what closed the door, so the
 *  rest of the request goes on, and none says a way around it. */

const MOST_NAMED = 120
const NAMES_GAME_SETTINGS = /poe2?_production_config/i

const quoted = (name: string): string =>
  `"${name.length > MOST_NAMED ? `${name.slice(0, MOST_NAMED)}…` : name}"`

export function closedRefusal(name: string, kind: 'command' | 'file'): string {
  return [
    `${kind === 'command' ? 'Nothing of this command ran' : 'This was not done'}, because of one part of it: ${quoted(name)}.`,
    "This app never lets the AI reach logins, passwords, keys, cookies, the game account or the app's own data, in any mode.",
    'Do not give up what the player asked: do it again without that part, everything else in it is still allowed. Never look for another way to what is closed.',
    'If that part is itself what the player asked for, say in one short sentence that the app keeps it closed.',
    ...(NAMES_GAME_SETTINGS.test(name)
      ? [
          "The game's settings file names the account. To know which loot filter the game uses, call set_loot_filter with no filter: it tells you without the account."
        ]
      : [])
  ].join(' ')
}

export const ANOTHER_PC_REFUSAL =
  'This app does not let the AI reach files of another computer. Do the rest of what the player asked without them, and say so in one short sentence.'
export const APP_FOLDER_REFUSAL =
  "The folder this conversation runs in belongs to the app and has nothing for you. Use full paths of the player's own folders."
export const SECOND_NAME_REFUSAL =
  'That file has a second name somewhere else on the disk, so the app cannot tell what it is and keeps it closed. Do the rest without it, and say so in one short sentence.'
export const APP_PROGRAM_REFUSAL =
  'The files of this app itself cannot be changed. Do the rest of what the player asked without them.'
export const HIDDEN_WORDS_REFUSAL =
  'Nothing ran: this command runs something written in code nobody can read. Write the same thing in plain words and run it again.'
export const TOO_LONG_REFUSAL =
  'Nothing ran: this command is too long to be checked. Do the same in smaller steps, or write the text with the file tool.'

const FILTER_TOOLS_INSTEAD =
  "use the app's own tools in place of a command that writes files, when they do what the player asked: set_loot_filter hides more or less, and neversink_filter changes the NeverSink version under it or takes the player's own blocks to it."
const ABOUT_FILTER = /\.filter\b|neversink|\b(?:item|loot)[ _-]?filter/i

/** What was refused of a command, with the way that needs none. */
export const commandRefusal = (why: string, command: string): string =>
  ABOUT_FILTER.test(command)
    ? `${why} For the item filter, ${FILTER_TOOLS_INSTEAD}`
    : why === HIDDEN_WORDS_REFUSAL
      ? `${why} If it was for the item filter, ${FILTER_TOOLS_INSTEAD}`
      : why

export const searchTooWide = (found: string): string =>
  `This search did not run, because ${quoted(found)} is inside that folder and is closed to the AI in every mode. Search again without it: name one file, a folder further in, or only one kind of file (glob "*.filter").`

export const wholeFolder = (named: string): string =>
  `Nothing of this command ran: it goes through all of ${quoted(named)}, and that folder has something closed to the AI in every mode inside it. Do it again only with the files or the folders further in that the player's request needs, or with only one kind of file ("*.filter").`
