import { describe, expect, it } from 'vitest'
import { ANSWER_LIMIT, readGlanceAct, readGlanceSnapshot, readWindowsReport } from './glance'
import { elsewhere, readQuestion } from './question'
import { readShortcut } from './shortcut'
import { LEAST_OPACITY, readPanelSettings } from './panel'
import { readOverSettings, readWindowsChange } from './windows-state'

const TIP = {
  tone: 'gem',
  title: 'Contágio',
  type: 'Magia',
  sections: [
    [{ kind: 'fact', label: 'Custo', value: '12', look: 'altered' }],
    [
      { kind: 'text', text: 'Causa 40 de dano', altered: ['40'] },
      { kind: 'needs', needs: [{ text: 'Nível 9', isShort: true }] },
      { kind: 'head', text: 'Explosão' }
    ]
  ]
}
const SNAPSHOT = {
  language: 'pt',
  agent: { name: 'Path of Newbie', face: 'newbie' },
  playing: {
    gameLanguage: 'pt',
    example: false,
    name: 'Lich Final',
    who: 'Lich',
    level: 14,
    following: true,
    canFollow: false,
    canUndo: false,
    byHand: true,
    stage: 'Level 12',
    milestone: { stage: 'Level 20', level: 20, comesIn: ['Unleash'], goesOut: [] },
    tree: {
      version: '0_4',
      taken: [11, 12],
      count: 2,
      total: 4,
      stages: [
        { name: 'Level 12', points: 2 },
        { name: 'Level 20', points: 4 }
      ],
      stage: 0,
      goal: 1,
      left: 2,
      ahead: [13, 14],
      ascendancy: null,
      offPath: 1,
      giveBack: 1,
      leaving: [12],
      estimated: false,
      corrected: true,
      doubt: 'O jogo está aberto, mas não vejo o que você faz nele.',
      inner: [91, 92],
      markable: true,
      clickable: true,
      attributes: { str: [], dex: [], int: [13] }
    },
    clicked: { n: 3, taken: false },
    next: { name: 'Raw Power', stats: ['20% increased Spell Damage'] },
    skill: {
      name: 'Contágio',
      english: 'Contagion',
      tip: TIP,
      level: 5,
      supports: [{ name: 'Libertação', english: 'Unleash', tip: null }]
    },
    numbers: [
      { id: 'life', value: 1400, of: null, short: false },
      { id: 'chaos', value: -10, of: 75, short: true }
    ],
    numbersNote: null,
    numbersAre: 'mine',
    calculating: false,
    otherStage: null,
    pieces: [
      {
        slot: 'boots',
        place: 'Boots',
        name: 'Doom Stride',
        kind: 'boots',
        rarity: 'rare',
        image: null,
        mark: 'swap',
        why: 'Slow boots',
        tip: null
      }
    ],
    swapFirst: 'boots',
    lacks: [{ key: 'chaos', basis: 'broken', icon: 'chaos', title: 'Chaos is low' }],
    copied: { id: 'item-1', worn: 'Ring 2' },
    wearer: 'Lich · Level 37'
  },
  chat: {
    status: 'idle',
    id: 'chat-one',
    title: 'Anel de fogo',
    question: 'E agora?',
    answer: 'Troque o anel.',
    problem: null
  },
  nextStep: null,
  build: 'choose'
}

describe('what the app may ask of its small windows', () => {
  it('takes only known changes with the right kind of value', () => {
    expect(readWindowsChange({ name: 'panel', value: true, path: 'C:/' })).toEqual({
      name: 'panel',
      value: true
    })
    for (const bad of [
      null,
      { name: 'panel', value: 'yes' },
      { name: 'run', value: true },
      { name: 'panelPlace', value: { x: 9 } },
      { name: 'panelShortcut', value: 'Ctrl+C' },
      { name: 'panelOpacity', value: Number.NaN }
    ]) {
      expect(() => readWindowsChange(bad)).toThrow(/Blocked/)
    }
  })

  it('never lets the window fade until it cannot be found', () => {
    expect(readWindowsChange({ name: 'panelOpacity', value: 0 })).toEqual({
      name: 'panelOpacity',
      value: LEAST_OPACITY
    })
    expect(readPanelSettings({ on: true, opacity: 1, shortcut: 'A' })).toEqual({
      on: true,
      opacity: LEAST_OPACITY,
      shortcut: 'F8'
    })
  })
})

