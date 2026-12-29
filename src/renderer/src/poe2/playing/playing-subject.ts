import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'
import { withAuthor } from '../game-tip/author-tip'
import { pointTip } from '../game-tip/point-tip'
import type { TipSubject } from '../game-tip/tip-view'
import type { Poe2Texts } from '../i18n/texts'
import { clickWords, type PointClick } from '../tree/PointClicks'
import type { TreePoint } from '../tree/tree-scene'
import { trialAbout } from '../tree/trials'
import type { PlayingTreeData } from './playing-scene'

/** What the hint over a point of the Playing map says. */
export function playingSubject(
  point: TreePoint,
  about: {
    data: PlayingTreeData
    path: PlayingTree
    jewels: PlayingJewels
    click: PointClick | null
    texts: Poe2Texts
  }
): TipSubject | null {
  const { data, path, jewels, click, texts } = about
  const { t } = texts
  const jewel = point.marked ? jewels.mine.find((one) => one.socket === point.node.id) : undefined
  if (jewel?.tip) {
    return { kind: 'ready', view: jewel.tip }
  }
  const node = data.english.nodes[String(point.node.id)]
  if (!node) {
    return null
  }
  const place = path.ahead.indexOf(node.id)
  const state = point.leaving
    ? t('treeGiveBackThis')
    : point.marked
      ? t(path.estimated ? 'playPointGuessed' : 'playPointTaken')
      : place === 0
        ? t('playNextPoint')
        : place > 0
          ? t('playPointAt', { n: place + 1 })
          : t('playPointOff')
  return {
    kind: 'ready',
    view: withAuthor(
      pointTip(
        {
          kind: 'point',
          node,
          marked: point.marked,
          // The build on the screen says nothing of who plays another one.
          attribute: path.elsewhere ? undefined : (point.attribute ?? null),
          ...trialAbout(point, data.english),
          state,
          ...(click && { act: clickWords(texts, click) })
        },
        { t, words: data.words }
      ),
      path.tips?.find((tip) => tip.point === node.id)?.texts,
      { t }
    )
  }
}
