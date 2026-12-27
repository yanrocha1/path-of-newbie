import type { TextKey } from '../i18n/texts'
import type { IconName } from '../shell/Icon'
import type { PointKind } from './main-points'

/** How each kind of point looks everywhere it appears: its name, its symbol and its one colour. */
export const POINT_KINDS: Record<PointKind, { name: TextKey; icon: IconName; tone: string }> = {
  keystones: { name: 'pointsKeystones', icon: 'otherWay', tone: '#f8eadd' },
  damage: { name: 'pointsDamage', icon: 'damage', tone: '#ffbf89' },
  survive: { name: 'pointsSurvive', icon: 'guard', tone: '#9fdeb9' },
  resources: { name: 'pointsResources', icon: 'mana', tone: '#9cd6ff' },
  speed: { name: 'pointsSpeed', icon: 'speed', tone: '#ffdb77' },
  minions: { name: 'pointsMinions', icon: 'followers', tone: '#d4a0ff' },
  control: { name: 'pointsControl', icon: 'halt', tone: '#7cc9cf' },
  skills: { name: 'pointsSkills', icon: 'power', tone: '#eab0bd' },
  other: { name: 'pointsOther', icon: 'assorted', tone: '#c4b6a9' }
}
