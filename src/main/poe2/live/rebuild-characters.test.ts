import { expect, it } from 'vitest'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import { readLogLines } from './log-lines'
import { rebuildCharacters } from './rebuild-characters'
import type { LiveAnswers } from './rebuilt'

const NONE: LiveAnswers = { characters: {}, owners: {} }
const rebuild = (log: { text: () => string }, answers = NONE) =>
  rebuildCharacters(
    readLogLines(log.text(), (name) => `id-${name}`).filter(
      (event) => event.kind !== 'odd' && event.kind !== 'death' && event.kind !== 'area'
    ),
    PRETEND_POINTS,
    answers
  )
const now = (log: { text: () => string }, answers = NONE) => {
  const { characters, current } = rebuild(log, answers)
  return characters.find(({ key }) => key === current)
}
const witch = (log = pretendLog()) =>
  log.opened().entered().level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 3).take('w2')

it('follows a character from its first point', () => {
  const log = witch().level('Ana', 'Lich', 4).take('w3', 'AscendancyWitch3Small1')
  expect(now(log)).toMatchObject({
    className: 'lich',
    level: 4,
    taken: [101, 102, 103, 401],
    missing: null
  })
  expect(rebuild(log)).toMatchObject({ doubt: null, characters: [{}] })
})

it('is the same character when the game changes to Portuguese and back', () => {
  const log = witch().levelInPortuguese('Ana', 'Bruxa', 4).take('w3')
  log.opened().levelInPortuguese('Bia', 'Monge', 40).levelInPortuguese('Ana', 'Lich Abissal', 5)
  log.take('w4').level('Ana', 'Abyssal Lich', 6).take('w5')
  expect(now(log)).toMatchObject({
    className: 'abyssal-lich',
    level: 6,
    taken: [101, 102, 103, 104, 105]
  })
  expect(rebuild(log)).toMatchObject({ doubt: null, characters: [{}] })
})

it('gives back what was given back, and lets the attribute of a point change', () => {
  const log = witch().take('w3').giveBack('w3', 'w3').take('w3').take('w3').giveBack('w3', 'w2')
  expect(now(log)).toMatchObject({ taken: [101], missing: null })
  expect(now(log.giveBack('w1').take('v1', 'v2'))).toMatchObject({ taken: [301, 302] })
})

it('leaves alone what is not of the passive tree', () => {
  expect(now(witch().take('AtlasPretend1', 'WhatIsThis'))?.taken).toEqual([101, 102])
})

it('does not take a friend for the person', () => {
  const log = witch().level('Bia', 'Monk', 40).level('Caio', 'Witch', 60).level('Ana', 'Witch', 4)
  expect(now(log.take('w3').level('Bia', 'Monk', 41))).toMatchObject({
    level: 4,
    className: 'witch'
  })
})

it('tells two characters of different classes apart', () => {
  const log = witch()
    .entered()
    .level('Rui', 'Monk', 2)
    .take('m1')
    .level('Rui', 'Monk', 3)
    .take('m2')
  expect(now(log)).toMatchObject({ className: 'monk', level: 3, taken: [201, 202] })
  // Back to the first, even without the game saying that it was opened again.
  expect(now(log.level('Ana', 'Witch', 4).take('w3'))).toMatchObject({
    level: 4,
    taken: [101, 102, 103]
  })
  expect(now(log.take('m3'))).toMatchObject({ taken: [201, 202, 203] })
  expect(rebuild(log).characters).toHaveLength(2)
})

it('tells two characters of the same class apart', () => {
  const log = witch().entered().level('Eva', 'Witch', 2).take('w1').level('Eva', 'Witch', 3)
  log.take('v1')
  expect(now(log)).toMatchObject({ level: 3, taken: [101, 301] })
  log.entered().level('Ana', 'Witch', 4).take('w3')
  expect(now(log)).toMatchObject({ level: 4, taken: [101, 102, 103] })
  expect(rebuild(log)).toMatchObject({ doubt: null })
})

