import { expect, it } from 'vitest'
import type { Poe2CheckUpFinding } from '../../../../shared/poe2/engine'
import { textsIn } from '../i18n/texts'
import { checkNotices, type CheckSituation } from './check-up-notices'

const read = (
  findings: readonly Poe2CheckUpFinding[],
  situation: Partial<CheckSituation> = {},
  language: 'pt' | 'en' = 'en'
) =>
  checkNotices(
    { findings },
    {
      ...textsIn(language),
      slotName: (slot) => slot,
      gemName: (gem) => gem,
      isEmpty: (slot) => slot === 'charm2'
    },
    {
      inCampaign: false,
      endPenalty: true,
      rewardsUncounted: false,
      idleCharms: false,
      ...situation
    }
  )
const low = (
  element: 'fire' | 'cold' | 'lightning' | 'chaos',
  now: number
): Poe2CheckUpFinding => ({
  basis: element === 'chaos' && now >= 0 ? 'advice' : 'missing',
  kind: 'resistance',
  element,
  now,
  cap: 75
})
const SHORT: Poe2CheckUpFinding = { basis: 'broken', kind: 'spirit', short: 29.2 }
const ALL: readonly Poe2CheckUpFinding[] = [
  { basis: 'broken', kind: 'attribute', attribute: 'str', now: 61, need: 77 },
  SHORT,
  low('fire', 40),
  low('cold', 60),
  { basis: 'missing', kind: 'empty-slot', slot: 'Belt' },
  { basis: 'missing', kind: 'empty-slot', slot: 'Weapon 2 Swap' },
  { basis: 'missing', kind: 'empty-slot', slot: 'Jewel 123' },
  { basis: 'missing', kind: 'empty-slot', slot: 'Jewel 456' },
  { basis: 'missing', kind: 'empty-runes', slot: 'Helmet', count: 1 },
  { basis: 'missing', kind: 'empty-runes', slot: 'Gloves', count: 2 },
  { basis: 'missing', kind: 'empty-charms', count: 1 },
  low('chaos', 36),
  {
    basis: 'advice',
    kind: 'slow-boots',
    name: 'Evil <b>',
    unique: true,
    now: 0,
    common: 25,
    best: 30
  },
  { basis: 'advice', kind: 'mana', seconds: 0.2 },
  { basis: 'advice', kind: 'freeze' }
]

it('says the same thing in several places once, and points at each of them', () => {
  expect(read(ALL).map(({ key, basis, targets }) => [key, basis, targets.join()])).toEqual([
    ['strength', 'broken', 'strength'],
    ['spirit', 'broken', 'spirit'],
    ['resistances', 'missing', 'stat:fire,stat:cold'],
    ['slots', 'missing', 'item:belt,item:offhand'],
    ['jewels', 'missing', 'tree'],
    ['runes', 'missing', 'item:helmet,item:gloves'],
    ['charms', 'missing', 'item:charm2'],
    ['chaos', 'advice', 'stat:chaos'],
    ['boots', 'advice', 'item:boots'],
    ['mana', 'advice', 'mana'],
    ['freeze', 'advice', 'item:charm1,item:charm2,item:charm3']
  ])
})

it.each(['pt', 'en'] as const)('fills every text in %s, with no word of the file', (language) => {
  for (const { title, text, question } of read(ALL, {}, language)) {
    expect(`${title} ${text} ${question}`).not.toMatch(/[{}<]|undefined|NaN|Evil/)
    expect(question).toMatch(/\?$/)
  }
})

it('says what the build asks of Spirit, what it has and what to turn off', () => {
  const fit = { asked: 90, has: 60, off: [{ name: 'Herald of Ash', spirit: 30 }] }
  const spirit: Poe2CheckUpFinding = { basis: 'broken', kind: 'spirit', short: 30, fit }
  expect(read([spirit])[0]).toMatchObject({
    title: 'Spirit: the build asks for 90, has 60',
    why: 'Turn off Herald of Ash (30) or get 30 more.'
  })
})

it('does not call the Spirit broken when the file marks no reward of the campaign', () => {
  const chaosBelow = low('chaos', -10)
  const [first, second] = read([SHORT, chaosBelow], { rewardsUncounted: true })
  expect(first).toMatchObject({ key: 'chaos', basis: 'missing' })
  expect(second).toMatchObject({ key: 'spirit', basis: 'unsure' })
  expect(second?.text).toMatch(/30 short.*may leave out/)
  expect(read([SHORT])[0]).toMatchObject({
    basis: 'broken',
    title: 'Not enough Spirit: the build is 30 short'
  })
})

