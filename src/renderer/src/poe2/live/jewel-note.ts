import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'
import type { Poe2Texts } from '../i18n/texts'
import { sayJewelNews } from '../tree/SocketBox'

/** On the card of a jewel: that its socket is still to be chosen, or why it was not kept. */
export function jewelNote(
  jewels: Pick<PlayingJewels, 'choosing' | 'news'> | undefined,
  texts: Pick<Poe2Texts, 't'>
): string | null {
  const { choosing, news } = jewels ?? {}
  if (choosing !== undefined) {
    return texts.t('jewelChoose', { name: choosing })
  }
  return news && news.is !== 'placed' && news.is !== 'out' ? sayJewelNews(news, texts) : null
}
