import type { ptGemini } from './pt-gemini'

export const enGemini: Record<keyof typeof ptGemini, string> = {
  needsGemini: 'With your Google account, if it can use Antigravity.',
  downloadFromGemini:
    'It is Google’s Antigravity. The app does not download this one by itself yet: install it from the official page and come back. The app notices when it arrives.',
  byHandNote: 'The program is Google’s own and lets this app talk to Gemini.',
  installedIt: 'I installed it',
  installNotFound: 'The {ai} program has not shown up on this PC yet.',
  signInStepsGemini:
    'Your browser opens on {company}’s official site. Sign in, allow access and copy the code it shows: you paste it here. The Antigravity you already use on this PC does not change.',
  codeHowGemini:
    'Google’s site opened in your browser. After you allow access it shows a code: copy it and paste it here.',
  answerNoPlanGemini:
    'Google did not allow this use for your account now. Sign in with another account, or change the AI.',
  accessGemini:
    'Gemini is told to always ask. If it acts without waiting, the app stops the answer and tells you, but what was done stays done.',
  accountSwitchedGemini: 'The open conversation goes on in {name} from your next question.',
  answerVerify:
    'Google asks you to verify this account before using {ai}. Check your email and your Google account page, verify it and send again.',
  answerCountry:
    'Google does not offer {ai} this way in this account’s country. Change the AI to go on.',
  answerWentAhead:
    '{ai} used a tool without waiting for your permission, and the app stopped the answer. Check what it did before going on.',
  answerOtherChat:
    '{ai} is still answering in another conversation. Wait for it to end or stop it there: it is one at a time.',
  answerNoGemini:
    'Antigravity offered no Gemini model for this account now. Try later or change the AI.',
  signInVerify:
    'Google asks you to verify this account first. Check your email and your Google account page, then try again.',
  signInCountry: 'Google does not offer Antigravity in this account’s country.',
  signInIneligible: 'This Google account cannot use Antigravity. Try another account.',
  signInNotApart:
    'The sign-in was not kept only in this app, so it was not used. The {ai} program may have changed: tell us with the problem report.'
}
