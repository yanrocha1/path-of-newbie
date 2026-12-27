import type {
  Poe2CheckUp,
  Poe2CheckUpBasis,
  Poe2CheckUpFinding
} from '../../../../shared/poe2/engine'
import {
  isUncounted,
  rewardsMayCover,
  type RewardedNumber,
  type UncountedRewards
} from '../../../../shared/poe2/build/campaign-rewards'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { TextKey } from '../i18n/use-text'
import { spiritOver } from '../live/spirit-words'
import type { CheckNotice, CheckTarget, CheckWords } from './check-notice'
import { askingPiece, ATTRIBUTES, CHARMS, isJewel, placeOf } from './check-places'

/** The basis is the engine's, unless the notice says another. */
type Said = Omit<CheckNotice, 'basis'> & Partial<Pick<CheckNotice, 'basis'>>

type Finding<K extends Poe2CheckUpFinding['kind']> = Extract<Poe2CheckUpFinding, { kind: K }>

export type CheckSituation = {
  readonly inCampaign: boolean
  /** Nobody told that they still are in it: nothing says so for them. */
  readonly campaignUnsure?: boolean
  /** The resistances already count what the game only takes at the end of the campaign. */
  readonly endPenalty: boolean
  /** The file marks no campaign reward of these, so what seems short may not be. */
  readonly rewardsUncounted: UncountedRewards
  /** More charms than the belt holds; one of the rewards is room for one more. */
  readonly idleCharms: boolean
  /** In English. */
  readonly mainSkill?: string | null
}

const URGENCY: readonly Poe2CheckUpBasis[] = ['broken', 'missing', 'unsure', 'advice']

/** The findings as the screen says them, in the engine's order. The same thing in several places is
 *  one notice, where the first of them was. */
