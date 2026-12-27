// Sentences the game itself translated wrongly: another weapon, another number or the opposite. They
// stay in English until the game changes the words found here, and then come back by themselves.
const WRONG = new Map([
  ['{0}% increased Attack Speed with Quarterstaves', /machados/],
  ['You are considered on Low Life while at {0}% of maximum Life or below instead', /vida cheia/],
  [
    '{0}% increased Attack Damage for each Minion in your Presence, up to a maximum of 80%',
    /Velocidade de ataque/
  ],
  ['Every five Rage also grants you {0}% increased Movement Speed', /velocidade de ataque/],
  ['Enemies standing on Ignited Ground take {0}% increased Cold Damage', /chão congelado/],
  ['Squire has +30% to all Elemental Resistances', /^Lacaios/],
  ['Requires no charge to use\nCannot be used more than once per second', /^Não requer[^\n]*$/],
  ['Freezes targets with Opening Blows, no more than once per enemy', /Agressões Iniciais$/],
  // Reloading a crossbow, in the words of a cooldown.
  ['Supported Skills have {0}% less Reload speed', /velocidade de recarga$/],
  ['Tempests destroyed by Projectiles Trigger Icy Slam under enemies within their radius', /Nova/],
  ['Spends up to {0} additional Runic Ward', /lacaio/],
  ['{0}% more damage per additional stage', /por estágio$/],
  ['Buff grants Allies {0} to {1} added Cold damage to Attacks', /^Bônus concede de/],
  // Of an older version of the gem, when it did something else.
  [
    'Supports Trap Skills, making them throw an additional Trap but deal less damage. Each Trap thrown spends a Cooldown use.',
    /inutilizável/
  ],
  ['{0}% increased Cast Speed during any Mana Flask Effect', /de um frasco$/]
])

/** "+{0} metres" adds to what there is; without the sign it reads as the whole. */
const isAddition = (english, words) =>
  [...english.matchAll(/\+\{(\d)\}(?!%)/g)].some(
    ([, hole]) => words.includes(`{${hole}}`) && !words.includes(`+{${hole}}`)
  )

export const isWrong = (english, words) =>
  isAddition(english, words) || WRONG.get(english)?.test(words) === true
