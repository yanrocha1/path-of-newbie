import { describe, expect, it } from 'vitest'
import { claudeApprovalItem } from '../../main/claude/structured/journal/claude-structured-prompt-items'
import { codexApprovalItem } from '../../main/codex/structured/prompts/codex-structured-prompt-items'
import { accessAsked, accessTitle } from './access-asked'

// What the person allows must be what the card shows, whichever AI asks.
describe('what the card says the AI asks', () => {
  const claude = (toolName: string, input: Record<string, unknown>) =>
    accessAsked(
      claudeApprovalItem(
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the item reads only these.
        { promptKey: 'p', kind: 'approval', toolName, input } as unknown as Parameters<
          typeof claudeApprovalItem
        >[0]
      )
    )

  it('from Claude', () => {
    expect(claude('Bash', { command: 'echo "a"\nrm b', description: 'only lists' })).toEqual({
      kind: 'run',
      target: 'echo "a"\nrm b',
      change: null,
      from: null,
      isCut: false
    })
    expect(
      claude('Edit', { file_path: 'C:\\a\\b.txt', old_string: 'x', new_string: 'y' })
    ).toMatchObject({ kind: 'edit', target: 'C:\\a\\b.txt', change: '- x\n+ y' })
    expect(claude('Grep', { pattern: 'x', path: 'C:\\a' }).target).toBe('C:\\a')
    expect(claude('Glob', { pattern: 'C:\\b\\*', path: 'C:\\a' }).target).toBe('C:\\a\nC:\\b\\*')
    expect(claude('Unknown', { thing: 1 })).toMatchObject({ kind: 'other' })
  })

  it('with the end of a long command, and what the eye would miss', () => {
    const long = `echo ${'a'.repeat(9000)}; del b.txt`
    expect(claude('PowerShell', { command: long })).toMatchObject({ target: long, isCut: false })
    const hidden = `echo a${'\n'.repeat(60)}del b.txt${' '.repeat(300)}c \u202Etxt.exe`
    expect(claude('Bash', { command: hidden }).target).toBe(
      'echo a\n⟨↵ × 60⟩\ndel b.txt ⟨␣ × 300⟩ c ⟨U+202E⟩txt.exe'
    )
  })

  it('from Claude, when what it writes is too long to come whole', () => {
    const asked = claude('Write', { file_path: 'C:\\a.txt', content: 'w'.repeat(200_000) })
    expect(asked).toMatchObject({ kind: 'edit', target: 'C:\\a.txt', isCut: true })
  })

  it('from Codex', () => {
    const codex = (method: string, params: unknown) =>
      accessAsked(codexApprovalItem({ method, params, detail: null }))
    const run = (cwd: string) =>
      codex('item/commandExecution/requestApproval', { command: 'del *.txt', cwd })
    expect(run('C:\\a')).toMatchObject({ kind: 'run', target: 'del *.txt', from: 'C:\\a' })
    expect(run('C:\\app\\floating-workspace').from).toBeNull()
    const change = (path: string, type: string) => ({ path, kind: { type }, diff: '+new' })
    expect(
      codex('item/fileChange/requestApproval', {
        changes: [change('/a b.txt', 'add'), change('/c.txt', 'delete')]
      })
    ).toMatchObject({ kind: 'edit', target: 'add /a b.txt\ndelete /c.txt' })
  })

  it('from OpenCode, whose title main writes', () => {
    const asked = (title: string) => accessAsked({ title, detail: null })
    expect(asked(accessTitle('run', 'a: b\nc'))).toMatchObject({ kind: 'run', target: 'a: b\nc' })
    expect(asked(accessTitle('run', 'del *.txt', 'C:\\a: "b"'))).toMatchObject({
      target: 'del *.txt',
      from: 'C:\\a: "b"'
    })
    expect(asked('anything else')).toMatchObject({ kind: 'other', target: 'anything else' })
  })
})