export function checkNotices(
  { findings }: Pick<Poe2CheckUp, 'findings'>,
  words: CheckWords,
  situation: CheckSituation
): readonly CheckNotice[] {
  const { t, n, slotName, gemName, isEmpty } = words
  const { inCampaign, endPenalty, rewardsUncounted, idleCharms, mainSkill = null } = situation
  /** For the conversation: that they are in the campaign goes along only when it is known. */
  const inIt = (question: string): string =>
    situation.campaignUnsure ? question : `${t('checkAskCampaign')} ${question}`
  const all = <K extends Poe2CheckUpFinding['kind']>(kind: K): readonly Finding<K>[] =>
    findings.filter((one): one is Finding<K> => one.kind === kind)
  const namesOf = (slots: readonly ItemSlot[]): string => slots.map(slotName).join(', ')
  const itemsOf = (slots: readonly ItemSlot[]): readonly CheckTarget[] =>
    slots.map((slot) => `item:${slot}` as const)

  /** The short warning, on what the rewards of the campaign could change but not solve. */
  const warned = <T extends Pick<CheckNotice, 'text' | 'question'>>(
    about: readonly RewardedNumber[],
    notice: T
  ): T =>
    about.some((number) => isUncounted(rewardsUncounted, number))
      ? {
          ...notice,
          text: `${notice.text} ${t('checkUncounted')}`,
          question: `${notice.question} ${t('checkUncounted')}`
        }
      : notice

  const resistances = (): Said => {
    const below = all('resistance').flatMap(({ element, now, cap, basis }) =>
      element === 'chaos' ? [] : [{ element, now, cap, basis }]
    )
    // Nobody is at the limit during the campaign: there, only below zero is a hole.
    const surely = inCampaign
      ? below.filter(({ now }) => !endPenalty && now < 0)
      : below.filter(
          ({ element, now, cap }) => !rewardsMayCover(rewardsUncounted, element, cap - now)
        )
    const maybe = surely.length === 0
    const low = maybe ? below : surely
    const elements = low.map(({ element }) => element)
    const name = (key: TextKey): string => t(key).toLowerCase()
    const list = low
      .map(({ element, now, cap }) =>
        t('checkResistanceOne', { what: t(element), now: n(now), cap: n(cap) })
      )
      .join(', ')
    const place = {
      key: 'resistances',
      icon: low[0]?.element ?? 'shield',
      why: list,
      targets: low.map(({ element }) => `stat:${element}` as const)
    } as const
    if (inCampaign && maybe) {
      return warned(elements, {
        ...place,
        basis: endPenalty ? 'unsure' : 'advice',
        title: t(endPenalty ? 'checkResistanceMaybe' : 'checkResistanceGrowing'),
        text: t(endPenalty ? 'checkResistanceEndText' : 'checkResistanceGrowingText', { list }),
        question: inIt(
          t(endPenalty ? 'checkResistanceEndAsk' : 'checkResistanceGrowingAsk', { list })
        )
      })
    }
    if (maybe) {
      return {
        ...place,
        basis: 'unsure',
        title: t('checkResistanceMaybe'),
        text: t('checkResistanceMaybeText', { list }),
        question: t('checkResistanceMaybeAsk', { list })
      }
    }
    if (inCampaign) {
      return warned(elements, {
        ...place,
        // The rewards the file leaves out may be enough to get out of the hole.
        basis: low.every(({ basis }) => basis === 'unsure') ? 'unsure' : 'missing',
        title:
          low.length === 1
            ? capital(t('checkResistanceBelow', { what: name(low[0]!.element) }))
            : t('checkResistancesBelow'),
        text: t('checkResistanceBelowText', { list }),
        question: inIt(t('checkResistanceBelowAsk', { list }))
      })
    }
    return warned(elements, {
      ...place,
      basis: 'missing',
      title:
        low.length === 1
          ? capital(t('checkResistance', { what: name(low[0]!.element) }))
          : t('checkResistances'),
      text: t('checkResistanceText', { list }),
      question: t('checkResistanceAsk', { list })
    })
  }

  const chaos = ({ now, cap }: Finding<'resistance'>): Omit<CheckNotice, 'basis'> => {
    const values = { now: n(now), cap: n(cap) }
    return {
      key: 'chaos',
      icon: 'chaos',
      targets: ['stat:chaos'],
      why: t(now < 0 ? 'checkChaosBelowWhy' : 'checkChaosWhy', values),
      title: t(now < 0 ? 'checkChaosBelow' : 'checkChaos', values),
      text: t(now < 0 ? 'checkChaosBelowText' : 'checkChaosText', values),
      question: t('checkChaosAsk', values)
    }
  }

  const emptySlots = (jewels: boolean): Omit<CheckNotice, 'basis'> => {
    const empty = all('empty-slot').filter(({ slot }) => isJewel(slot) === jewels)
    if (jewels) {
      const values = { n: empty.length }
      return {
        key: 'jewels',
        icon: 'tree',
        targets: ['tree'],
        point: Number(empty[0]!.slot.slice('Jewel '.length)),
        title: t(empty.length === 1 ? 'checkJewel' : 'checkJewels', values),
        why: t('checkJewelWhy'),
        text: t('checkJewelText'),
        question: t('checkJewelAsk', values)
      }
    }
    const slots = empty.flatMap(({ slot }) => placeOf(slot) ?? [])
    const values = { list: namesOf(slots) }
    return {
      key: 'slots',
      icon: 'build',
      targets: itemsOf(slots),
      title: t(slots.length === 1 ? 'checkSlot' : 'checkSlots', values),
      why: t('checkSlotWhy'),
      text: t('checkSlotText'),
      question: t('checkSlotAsk', values)
    }
  }

  const runes = (): Omit<CheckNotice, 'basis'> => {
    const empty = all('empty-runes')
    const slots = empty.flatMap(({ slot }) => placeOf(slot) ?? [])
    const count = empty.reduce((sum, one) => sum + one.count, 0)
    const values = { n: count, list: namesOf(slots) }
    return {
      key: 'runes',
      icon: 'build',
      targets: itemsOf(slots),
      title: t(count === 1 ? 'checkRune' : 'checkRunes', values),
      why: count === 1 ? t('checkRuneWhy') : values.list,
      text: t(count === 1 ? 'checkRuneText' : 'checkRunesText', values),
      question: t('checkRuneAsk', values)
    }
  }

  const said = (finding: Poe2CheckUpFinding): Said => {
    switch (finding.kind) {
      case 'attribute': {
        const id = ATTRIBUTES[finding.attribute]
        const values = { what: t(id), now: n(finding.now), need: n(finding.need) }
        const asks = askingPiece(finding.by)
        const who = asks?.startsWith('item:')
          ? slotName(asks.slice('item:'.length) as ItemSlot)
          : asks && gemName(asks.slice('gem:'.length))
        const place = {
          key: id,
          icon: id,
          targets: asks ? [id, asks] : [id],
          ...(asks && { goesTo: asks })
        } as const
        return rewardsMayCover(rewardsUncounted, finding.attribute, finding.need - finding.now)
          ? {
              ...place,
              basis: 'unsure',
              title: t('checkAttributeMaybe', values),
              why: t('checkAttributeMaybeWhy', values),
              text: t('checkAttributeMaybeText', values),
              question: t('checkAttributeMaybeAsk', values)
            }
          : warned([finding.attribute], {
              ...place,
              title: t('checkAttribute', values),
              why: who ? t('checkAttributeForWhy', { who }) : t('checkAttributeWhy'),
              text: t('checkAttributeText', values),
              question: t('checkAttributeAsk', values)
            })
      }
      case 'spirit': {
        const values = { n: n(Math.ceil(finding.short)) }
        const place = { key: 'spirit', icon: 'spirit', targets: ['spirit'] } as const
        return finding.basis === 'unsure' ||
          rewardsMayCover(rewardsUncounted, 'spirit', finding.short)
          ? {
              ...place,
              basis: 'unsure',
              title: t('checkSpiritMaybe'),
              why: t('checkSpiritMaybeWhy', values),
              text: t('checkSpiritMaybeText', values),
              question: t('checkSpiritMaybeAsk', values)
            }
          : warned(['spirit'], {
              ...place,
              ...spiritOver(words, finding),
              text: t('checkSpiritText'),
              question: t('checkSpiritAsk', values)
            })
      }
      case 'resistance':
        return finding.element === 'chaos' ? chaos(finding) : resistances()
      case 'empty-slot':
        return emptySlots(isJewel(finding.slot))
      case 'empty-runes':
        return runes()
      case 'empty-charms': {
        const values = { n: finding.count }
        return {
          key: 'charms',
          icon: 'charm',
          targets: itemsOf(CHARMS.filter(isEmpty)),
          title: t(finding.count === 1 ? 'checkCharm' : 'checkCharms', values),
          why: t('checkCharmWhy'),
          text: t('checkCharmText'),
          question: t('checkCharmAsk', values)
        }
      }
      case 'slow-boots': {
        const values = { now: n(finding.now), common: n(finding.common) }
        return {
          key: 'boots',
          icon: 'speed',
          targets: ['item:boots'],
          title: t(finding.now > 0 ? 'checkBoots' : 'checkBootsNone', values),
          why: t('checkBootsWhy', values),
          text: t(finding.unique ? 'checkBootsUnique' : 'checkBootsText', values),
          question: t('checkBootsAsk', values)
        }
      }
      case 'mana': {
        const values = { n: n(Math.max(1, Math.round(finding.seconds))) }
        return warned(['mana'], {
          key: 'mana',
          icon: 'mana',
          targets: mainSkill ? ['mana', `gem:${mainSkill}`] : ['mana'],
          ...(mainSkill && { goesTo: `gem:${mainSkill}` as const }),
          title: t('checkMana', values),
          why: t('checkManaWhy'),
          text: t('checkManaText'),
          question: t('checkManaAsk', values)
        })
      }
      case 'freeze': {
        const place = { key: 'freeze', icon: 'cold', targets: itemsOf(CHARMS) } as const
        // The charm that would do it may be the one left out for lack of room.
        return isUncounted(rewardsUncounted, 'charms') && idleCharms
          ? {
              ...place,
              title: t('checkFreezeMaybe'),
              why: t('checkFreezeMaybeWhy'),
              text: t('checkFreezeMaybeText'),
              question: t('checkFreezeMaybeAsk')
            }
          : {
              ...place,
              title: t('checkFreeze'),
              why: t('checkFreezeWhy'),
              text: t('checkFreezeText'),
              question: t('checkFreezeAsk')
            }
      }
    }
  }

  const notices = new Map<string, CheckNotice>()
  for (const finding of findings) {
    const notice = { basis: finding.basis, ...said(finding) }
    // A place this screen does not know has nothing to say or light.
    if (!notices.has(notice.key) && (notice.key !== 'slots' || notice.targets.length > 0)) {
      notices.set(notice.key, notice)
    }
  }
  return [...notices.values()].toSorted(
    (a, b) => URGENCY.indexOf(a.basis) - URGENCY.indexOf(b.basis)
  )
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
