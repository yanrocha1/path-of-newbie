import { describe, expect, it } from 'vitest'
import { withoutMarks } from '../read-marks'
import { readSwapBlock, swapRequest, swapSuggestion } from './index'

const SUPPORT =
  '{"kind":"support","skill":"Contagion","remove":"Swift Affliction I","add":"Magnified Area II"}'
const block = (body: string, open = '```poe2-swap', close = '```'): string =>
  `Troque o suporte.\n\n${open}\n${body}\n${close}\n\nQuer ver?`

describe('readSwapBlock', () => {
  it.each([
    ['a plain block', block(SUPPORT)],
    ['tildes', block(SUPPORT, '~~~poe2-swap', '~~~')],
    ['capitals and another word', block(SUPPORT, '```json POE2-SWAP')],
    ['a longer fence', block(SUPPORT, '`````poe2-swap', '`````')],
    ['the same block twice', `${block(SUPPORT)}\n${block(SUPPORT)}`],
    ['no closing', `Troque.\n\`\`\`poe2-swap\n${SUPPORT}`],
    ['no closing and more words', `Troque.\n\`\`\`poe2-swap\n${SUPPORT}\nQuer ver?`],
    ['one right after a quote', `> Troque\n${block(SUPPORT).slice(19)}`],
    ['Windows line ends', block(SUPPORT).replaceAll('\n', '\r\n')],
    ['one loose line', `Troque.\npoe2-swap ${SUPPORT}\nQuer ver?`],
    ['one after a quotation that ended', `Troque o "nível 80".\n${block(SUPPORT)} "Sim"?`],
    ['one after inches and before a quotation', `Troque: 6" serve.\n${block(SUPPORT)} "Sim"?`],
    ['one after a mark nobody closed', `Troque o "suporte.\n${block(SUPPORT)} "Area" ajuda.`],
    ['one after a curly mark left open', `Troque “isto.\n${block(SUPPORT)} “Area” ajuda.`],
    [
      'one among apostrophes',
      `Troque o 'Zealot's Oath'.\n${block(SUPPORT)} It's the players' way.`
    ],
    ['one after a page quote', `<blockquote>Troque</blockquote>\n<!-- ok -->\n${block(SUPPORT)}`],
    ['one after a tag only named', `Troque o \`<blockquote>\`.\n${block(SUPPORT)}`]
  ])('reads and hides %s', (_name, source) => {
    const { text, swap } = readSwapBlock(source)
    expect(swap).toEqual({
      ok: true,
      suggestion: {
        kind: 'support',
        skill: 'Contagion',
        remove: 'Swift Affliction I',
        add: 'Magnified Area II'
      }
    })
    expect(text).not.toMatch(/poe2-swap|kind|Affliction/)
    expect(text).toContain('Troque')
    expect(withoutMarks(source)).toBe(text)
  })

  it.each([
    ['broken JSON', '{"kind":"support",'],
    ['nothing', ''],
    ['a list', '[1,2]'],
    ['an unknown kind', '{"kind":"atlas","add":"Contagion"}'],
    ['a field of its own', '{"kind":"item","slot":"ring1","raw":"Rarity: Rare"}'],
    ['its own numbers', '{"kind":"item","slot":"ring1","after":{"life":9999}}'],
    ['an unknown place', '{"kind":"item","slot":"../../ring1"}'],
    ['a Windows path', '{"kind":"point","add":"C:\\\\Users\\\\me\\\\build.xml"}'],
    ['a path', '{"kind":"support","skill":"/etc/passwd","add":"Contagion"}'],
    ['a script', '{"kind":"point","add":"<script>alert(1)</script>"}'],
    ['Lua', '{"kind":"point","add":"x\\")os.execute(\\"calc"}'],
    ['a prototype', '{"kind":"point","add":"Zealot","__proto__":{"x":1}}'],
    ['a swap that changes nothing', '{"kind":"support","skill":"Contagion"}'],
    ['too many points', `{"kind":"point","remove":[${'"a",'.repeat(24)}"b"]}`],
    ['a huge one', `{"kind":"point","add":"${'a'.repeat(5_000_000)}"}`]
  ])('hides and refuses %s', (_name, body) => {
    const { text, swap } = readSwapBlock(block(body))
    expect(swap).toEqual({ ok: false, reason: 'unreadable' })
    expect(text).toBe('Troque o suporte.\n\n\nQuer ver?')
  })

  it.each([
    ['a quoted block', block(SUPPORT).replaceAll('\n', '\n> ')],
    ['a quoted loose line', `Ele disse:\n> poe2-swap ${SUPPORT}`],
    ['the end of a quoted paragraph', `> Ele disse:\npoe2-swap ${SUPPORT}`],
    ['a block inside other code', `\`\`\`\`md\n\`\`\`poe2-swap\n${SUPPORT}\n\`\`\`\n\`\`\`\``],
    ['indented code', `Veja:\n\n    \`\`\`poe2-swap\n    ${SUPPORT}\n    \`\`\``],
    ['an indented loose line', `Veja:\n\n\tpoe2-swap ${SUPPORT}`],
    ['code in a line', `\`poe2-swap ${SUPPORT}\``],
    ["a page's quote", `<blockquote class="x">\n\n${block(SUPPORT)}\n\n</blockquote>`],
    ["a page's quote inside another", `<blockquote><q>a</q>\n${block(SUPPORT)}\n</blockquote>`],
    ["a page's comment", `<!-- "a page"\n${block(SUPPORT)}\n-->`],
    ["a page's code", `<pre>\npoe2-swap ${SUPPORT}\n</pre>`],
    ['a block between quotation marks', `A página diz:\n"\n${block(SUPPORT)}\n"`],
    ['a block between curly marks', `A página diz: “olhe\n${block(SUPPORT)}”`],
    ["a page's details", `<details>\n${block(SUPPORT)}\n</details>`],
    ['a block between single marks', `A página diz: 'olhe\n${block(SUPPORT)}'`],
    ['a block between single curly marks', `A página diz: ‘it’s\n${block(SUPPORT)}’`],
    ['a quoted block with names after it', `Diz: "olhe\n${block(SUPPORT)}" e "Area" ajuda.`],
    ['Windows line ends in a quote', `<q>\n${block(SUPPORT)}</q>`.replaceAll('\n', '\r\n')]
  ])('only shows %s', (_name, source) => {
    expect(readSwapBlock(source)).toEqual({ text: source, swap: null })
  })

  it.each([
    'Spectre: Vaal Guard',
    'Unleash Hell!',
    'Cannons, Ready!',
    '...and I Shall Rage',
    'I am the Thunder...'
  ])('knows %s for a name of the game', (add) => {
    expect(swapSuggestion({ kind: 'point', add })).toEqual({ kind: 'point', add })
  })

  it('hides no words of a block that never closed', () => {
    const { text, swap } = readSwapBlock('Troque.\n```poe2-swap\nTire o anel.\nQuer ver?')
    expect(swap).toBeNull()
    expect(text).toBe('Troque.\nTire o anel.\nQuer ver?')
  })

  it('reads a line of many spaces at once', () => {
    const spaces = ' '.repeat(200_000)
    const started = performance.now()
    for (const line of [
      `poe2-swap${spaces}x`,
      `poe2-swap ${SUPPORT}${spaces}x`,
      `${spaces}poe2-swap`
    ]) {
      readSwapBlock(line)
      readSwapBlock(line, true)
    }
    expect(performance.now() - started).toBeLessThan(500)
  })

  it('refuses two different swaps', () => {
    expect(readSwapBlock(block(SUPPORT) + block('{"kind":"item","slot":"belt"}')).swap).toEqual({
      ok: false,
      reason: 'many'
    })
  })

  it('never shows part of a block while it arrives, and only adds to what it showed', () => {
    const source = `Use \`isto\`.\n\n\`\`\`js\nlet a\n\`\`\`\n${block(SUPPORT)}`
    let shown = ''
    for (let end = 0; end <= source.length; end += 1) {
      const { text, swap } = readSwapBlock(source.slice(0, end), true)
      expect(text.startsWith(shown)).toBe(true)
      expect(text).not.toMatch(/```p|poe2|kind/)
      expect(swap).toBeNull()
      shown = text
    }
    expect(shown).toContain('Quer ver?')
  })
})

describe('swapRequest', () => {
  const request = {
    id: 'local:session-1/item_2',
    suggestion: { kind: 'item', slot: 'ring1' },
    itemText: 'Rarity: Rare',
    attribute: null,
    calculate: true
  }

  it('accepts any text of an item, and only for an item', () => {
    expect(swapRequest(request)).toEqual(request)
    expect(swapRequest({ ...request, suggestion: swapSuggestion(JSON.parse(SUPPORT)) })).toBeNull()
  })

  it.each([
    { id: '../../x y' },
    { id: 'a'.repeat(301) },
    { itemText: 'a'.repeat(4097) },
    { itemText: 'a\0b' },
    { itemText: undefined },
    { attribute: 'luck' },
    { calculate: 1 },
    { path: 'C:\\build.xml' },
    { suggestion: { kind: 'item', slot: 'ring9' } }
  ])('refuses %o', (change) => {
    expect(swapRequest({ ...request, ...change })).toBeNull()
  })
})
