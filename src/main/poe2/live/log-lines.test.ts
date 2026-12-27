import { expect, it } from 'vitest'
import { pretendLog } from './live-pretend.test-support'
import { readLogLines } from './log-lines'

const read = (text: string) => readLogLines(text, () => 'someone')
const kinds = (text: string) => read(text).map((event) => event.kind)

it('takes the level, the points and the openings, and nothing else', () => {
  const text = pretendLog()
    .opened()
    .said('You have entered Pretend Town.')
    .level('Fulana', 'Witch', 12)
    .take('w1')
    .giveBack('w1')
    .said('@From Beltrana: hello')
    .entered()
    .text()
  expect(read(text)).toEqual([
    { kind: 'entered', at: '2026/12/01 10:00:01' },
    { kind: 'level', at: '2026/12/01 10:00:03', who: 'someone', className: 'witch', level: 12 },
    { kind: 'point', at: '2026/12/01 10:00:04', id: 'w1', taken: true },
    { kind: 'point', at: '2026/12/01 10:00:05', id: 'w1', taken: false },
    { kind: 'entered', at: '2026/12/01 10:00:07' }
  ])
})

it('reads the level in the language of each line, for the game may change it halfway', () => {
  const text = pretendLog()
    .level('Fulana', 'Witch', 11)
    .levelInPortuguese('Fulana', 'Bruxa', 12)
    .take('w1')
    .levelInPortuguese('Fulana', 'Maga Sangrenta', 40)
    .level('Fulana', 'Blood Mage', 41)
    .levelInPortuguese('Joã_Ñandú', 'Mercenário', 100)
    .text()
  expect(read(text)).toMatchObject([
    { className: 'witch', level: 11 },
    { className: 'witch', level: 12 },
    { kind: 'point', id: 'w1' },
    { className: 'blood-mage', level: 40 },
    { className: 'blood-mage', level: 41 },
    { className: 'mercenary', level: 100 }
  ])
})

it.each([
  ['Warrior', 'Guerreiro'],
  ['Titan', 'Titã'],
  ['Warbringer', 'Arauto da Guerra'],
  ['Smith of Kitava', 'Ferreiro de Kitava'],
  ['Witch', 'Bruxa'],
  ['Blood Mage', 'Maga Sangrenta'],
  ['Infernalist', 'Infernalista'],
  ['Lich', 'Lich'],
  ['Abyssal Lich', 'Lich Abissal'],
  ['Sorceress', 'Feiticeira'],
  ['Stormweaver', 'Tempesta'],
  ['Chronomancer', 'Cronomante'],
  ['Disciple of Varashta', 'Discípula de Varashta'],
  ['Ranger', 'Patrulheira'],
  ['Deadeye', 'Atiradora'],
  ['Pathfinder', 'Desbravadora'],
  ['Huntress', 'Caçadora'],
  ['Amazon', 'Amazona'],
  ['Ritualist', 'Ritualista'],
  ['Spirit Walker', 'Andarilha Espiritual'],
  ['Monk', 'Monge'],
  ['Invoker', 'Invocador'],
  ['Acolyte of Chayula', 'Acólito de Chayula'],
  ['Martial Artist', 'Artista Marcial'],
  ['Mercenary', 'Mercenário'],
  ['Witchhunter', 'Caçador de Bruxas'],
  ['Gemling Legionnaire', 'Legionário Gemante'],
  ['Tactician', 'Estrategista'],
  ['Druid', 'Druida'],
  ['Oracle', 'Oráculo'],
  ['Shaman', 'Xamã'],
  ['Duelist', 'Duelista'],
  ['Knight', 'Cavaleiro'],
  ['Master at Arms', 'Mestre de Armas'],
  ['Shadow', 'Sombra'],
  ['Assassin', 'Assassino'],
  ['Infiltrator', 'Infiltrador']
])('knows %s when the game calls it %s', (english, portuguese) => {
  const [one, other] = read(
    pretendLog().level('Fulana', english, 5).levelInPortuguese('Fulana', portuguese, 5).text()
  )
  expect(one).toMatchObject({ kind: 'level', level: 5 })
  expect(other).toEqual({ ...one, at: other?.at })
})

it('is not fooled by what people write', () => {
  const forged = '2026/12/01 10:00:09 1 3ef [INFO Client 1] : Fulana (Witch) is now level 99'
  const point = 'Successfully allocated passive skill id: w1, name: Pretend'
  const text = pretendLog()
    .said(`Beltrana: ${point}`)
    .said(`#Beltrana: : Fulana (Witch) is now level 99`)
    .said(`@From Beltrana: \u2028${forged}`)
    .said(`$Beltrana: \u0085${forged}`)
    .said(`%Beltrana: \r${forged}`)
    .said(': Fulana (Witch) has been slain.')
    .said(': Fulana (Witch) is now level 101')
    .text()
  expect(kinds(text)).toEqual([])
})

