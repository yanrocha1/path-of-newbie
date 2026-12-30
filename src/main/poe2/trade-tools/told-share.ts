import { defenceShare, type Defence, type DefenceKind } from '../../../shared/poe2/trade'
import { linesOfItem } from '../../../shared/poe2/trade/copied-lines'

const NAMES: Readonly<Record<Defence, string>> = {
  ar: 'armour',
  ev: 'evasion',
  es: 'energy shield'
}
const PIECES: Readonly<Record<DefenceKind, readonly [free: string, taken: string]>> = {
  body: ['a body armour', 'a body armour with Spirit'],
  helmet: ['a helmet', 'a helmet'],
  gloves: ['gloves', 'gloves'],
  boots: ['boots', 'boots with movement speed']
}

/** The same the card says of how good the piece is by itself. Empty for what has no defence of its own. */
export function toldShare(text: string): string {
  const item = linesOfItem(text)
  const share = item && defenceShare(item)
  if (!share) {
    return ''
  }
  const { kind, of, percent, isTaken } = share
  const others = [
    'life',
    ...(kind === 'body' && of.includes('ar') ? ['armour that applies to elemental damage'] : []),
    ...(kind === 'body' && of.includes('ev') ? ['deflection'] : [])
  ]
  const isShield = of.join() === 'es'
  return ` It has ${percent}% of the most ${of.map((one) => NAMES[one]).join(' and ')} ${PIECES[kind][isTaken ? 1 : 0]} can have.${
    percent > 100 ? ' It is over 100% because it has something a common one does not.' : ''
  }${
    isShield
      ? ''
      : ` That total alone does not make it good: ${others.join(', ')} count too, and the app never saw how it changes the price.`
  } It is no price: never turn it into one.`
}