it('begins another of the same class with another first point', () => {
  const log = witch().entered().level('Eva', 'Witch', 2).take('v1').level('Eva', 'Witch', 3)
  expect(now(log.take('v2'))).toMatchObject({ level: 3, taken: [301, 302] })
})

it('asks once which of the two it is, and keeps the answer', () => {
  const log = witch().entered().level('Eva', 'Witch', 2).take('w1').level('Eva', 'Witch', 3)
  log.take('w2').entered().take('w3')
  const { doubt, characters } = rebuild(log)
  expect(doubt).toMatchObject({
    about: 'characters',
    isSwitch: false,
    options: [
      { className: 'witch', level: 3, points: 3 },
      { className: 'witch', level: 3, points: 3 }
    ]
  })
  const [ana, eva] = characters
  for (const [chosen, other] of [
    [ana, eva],
    [eva, ana]
  ]) {
    const answers = { ...NONE, characters: { [doubt!.id]: chosen!.key } }
    const answered = rebuild(log, answers)
    expect(answered).toMatchObject({ current: chosen!.key, doubt: null })
    expect(answered.characters.find(({ key }) => key === chosen!.key)?.taken).toHaveLength(3)
    expect(answered.characters.find(({ key }) => key === other!.key)?.taken).toHaveLength(2)
  }
  // The next lines may settle it without the person.
  expect(rebuild(log.level('Eva', 'Witch', 4).take('w4')).doubt).toBeNull()
  expect(now(log)).toMatchObject({ level: 4, taken: [101, 102, 103, 104] })
})

it('asks who the person is when a friend of the same class levels up beside them', () => {
  const log = pretendLog().opened()
  for (const [at, id] of ['w1', 'w2', 'w3', 'w4'].entries()) {
    log.level(at % 2 ? 'Ana' : 'Lia', 'Witch', at + 2).take(id)
  }
  const { doubt, current } = rebuild(log)
  expect(now(log)?.level).toBeNull()
  expect(doubt).toMatchObject({
    about: 'owners',
    id: current,
    options: [
      { key: 'id-Lia', level: 4 },
      { key: 'id-Ana', level: 5 }
    ]
  })
  const answers = { ...NONE, owners: { [current!]: 'id-Ana' } }
  expect(now(log, answers)?.level).toBe(5)
  expect(rebuild(log, answers).doubt).toBeNull()
})

it('never shows the level of a friend who always levels up right after the person', () => {
  const log = pretendLog().opened()
  for (const [at, id] of ['w1', 'w2', 'w3', 'w4'].entries()) {
    log
      .level('Ana', 'Witch', at + 2)
      .level('Lia', 'Sorceress', at + 2)
      .take(id)
    expect(now(log)).toMatchObject({ level: null, className: null })
  }
  const { doubt, current } = rebuild(log)
  expect(doubt).toMatchObject({
    about: 'owners',
    options: [
      { key: 'id-Ana', className: 'witch' },
      { key: 'id-Lia', className: 'sorceress' }
    ]
  })
  const answers = { ...NONE, owners: { [current!]: 'id-Ana' } }
  expect(now(log.level('Lia', 'Sorceress', 6), answers)).toMatchObject({ level: 5 })
})

it('waits to ask while the person and the friend look the same', () => {
  const log = pretendLog().opened()
  for (const [at, id] of ['w1', 'w2', 'w3'].entries()) {
    log
      .level('Ana', 'Witch', at + 2)
      .level('Lia', 'Witch', at + 2)
      .take(id)
  }
  expect(now(log)?.level).toBeNull()
  expect(rebuild(log).doubt).toBeNull()
  expect(rebuild(log.level('Ana', 'Witch', 5)).doubt?.options).toMatchObject([
    { key: 'id-Ana', level: 5 },
    { key: 'id-Lia', level: 4 }
  ])
})

