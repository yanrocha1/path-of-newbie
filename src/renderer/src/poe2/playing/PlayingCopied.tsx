import { useRef } from 'react'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { aboutIcon, aboutPicture } from '../copied-item/about-words'
import { CopiedItem } from '../copied-item/CopiedItem'
import { sayFor } from '../copied-item/copied-for'
import { copiedNotes } from '../copied-item/copied-words'
import { LastLine } from '../copied-item/LastLine'
import { sayCard } from '../copied-item/kept-words'
import { piecePicture } from '../build/item-look'
import { GamePicture } from '../pictures/GamePicture'
import { ValueLines } from '../prices/ValueLines'
import { shortValue } from '../prices/price-words'
import { jewelNote } from '../live/jewel-note'
import { WearCopied, WearerButton } from '../live/WearCopied'
import { useItemArrives } from '../copied-item/use-item-arrives'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { imageNamed, ItemImage } from '../shell/item-images'
import { ItemIcon } from '../shell/ItemIcon'
import type { PlayingPart } from './playing-part'
import { useCardInWords } from '../copied-item/card-in-words'

function Verdict(props: {
  card: CopiedItemCard
  texts: PlayingPart['texts']
  onOpen: () => void
}): React.JSX.Element {
  const { card, texts } = props
  const { t } = texts
  const { name, base, kind, rarity } = card.head
  const said = sayCard(useCardInWords(card), texts)
  const whom = card.result && sayFor(card.result, texts)
  const drawn = rarity === 'unique' ? null : imageNamed(base ?? name ?? '')
  return (
    <button
      type="button"
      className="pl-verdict"
      data-tone={said?.tone}
      title={t('playOpenCopied')}
      onClick={props.onOpen}
    >
      <span className="pl-drawing" data-rarity={rarity}>
        {drawn ? (
          <ItemImage name={drawn} />
        ) : (
          <GamePicture
            of={
              (card.about && aboutPicture(card.about, card.head)) ??
              piecePicture({ isUnique: rarity === 'unique', name, base })
            }
          >
            {kind ? (
              <ItemIcon kind={kind} size={34} />
            ) : (
              <Icon name={card.about ? aboutIcon(card.about) : 'build'} size={34} />
            )}
          </GamePicture>
        )}
      </span>
      <span role="status">
        <strong>{said?.answer ?? t('copiedLooking')}</strong>
        <b>{(card.about ? (card.head.said ?? card.head).name : name) ?? t('copiedUnnamed')}</b>
        <ValueLines card={card} texts={texts} />
        {/* The list it announces is in the whole answer. */}
        {said?.text ? <small>{said.text.replace(/:$/, '.')}</small> : null}
        {whom ? <small>{whom}</small> : null}
        <LastLine card={card} texts={texts} />
      </span>
      {said ? null : <Ember moving size={24} />}
    </button>
  )
}

/** The way to the rest of an answer, and how much of it is worth knowing before trusting it. */
function sayRest(card: CopiedItemCard, texts: PlayingPart['texts']): string | null {
  const { result } = card
  if (!result) {
    return null
  }
  const n = copiedNotes({ ...card, result }, texts).length
  return n === 0
    ? texts.t('copiedOpen')
    : texts.t(n === 1 ? 'copiedOpenOne' : 'copiedOpenSome', { n })
}

/** It opens over what is seen of the tab, scrolled or not, with the focus so that Esc closes it. */
const openOver = (box: HTMLElement | null): void => {
  box?.style.setProperty('--seen-from', `${box.closest('.pl-room')?.scrollTop ?? 0}px`)
  box?.focus({ preventScroll: true })
}

/** Only the one the app still stands by: another build would say something else. */
export const copiedHere = (
  { copied }: PlayingPart['view'],
  card: CopiedItemCard | null
): CopiedItemCard | null =>
  card && typeof copied === 'object' && copied.id === card.id ? card : null

/** The item copied last. Pressed, it shows all that was found, over the panel. */
export function PlayingCopied(
  props: PlayingPart & {
    card: CopiedItemCard
    open: string | null
    onOpen: (id: string | null) => void
    /** Its answer, where the window has it: pressing `copiedOpen` shows the rest. */
    whole?: React.ReactNode
    /** Looks closer at its value, where the window may ask that. */
    onCheck?: ((id: string) => void) | undefined
    /** Its search, for the person to change, where the window may ask that. */
    adjust?: React.ReactNode
    /** The way to the list of what was copied, where the window has it. */
    many?: React.ReactNode
  }
): React.JSX.Element {
  const { view, texts, act, card, open, onOpen, whole, onCheck, adjust, many } = props
  const { t } = texts
  const worn = typeof view.copied === 'object' ? view.copied.worn : null
  const root = useRef<HTMLElement>(null)
  useItemArrives(root, {
    id: card.id,
    tone: sayCard(card, texts)?.tone ?? null,
    isAside: true
  })
  const seesAll = whole ? sayRest(card, texts) : null
  const seesValues = shortValue(card, texts) !== null && !view.example
  return (
    <section ref={root} className="pl-copied" aria-label={t('playCopied')}>
      {whole ?? <Verdict card={card} texts={texts} onOpen={() => onOpen(card.id)} />}
      {many}
      {seesAll || seesValues ? (
        <div className="pl-links">
          {seesAll ? (
            <button type="button" className="copied-all" onClick={() => onOpen(card.id)}>
              {seesAll}
            </button>
          ) : null}
          {seesValues ? (
            <button type="button" onClick={() => act({ name: 'playing-open', place: 'values' })}>
              {t('lastValues')}
            </button>
          ) : null}
        </div>
      ) : null}
      {open === card.id ? (
        <div
          className="pl-over"
          tabIndex={-1}
          ref={openOver}
          onKeyDown={(event) => event.key === 'Escape' && onOpen(null)}
          onClick={(event) => event.target === event.currentTarget && onOpen(null)}
        >
          <CopiedItem
            card={card}
            texts={texts}
            wear={
              view.example ? undefined : (
                <WearCopied
                  card={card}
                  texts={texts}
                  worn={worn}
                  owner={view.wearer}
                  goesTo={
                    view.wearer && (
                      <WearerButton
                        wearer={view.wearer}
                        texts={texts}
                        onPress={() => act({ name: 'playing-open', place: 'pieces' })}
                      />
                    )
                  }
                  onWear={(slot) => act({ name: 'playing-wear', id: card.id, slot })}
                  onUndo={() => act({ name: 'playing-unwear' })}
                  onJewel={() => act({ name: 'playing-jewel', id: card.id })}
                  jewelNote={jewelNote(view.jewels, texts)}
                  onRight={(slot) => act({ name: 'playing-wear', id: card.id, slot })}
                />
              )
            }
            onAsk={() => {
              onOpen(null)
              act({ name: 'playing-copied', what: 'ask', id: card.id })
            }}
            onCheck={onCheck && (() => onCheck(card.id))}
            adjust={adjust}
            onSearch={() => act({ name: 'playing-copied', what: 'search', id: card.id })}
            onClose={() => onOpen(null)}
          />
        </div>
      ) : null}
    </section>
  )
}
