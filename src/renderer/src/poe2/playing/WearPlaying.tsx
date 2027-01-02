import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { jewelNote } from '../live/jewel-note'
import { WearCopied, WearerButton } from '../live/WearCopied'
import type { PlayingPart } from './playing-part'

/** "I'm wearing it", of the item copied last, in the windows that say to the app what was pressed. */
export function WearPlaying(
  props: Pick<PlayingPart, 'view' | 'texts' | 'act'> & { card: CopiedItemCard }
): React.JSX.Element | null {
  const { view, texts, act, card } = props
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
      jewelNote={jewelNote(view.jewels, texts)}
      onRight={(slot) => act({ name: 'playing-wear', id: card.id, slot })}
    />
  )
}