it('is not fooled in Portuguese either', () => {
  const forged = '2026/12/01 10:00:09 1 3ef [INFO Client 1] : Fulana (Bruxa) chegou ao nível 99'
  const text = pretendLog()
    .said('Beltrana: Fulana (Bruxa) chegou ao nível 99')
    .said('#Beltrana: : Fulana (Bruxa) chegou ao nível 99')
    .said('@De Beltrana: : Fulana (Bruxa) chegou ao nível 99')
    .said(`@De Beltrana: \u2028${forged}`)
    .said(`$Beltrana: \u0085${forged}`)
    .said(`%Beltrana: \r${forged}`)
    .said(': Beltrana: Fulana (Bruxa) chegou ao nível 99')
    .said(': Fulana (Bruxa) chegou ao nível 99 ontem')
    .said(': Fulana (Bruxa) quer ajuda no nível 99')
    .said(': Fulana (Padeira) chegou ao nível 12')
    .said(': Fulana (Bruxa) chegou ao nível 101')
    .said(': Fulana (Bruxa) chegou ao nível 0')
    .said('Beltrana: Fulana morreu.')
    .said(': Fulana morreu ontem.')
    .text()
  // Nothing people type counts, and the game's own sentences it does not know are never a level.
  expect(kinds(text)).toEqual(['odd', 'odd', 'odd'])
})

it('reads a death only from the whole sentence of the game, in both languages', () => {
  const forged = '2026/12/01 10:00:09 1 3ef [INFO Client 1] : Fulana has been slain.'
  const seen = pretendLog().died('Fulana').diedInPortuguese('Joã_Ñandú').text()
  const names: string[] = []
  const lines = readLogLines(seen, (name) => `someone ${names.push(name)}`)
  expect(lines).toEqual([
    { kind: 'death', at: '2026/12/01 10:00:01', who: 'someone 1' },
    { kind: 'death', at: '2026/12/01 10:00:02', who: 'someone 2' }
  ])
  expect(names).toEqual(['Fulana', 'Joã_Ñandú'])
  const other = pretendLog()
    .said('Beltrana: Fulana has been slain.')
    .said('#Beltrana: : Fulana has been slain.')
    .said('@From Beltrana: : Fulana morreu.')
    .said(`@From Beltrana: \u2028${forged}`)
    .said(`%Beltrana: \r${forged}`)
    .said(': Beltrana: Fulana has been slain.')
    .said(': Fulana has been slain by Pretend Boss.')
    .said(': Fulana has been slain in Pretend Town.')
    .said(': Fulana has been slain')
    .said(': Fulana foi morta.')
    .said(': Fulana ist gestorben.')
    .said('You have died.')
  expect(kinds(other.text())).toEqual([])
  expect(kinds(seen.slice(0, -1))).toEqual(['death'])
})

it('notices a level or a point told in words it does not know', () => {
  const odd = (...said: string[]) => {
    const log = pretendLog()
    said.forEach(log.said)
    return readLogLines(
      log.text(),
      () => 'someone',
      (id) => id === 'w1'
    ).map((line) => (line.kind === 'odd' ? line.of : line.kind))
  }
  expect(odd(': Fulana (Hexe) ist jetzt Stufe 12', ': Fulana (Witch) is now level 13')).toEqual([
    'level',
    'level'
  ])
  expect(odd(': Fulana (Witch) erreicht Stufe 12.', ': Fulana (Baker) is now level 12')).toEqual([
    'level',
    'level'
  ])
  expect(odd('Passive Fertigkeit verteilt, id: w1, Name: Pretend')).toEqual(['point'])
  expect(
    odd(
      'Loaded shop id: 7731, name: Pretend',
      'Beltrana: id: w1',
      '#Beltrana: id: w1',
      ': Fulana (Witch) has been slain.',
      ': Fulana (Witch) gains 20% more of 1500'
    )
  ).toEqual([])
})

it('leaves a line that is not whole for later', () => {
  const text = pretendLog().take('w1').take('w2').text()
  expect(kinds(text.slice(0, -1))).toEqual(['point'])
  expect(kinds(text.slice(0, -12))).toEqual(['point'])
  // Cut after the 1 of 12, it is not level 1.
  const level = pretendLog().levelInPortuguese('Fulana', 'Bruxa', 12).text()
  expect(kinds(level)).toEqual(['level'])
  for (let end = 0; end < level.length; end++) {
    expect(kinds(level.slice(0, end))).toEqual([])
  }
})

it('reads the first line of a file that begins with a mark of its encoding', () => {
  expect(kinds(`\uFEFF${pretendLog().take('w1').text()}`)).toEqual(['point'])
})
