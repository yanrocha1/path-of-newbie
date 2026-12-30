import type { ListedRange } from './listed'

/** Why only from where its price goes up is known: worse ones came, those as good do not agree, or the item
 *  has something they were not compared by. */
export function whyFrom({
  why,
  ofWorse
}: Pick<ListedRange, 'why' | 'ofWorse'>): 'worse' | 'spread' | 'other' {
  return ofWorse || why === 'only-worse' ? 'worse' : why === 'spread' ? 'spread' : 'other'
}
