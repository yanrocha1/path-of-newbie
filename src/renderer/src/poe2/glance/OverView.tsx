import type { CopiedItemCard, CopiedResult } from '../../../../shared/poe2/copied-item'
import type { GlanceView } from '../../../../shared/poe2/windows/glance'
import { Drawing } from '../copied-item/CopiedDrawing'
import { isLongName, Reasons } from '../copied-item/CopiedItem'
import {
  copiedNotes,
  leadOf,
  sayAnyCopied,
  sayLooking,
  sayMoreWorse,
  type CopiedSaid
} from '../copied-item/copied-words'
import { sayGives } from '../copied-item/alone-words'
import { LastLine } from '../copied-item/LastLine'
import { sayCard, sayGesture } from '../copied-item/kept-words'
import { textsIn, type Poe2Texts, type TextKey } from '../i18n/texts'
import { SLOT_WORDS } from '../live/slot-words'
import { sayAlikeShort } from '../prices/likeness-words'
import { sayShare } from '../prices/share-words'
import { ValueLines } from '../prices/ValueLines'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { Engraving } from '../system/Engraving'
import { OnItsOwn } from './OnItsOwn'
import { fewReasons } from './over-reasons'
import { PanelOver } from './PanelOver'
import { useCardInWords } from '../copied-item/card-in-words'

const slotWord = (slot: string): TextKey | null =>
  Object.entries(SLOT_WORDS).find(([known]) => known === slot)?.[1] ?? null

/** Only of what may be worn: the place of the others tells nothing. */
const GOES_ON: readonly CopiedResult['answer'][] = [
  'better',
  'better-later',
  'with-runes',
  'trade-off'
]

/** The value comes after the answer and may change it, and the card is never to change its size for
 *  that: all that may still be said is under what is, unseen. */
function Steady(props: {
  children: React.ReactNode
  others: readonly React.ReactNode[]
}): React.JSX.Element {
  return (
    <div className="over-steady">
      <div>{props.children}</div>
      {props.others.map((other, at) => (
        <div key={at} aria-hidden="true">
          {other}
        </div>
      ))}
    </div>
  )
}

function Answer({ said, more }: { said: CopiedSaid; more?: string | null }): React.JSX.Element {
  const { tone, icon, answer } = said
  const { text } = leadOf(said.text)
  return (
    <>
      <h1 data-tone={tone}>
        <Icon name={icon} size={28} inherit />
        {answer}
      </h1>
      {text ? (
        <p className="over-text">
          {text}
          {more ? ` ${more}` : null}
        </p>
      ) : null}
    </>
  )
}

/** What announces the list under it. */
const Lead = ({ of }: { of: CopiedSaid }): React.JSX.Element | null => {
  const { lead } = leadOf(of.text)
  return lead ? <p className="over-lead">{lead}</p> : null
}

function Found(props: {
  card: CopiedItemCard
  result: CopiedResult
  texts: Poe2Texts
}): React.JSX.Element | null {
  const { card, result, texts } = props
  const { t } = texts
  const said = sayCard(useCardInWords(card), texts)
  if (!said) {
    return null
  }
  const measured = { ...card, result }
  const isSwapped = card.kept?.is === 'kept' && card.kept.instead.length > 0
  const gesture = sayGesture(card, texts)
  const { shown, worse } = fewReasons(result)
  const moreWorse = sayMoreWorse(worse, texts)
  const [note] = copiedNotes(measured, texts)
  const mayChange = card.asksWorth && card.kept?.is !== 'kept'
  const mayBe = mayChange ? sayAnyCopied(measured, texts) : []
  const [noteAlone] = mayChange ? copiedNotes({ result }, texts) : []
  const place = GOES_ON.includes(result.answer) && result.place && slotWord(result.place.slot)
  return (
    <>
      <Steady
        others={mayBe.map((one, at) => (
          <Answer key={at} said={one} />
        ))}
      >
        <Answer said={said} more={isSwapped ? t('keptUndo') : null} />
      </Steady>
      <LastLine card={card} texts={texts} />
      {gesture?.is === 'not-kept' ? <p className="over-worse">{gesture.text}</p> : null}
      <Steady
        others={mayBe.map((one, at) => (
          <Lead key={at} of={one} />
        ))}
      >
        <Lead of={said} />
      </Steady>
      <Reasons reasons={shown} texts={texts} />
      {moreWorse ? <p className="over-worse">{moreWorse}</p> : null}
      {place ? (
        <p className="over-place">
          <Icon name="arrow" size={16} />
          {t('overGoesIn', { place: t(place) })}
        </p>
      ) : null}
      {note || noteAlone ? (
        <Steady
          others={
            noteAlone
              ? [
                  <p key="alone" className="over-note">
                    {noteAlone}
                  </p>
                ]
              : []
          }
        >
          {note ? <p className="over-note">{note}</p> : null}
        </Steady>
      ) : null}
      {gesture?.is === 'teach' ? <p className="over-teach">{gesture.text}</p> : null}
    </>
  )
}

