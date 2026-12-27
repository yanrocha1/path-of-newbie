import { afterEach, describe, expect, it } from 'vitest'
import { i18n, translate } from '@/i18n/i18n'
import { nativeChatOrcaStopRowText } from '../../../../shared/native-chat/transcript/continuation/native-chat-orca-stop-words'
import { sayNativeChatOrcaStopTranslated } from '@/components/native-chat/messages/notices/native-chat-orca-stop-words-text'
import { playerWords, speakPlayerWords } from './player-words'

afterEach(() => {
  delete i18n.options.postProcess
})

describe('playerWords', () => {
  it('says the names the player knows', () => {
    expect(playerWords('Aguardando Codex…')).toBe('Aguardando ChatGPT…')
    expect(playerWords('Restart Orca to continue.')).toBe('Restart Path of Newbie to continue.')
  })

  it('leaves models and folders alone', () => {
    expect(playerWords('GPT-5-Codex')).toBe('GPT-5-Codex')
    expect(playerWords('D:\\Orca\\x')).toBe('D:\\Orca\\x')
  })

  it('reaches both plain and filled-in notices, including ones already read', () => {
    expect(translate('poe2.test.plain', 'Open Orca')).toBe('Open Orca')
    speakPlayerWords()
    expect(translate('poe2.test.plain', 'Open Orca')).toBe('Open Path of Newbie')
    expect(translate('poe2.test.agent', 'Waiting for {{agent}}…', { agent: 'Codex' })).toBe(
      'Waiting for ChatGPT…'
    )
  })

  it('says in plain words that the app closed in the middle of an answer', () => {
    speakPlayerWords()
    const said = (['crash', 'quit', 'update', 'reboot'] as const).map((cause) =>
      nativeChatOrcaStopRowText(
        cause,
        'Local Windows',
        { continueAvailable: false, remoteHost: false },
        sayNativeChatOrcaStopTranslated
      )
    )
    expect([...new Set(said)]).toEqual([
      'The app closed before the AI finished this answer. Send another message to go on from here.'
    ])
  })
})
