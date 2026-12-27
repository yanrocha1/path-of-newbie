import { useMemo, type ComponentProps } from 'react'
import { NativeChatToolRun } from '@/components/native-chat/tools/runs/NativeChatToolRun'
import { filesReadIn } from '../../../../shared/poe2/files-read'
import { RouteOffer } from '../atlas/RouteOffer'
import { EngineNumbers } from '../build-tools/EngineNumbers'
import { DocumentCards } from '../documents/DocumentCard'
import { useLooseDocuments, useOffersTold } from '../chat/stopped-answers-context'
import { PathOffer } from '../paths/PathOffer'
import { JewelChange } from '../live/JewelChange'
import { FilterChange } from '../session-help/FilterChange'
import { NeverSinkChange } from '../session-help/NeverSinkChange'
import { TradeOffers } from '../trade-tools/TradeOffers'
import { UseOffer } from '../use-build/UseOffer'
import { FilesRead } from './FilesRead'

/** Orca's row of steps, with our own tools told in the player's words instead. */
export function CompanionToolRun(
  props: ComponentProps<typeof NativeChatToolRun>
): React.JSX.Element {
  const read = useMemo(() => filesReadIn(props.blocks), [props.blocks])
  const { files, listed, tables, offers, uses, routes, trade, documents, searching, rest } = read
  const told = useOffersTold()
  const loose = useLooseDocuments(documents)
  return (
    <>
      <FilesRead files={files} listed={listed} />
      <NativeChatToolRun {...props} blocks={rest} />
      <EngineNumbers tables={tables} isOffered={offers.length > 0} />
      {offers.map((id) => (
        <PathOffer key={id} id={id} />
      ))}
      {uses.map((id) => (
        <UseOffer key={id} id={id} isDone={read.done.includes(id)} />
      ))}
      {routes.map((id) => (
        <RouteOffer key={id} id={id} isDone={read.done.includes(id)} />
      ))}
      {read.filters.map((change) => (
        <FilterChange key={change.id} change={change} />
      ))}
      {read.versions.map((change) => (
        <NeverSinkChange key={change.id} change={change} />
      ))}
      {read.jewels.map((change) => (
        <JewelChange key={change.id} change={change} />
      ))}
      <DocumentCards made={loose} />
      <TradeOffers
        offers={trade.filter(({ link }) => !told.has(link))}
        searching={searching && props.activeTurnIsWorking === true}
      />
    </>
  )
}
