import type { NotAnswered } from '../trade-value/trade-turns'
import { inWords } from './told-ads'

/** For the AI, which tells it to the player. */
export function whyNotAnswered(wrong: NotAnswered, now: number): string {
  switch (wrong.is) {
    case 'wait':
      return `The trade site allows no more searches for about ${inWords(wrong.until - now)}. Tell the player that time in words and do not try again before it.`
    case 'stopped':
      return `The trade site refused to answer this app, which asks nothing more for about ${inWords(wrong.until - now)}. Tell the player that time in words and do not try again.`
    case 'league':
      return 'The trade site no longer knows the league of this version of the app. Tell the player to update the app.'
    case 'failed':
      return 'The trade site did not answer as expected. Tell the player and do not try again in this answer.'
  }
}