it('says that the first points are missing when the log was erased', () => {
  const log = pretendLog().opened().level('Ana', 'Witch', 30).take('w5').level('Ana', 'Witch', 31)
  log.take('w6').giveBack('w2')
  expect(now(log)).toMatchObject({
    level: 31,
    className: 'witch',
    taken: [105, 106],
    gone: [102],
    missing: 'beginning'
  })
})

it('asks whether the person changed, and changes nothing until they say', () => {
  const log = witch().entered().take('w5')
  const { doubt, characters, current } = rebuild(log)
  expect(doubt).toMatchObject({
    about: 'characters',
    isSwitch: true,
    options: [
      { key: current, className: 'witch', level: 3, points: 2 },
      { className: null, level: null, points: 1 }
    ]
  })
  expect(characters).toMatchObject([{ taken: [101, 102], missing: null }])
  const [same, other] = doubt!.options
  const say = (option: typeof same) => ({ ...NONE, characters: { [doubt!.id]: option!.key } })
  // Asked once: whatever comes later, the answer holds until the game is opened again.
  log.take('w6')
  expect(rebuild(log).doubt?.id).toBe(doubt!.id)
  expect(rebuild(log, say(same))).toMatchObject({
    doubt: null,
    characters: [{ taken: [101, 102, 105, 106], missing: 'middle' }]
  })
  expect(rebuild(log, say(other)).doubt).toBeNull()
  expect(now(log, say(other))).toMatchObject({ taken: [105, 106], missing: 'beginning' })
  expect(rebuild(log, say(other)).characters[0]).toMatchObject({ taken: [101, 102], missing: null })
})

it('offers the character the point goes with, and lets a level settle it', () => {
  const log = witch().entered().level('Rui', 'Monk', 2).take('m1').level('Rui', 'Monk', 3)
  log.take('m2').entered().take('w3')
  expect(now(log)).toMatchObject({ className: 'monk', taken: [201, 202] })
  expect(rebuild(log).doubt).toMatchObject({
    isSwitch: true,
    options: [
      { className: 'monk', level: 3 },
      { className: 'witch', level: 3 }
    ]
  })
  log.level('Ana', 'Witch', 4)
  expect(rebuild(log).doubt).toBeNull()
  expect(now(log)).toMatchObject({ level: 4, taken: [101, 102, 103], missing: null })
  // Never answered: both say that a point may be wrong.
  const left = witch().entered().level('Rui', 'Monk', 2).take('m1').entered().take('w3').entered()
  expect(rebuild(left)).toMatchObject({
    doubt: null,
    characters: [
      { taken: [101, 102, 103], missing: 'middle' },
      { taken: [201], missing: 'middle' }
    ]
  })
  expect(now(left)?.className).toBe('monk')
})

it('does not ask when the point goes with who was there, nor when nobody was', () => {
  expect(rebuild(witch().entered().take('w3')).doubt).toBeNull()
  expect(rebuild(witch().entered().giveBack('w2')).doubt).toBeNull()
  expect(rebuild(pretendLog().opened().take('w5')).doubt).toBeNull()
  // The game said who came in.
  expect(rebuild(witch().entered().level('Rui', 'Monk', 2).take('m1')).doubt).toBeNull()
  expect(rebuild(witch().entered().level('Ana', 'Witch', 4).take('w5')).doubt).toBeNull()
})

it('says that a part is missing when there are fewer points than the levels gave', () => {
  const erased = pretendLog().opened().level('Ana', 'Witch', 4).take('w1')
  expect(now(erased)).toMatchObject({ level: 4, taken: [101], missing: 'middle' })
  // Every point its level gives is there, so none was taken before.
  expect(now(erased.take('w2', 'w3'))).toMatchObject({ missing: null })
  expect(now(erased.giveBack('w3'))).toMatchObject({ missing: null })
  expect(now(erased.level('Ana', 'Witch', 5).level('Ana', 'Witch', 6))?.missing).toBeNull()
})

