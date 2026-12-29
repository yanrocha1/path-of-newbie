import { enBuildTools } from './en-build-tools'
import type { ptSwap } from './pt-swap'

export const enSwap: Record<keyof typeof ptSwap, string> = {
  ...enBuildTools,
  swapTitle: 'Suggested swap',
  swapNotMade: 'This swap could not be made',
  swapAskAnother: 'Ask for another suggestion',
  swapAskWords:
    'The app could not make the swap you suggested. The reason: “{why}” Suggest another I can accept, or tell me what to do in the game.',
  swapPaste: 'Paste the item',
  swapPasteWords: 'Check the swap again, with this item:',
  swapSeePoint: 'See the passive on the tree',
  swapAskUndo: 'Ask the AI for the way back',
  swapUndoWords:
    'I want to go back on the swap I accepted here, but the app can no longer undo it. Suggest the opposite swap.',
  swapSkill: 'in the skill {skill}',
  swapOut: 'Out',
  swapIn: 'In',
  swapNothingOut: 'Nothing leaves',
  swapNothingIn: 'Nothing goes in',
  swapTimes: '{name} ×{n}',
  swapCalculating: 'Calculating the swap…',
  swapSaving: 'Checking and saving…',
  swapWhat: 'What changes',
  swapOfBuild: 'Numbers of the build you follow, not yours.',
  swapOfTotal: 'This is the total damage of the build.',
  swapOfSkill: 'This is only the damage of the skill {skill}, not of the whole build.',
  swapNotCounted:
    'Careful: this damage does not count the skill {changed}, the one that changes. Its gain does not show here.',
  swapMana: 'Mana cost of {skill}',
  swapRest: 'Nothing else the app measures changes',
  swapAbout: 'What the numbers mean',
  swapSame: 'No change',
  swapWorse: 'What gets worse',
  swapWorseNothing: 'Apart from the numbers above, nothing the app measures gets worse.',
  swapWorseUnknown: 'Could not check whether the swap makes anything else worse.',
  swapInSkill: '{what} of {skill}',
  swapOfMinion: '{what} (minion)',
  swapEffectiveLife:
    'Effective life is how much damage you take before falling, with life, shield and defences together.',
  swapMoveSpeed: 'Movement speed',
  swapSkillMoveSpeed: 'Speed while using the skill',
  swapArea: 'Area',
  swapDuration: 'Duration',
  swapFire: 'Fire resistance',
  swapCold: 'Cold resistance',
  swapLightning: 'Lightning resistance',
  swapChaos: 'Chaos resistance',
  swapLifeRegen: 'Life coming back',
  swapShieldRegen: 'Shield coming back',
  swapManaRegen: 'Mana coming back',
  swapShieldRecharge: 'Shield recharge',
  swapShieldDelay: 'Wait before the shield recharges',
  swapBlock: 'Chance to block hits',
  swapSpellBlock: 'Chance to block spells',
  swapProjectiles: 'Projectiles',
  swapPierce: 'Enemies a projectile goes through',
  swapCooldown: 'Cooldown',
  swapRevival: 'Time for the minion to return',
  swapPresence: 'Reach of your presence',
  swapStun: 'Stun threshold',
  swapAilment: 'Ailment threshold',
  swapCharms: 'Charms on the belt',
  swapLines: 'Lines read on this item (one the calculation does not know changes no number):',
  swapAttributeChosen: 'Attribute chosen: {name}.',
  swapNoLines: 'No bonus line was read on this item.',
  swapLeftOut: 'Left out of the text you pasted: {text}',
  swapUnread:
    'The app cannot measure everything {list} does. In the game the result may be different.',
  swapOneMoreSocket:
    'This takes one more socket. The app does not know if it is already open on your skill.',
  swapLacksUnknown: 'Could not check whether the build has enough: {list}.',
  swapLevelHigher:
    '{name} needs level {asks}, and your character is level {has}. You cannot use it in the game yet, but you can accept it to plan ahead.',
  swapLevelBuild:
    '{name} needs level {asks}, and the build is at {has}. The app does not know your level.',
  swapLevelUnknown: 'Could not check the level {name} needs.',
  swapLacks: 'To use it the build would be short of: {list}.',
  swapLacksMaybe:
    'By the numbers, to use it the build would be short of: {list}. But its file may leave out the campaign rewards. Check it in the game.',
  swapLack: '{n} {what}',
  swapStr: 'Strength',
  swapDex: 'Dexterity',
  swapInt: 'Intelligence',
  swapSpirit: 'Spirit',
  swapPoints: 'Passive points: spends {spent} and gives back {back}.',
  swapOnlyInSet:
    'Only for weapon set {set}: {list}. In the game, pick that set on the tree before you take it. It uses the points of the set itself.',
  swapAscendancyPoints:
    'Ascendancy points: spends {spent} and gives back {back}. The build ends with {total} of {most}.',
  swapAscendancyNeeded:
    'You need {n} to spare. Without that you cannot take it in the game yet, but you can accept it to plan ahead.',
  swapChooseInside: 'In the game, {list} asks for a choice. The numbers here do not count one yet.',
  swapPointsNeeded: 'You need {n} to spare.',
  swapOnePointNeeded: 'You need 1 point to spare.',
  swapAttributes: 'On {n} points of the way you pick the attribute. Which one?',
  swapOneAttribute: 'On 1 point of the way you pick the attribute. Which one?',
  swapAttributeGuess: 'Until you pick, the numbers use Strength.',
  swapAccept: 'Accept',
  swapAccepted: 'Swap accepted. It counts only here in the app: in the game, you make the swap.',
  swapGone: 'This swap left the build when you chose the one in the file.',
  swapSavedOver: 'Swap accepted. The build changed since, so it can no longer be undone here.',
  swapUndone: 'Swap undone. The build is as it was.',
  swapNothingYet: 'Nothing changes until you accept. Your Path of Building file is never changed.',
  swapAgain: 'Calculate again',
  swapSee: 'See in the build',
  swapNoBuild: 'To calculate a swap, import your build first.',
  swapLowMemory:
    'This PC is short of free memory to calculate now. Close the game or another program and try again.',
  swapNoEngine: 'Calculating swaps only works on Windows for now.',
  swapTimeout: 'The calculation took too long and stopped. Try again.',
  swapEngineError: 'The calculation failed. Your build did not change. Try again.',
  swapUnreadable: 'The AI wrote the swap in a way the app cannot read. Ask it to suggest again.',
  swapCut: "The AI's suggestion was cut off. Ask it to suggest again.",
  swapMany: 'The AI suggested more than one swap at once. Ask for one at a time.',
  swapUnknownSkill: 'The skill the AI named is not in your build. Ask for another suggestion.',
  swapWhichSkill: 'Your build has more than one {name}. Tell the AI which one to change.',
  swapSkillOff: 'The skill {name} is turned off in your build.',
  swapThisSkillOff: 'That skill is turned off in your build.',
  swapUnknownSupport:
    'The support the AI named does not exist in the game. Ask for another suggestion.',
  swapSupportNotThere: 'The support {name} is not in that skill.',
  swapNoSuchSupportThere: 'The support that would leave is not in that skill.',
  swapAlreadyThere: 'That skill already uses {name}.',
  swapNoFreeSocket:
    'That skill already has all its supports. For one to go in, another must leave.',
  swapSupportDoesNotFit:
    'That support does not work with that skill, or does not go with another one already in it.',
  swapUnknownPoint:
    'The passive the AI named does not exist in the tree. Ask for another suggestion.',
  swapWhichPoint:
    'The tree has more than one passive called {name}, and the app cannot tell which.',
  swapOtherAscendancy: '{name} is of an ascendancy this build does not use.',
  swapAscendancyFull:
    'The build already uses the 8 ascendancy points the game gives. For {name} to go in, another must leave.',
  swapAscendancyUnsure:
    'The file of the build does not say for sure if it is a Lich or an Abyssal Lich, and that passive is another one in each. Nothing was swapped.',
  swapNeedsWhatLeaves:
    'To reach {name}, the build needs a passive this same swap gives back. Ask for a swap that keeps it.',
  swapFreePoint:
    '{name} comes free with the ascendancy: it takes no point, and there is nothing to swap here. Just pick it in the game.',
  swapPointTaken: 'The build already has the passive {name}.',
  swapPointNotTaken: 'The build does not have the passive {name}, so it cannot be given back.',
  swapUnreachablePoint: '{name} is too far from the build’s passives.',
  swapNoItemText:
    'The text of the item is missing. In the game, point at the item, press Ctrl+C and paste it here in the conversation.',
  swapManyItems: 'You pasted more than one item. Send one at a time.',
  swapUnreadableItem:
    'I could not read that item. The text must be whole, with the game in English or Portuguese: point at the item and press Ctrl+C.',
  swapLinesMissed: 'I did not understand part of this item, and the numbers could be wrong: {name}',
  swapWrongPlace: 'That item does not fit in that place.',
  swapBuildNotSupported: 'The file of this build does not let the app make that swap.',
  swapAttributeMissing: 'Pick the attribute before you accept.',
  swapStale: 'This card is out of date: the build changed after it. Nothing was saved.',
  swapNumbersDiffer:
    'When checked, the numbers did not match the card. To be safe, nothing was saved.',
  swapNotSaved: 'I could not save. Your build did not change. See if the disk has space.',
  swapChangedSince:
    'The build changed after this swap. If you accepted a newer one, undo that one first.',
  swapTooOld:
    'The app keeps the way back of only the last 20 swaps, and this one is older. To go back, import the build again.',
  swapNotKept: 'Suggested earlier. Ask the AI again if you still want to see it.'
}
