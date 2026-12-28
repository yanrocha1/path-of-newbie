// Each moment of the update done by the app, with an invented version.
import type { UpdateStep, VersionState } from '../../../../shared/poe2/app-version'
import { inApp } from '../playing/pretend-app.fixture-data'

const at = (update: UpdateStep): VersionState => ({
  on: true,
  offer: {
    version: '0.4.3',
    notes: {
      pt: [
        'O app agora se atualiza sozinho, com o seu clique.',
        'A tela O que melhorar abre mais rápido.'
      ],
      en: ['The app now updates itself, when you press.', 'The Shop screen opens faster.']
    },
    size: 165 * 1024 ** 2,
    canCheck: true,
    canGet: true
  },
  notice: true,
  opened: false,
  update
})
const told = (update: UpdateStep) => inApp({ level: 30, version: at(update) })
const toldEnglish = (update: UpdateStep) =>
  inApp({ level: 30, language: 'en', version: at(update) })

export const out = told({ kind: 'idle' })
export const outEnglish = toldEnglish({ kind: 'idle' })
export const downloading = told({ kind: 'downloading', percent: 42 })
export const downloadingEnglish = toldEnglish({ kind: 'downloading', percent: 42 })
export const ready = told({ kind: 'ready', isPlaying: false })
export const readyEnglish = toldEnglish({ kind: 'ready', isPlaying: false })
export const waiting = told({ kind: 'ready', isPlaying: true })
export const waitingEnglish = toldEnglish({ kind: 'ready', isPlaying: true })
export const installing = told({ kind: 'installing' })
export const installingEnglish = toldEnglish({ kind: 'installing' })
export const failed = told({ kind: 'failed', why: 'internet' })
export const failedEnglish = toldEnglish({ kind: 'failed', why: 'internet' })
export const wrong = told({ kind: 'failed', why: 'wrong' })
export const wrongEnglish = toldEnglish({ kind: 'failed', why: 'wrong' })
export const place = told({ kind: 'failed', why: 'place' })
export const disk = told({ kind: 'failed', why: 'disk' })
export const notOpened = told({ kind: 'failed', why: 'notOpened' })
