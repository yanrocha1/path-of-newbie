import { useMemo } from 'react'
import type { PlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import { useText } from '../i18n/use-text'
import { actOnJewels, useJewelsView } from '../live/own-jewels-view'
import { clickPoint } from '../playing/click-point'
import { openPlace } from '../playing/open-place'
import type { Path } from '../playing/path-of-build'
import { CLICK_TONE, type PointClicks } from '../tree/PointClicks'
import { SocketBox, SocketNews } from '../tree/SocketBox'
import type { TreeMapProps } from '../tree/TreeMap'
import type { TreeScene } from '../tree/tree-scene'
import type { TreeClicks } from './use-tree-clicks'

/** The sockets of the person's own tree, over the clicks that mark its points. */
export function useTreeSockets(
  scene: TreeScene | null,
  path: Path | null,
  marks: TreeClicks | undefined
): Pick<TreeMapProps, 'clicks' | 'news' | 'beside' | 'light'> {
  const texts = useText()
  const jewels = useJewelsView()
  const { sockets, open, choosing } = jewels
  const act = (asked: PlayingAct): void => {
    if (
      !actOnJewels(asked) &&
      asked.name === 'playing-open' &&
      asked.place !== 'pieces' &&
      asked.place !== 'match-game'
    ) {
      openPlace(asked.place)
    }
  }
  const isChoosing = choosing !== undefined
  const light = useMemo(
    () =>
      isChoosing && scene
        ? { points: sockets.flatMap((id) => scene.byId.get(id) ?? []), tone: CLICK_TONE }
        : null,
    [isChoosing, scene, sockets]
  )
  const clicks: PointClicks | undefined =
    sockets.length === 0
      ? marks?.clicks
      : {
          on: (point) =>
            sockets.includes(point.node.id)
              ? 'socket'
              : isChoosing
                ? null
                : (marks?.clicks.on(point) ?? null),
          press: (point, click, hand) => {
            if (click === 'socket') {
              act({ name: 'playing-socket', id: point.node.id })
            } else {
              marks?.clicks.press(point, click, hand)
            }
          }
        }
  const parts = { jewels, act, texts }
  return {
    clicks,
    light,
    news: <SocketNews {...parts}>{marks?.news}</SocketNews>,
    ...(open && {
      beside: {
        id: open.socket,
        box: (keep) => (
          <SocketBox
            {...parts}
            keep={keep}
            onUnmark={
              path && marks
                ? (id) => {
                    act({ name: 'playing-socket-close' })
                    clickPoint(path, id, false)
                  }
                : undefined
            }
          />
        )
      }
    })
  }
}