it.each(['pt', 'en'] as const)(
  'in %s, names no small lack when no reward is marked',
  (language) => {
    const small = [low('lightning', 68), low('fire', 55)]
    const [notice] = read(small, { rewardsUncounted: true }, language)
    expect(notice).toMatchObject({ basis: 'unsure', targets: ['stat:lightning', 'stat:fire'] })
    const caveat = language === 'pt' ? /68%.*pode não contar/ : /68%.*may leave out/
    expect(notice?.title).toMatch(/no jogo$|in the game$/)
    expect(notice?.text).toMatch(caveat)
    expect(notice?.question).toMatch(caveat)

    const [counted] = read(small, {}, language)
    expect(counted).toMatchObject({ basis: 'missing' })
    expect(`${counted?.text} ${counted?.question}`).not.toMatch(/campanha|campaign/)
  }
)

it.each(['pt', 'en'] as const)(
  'in %s, a reward marked of one thing says nothing of another',
  (language) => {
    const caveat = /pode não contar|may leave out/
    const [spirit, fire] = read(
      [SHORT, low('fire', 60)],
      { rewardsUncounted: ['spirit', 'mana'] },
      language
    ).toSorted((a) => (a.key === 'spirit' ? -1 : 1))
    expect(spirit).toMatchObject({ basis: 'unsure' })
    expect(spirit?.text).toMatch(caveat)
    expect(fire).toMatchObject({ basis: 'missing' })
    expect(`${fire?.text} ${fire?.question}`).not.toMatch(caveat)
  }
)

it.each(['pt', 'en'] as const)('in %s, keeps only the big lack, with the caveat', (language) => {
  const [notice] = read(
    [low('fire', 54), low('lightning', 68)],
    { rewardsUncounted: true },
    language
  )
  expect(notice).toMatchObject({ basis: 'missing', targets: ['stat:fire'] })
  for (const words of [notice?.text, notice?.question]) {
    expect(words).toMatch(/54%.*(pode não contar|may leave out)/)
    expect(words).not.toContain('68%')
  }
})

it('treats alike what else the rewards could change, and nothing more', () => {
  const need = (now: number): Poe2CheckUpFinding => ({
    basis: 'broken',
    kind: 'attribute',
    attribute: 'str',
    now,
    need: 77
  })
  const uncounted = { rewardsUncounted: true, idleCharms: true }
  expect(read([need(72)], uncounted)[0]).toMatchObject({ basis: 'unsure' })
  expect(read([need(71)], uncounted)[0]).toMatchObject({ basis: 'broken' })
  expect(read([need(72)])[0]).toMatchObject({ basis: 'broken' })
  const caveat = (situation: Partial<CheckSituation>): string[] =>
    read(ALL, situation)
      .filter(({ text }) => text.includes('campaign'))
      .map(({ key }) => key)
  expect(caveat(uncounted)).toEqual(['strength', 'resistances', 'spirit', 'mana', 'freeze'])
  expect(caveat({ rewardsUncounted: true })).not.toContain('freeze')
  expect(caveat({ idleCharms: true })).toEqual([])
})

it.each(['pt', 'en'] as const)(
  'in %s, does not ask for the limit during the campaign',
  (language) => {
    const both = [low('cold', -12), low('fire', 30)]
    const campaign = /na campanha|in the campaign/
    const act = { inCampaign: true, endPenalty: false }
    const [positive] = read([low('fire', 30)], act, language)
    expect(positive).toMatchObject({ basis: 'advice', targets: ['stat:fire'] })
    expect(positive?.text).toMatch(/30%.*(é normal|is normal)/)

    const [negative] = read(both, act, language)
    expect(negative).toMatchObject({ basis: 'missing', targets: ['stat:cold'] })
    expect(negative?.title).toMatch(/abaixo de zero|below zero/)
    // A reward may be missing from it, and it is still a hole.
    const [uncounted] = read(both, { ...act, rewardsUncounted: true }, language)
    expect(uncounted).toMatchObject({ basis: 'missing' })
    expect(uncounted?.text).toMatch(/pode não contar|may leave out/)

    // The file does not tell the act: the numbers are not the ones of today, not even below zero.
    const [unknown] = read(both, { inCampaign: true, endPenalty: true }, language)
    expect(unknown).toMatchObject({ basis: 'unsure', targets: ['stat:cold', 'stat:fire'] })
    expect(unknown?.text).toMatch(/fim da campanha|end of the campaign/)
    for (const notice of [positive, negative, uncounted, unknown]) {
      expect(notice?.question).toMatch(campaign)
    }

    const [over] = read(both, {}, language)
    expect(over).toMatchObject({ basis: 'missing', targets: ['stat:cold', 'stat:fire'] })
    expect(over?.question).not.toMatch(campaign)
  }
)