describe('the shortcut', () => {
  it('accepts function keys and letters with Ctrl or Alt', () => {
    expect(readShortcut('F8')).toEqual({ ok: true, accelerator: 'F8' })
    expect(readShortcut('Mod+Shift+K')).toEqual({ ok: true, accelerator: 'Ctrl+Shift+K' })
    expect(readShortcut('Alt+1')).toEqual({ ok: true, accelerator: 'Alt+1' })
  })

  it('never takes a key that other programs, or the game, live on', () => {
    for (const plain of ['W', '1', 'Shift+Q']) {
      expect(readShortcut(plain)).toEqual({ ok: false, problem: 'needs-modifier' })
    }
    for (const reserved of ['Ctrl+C', 'Ctrl+V', 'Alt+F4', 'F12']) {
      expect(readShortcut(reserved)).toEqual({ ok: false, problem: 'reserved' })
    }
    for (const other of ['Escape', 'Enter', 'Space', 'Cmd+K', 'DoubleTap+Ctrl', '']) {
      expect(readShortcut(other)).toEqual({ ok: false, problem: 'not-a-key' })
    }
  })
})

describe('what the small windows are told and may ask', () => {
  it('carries only the known fields', () => {
    const read = readGlanceSnapshot({
      ...SNAPSHOT,
      token: 'secret',
      playing: {
        ...SNAPSHOT.playing,
        file: 'C:/build.xml',
        skill: { ...SNAPSHOT.playing.skill, tip: { ...TIP, html: '<b>' } },
        tree: { ...SNAPSHOT.playing.tree, path: 'C:/' },
        numbers: [...SNAPSHOT.playing.numbers, { id: 'password', value: 1, of: null, short: false }]
      }
    })
    expect(read).toEqual(SNAPSHOT)
  })

  it('cuts what is too long and drops what is not the right kind', () => {
    const read = readGlanceSnapshot({
      ...SNAPSHOT,
      playing: { ...SNAPSHOT.playing, level: 9999, swapFirst: '../../secret', lacks: 'none' },
      chat: { status: 'hacked', question: 3, problem: 'x', answer: 'a'.repeat(ANSWER_LIMIT + 5) }
    })
    expect(read.playing).toMatchObject({ level: null, swapFirst: null, lacks: null })
    expect(read.chat).toEqual({
      status: 'none',
      id: null,
      title: null,
      question: null,
      answer: `${'a'.repeat(ANSWER_LIMIT - 1)}…`,
      problem: null
    })
    expect(() => readGlanceSnapshot('text')).toThrow(/Blocked/)
  })

  it('takes what will lack to the second screen, and nothing it was not told of', () => {
    const ahead = {
      what: 'int',
      line: 'At level 31',
      why: null,
      where: {
        rows: [{ place: 'Ring 2', name: null, line: '+18', gives: 'solves it' }],
        note: 'n',
        again: true
      }
    }
    const spirit = { text: 'It does not fit', sure: true }
    const told = { ...SNAPSHOT, playing: { ...SNAPSHOT.playing, ahead, spirit } }
    expect(readGlanceSnapshot(told).playing).toMatchObject({ ahead, spirit })
    const odd = { ...told, playing: { ...told.playing, ahead: { ...ahead, what: 'password' } } }
    expect(readGlanceSnapshot(odd).playing).not.toHaveProperty('ahead')
  })

  it('keeps of the conversation behind it only its number, AI and account', () => {
    const place = { chat: 'chat-one', ai: 'claude', account: null }
    expect(
      readWindowsReport({
        shown: SNAPSHOT,
        place: { ...place, token: 'secret' },
        origin: { id: 'chat-two', title: 'a'.repeat(200), is: 'open', path: 'C:/' },
        birth: { as: 'to-be-born-1', id: 'chat-one', words: 'secret' },
        signIns: 2
      })
    ).toEqual({
      shown: SNAPSHOT,
      place,
      origin: { id: 'chat-two', title: `${'a'.repeat(59)}…`, is: 'open' },
      birth: { as: 'to-be-born-1', id: 'chat-one' },
      signIns: 2
    })
    // Not the one on the screen, or not known: then nothing can be sent there.
    expect(
      readWindowsReport({
        shown: SNAPSHOT,
        place: { ...place, chat: 'chat-two' },
        origin: 7,
        birth: { as: 'chat-two', id: 'chat-one' },
        signIns: 'two'
      })
    ).toEqual({ shown: SNAPSHOT, place: null, origin: null, birth: null, signIns: null })
  })

  it('takes from the panel only its own few requests', () => {
    expect(readGlanceAct({ name: 'playing-take', id: 13, path: 'C:/' })).toEqual({
      name: 'playing-take',
      id: 13
    })
    for (const bad of [
      { name: 'playing-take', id: '13' },
      { name: 'playing-count', value: 401 },
      { name: 'playing-count', value: -1 },
      { name: 'playing-wear', id: 'item-1', slot: 'Pocket' },
      { name: 'playing-open', place: 'https://example.com' },
      { name: 'playing-copied', what: 'buy', id: 'item-1' }
    ]) {
      expect(() => readGlanceAct(bad)).toThrow(/Blocked/)
    }
  })

  it('has no request that could reach another program', () => {
    expect(readGlanceAct({ name: 'whole-push', x: 300, y: 9 })).toEqual({
      name: 'whole-push',
      x: 300
    })
    expect(() => readGlanceAct({ name: 'whole-push', x: '300' })).toThrow(/Blocked/)
    expect(readGlanceAct({ name: 'hide', target: 'PathOfExile' })).toEqual({ name: 'hide' })
    // Where the mouse is comes from the system, never from the page.
    expect(readGlanceAct({ name: 'panel-hold', how: 'move', x: 9 })).toEqual({
      name: 'panel-hold',
      how: 'move'
    })
    expect(readGlanceAct({ name: 'panel-pull', x: 9 })).toEqual({ name: 'panel-pull' })
    for (const bad of [
      { name: 'press', value: 'F5' },
      { name: 'click' },
      { name: 'panel-hold', how: 'close' },
      7
    ]) {
      expect(() => readGlanceAct(bad)).toThrow(/Blocked/)
    }
  })

  it('takes a question only with its number and its conversation', () => {
    const question = { id: 'question-1', text: 'E agora?', chat: 'chat-one' }
    expect(readQuestion({ ...question, text: '  E agora?  ', path: 'C:/' })).toEqual(question)
    for (const bad of [
      'E agora?',
      { ...question, text: '   ' },
      { ...question, text: 'a'.repeat(4001) },
      { ...question, id: 7 },
      { ...question, id: '../../secret' },
      { ...question, chat: null }
    ]) {
      expect(() => readQuestion(bad)).toThrow(/Blocked/)
    }
    expect(readGlanceAct({ name: 'draft', id: 'question-1', text: 'E a', more: 1 })).toEqual({
      name: 'draft',
      id: 'question-1',
      text: 'E a'
    })
    expect(() => readGlanceAct({ name: 'ask-again' })).toThrow(/Blocked/)
  })

  it('puts a copied item only in a place of the character', () => {
    const act = { name: 'playing-wear', id: 'copied-item-1', slot: 'Ring 2' }
    expect(readGlanceAct({ ...act, text: 'more' })).toEqual(act)
    for (const slot of [undefined, 'Pocket', 7, '__proto__']) {
      expect(() => readGlanceAct({ ...act, slot })).toThrow(/Blocked/)
    }
  })
})

