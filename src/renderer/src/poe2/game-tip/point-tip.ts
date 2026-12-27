import type { TextKey } from '../i18n/texts'
import type { Poe2TreeNodeKind } from '../../../../shared/poe2/tree'
import { pointName } from '../tree/tree-words'
import { trialWords } from '../tree/trials'
import { itemName } from './item-tip'
import {
  isFilled,
  textLine,
  type Attribute,
  type TipContext,
  type TipSubject,
  type TipView
} from './tip-view'

const KIND_TEXT = {
  small: 'tipPointSmall',
  notable: 'tipPointNotable',
  keystone: 'tipPointKeystone',
  jewel: 'tipPointJewel',
  'class-start': 'tipPointStart',
  'ascendancy-start': 'tipPointStart',
  mastery: 'tipPointSmall'
} as const satisfies Record<Poe2TreeNodeKind, TextKey>

/** The words of the points whose attribute the person chooses, in every version of the tree. */
export const ANY_ATTRIBUTE = /^\+(\d+) to any Attribute$/
const CHOSEN: Record<Attribute, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence'
}

export function pointTip(
  subject: Extract<TipSubject, { kind: 'point' }>,
  context: Pick<TipContext, 't' | 'words'>
): TipView {
  const { node, marked, attribute, jewel, state, act, trial, inside } = subject
  const { t, words } = context
  const gives = node.stats.map((line) => ANY_ATTRIBUTE.exec(line)?.[1]).find(Boolean)
  const chosen = gives && attribute ? `+${gives} to ${CHOSEN[attribute]}` : null
  const isUnsaid = Boolean(gives) && marked && attribute === null
  const isFree = Boolean(gives) && !marked && !attribute
  return {
    tone: 'point',
    title: pointName(node, words),
    type: [
      t(KIND_TEXT[node.kind]),
      ...(node.ascendancy ? [words.name('words', node.ascendancy)] : [])
    ].join(' · '),
    sections: [
      node.stats.map((line) =>
        chosen && ANY_ATTRIBUTE.test(line)
          ? textLine(words.line(chosen), attribute!)
          : textLine(words.line(line))
      ),
      isUnsaid ? [textLine(t('tipAttributeUnsaid'), 'muted')] : [],
      isFree ? [textLine(t('tipAttributeFree'), 'muted')] : [],
      jewel
        ? [
            { kind: 'head', text: itemName(jewel, context) } as const,
            ...words.lines(jewel.lines).map((line) => textLine(line))
          ]
        : [],
      [
        ...trialWords(trial, t, inside && pointName(inside, words)).map((line) => textLine(line)),
        textLine(state ?? t(marked ? 'pointInPhase' : 'pointNotInPhase'), 'muted'),
        ...(act ? [textLine(act, 'extra')] : [])
      ]
    ].filter(isFilled)
  }
}

export function wordsTip({
  title,
  type,
  lines,
  lang,
  state
}: Extract<TipSubject, { kind: 'words' }>): TipView {
  return {
    tone: 'point',
    title,
    ...(type && { type }),
    ...(lang && { lang }),
    sections: [lines.map((line) => textLine(line)), state ? [textLine(state, 'muted')] : []].filter(
      isFilled
    )
  }
}