it('keeps what may not be missing under what is, and above the advice', () => {
  const unsure = { ...SHORT, basis: 'unsure' } as const
  const freeze = { basis: 'advice', kind: 'freeze' } as const
  const charms = { basis: 'missing', kind: 'empty-charms', count: 1 } as const
  expect(read([freeze, unsure, charms]).map(({ key, basis }) => [key, basis])).toEqual([
    ['charms', 'missing'],
    ['spirit', 'unsure'],
    ['freeze', 'advice']
  ])
})

it('believes the engine when the rewards may take a resistance out of the hole', () => {
  const act = { inCampaign: true, endPenalty: false, rewardsUncounted: true }
  const cold = { ...low('cold', -5), basis: 'unsure' } as const
  expect(read([cold], act)[0]).toMatchObject({ basis: 'unsure', targets: ['stat:cold'] })
  expect(read([cold, low('fire', -40)], act)[0]).toMatchObject({ basis: 'missing' })
  // The person says that the campaign is over: the limit is what counts.
  expect(read([cold], { rewardsUncounted: true })[0]).toMatchObject({ basis: 'missing' })
})

it.each([
  [{ gem: 'Raise Zombie' }, 'gem:Raise Zombie'],
  [{ slot: 'Body Armour' }, 'item:body'],
  // The other weapon set is not on the screen, and an unknown place is not guessed.
  [{ slot: 'Weapon 1 Swap' }, undefined],
  [{ slot: 'Something new' }, undefined],
  [undefined, undefined]
] as const)('what asks for the attribute, %j, leads to %s', (by, goesTo) => {
  const [notice] = read([
    { basis: 'broken', kind: 'attribute', attribute: 'str', now: 61, need: 77, by }
  ])
  expect(notice?.goesTo).toBe(goesTo)
  expect(notice?.targets[0]).toBe('strength')
  expect(notice?.why.startsWith('An item or gem of the build')).toBe(goesTo === undefined)
})

it('leads the mana to the main skill, when it is known', () => {
  const mana: Poe2CheckUpFinding = { basis: 'advice', kind: 'mana', seconds: 4 }
  expect(read([mana], { mainSkill: 'Contagion' })[0]?.goesTo).toBe('gem:Contagion')
  expect(read([mana])[0]?.goesTo).toBeUndefined()
})

it.each(['pt', 'en'] as const)(
  'gives every step a short reason in %s, with its numbers',
  (language) => {
    for (const { why } of read(ALL, {}, language)) {
      expect(why).not.toBe('')
      expect(why).not.toMatch(/[{}]|undefined|NaN/)
      expect(why.length).toBeLessThanOrEqual(60)
    }
  }
)

it.each([
  ['pt', /\b(?:sua|seu|suas|seus|minhas|meus|tenho|estou|você (?:já|usa|tem))\b/i],
  ['en', /\b(?:your|yours|my (?!build)|I have|I am|you (?:already|wear|have))\b/i]
] as const)(
  'in %s, calls what it found of the build, and never of the person',
  (language, theirs) => {
    const pieces = [
      'strength',
      'slots',
      'jewels',
      'runes',
      'charms',
      'boots',
      'resistances',
      'chaos'
    ]
    const low: Partial<CheckSituation> = {
      inCampaign: true,
      campaignUnsure: true,
      endPenalty: false
    }
    const uncounted: Partial<CheckSituation> = { rewardsUncounted: true, idleCharms: true }
    for (const notice of [{}, low].flatMap((one) => read(ALL, one, language))) {
      if (pieces.includes(notice.key)) {
        const { title, why, text, question } = notice
        const said = [title, why, text, question].join(' ').replaceAll(/[Mm]inha build/g, 'a build')
        expect(
          said.replace(/dano desse tipo você toma|damage of that kind you take/, '')
        ).not.toMatch(theirs)
      }
    }
    const freeze = read(ALL, uncounted, language).find(({ key }) => key === 'freeze')!
    expect(`${freeze.why} ${freeze.question}`).toMatch(/da (?:minha )?build|of (?:the|my) build/)
  }
)
