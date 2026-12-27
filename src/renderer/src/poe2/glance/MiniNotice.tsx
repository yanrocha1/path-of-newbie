import type { GlanceAct } from '../../../../shared/poe2/windows/glance'
import type { Elsewhere } from '../../../../shared/poe2/windows/question'
import { aiById, isAiId } from '../ai/ai-registry'
import type { Poe2Texts, TextKey } from '../i18n/texts'

export const act = (request: GlanceAct): void => void globalThis.poe2Glance.act(request)

export function Action(props: { label: string; onPress: () => void }): React.JSX.Element {
  return (
    <button type="button" className="action" onClick={props.onPress}>
      {props.label}
    </button>
  )
}

export function OpenApp({ texts }: { texts: Poe2Texts }): React.JSX.Element {
  return <Action label={texts.t('winOpenApp')} onPress={() => act({ name: 'open-app' })} />
}

export function OpenOrigin({ id, texts }: { id: string; texts: Poe2Texts }): React.JSX.Element {
  return (
    <Action label={texts.t('winOpenOrigin')} onPress={() => act({ name: 'open-origin', id })} />
  )
}

/** In a small window the words scroll, so that the buttons under them are always there. */
export function Notice(props: {
  kind: 'problem' | 'going' | 'cannot-ask' | 'no-keys'
  role: 'alert' | 'status'
  words: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className={`notice ${props.kind}`} role={props.role}>
      <p>{props.words}</p>
      {props.children ? <div className="actions">{props.children}</div> : null}
    </div>
  )
}

type From = Record<Elsewhere['is'], TextKey>

const WRITTEN_IN: From = {
  open: 'winFromOther',
  ended: 'winFromEnded',
  gone: 'winFromGone',
  account: 'winFromAccount',
  unknown: 'winFromUnknown'
}
const GOING_TO: From = {
  open: 'winGoingTo',
  ended: 'winGoingTo',
  gone: 'winGoingOther',
  account: 'winGoingAccount',
  unknown: 'winGoingOther'
}
const UNSURE_IN: From = {
  open: 'winUnsureIn',
  ended: 'winUnsureIn',
  gone: 'winUnsureOther',
  account: 'winAskUnsure',
  unknown: 'winUnsureOther'
}
const KEPT_FROM: From = {
  open: 'winKeptFrom',
  ended: 'winKeptFrom',
  gone: 'winKeptOther',
  account: 'winKept',
  unknown: 'winKeptOther'
}
const SAID = { written: WRITTEN_IN, going: GOING_TO, unsure: UNSURE_IN, kept: KEPT_FROM }

/** Names the conversation a question belongs to. */
export function sayFrom(
  { t }: Poe2Texts,
  what: keyof typeof SAID,
  { is, title, ai }: Elsewhere
): string {
  return t(SAID[what][is], {
    title: title ?? '',
    ai: isAiId(ai) ? aiById(ai).name : t('winSomeAi')
  })
}
