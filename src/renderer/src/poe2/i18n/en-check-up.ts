import type { ptCheckUp } from './pt-check-up'

export const enCheckUp: Record<keyof typeof ptCheckUp, string> = {
  missingTitle: 'What is missing',
  checkAll: 'See all ({n})',
  checkFewer: 'See only the first three',
  checkBroken: 'Does not work',
  checkMissing: 'Missing',
  checkUnsure: 'May be missing',
  checkAdvice: 'Advice',
  checkFine: 'Build checked: nothing missing.',
  checkAsk: 'Ask',
  checkAskAbout: 'Take to the conversation: {what}',
  checkCampaignShort: 'Fire, cold and lightning already leave out {n}% for the campaign.',
  checkCampaign:
    'The fire, cold and lightning resistances on this screen already leave out {n}%, which is what the game takes away by the end of the campaign. In the game, yours may be higher today.',
  checkCampaignPart:
    'The fire, cold and lightning resistances on this screen already leave out {n}%. In the game, yours may be different.',
  checkCampaignStill: 'You are still in the campaign.',
  checkUncounted: 'The build file may leave out the campaign rewards.',
  rewardsNotKnown: 'The app does not know all your bonuses from the campaign. Check in the game.',
  rewardsMayGive: 'A campaign bonus the app does not count may give up to {n}: check in the game.',
  checkAskCampaign: 'I am still in the campaign.',
  checkAttribute: 'Not enough {what}: the build has {now} and needs {need}',
  checkAttributeText:
    'An item or gem of the build needs more {what}. Until it is there, it does not work.',
  checkAttributeAsk:
    'My build needs {need} {what} and has {now}. What is the simplest way to get there?',
  checkAttributeWhy: 'An item or gem of the build does not work',
  checkAttributeForWhy: 'Not working without it: {who}',
  checkAttributeMaybeWhy: 'By the build: {now} of {need}',
  checkAttributeMaybe: 'Check your {what} in the game',
  checkAttributeMaybeText:
    'By the build it is {now} of {need}, but its file may leave out the campaign rewards. If everything works in the game, nothing is missing.',
  checkAttributeMaybeAsk:
    'The app says my build has {now} {what} and needs {need}, but its file may leave out the campaign rewards. How do I check it in the game?',
  checkSpirit: 'Not enough Spirit: the build is {n} short',
  checkSpiritFit: 'Spirit: the build asks for {asked}, has {has}',
  checkSpiritWhy: 'A minion or an effect does not turn on',
  checkSpiritMaybeWhy: 'By the build, {n} short',
  checkSpiritText:
    'Spirit is what keeps minions and permanent effects on. Without enough, one of them stays off.',
  checkSpiritAsk: 'My build is {n} Spirit short. What do I change so everything turns on?',
  checkSpiritMaybe: 'Check your Spirit in the game',
  checkSpiritMaybeText:
    'By the build it would be {n} short, but its file may leave out the Spirit rewards of the campaign. If everything turns on in the game, nothing is missing.',
  checkSpiritMaybeAsk:
    'The app says my build would be {n} Spirit short, but its file may leave out the campaign rewards. How do I check it in the game?',
  checkResistance: '{what} resistance of the build below its limit',
  checkResistances: 'Resistances of the build below their limit',
  checkResistanceOne: '{what} {now}% of {cap}%',
  checkResistanceText: '{list}. The more resistance, the less damage of that kind you take.',
  checkResistanceAsk: 'The resistances of my build are below the limit: {list}. Where do I start?',
  checkResistanceMaybe: 'Check your resistances in the game',
  checkResistanceMaybeText:
    'By the build: {list}. But its file may leave out the campaign rewards. If they are at the limit in the game, nothing is missing.',
  checkResistanceMaybeAsk:
    'The app says the resistances of my build are below the limit ({list}), but its file may leave out the campaign rewards. How do I check it in the game?',
  checkResistanceBelow: '{what} resistance of the build below zero',
  checkResistancesBelow: 'Resistances of the build below zero',
  checkResistanceBelowText: '{list}. Below zero, that damage hurts more than usual.',
  checkResistanceBelowAsk:
    'My build has resistance below zero: {list}. What is the simplest way to raise it?',
  checkResistanceGrowing: 'Resistances of the build to raise little by little',
  checkResistanceGrowingText:
    '{list}. During the campaign it is normal to be below the limit. Raise them as you find items.',
  checkResistanceGrowingAsk: 'The resistances of my build are: {list}. Do I need to worry now?',
  checkResistanceEndText:
    'By the build: {list}, already counting what the end of the campaign takes away. In the game, they may be higher today.',
  checkResistanceEndAsk:
    'The app shows {list} in my build, already counting what the end of the campaign takes away. How do I check in the game what I have today?',
  checkChaosBelow: 'Chaos resistance of the build below zero: {now}%',
  checkChaosBelowWhy: 'Below zero, it hurts more than normal',
  checkChaosWhy: 'The limit is {cap}%',
  checkChaosBelowText: 'Below zero, chaos damage hurts more than usual.',
  checkChaos: 'Chaos resistance of the build at {now}%',
  checkChaosText:
    'Chaos is a kind of damage of its own, with a limit of {cap}%. How much is enough is up to you.',
  checkChaosAsk: 'The chaos resistance of my build is {now}%. Is it worth raising now?',
  checkSlot: 'Empty place in the build: {list}',
  checkSlots: 'Empty places in the build: {list}',
  checkSlotWhy: 'One more item fits there',
  checkSlotText: 'The build has no item there. Even a simple one helps.',
  checkSlotAsk: 'My build has an empty place in its equipment: {list}. What do I look for?',
  checkJewel: 'Empty jewel socket on the build’s tree',
  checkJewels: '{n} empty jewel sockets on the build’s tree',
  checkJewelWhy: 'The build already spends the point',
  checkJewelText:
    'The build already spends the point, and it only gives a bonus once it holds a jewel.',
  checkJewelAsk:
    'My build has an empty jewel socket on the tree (how many: {n}). What kind of jewel fits it?',
  checkRune: 'Empty rune socket in the build: {list}',
  checkRunes: '{n} empty rune sockets in the build',
  checkRuneWhy: 'One more bonus fits the build’s item',
  checkRuneText:
    'Runes are stones you put in an item so it gives one more bonus. This is the build’s item.',
  checkRunesText:
    'Runes are stones you put in an item so it gives one more bonus. Empty in the build’s items: {list}.',
  checkRuneAsk:
    'The items of my build have empty rune sockets in: {list}. Which runes do I put there?',
  checkCharm: 'Room for 1 more charm on the build’s belt',
  checkCharms: 'Room for {n} more charms on the build’s belt',
  checkCharmWhy: 'They act by themselves when it gets tight',
  checkCharmText: 'Charms act by themselves in a tight spot, such as when you are frozen.',
  checkCharmAsk:
    'There is room for a charm on the belt of my build (how many: {n}). Which one do I use?',
  checkBoots: 'Slow boots in the build: {now}% speed',
  checkBootsNone: 'Boots of the build without movement speed',
  checkBootsWhy: 'At the level of this build there are boots with {common}%',
  checkBootsText:
    'Moving faster helps you get out of danger. At the level of this build, boots with {common}% can be found.',
  checkBootsUnique:
    'At the level of this build, boots with {common}% can be found. If this unique is in the build for what it does, that is fine.',
  checkBootsAsk:
    'The boots of my build give {now}% movement speed. Is it worth looking for others? What else must they have?',
  checkMana: 'The build’s mana runs out in {n} s of fighting',
  checkManaWhy: 'Using the main skill without stopping',
  checkManaText: 'That is using the main skill without stopping and without the mana flask.',
  checkManaAsk:
    'In my build, using the main skill without stopping, the mana runs out in about {n} seconds. How do I improve that?',
  checkFreeze: 'Nothing in the build protects you from being frozen',
  checkFreezeWhy: 'Frozen, you cannot react',
  checkFreezeMaybeWhy: 'Not all charms of the build fit the belt',
  checkFreezeText:
    'While frozen, your character stands still and cannot act. A charm can free you.',
  checkFreezeAsk: 'Nothing in my build protects me from being frozen. What is the simple fix?',
  checkFreezeMaybe: 'Check in the game what frees you when frozen',
  checkFreezeMaybeText:
    'While frozen, your character cannot act, and a charm can free you. Not all charms of the build fit the belt, but its file may leave out the campaign rewards.',
  checkFreezeMaybeAsk:
    'Not all charms of my build fit the belt, but its file may leave out the campaign rewards. How do I check in the game whether one of them frees me when I am frozen?'
}
