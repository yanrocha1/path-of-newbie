// What the AI may do and what it asks, for the pictures. Everything here is invented.
import type {
  AgentJournalApprovalItem,
  AgentJournalRenderItem
} from '../../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionHistoryPage } from '../../../../shared/agent-session/agent-session-wire'
import { accessTitle } from '../../../../shared/poe2/access-asked'
import type { AiAccessMode, AiAccessState } from '../../../../shared/poe2/ai-access'
import type { MainAnswers } from '../playing/pretend-main.fixture-data'
import { openSettings } from '../settings/settings-place'

const HOME = 'C:\\Users\\Jogador\\Documents\\My Games\\Path of Exile 2'
const COMMAND = `Get-ChildItem "${HOME}" -Filter *.filter | Sort-Object LastWriteTime`
const ASKED = {
  run: { title: accessTitle('run', COMMAND), detail: null },
  runElsewhere: {
    title: accessTitle('run', 'type bruxa.filter | findstr "Sapphire Ring"', HOME),
    detail: null
  },
  runErase: {
    title: accessTitle('run', `Remove-Item "${HOME}\\bruxa-antiga.filter"`),
    detail: null
  },
  runUnknown: { title: accessTitle('run', 'npx pretend-tool --fix --all'), detail: null },
  edit: {
    title: accessTitle('edit', `${HOME}\\bruxa.filter`),
    detail: '+ Show\n+   BaseType "Sapphire Ring"\n+   SetFontSize 42'
  },
  read: { title: accessTitle('read', `${HOME}\\bruxa.filter`), detail: null },
  web: { title: accessTitle('web', 'https://example.com/guia-da-bruxa'), detail: null }
} as const

export type AccessScene = {
  mode?: AiAccessMode
  /** What waits for an answer. */
  asks?: keyof typeof ASKED
  /** What was already answered. */
  answered?: boolean
  /** A pasted link, which someone else wrote. */
  guide?: string
  /** The free AI. */
  free?: boolean
  /** The person's own API key. */
  key?: boolean
  /** The person already read the warnings. */
  told?: boolean
  settings?: boolean
}

const OPTIONS: AgentJournalApprovalItem['options'] = [
  { id: 'allow', label: 'Allow', intent: 'allow_once' },
  { id: 'deny', label: 'Deny', intent: 'reject_once' }
]

function asked(
  what: keyof typeof ASKED,
  at: number,
  selectedOptionId: string | null
): AgentJournalRenderItem {
  return {
    itemId: `asked-${what}-${at}`,
    revision: 1,
    sequence: at,
    observedAt: Date.UTC(2026, 0, 5, 12, at),
    body: {
      kind: 'approval',
      ...ASKED[what],
      options: OPTIONS,
      resolution: {
        state: selectedOptionId ? 'resolved' : 'pending',
        selectedOptionId,
        resolvedBy: null,
        resolvedAt: selectedOptionId ? Date.UTC(2026, 0, 5, 12, at) : null
      }
    }
  }
}

export function accessPage(
  page: AgentSessionHistoryPage,
  access: AccessScene | undefined
): AgentSessionHistoryPage {
  const items = [
    ...page.items,
    ...(access?.answered ? [asked('read', 40, 'allow'), asked('run', 41, 'deny')] : []),
    ...(access?.guide
      ? [
          {
            itemId: 'guide',
            revision: 1,
            sequence: 45,
            observedAt: Date.UTC(2026, 0, 5, 12, 45),
            body: {
              kind: 'message' as const,
              role: 'user' as const,
              blocks: [{ type: 'text' as const, text: access.guide }]
            }
          }
        ]
      : []),
    ...(access?.asks ? [asked(access.asks, 50, null)] : [])
  ]
  return { ...page, items }
}

export const accessOptions = ({ mode = 'ask' }: AccessScene) => ({
  models: [],
  current: { permissionMode: mode }
})

export function prepareAccess(access: AccessScene | undefined): MainAnswers {
  const state: AiAccessState = {
    newChatMode: 'ask',
    fullAccessTold: access?.told === true,
    freeModelTold: access?.told === true
  }
  if (access?.settings) {
    openSettings('folders')
  }
  return {
    poe2AiAccess: { getState: async () => state },
    ...(access?.key
      ? {
          poe2ApiKeys: {
            getState: async () => ({
              keys: [{ provider: 'deepseek' as const, lastFour: '1234' }],
              active: 'deepseek' as const,
              canKeep: true
            }),
            spend: async () => ({ tokens: 18_450, dollars: 0.0123 })
          }
        }
      : {})
  }
}
