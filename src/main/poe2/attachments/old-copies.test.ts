// @orca-isolated-worker -- Suite hooks own the temporary SQL worker bundle.
import { mkdtemp, readdir, rm, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, it } from 'vitest'
import { formatNativeChatFileReference } from '../../../shared/native-chat/input/composer/agent-image-paste'
import { agentSessionAttachmentStoreRoot } from '../../native-chat/agent-session-attachments/agent-session-attachment-references'
import { AgentSessionAttachmentStore } from '../../native-chat/agent-session-attachments/agent-session-attachment-store'
import {
  sweepAgentSessionAttachments,
  UNCLAIMED_ATTACHMENT_MAX_AGE_MS
} from '../../native-chat/agent-session-attachments/agent-session-attachment-sweep'
import { JournalSqlDatabase } from '../../native-chat/agent-session-journal/database/journal-sql-database'
import {
  journalSqlReaderPath,
  journalSqlWorkerPath
} from '../../native-chat/agent-session-journal/journal-sql-worker-bundle.test-fixture'
import { structuredAgentSessionAttachmentSweepFacts } from '../../runtime/agent-session/installation/structured-agent-session-attachment-sweep'

const NOW = 1_750_000_000_000

async function withSweep(
  run: (database: JournalSqlDatabase, store: AgentSessionAttachmentStore) => Promise<void>
) {
  const root = await mkdtemp(join(tmpdir(), 'orca-attachment-sweep-'))
  const database = await JournalSqlDatabase.open(root, {
    writerPath: journalSqlWorkerPath(),
    readerPath: journalSqlReaderPath(),
    onMaintenanceError: () => {}
  })
  try {
    const store = new AgentSessionAttachmentStore(agentSessionAttachmentStoreRoot(root), {
      hasSession: () => true
    })
    await run(database, store)
  } finally {
    await database.close()
    await rm(root, { recursive: true, force: true })
  }
}

it('keeps an old copy while its conversation exists, and erases it after that is deleted', async () => {
  await withSweep(async (database, store) => {
    const copy = await store.storeFile('Guia ação do Zé.build', Buffer.from('{}'))
    const old = new Date(NOW - UNCLAIMED_ATTACHMENT_MAX_AGE_MS - 1000)
    // As our message names it: in its words, never as a picture.
    const text = `adapta\n\n${formatNativeChatFileReference(copy)}`
    await database.effects([
      {
        kind: 'claim',
        claim: {
          sessionId: 'chat',
          required: true,
          body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text }] },
          now: NOW
        }
      }
    ])
    await utimes(dirname(copy), old, old)
    const facts = structuredAgentSessionAttachmentSweepFacts(database)
    await sweepAgentSessionAttachments(store, facts, NOW)
    expect(await readdir(dirname(copy))).toEqual(['Guia ação do Zé.build'])

    // No record of the conversation is left, as after it is deleted.
    expect(await facts.pruneClaims(() => false)).toBe(true)
    await sweepAgentSessionAttachments(store, facts, NOW)
    expect(await readdir(store.rootDir)).toEqual([])
  })
})
