import type { PostProcessorModule } from 'i18next'
import { i18n } from '@/i18n/i18n'
import { advanceTranslationResourceVersion } from '@/i18n/translation-resource-version'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'

/** Whole words only: a model such as "GPT-5-Codex" and a folder in a path keep their names. */
const NAMES = [
  [/(?<![-\w\\/.])Orca(?![-\w\\/])/g, POE2_APP_IDENTITY.displayName],
  [/(?<![-\w\\/.])Codex(?![-\w\\/])/g, 'ChatGPT'],
  [/(?<![-\w\\/.])Antigravity(?![-\w\\/])/g, 'Gemini']
] as const

/** The reused conversation's own notices use names the player never saw. */
export function playerWords(text: string): string {
  return NAMES.reduce((words, [name, ours]) => words.replace(name, ours), text)
}

type Words = Readonly<Record<string, string>>

const NOTICES = 'components.native-chat.notices'
/** One line for every way the AI's program shortens a conversation. */
const shortened = (words: string): Words => ({
  [`${NOTICES}.compaction`]: words,
  [`${NOTICES}.idleCompaction`]: words,
  // Numbers a player has no use for.
  [`${NOTICES}.compactionTokens`]: '',
  [`${NOTICES}.compactionTokensBefore`]: '',
  [`${NOTICES}.compactionTokensAfter`]: ''
})

/** The app closed, for whatever reason, in the middle of an answer: which computer it was on and what
 *  Windows calls it say nothing to a player. */
const CONTINUE = 'components.native-chat.interruptedContinue.explanation'
const stopped = (words: string, next: string, button: string): Words => ({
  [CONTINUE]: button,
  [`${NOTICES}.orcaStopUpdate`]: words,
  [`${NOTICES}.orcaStopQuit`]: words,
  [`${NOTICES}.orcaStopCrash`]: words,
  [`${NOTICES}.orcaStopReboot`]: words,
  [`${NOTICES}.orcaStopCanContinue`]: next
})

/** The queue: what waits for the AI to finish. */
const QUEUE = 'components.native-chat.queuedMessages'
const queue = (words: Readonly<Record<string, string>>): Words =>
  Object.fromEntries(Object.entries(words).map(([key, said]) => [`${QUEUE}.${key}`, said]))

const REWIND = 'components.native-chat.rewind'
/** Said in our own way: there are no files here, and going back is how a message is edited. */
const OURS: Readonly<Record<'pt' | 'en', Words>> = {
  pt: {
    [`${REWIND}.action`]: 'Editar e reenviar',
    [`${REWIND}.title`]: 'Editar esta mensagem?',
    [`${REWIND}.confirmation`]:
      'Ela volta para a caixa de escrever. As respostas dadas depois dela somem da conversa.',
    [`${REWIND}.confirm`]: 'Editar',
    ...queue({
      queued: 'Na fila: vai quando a IA terminar',
      paused: 'Fila parada',
      resume: 'Continuar',
      clearAll: 'Remover todas',
      delete: 'Remover da fila',
      pausedSendFailedWaiting: 'Não foi enviada. Tente de novo quando a IA terminar.'
    }),
    ...shortened('A IA resumiu a conversa até aqui'),
    ...stopped(
      'O app fechou antes de a IA terminar esta resposta.',
      'Mande outra mensagem para continuar daqui.',
      'A IA termina de responder de onde parou.'
    )
  },
  en: {
    [`${REWIND}.action`]: 'Edit and send again',
    [`${REWIND}.title`]: 'Edit this message?',
    [`${REWIND}.confirmation`]:
      'It goes back to the message box. The answers after it leave the conversation.',
    [`${REWIND}.confirm`]: 'Edit',
    ...queue({
      queued: 'In line: sent when the AI finishes',
      paused: 'Line on hold',
      resume: 'Go on',
      clearAll: 'Take all out',
      delete: 'Take out of the line',
      pausedSendFailedWaiting: 'Not sent. Try again when the AI finishes.'
    }),
    ...shortened('The AI summed up the conversation so far'),
    ...stopped(
      'The app closed before the AI finished this answer.',
      'Send another message to go on from here.',
      'The AI finishes its answer from where it stopped.'
    )
  }
}

const PLAYER_WORDS: PostProcessorModule = {
  type: 'postProcessor',
  name: 'poe2PlayerWords',
  process: (value, key) => {
    const ours = OURS[i18n.language?.startsWith('pt') ? 'pt' : 'en']
    const said = [key].flat().map((name) => ours[name])[0]
    return said ?? (typeof value === 'string' ? playerWords(value) : value)
  }
}

/** Called once by our shell, so the reused screens keep their own words everywhere else. */
export function speakPlayerWords(): void {
  i18n.use(PLAYER_WORDS)
  i18n.options.postProcess = [PLAYER_WORDS.name]
  advanceTranslationResourceVersion()
}
