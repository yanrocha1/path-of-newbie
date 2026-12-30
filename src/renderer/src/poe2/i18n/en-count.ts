import type { ptCount } from './pt-count'

export const enCount: Record<keyof typeof ptCount, string> = {
  countTitle: 'Usage count',
  setCount: 'Count how many people use the app',
  countGoes:
    'When it opens and every 15 minutes while it is open, only three things leave this PC: a number the app drew at random, its version and the fact that it is open.',
  countNever:
    'Never your name, account, character, build, items, conversations, league, language or folders. The number does not say who you are or which PC is yours.',
  countService:
    'The service does not keep your internet address and erases the number within 35 days. Only the totals of each day stay.',
  countIsOff: 'Off. Nothing leaves, and the number kept on this PC was erased.',
  countOnFailed: 'It could not be turned on. Try again.',
  countOffFailed:
    'It stopped now, but this could not be saved on this PC. If it stays like this, it comes back when the app opens again.',
  countNotice: 'The app counts how many people use it',
  countOk: 'Got it',
  countOff: 'Turn off',
  findCount: 'telemetry statistics privacy tracking usage number'
}
