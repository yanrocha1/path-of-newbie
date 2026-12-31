import { isUnidentified, type CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { isSearched } from '../../../../shared/poe2/trade'
import { useText } from '../i18n/use-text'
import { usePlayed } from '../live/played'
import { PlayedChoices } from '../live/WhichBuild'
import { TurnOnHere } from '../ready-to-play/TurnOnHere'
import { AdjustSearch } from './AdjustSearch'
import { CopiedBrief } from './CopiedBrief'
import { CopiedItem } from './CopiedItem'
import {
  adjustSearch,
  askOfCopied,
  checkCloser,
  closeCopied,
  dropAdjusted,
  searchLikeCopied,
  useCopiedItem
} from './copied-item-store'
import { WearHere } from './WearHere'

/** The site would be asked about it, whatever is known of the build and of what the person wears. */
function wouldAskSite({ head, about, text, price, worth, result }: CopiedItemCard): boolean {
  const isPricedHere = price !== undefined && head.rarity !== 'unique'
  return (
    result !== null &&
    result.sale?.answer !== 'vendor' &&
    !isPricedHere &&
    !worth &&
    !isUnidentified(text) &&
    (!about || isSearched(text, head))
  )
}

/** The lines that count for the price, for the person to change. */
export function AdjustHere({ card }: { card: CopiedItemCard }): React.JSX.Element {
  const texts = useText()
  return (
    <AdjustSearch
      key={card.id}
      card={card}
      texts={texts}
      linesOf={() => window.api.poe2CopiedItem.linesToAdjust(card.id)}
      onSearch={(choice) => adjustSearch(card.id, choice)}
      onOpenSite={() => searchLikeCopied(card.id)}
      onBack={() => dropAdjusted(card.id)}
    />
  )
}

/** The answer of the item just copied, in the app's own window. */
export function CopiedHere(props: {
  card: CopiedItemCard
  /** Only what is read at a glance: beside it there is a way to open the rest, and to ask. */
  isBrief?: boolean
  /** Opens all of it, for where a part had to be left out. */
  onWhole?: () => void
}): React.JSX.Element {
  const { card, isBrief = false, onWhole } = props
  const texts = useText()
  const who = usePlayed()
  // The item itself can say it is of another character while the game still shows this one.
  const isDoubted = card.result?.why === 'which-character'
  const asked = isDoubted ? ({ is: 'which-character', among: [] } as const) : who
  const lacksValue = useCopiedItem(({ state }) => state?.asksSite === false) && wouldAskSite(card)
  const shared = {
    card,
    texts,
    settle: <PlayedChoices who={asked} />,
    onSearch: () => searchLikeCopied(card.id),
    onClose: () => closeCopied(card.id),
    // Nobody wears it: without this, the bar of buttons is there with nothing in it.
    wear: card.about ? null : <WearHere card={card} />
  }
  return isBrief ? (
    <CopiedBrief {...shared} onWhole={onWhole} />
  ) : (
    <>
      <CopiedItem
        {...shared}
        onAsk={() => askOfCopied(card.id, texts)}
        onCheck={() => checkCloser(card.id)}
        adjust={<AdjustHere card={card} />}
      />
      {lacksValue ? <TurnOnHere id="value" /> : null}
    </>
  )
}
