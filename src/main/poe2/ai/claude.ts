import type { HookCallback, Options } from '@anthropic-ai/claude-agent-sdk'
import { decideForChat, hasFullAccess } from '../access/ai-access'
import { isAttachmentOpen, mayOpenAttachment } from '../attachments/attachments-door'
import { claudeRequest } from '../access/requests'
import { APP_TOOLS, CLAUDE_HELPER_SETTINGS } from './claude-settings'
import { HELPER_REFUSAL } from './helper-refusal'

/** Claude's own tools a conversation has. Each use is decided by the app (`claudeHelperToolCheck`). */
const BUILT_IN_TOOLS = [
  'Read',
  'Glob',
  'Grep',
  'Write',
  'Edit',
  'Bash',
  'PowerShell',
  'WebSearch',
  'WebFetch',
  'TaskStop'
]

/** Beside `tools` and `PreToolUse`: other AIs, skills and what the person's own Claude would bring.
 *  A refusal here beats any permission; other MCP tools are left to `strictMcpConfig` and the hook. */
export const CLAUDE_HELPER_DISALLOWED_TOOLS: readonly string[] = [
  'MultiEdit',
  'NotebookEdit',
  'LS',
  'Task',
  'Agent',
  'Skill',
  'ToolSearch',
  'LSP',
  'SlashCommand',
  'ListMcpResourcesTool',
  'ReadMcpResourceTool'
]

const fileOf = (asked: unknown): string => {
  const { file_path: file }: { file_path?: unknown } = Object(asked)
  return typeof file === 'string' ? file : ''
}

/** Runs ahead of every tool, in the app, and Claude cannot go around it: what the conversation's
 *  mode allows goes on, what is protected never does, and the rest is asked to the person. */
export function claudeHelperToolCheck(sessionId: string): HookCallback {
  return async (input) => {
    if (input.hook_event_name !== 'PreToolUse') {
      return {}
    }
    const { tool_name: tool, tool_input: asked, cwd } = input
    const isAttached = tool === 'Read' && (await mayOpenAttachment(sessionId, fileOf(asked)))
    const answer =
      isAttached || APP_TOOLS.includes(tool)
        ? { does: 'allow' as const }
        : BUILT_IN_TOOLS.includes(tool)
          ? decideForChat(sessionId, claudeRequest(tool, asked, cwd))
          : { does: 'deny' as const, why: HELPER_REFUSAL }
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: answer.does,
        ...(answer.does === 'deny' ? { permissionDecisionReason: answer.why } : {})
      }
    }
  }
}

/** Claude asks by itself too, before what it finds sensitive. Those go to the person even when the
 *  mode would let them pass, except in full access. */
export function claudeHelperAsk(
  sessionId: string,
  tool: string,
  asked: unknown
): 'allow' | 'ask' | 'deny' {
  if (!BUILT_IN_TOOLS.includes(tool)) {
    return 'deny'
  }
  if (tool === 'Read' && isAttachmentOpen(sessionId, fileOf(asked))) {
    return 'allow'
  }
  const answer = decideForChat(sessionId, claudeRequest(tool, asked, ''))
  return answer.does === 'allow' && !hasFullAccess(sessionId) ? 'ask' : answer.does
}

/** Everything Claude may do here. Nothing of the person's own Claude comes in: `settingSources: []`
 *  leaves out their CLAUDE.md, rules, skills, plugins, hooks and settings. */
export const claudeHelperOptions = (sessionId: string) =>
  ({
    tools: [...BUILT_IN_TOOLS],
    disallowedTools: [...CLAUDE_HELPER_DISALLOWED_TOOLS],
    hooks: { PreToolUse: [{ hooks: [claudeHelperToolCheck(sessionId)] }] },
    strictMcpConfig: true,
    // disableAllHooks turns off settings-file and plugin hooks; SDK PreToolUse, tools, disallowedTools and canUseTool stay enforced.
    settings: CLAUDE_HELPER_SETTINGS,
    settingSources: []
  }) satisfies Pick<
    Options,
    'tools' | 'disallowedTools' | 'hooks' | 'strictMcpConfig' | 'settings' | 'settingSources'
  >
