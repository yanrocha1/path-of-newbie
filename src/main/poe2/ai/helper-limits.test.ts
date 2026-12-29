import { COPIED_LIST_ON } from '../../../shared/poe2/copied-item/copied-list-on'
import { DEFAULT_FREE_MODEL } from '../../../shared/poe2/free-models'
import { cutAiChildEnv } from '@orca/process-host/ai-child-env'
import { mkdtemp, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { structuredAgentSessionImmediatePermission } from '../../native-chat/agent-session-wire/options/structured-agent-session-launch-permission'
import { claudeReadOnlyOptions } from '../../claude/claude-structured-read-only-options'
import { codexReadOnlyThreadConfig } from '../../codex/structured/prompts/codex-structured-read-only'
import { openCodexThread } from '../../codex/structured/threads/codex-structured-thread-open'
import { applyStructuredChatWorkspaceTrust } from '../../agent-launch/trust/agent-workspace-trust-spawn'
import { NO_FOLDER_TRUST } from './folder-trust'
import { agentSessionAccountHome } from '../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import { agentSessionRecordFixture } from '../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { SessionMcpTools } from '../../mcp-servers/session-mcp-tools'
import { NO_LINKED_SKILLS } from '../../native-chat/native-chat-skill-roots'
import { CODEX_STRUCTURED_AGENT } from '../../codex/structured/launch/codex-structured-agent-definition'
import { codexStructuredLaunchPart } from '../../codex/structured/launch/codex-structured-launch-resolution'
import { claudeHelperToolCheck } from './claude'
import { codexHelperHistory } from './codex'
import { deliverOpenCodeInstructions } from '../../acp/launch/acp-instructions'
import { opencodeHelperAnswer, opencodeHelperConfig } from './opencode'

async function claudeDecision(tool_name: string): Promise<unknown> {
  const answer = await claudeHelperToolCheck('s')(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the check reads only these.
    { hook_event_name: 'PreToolUse', tool_name, tool_input: {} } as never,
    undefined,
    { signal: new AbortController().signal }
  )
  return 'hookSpecificOutput' in answer ? answer.hookSpecificOutput : null
}

// Written by hand: a new tool only reaches an AI once somebody adds it here too.
const APP_TOOLS = [
  'list_files',
  'read_file',
  'search_files',
  'read_attachment',
  'see_build',
  'try_changes',
  'check_swap',
  'new_build',
  'find_names',
  'offer_build',
  'list_builds',
  'use_build',
  'review_items',
  // Proves the side this version goes out with: with the list off, no AI has the tool of its order.
  ...(COPIED_LIST_ON ? ['rank_copied_items'] : []),
  'see_shopping',
  'plan_shopping',
  'pick_piece',
  'choose_set',
  'mark_piece',
  'set_leveling',
  'find_atlas_points',
  'make_atlas_route',
  'set_loot_filter',
  'neversink_filter',
  'set_jewel',
  'documents',
  'player_notebook',
  'find_items_for_sale',
  'link_to_item'
]

describe('helper limits', () => {
  it.each(['claude', 'codex', 'opencode'] as const)(
    'starts %s asking for everything, whatever the chat saved: the app is who answers',
    (provider) => {
      const deps = { agents: { definition: () => ({}) } } as unknown as Parameters<
        typeof structuredAgentSessionImmediatePermission
      >[0]
      expect(
        structuredAgentSessionImmediatePermission(deps, {
          sessionId: 's',
          provider,
          permissionMode: 'full-access'
        })
      ).toBe('ask')
    }
  )

  it('leaves Claude its own tools, and without the app to answer they all stay closed', async () => {
    expect(claudeReadOnlyOptions('game-helper', 's')).toMatchObject({
      strictMcpConfig: true,
      // Without these the person's own CLAUDE.md, skills, plugins and hooks come in.
      settingSources: [],
      settings: { disableAllHooks: true, autoMemoryEnabled: false }
    })
    for (const tool of ['Bash', 'PowerShell', 'Write', 'Read', 'mcp__any__tool', 'Task']) {
      expect(await claudeDecision(tool)).toMatchObject({ permissionDecision: 'deny' })
    }
    for (const tool of APP_TOOLS) {
      expect(await claudeDecision(`mcp__game_files__${tool}`)).toMatchObject({
        permissionDecision: 'allow'
      })
    }
    expect(await claudeDecision('mcp__game_files__rank_copied_items')).toMatchObject({
      permissionDecision: COPIED_LIST_ON ? 'allow' : 'deny'
    })
  })

  it('leaves out of Codex what would act without asking the app', () => {
    expect(codexReadOnlyThreadConfig('game-helper')).toMatchObject({
      'features.unified_exec_tty': false,
      'features.view_image': false,
      'features.plugins': false,
      notify: [],
      project_doc_max_bytes: 0
    })
  })

  function codexServer(reply: Record<string, unknown>) {
    const calls: { method: string; params: unknown }[] = []
    return {
      calls,
      request: async (method: string, params: unknown) => {
        calls.push({ method, params })
        return reply
      }
    } as unknown as Parameters<typeof openCodexThread>[0] & { calls: typeof calls }
  }
  const isolatedReply = { thread: { id: 'new', ephemeral: true }, instructionSources: [] }

  it('opens every Codex conversation isolated, a saved one too, and tells it what was said', async () => {
    const server = codexServer(isolatedReply)
    const history = codexHelperHistory([
      { preview: 'oi', reply: 'ola' },
      { preview: 'sem resposta' }
    ])
    const opened = await openCodexThread(
      server,
      { cwd: 'C:/x', resumeThreadId: 'old', readOnly: 'game-helper', history },
      1000
    )
    expect(opened).toMatchObject({ threadId: 'new', supersededThreadId: 'old', ephemeral: true })
    expect(server.calls.map((call) => call.method)).toEqual(['thread/start', 'thread/inject_items'])
    expect(server.calls[0].params).toMatchObject({
      ephemeral: true,
      // Any other policy lets Codex act without a word to the app.
      approvalPolicy: 'untrusted',
      approvalsReviewer: 'user',
      dynamicTools: APP_TOOLS.map((name) => expect.objectContaining({ type: 'function', name }))
    })
    expect(server.calls[1].params).toMatchObject({
      items: [{ role: 'user' }, { role: 'assistant' }]
    })
  })

  // Codex syncs the person's plugins as it starts: once, that deleted six of them from ~/.codex.
  it('starts the Codex program itself with plugins off, whatever its own arguments say', async () => {
    const home = await mkdtemp(join(tmpdir(), 'poe2-codex-'))
    const record = {
      ...agentSessionRecordFixture(),
      provider: 'codex',
      providerHandleChain: [],
      accountHome: agentSessionAccountHome(CODEX_STRUCTURED_AGENT, home)
    }
    const { launch } = await codexStructuredLaunchPart({
      resolveLaunchArgs: () => ['-c', 'features.plugins=true'],
      savedSession: { hasProviderTurn: async () => false },
      resolveCommand: () => ({ command: 'codex', prefixArgs: [] })
    })(
      {
        record,
        launchDirectory: async () => home,
        baseEnvironment: async () => ({}),
        launchEnv: () => ({}),
        environment: async () => ({}),
        visuals: async () => null,
        instructions: async () => 'x',
        toolServers: async () => SessionMcpTools.none,
        linkedSkills: async () => NO_LINKED_SKILLS,
        ownSkills: async () => [],
        linkedSkillsRefused: () => {},
        commandSettings: () => ({}),
        readOnly: 'game-helper',
        toolFree: false
      },
      {
        sessionId: record.sessionId,
        workspaceId: record.location.workspaceId,
        hostId: record.location.executionHostId,
        agent: 'codex',
        providerHandle: null
      }
    )
    const plugins = launch.args.filter((arg) => arg.startsWith('features.plugins='))
    expect(plugins.at(-1)).toBe('features.plugins=false')
    expect(launch.args).toContain('features.remote_plugin=false')
    expect(launch.args).toContain('notify=[]')
    expect(launch.args.at(-1)).toBe('app-server')
    expect(launch.ephemeral).toBe(true)
  })

  it('writes no folder trust in the personal Codex config', async () => {
    const codexHome = await mkdtemp(join(tmpdir(), 'poe2-codex-'))
    await applyStructuredChatWorkspaceTrust('codex', {
      workspacePath: codexHome,
      launchEnv: {},
      wslDistro: null,
      codexHome,
      settings: NO_FOLDER_TRUST,
      repoDecision: undefined
    })
    expect(await readdir(codexHome)).toEqual([])
  })

  it('refuses a Codex that still reads the personal instructions', async () => {
    const launch = { cwd: 'C:/x', resumeThreadId: null, readOnly: 'game-helper' as const }
    for (const reply of [
      { ...isolatedReply, instructionSources: ['C:/Users/x/.codex/AGENTS.md'] },
      { thread: { id: 'new' }, instructionSources: [] }
    ]) {
      await expect(openCodexThread(codexServer(reply), launch, 1000)).rejects.toThrow('Update it')
    }
  })

  it("denies OpenCode everything but web search and the app's own tools, in both config shapes", () => {
    const v1 = JSON.parse(opencodeHelperConfig({ v2: false, instructionsFile: 'x.md' }))
    expect(v1.permission).toMatchObject({
      '*': 'deny',
      bash: 'deny',
      edit: 'deny',
      webfetch: 'deny'
    })
    expect(Object.keys(v1.permission)[0]).toBe('*')
    // They stay on the list, or the free service refuses the program; the app refuses each one.
    const listed = { read: 'ask', glob: 'ask', grep: 'ask' }
    const asked = (rules: Record<string, string>) =>
      Object.fromEntries(Object.entries(rules).filter(([, effect]) => effect === 'ask'))
    expect(asked(v1.permission)).toEqual(listed)
    const agents = ['build', 'plan', 'general', 'explore']
    expect(agents.map((id) => v1.agent[id].permission)).toEqual(agents.map(() => v1.permission))
    expect(v1.instructions).toEqual(['x.md'])
    const v2 = JSON.parse(opencodeHelperConfig({ v2: true }))
    expect(v2.permissions[0]).toEqual({ action: '*', resource: '*', effect: 'deny' })
    const names = APP_TOOLS.map((name) => `game_files_${name}`)
    const allowed = (rules: { action: string; effect: string }[]) =>
      rules.filter((rule) => rule.effect === 'allow').map((rule) => rule.action)
    expect(allowed(v2.permissions)).toEqual(names)
    expect(agents.map((id) => v2.agents[id].permissions)).toEqual(agents.map(() => v2.permissions))
    const last = Object.fromEntries(
      v2.permissions.map((rule: { action: string; effect: string }) => [rule.action, rule.effect])
    )
    expect(asked(last)).toEqual(listed)
    // Whatever a rule or a saved approval says, 2.x runs only the app's own tools.
    expect(v2.policies).toEqual([
      { action: 'tool.use', resource: '*', effect: 'deny' },
      ...names.map((name) => ({ action: 'tool.use', resource: `${name}:*`, effect: 'allow' }))
    ])
    // The program's own default could be a model that learns from what the person writes.
    expect([v1.model, v2.model]).toEqual([DEFAULT_FREE_MODEL, DEFAULT_FREE_MODEL])
    // A title would send the first question a second time.
    expect([v1.agent.title, v2.agents.title]).toEqual([{ disable: true }, { disabled: true }])
    expect(
      allowed(
        Object.entries(v1.permission).map(([action, effect]) => ({
          action,
          effect: String(effect)
        }))
      )
    ).toEqual(['websearch', ...names])
  })

  it.each(['1.4.0', '2.0.16'])('gives OpenCode %s an empty config folder', async (version) => {
    const folder = await mkdtemp(join(tmpdir(), 'poe2-opencode-'))
    const launch = await deliverOpenCodeInstructions.launch({
      text: 'x',
      file: async () => 'x.md',
      folder: async () => folder,
      emptyFolder: async () => folder,
      env: { XDG_CONFIG_HOME: 'C:/person/.config' },
      cwd: folder,
      version
    })
    expect(launch?.env).toMatchObject({ XDG_CONFIG_HOME: folder, OPENCODE_PURE: '1' })
    expect((await readdir(folder)).filter((name) => name !== 'AGENTS.md')).toEqual([])
    await launch?.release?.()
  })

  it.each(['1.4.0', '2.0.16'])(
    "keeps the skills of the person's folders away from OpenCode %s, up to the program itself",
    async (version) => {
      const folder = await mkdtemp(join(tmpdir(), 'poe2-opencode-'))
      const launch = await deliverOpenCodeInstructions.launch({
        text: 'x',
        file: async () => 'x.md',
        folder: async () => folder,
        emptyFolder: async () => folder,
        env: {},
        cwd: folder,
        version
      })
      // Typing "/" and the name of one runs the commands written in it, with no permission asked.
      expect(cutAiChildEnv('opencode', launch?.env ?? {})).toMatchObject({
        OPENCODE_DISABLE_EXTERNAL_SKILLS: '1'
      })
      await launch?.release?.()
    }
  )

  it('never approves what OpenCode asks', () => {
    const allow = { optionId: 'a', name: 'Allow', kind: 'allow_once' as const }
    const reject = { optionId: 'r', name: 'Reject', kind: 'reject_once' as const }
    expect(opencodeHelperAnswer({ options: [allow, reject] })).toEqual({
      outcome: { outcome: 'selected', optionId: 'r' }
    })
    expect(opencodeHelperAnswer({ options: [allow] })).toEqual({
      outcome: { outcome: 'cancelled' }
    })
  })
})
