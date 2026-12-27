import { enGemini } from './en-gemini'
import { enApiKeys } from './en-api-keys'
import type { ptAccounts } from './pt-accounts'

export const enAccounts: Record<keyof typeof ptAccounts, string> = {
  ...enGemini,
  ...enApiKeys,
  limitNotInformed: 'usage limit not reported',
  limitNotRead: 'could not read it',
  limitNotReadShort: 'limit not read',
  limitsReadAt: 'Read: {when}',
  account: 'Account',
  accountSignInAgain: 'Needs to sign in again',
  accountSwitchNote: 'The app never changes the account by itself.',
  accountNameless: 'Account with no name reported',
  accountSwitched: 'Now in use: {name}.',
  accountSwitchedChatgpt:
    'The open conversation goes on in {name}; retelling it uses a little of that account’s limit.',
  accountSwitchedClaude: 'The open conversation goes on in {name} from your next question.',
  accountChoose: 'Choose account',
  accountOld: 'From a test version: sign in once'
}
