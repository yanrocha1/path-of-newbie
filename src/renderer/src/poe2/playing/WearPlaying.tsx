import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { jewelNote } from '../live/jewel-note'
import { WearCopied, WearerButton } from '../live/WearCopied'
import type { PlayingPart } from './playing-part'

/** "I'm wearing it", of the item copied last, in the windows that say to the app what was pressed. */
export function WearPlaying(
  props: Pick<PlayingPart, 'view' | 'texts' | 'act'> & {
    card: CopiedItemCard
    /** This window has no tree to choose the socket on: the app opens where that is done. */
    choosesInApp?: boolean
  }
): React.JSX.Element | null {
  const { view, texts, act, card, choosesInApp } = props
  const note = jewelNote(view.jewels, texts)
  const isChoosing = view.jewels?.choosing !== undefined
  return view.example ? null : (
    <WearCopied
      card={card}
      texts={texts}
      worn={typeof view.copied === 'object' ? view.copied.worn : null}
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
      jewelNote={
        note && choosesInApp && isChoosing ? (
          <>
            {note}
            <button type="button" onClick={() => act({ name: 'playing-open', place: 'sockets' })}>
              {texts.t('winOpenApp')}
            </button>
          </>
        ) : (
          note
        )
      }
      onRight={(slot) => act({ name: 'playing-wear', id: card.id, slot })}
    />
  )
}
