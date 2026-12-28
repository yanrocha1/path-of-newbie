import { swapRequest, type SwapCard } from '../../../shared/poe2/swap'
import { ITEM_SLOTS } from '../../../shared/poe2/highlight-targets'
import { checkedForAi, hidesItemCard, NO_ITEM_CARD, refusalTold } from '../swap/swap-told'
import { nameIn } from './read-changes'
import { ToolRefused } from './tool-refused'

const placeOf = (written: string): string =>
  ITEM_SLOTS.find((slot) => slot === written.toLowerCase().replaceAll(' ', '')) ?? written

/** The points a swap needs to spare, which the build does not know if the player has. */
function toSpare({ points }: SwapCard): readonly string[] {
  const { ascendancy } = points ?? {}
  const more = ascendancy ? ascendancy.spent - ascendancy.back : 0
  return [
    ...(ascendancy
      ? [
          `The build then uses ${ascendancy.total} of ${ascendancy.most} ascendancy points${more > 0 ? `: the player needs ${more} to spare, and may accept before that to plan` : ''}.`
        ]
      : []),
    ...(ascendancy?.choose.length
      ? [`In the game they choose something inside ${ascendancy.choose.join(', ')}.`]
      : [])
  ]
}

/** Whether the player would get a card they can accept: the check the card itself makes. */
export async function checkSwapTool(
  { kind, skill, add, remove, slot, text }: Record<string, unknown>,
  sessionId: string
): Promise<string> {
  const isPoint = kind === 'point'
  const removed = (Array.isArray(remove) ? remove : String(remove ?? '').split(';'))
    .map((one) => nameIn(one, 'remove'))
    .filter(Boolean)
  const added = nameIn(add, 'add')
  const request = swapRequest({
    id: `ai:${sessionId}/check`,
    suggestion:
      kind === 'item'
        ? { kind, slot: placeOf(nameIn(slot, 'slot')) }
        : {
            kind,
            ...(isPoint ? {} : { skill: nameIn(skill, 'skill') }),
            ...(added ? { add: added } : {}),
            ...(removed.length > 0 ? { remove: isPoint ? removed : removed.join(';') } : {})
          },
    itemText: kind === 'item' && typeof text === 'string' && text.trim() ? text : null,
    attribute: null,
    calculate: true
  })
  if (!request) {
    throw new ToolRefused(
      `Say one swap: "kind" support with "skill", point, or item with "slot" (${ITEM_SLOTS.join(', ')}) and "text"; names in English in "add" and "remove".`
    )
  }
  if (request.suggestion.kind === 'item' && (await hidesItemCard(request.suggestion.slot))) {
    throw new ToolRefused(`REFUSED, there is no card to accept: ${NO_ITEM_CARD}`)
  }
  const answer = await checkedForAi(request)
  if (answer.status === 'refused') {
    throw new ToolRefused(
      `REFUSED, there is no card to accept: ${refusalTold(answer)} Write no block for it and never tell the player to accept. Suggest one that passes this check, or say in words what to do in the game.`
    )
  }
  return [
    'The player can accept this swap. End your answer with its block, with the same names, and the app shows the card.',
    ...toSpare(answer.card)
  ].join(' ')
}