export function Over({
  card,
  texts
}: {
  card: CopiedItemCard
  texts: Poe2Texts
}): React.JSX.Element {
  const { t } = texts
  const { name, base } = card.head.said ?? card.head
  const share = sayShare(card, texts)
  const { price, worth } = card
  const value = {
    price: price?.is === 'price' ? price : undefined,
    // Of one not identified, the answer already says what to do first.
    worth: worth?.is === 'identify' ? undefined : worth
  }
  // A price of the file of the day is not of others like it.
  const alike = !price || worth?.is === 'range' ? worth && sayAlikeShort(worth, texts) : []
  return (
    <section className="copied-item over-item" role="status" aria-label={t('copiedTitle')}>
      <Engraving />
      <header>
        <Drawing head={card.head} about={card.about} />
        <span
          className="copied-name"
          data-rarity={card.head.rarity}
          data-long={isLongName(name) || undefined}
        >
          <b>{name ?? t('copiedUnnamed')}</b>
          {base ? <small>{base}</small> : null}
          {share ? <small>{share.short}</small> : null}
        </span>
      </header>
      {value.price || value.worth || (card.asksWorth && worth?.is !== 'identify') ? (
        <div className="copied-price over-value">
          <ValueLines card={{ ...value, head: card.head }} texts={texts} large />
          {alike?.map((line) => (
            <small key={line} className="over-alike">
              {line}
            </small>
          ))}
        </div>
      ) : null}
      {card.result ? (
        <Found card={card} result={card.result} texts={texts} />
      ) : (
        <>
          <p className="over-looking">
            <Ember size={24} />
            {sayLooking(card, texts)}
          </p>
          {card.soon ? (
            <Reasons
              title={sayGives(card.soon.more, texts)}
              reasons={card.soon.gives}
              texts={texts}
            />
          ) : null}
        </>
      )}
    </section>
  )
}

/** Over the game, with nothing to press: the answer, one big thing to read at a glance, and the panel the
 *  person opened. */
export function OverView({
  copied,
  cardAt,
  panel,
  language
}: GlanceView): React.JSX.Element | null {
  const texts = textsIn(language)
  const card = copied ? (
    <OnItsOwn key={copied.id}>
      <Over card={copied} texts={texts} />
    </OnItsOwn>
  ) : null
  return card || panel ? (
    <div className="poe2 over-view" lang={language === 'en' ? 'en' : 'pt-BR'}>
      {panel ? (
        <OnItsOwn>
          <PanelOver view={panel} texts={texts} />
        </OnItsOwn>
      ) : null}
      {card && cardAt ? (
        <div
          className="over-card"
          style={{ left: cardAt.x, top: cardAt.y, width: cardAt.width, height: cardAt.height }}
        >
          {card}
        </div>
      ) : (
        card
      )}
    </div>
  ) : null
}