it('does not say it of points that may only be unspent', () => {
  // The log tells of this one from the first level that gives a point.
  const log = pretendLog().opened().level('Ana', 'Witch', 2).level('Ana', 'Witch', 3)
  expect(now(log.level('Ana', 'Witch', 4).take('w1'))).toMatchObject({ missing: null })
  // The one of the level just reached.
  const late = pretendLog().opened().level('Ana', 'Witch', 3).take('w1', 'w2')
  expect(now(late.level('Ana', 'Witch', 4))).toMatchObject({ taken: [101, 102], missing: null })
})

it('lets the person say which one they are playing', () => {
  const log = witch().entered().level('Rui', 'Monk', 2).take('m1').entered()
  const { characters, now: id } = rebuild(log)
  const answers = { ...NONE, characters: { [id!]: characters[0]!.key } }
  expect(now(log, answers)?.className).toBe('witch')
  // Until the game says otherwise.
  expect(now(log.entered().level('Rui', 'Monk', 3).take('m2'), answers)?.className).toBe('monk')
})

it('lets go of a deleted character when another one gets its name', () => {
  const log = witch().take('w3').entered().level('Ana', 'Witch', 2).take('w1')
  log.level('Ana', 'Witch', 3).take('w2')
  expect(rebuild(log).characters).toMatchObject([{ level: 3, taken: [101, 102], missing: null }])
  log.entered().level('Ana', 'Monk', 4).take('m1')
  expect(rebuild(log).characters).toMatchObject([{ className: 'monk', level: 4, taken: [201] }])
})

it('does not take a level written twice for another character', () => {
  const log = witch().level('Ana', 'Witch', 4).level('Ana', 'Witch', 4).take('w3')
  expect(rebuild(log).characters).toMatchObject([{ level: 4, taken: [101, 102, 103] }])
})

it('says that a point may be wrong when nothing ever told whose it was', () => {
  const log = witch().entered().level('Eva', 'Witch', 2).take('w1').level('Eva', 'Witch', 3)
  log.take('w2').entered().take('w3').entered().level('Ana', 'Witch', 4)
  expect(rebuild(log).characters).toMatchObject([{ missing: 'middle' }, { missing: 'middle' }])
})

it('says so too when the character changed without the game being opened', () => {
  const log = witch().entered().level('Eva', 'Witch', 2).take('w1').level('Eva', 'Witch', 3)
  log.take('w2').take('w3').level('Ana', 'Witch', 4)
  expect(rebuild(log).characters).toMatchObject([{ missing: 'middle' }, { missing: 'middle' }])
})

it('keeps the character when a point is told twice, as with one for each set of weapons', () => {
  const log = witch().take('w3', 'w4').take('w2')
  expect(rebuild(log).characters).toMatchObject([{ taken: [101, 102, 103, 104], missing: null }])
  expect(rebuild(log.take('w1')).characters).toMatchObject([{ level: 3, missing: null }])
  // Given back once, it may still be in the other set: the person is told to check.
  expect(now(log.giveBack('w2'))).toMatchObject({
    level: 3,
    taken: [101, 102, 103, 104],
    missing: 'middle'
  })
  expect(now(log.giveBack('w2'))?.taken).toEqual([101, 103, 104])
})

it('still tells a new character apart when a friend reached a level right before its first point', () => {
  const log = witch().level('Eva', 'Witch', 2).level('Rui', 'Monk', 30).take('w1')
  expect(now(log.level('Eva', 'Witch', 3).take('w2'))).toMatchObject({
    level: 3,
    taken: [101, 102]
  })
  expect(rebuild(log).characters).toHaveLength(2)
})

it('keeps the character, and says to check, when a point nobody saw taken is given back', () => {
  expect(rebuild(witch().giveBack('w5')).characters).toMatchObject([
    { level: 3, taken: [101, 102], missing: 'middle' }
  ])
})