it('does not send the person back to a conversation that cannot go on', () => {
  const one = { chat: 'chat-one', ai: 'claude', account: 'um' }
  const origin = { id: 'chat-one', title: 'Bosses', is: 'open' } as const
  const own = { id: 'question-1', text: 'E agora?', from: one, state: null }
  const two = { ...one, chat: 'chat-two' }
  expect(elsewhere(own, two, origin)?.is).toBe('open')
  expect(elsewhere({ ...own, state: 'ai-over' }, two, origin)?.is).toBe('ended')
  expect(elsewhere({ ...own, state: 'ai-over' }, one, origin)).toBeNull()
})

it('shows the answer over the game until the person turns it off', () => {
  expect(readOverSettings(undefined)).toEqual({ on: true, place: 'item' })
  expect(readOverSettings({ on: 'no', place: 'middle' })).toEqual({ on: true, place: 'item' })
  expect(readOverSettings({ on: false, place: 'corner' })).toEqual({ on: false, place: 'corner' })
  expect(readWindowsChange({ name: 'overPlace', value: 'corner', x: 1 })).toEqual({
    name: 'overPlace',
    value: 'corner'
  })
  expect(() => readWindowsChange({ name: 'overPlace', value: 'middle' })).toThrow('Blocked')
  // The page may only close what main said of the game, never say it.
  expect(readWindowsChange({ name: 'overHidden', value: false })).toEqual({
    name: 'overHidden',
    value: false
  })
  expect(() => readWindowsChange({ name: 'overHidden', value: true })).toThrow('Blocked')
})
