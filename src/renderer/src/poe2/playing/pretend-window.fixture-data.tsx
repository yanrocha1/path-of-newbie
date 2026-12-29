// A window as main feeds it, for the pictures.
import { useEffect } from 'react'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import {
  readGlanceSnapshot,
  type GlanceAct,
  type GlanceChat,
  type GlanceView
} from '../../../../shared/poe2/windows/glance'
import { isPlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import { useCalculation } from '../build/use-calculation'
import { MiniView } from '../glance/MiniView'
import { SecondView } from '../glance/SecondView'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useWindow } from './pretend-app.fixture-data'
import { usePlaying } from './use-playing'
import '../styles/every-look.css'
import '../styles/poe2-glance.css'

export const QUIET: GlanceChat = {
  status: 'none',
  id: null,
  title: null,
  question: null,
  answer: null,
  problem: null
}

/** The windows as main feeds them: through what it lets pass. */
export function Fed(props: {
  view: 'second' | 'mini'
  chat: GlanceChat
  card: CopiedItemCard | null
}) {
  const { view, act } = usePlaying()
  const { language } = usePoe2Preferences()
  const { secondChat, copied } = useWindow()
  useCalculation()
  useEffect(() => {
    globalThis.poe2Glance = {
      look: () => new Promise(() => {}),
      ask: async () => {},
      pictures: window.api.poe2Pictures,
      onLooked: () => () => {},
      tree: (version) => window.api.poe2Engine.getTreeData(version),
      act: async (asked: GlanceAct) => {
        if (isPlayingAct(asked)) {
          act(asked)
        } else if (asked.name === 'second-chat') {
          useWindow.setState({ secondChat: asked.value })
        } else if (asked.name === 'item-dismiss') {
          useWindow.setState({ copied: false })
        }
      }
    }
  })
  if (!view) {
    return null
  }
  const shown: GlanceView = {
    snapshot: readGlanceSnapshot({
      language,
      agent: { name: 'Path of Newbie', face: 'newbie' },
      playing: view,
      chat: props.chat,
      nextStep: null
    }),
    language,
    opacity: 95,
    clicksPass: false,
    alwaysPass: false,
    shortcut: 'F8',
    shortcutTaken: false,
    question: { id: 'question-1', text: '', state: null, elsewhere: null },
    copied: copied ? props.card : null,
    lastCopied: props.card,
    secondChat
  }
  return props.view === 'second' ? <SecondView {...shown} /> : <MiniView {...shown} />
}