it('lets go of the old ascendancy when another one begins, told or not', () => {
  const lich = (): ReturnType<typeof witch> => witch().take('AscendancyWitch3Small1')
  const told = lich().giveBack('AscendancyWitch3Small1')
  expect(now(told)).toMatchObject({ className: 'witch', taken: [101, 102] })
  for (const log of [told, lich()]) {
    expect(rebuild(log.take('AscendancyWitch1Small1')).characters).toMatchObject([
      { className: 'infernalist', level: 3, taken: [101, 102, 402], missing: null }
    ])
  }
})

it('says that a part is missing when the levels jump and the points did not', () => {
  // Played on another PC from level 3 to 8.
  const log = witch().entered().level('Ana', 'Witch', 8)
  expect(now(log)).toMatchObject({ level: 8, missing: 'middle' })
  expect(now(log.take('w3'))).toMatchObject({ missing: 'middle' })
  // As many points as levels: they were only unspent.
  expect(now(log.take('w4', 'w5', 'w6', 'w7'))).toMatchObject({ level: 8, missing: null })
  expect(now(witch().level('Ana', 'Witch', 4).level('Ana', 'Witch', 5))?.missing).toBeNull()
})

it('knows the level from the first point on, when the log begins late and tells of one person', () => {
  const late = pretendLog().opened().level('Ana', 'Witch', 41).take('w5')
  expect(now(late)).toMatchObject({ level: 41, className: 'witch', missing: 'beginning' })
  const two = pretendLog().opened().level('Bia', 'Monk', 12).level('Ana', 'Witch', 41).take('w5')
  expect(now(two)).toMatchObject({ level: null, className: null, missing: 'beginning' })
})

it('does not hold on to the one said at the opening once the game tells of another', () => {
  const log = witch().entered().level('Rui', 'Monk', 2).take('m1').entered()
  const { characters, now: id, isToldNow } = rebuild(log)
  expect(isToldNow).toBe(false)
  const answers = { ...NONE, characters: { [id!]: characters[0]!.key } }
  expect(rebuild(log, answers).isToldNow).toBe(true)
  // Its own point goes on it; one of the other, later and without opening the game, is of the other.
  expect(now(log.take('w3'), answers)).toMatchObject({ className: 'witch', taken: [101, 102, 103] })
  expect(now(log.level('Rui', 'Monk', 3), answers)).toMatchObject({ className: 'monk', level: 3 })
  expect(rebuild(log, answers).isToldNow).toBe(true)
})

it('asks again when the first point does not go with the one they said', () => {
  const log = witch().entered().level('Rui', 'Monk', 2).take('m1').entered()
  const { characters, now: id } = rebuild(log)
  const answers = { ...NONE, characters: { [id!]: characters[0]!.key } }
  const { doubt, current } = rebuild(log.take('m2'), answers)
  expect(current).toBe(characters[0]!.key)
  expect(doubt).toMatchObject({ isSwitch: true, options: [{ key: current }, { points: 2 }] })
})

it('asks when somebody of the same class, never seen, may have taken the point', () => {
  const log = witch().entered().level('Eva', 'Witch', 60).take('w3')
  expect(rebuild(log).doubt).toMatchObject({
    isSwitch: true,
    options: [
      { level: 3, points: 2 },
      { className: 'witch', level: 60, points: 1 }
    ]
  })
  // After a level of their own, one that goes with their points is theirs.
  const vouched = witch().entered().level('Ana', 'Witch', 4).take('w3').level('Eva', 'Witch', 60)
  expect(rebuild(vouched.take('w4')).doubt?.about).not.toBe('characters')
})

it('goes on with who the game tells after a choice, also once the clock was put back', () => {
  const log = witch().entered().level('Rui', 'Monk', 2).take('m1')
  const { characters, now: at } = rebuild(log)
  const ana = characters.find(({ className }) => className === 'witch')!
  const answers = { ...NONE, characters: { [at!]: ana.key } }
  expect(now(log, answers)?.className).toBe('witch')
  const earlier = pretendLog('2026/12/01 09:00:00').level('Rui', 'Monk', 3).take('m2')
  const both = { text: () => log.text() + earlier.text() }
  expect(now(both, answers)).toMatchObject({ className: 'monk', level: 3 })
})
