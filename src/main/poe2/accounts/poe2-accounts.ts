import { isAiHere } from '../../../shared/poe2/ais-here'
import type {
  Poe2Account,
  Poe2AccountAi,
  Poe2AccountLimits,
  Poe2AccountsState
} from '../../../shared/poe2/accounts'
import type { ClaudeVersions } from '../../../shared/poe2/claude-versions'
import type { AccountReading } from './account-reading'

/** An account kept in a folder of its own, inside the app's folder. */
export type SavedAccount = {
  id: string
  /** From `personMark`. */
  person: string
  home: string
  email: string | null
  nickname: string | null
  needsSignIn: boolean
  /** Of a test version: listed, but never opened, read or put in use. */
  old?: boolean
  /** Changes with every sign-in, so an older reading no longer speaks for it. */
  signedInAt: number
  versions?: ClaudeVersions
}

export type AccountsOfAi = {
  list: () => Promise<{ accounts: SavedAccount[]; activeId: string | null }>
  select: (id: string) => Promise<unknown>
  rename: (id: string, name: string | null) => unknown
  remove: (id: string) => Promise<unknown>
  read: (home: string) => Promise<AccountReading>
  /** Its program opens only for something the person did, never because the app wants to know. */
  onlyWhenAsked?: true
}

type Known = {
  signedInAt: number
  reading: AccountReading | null
  readAt: number | null
  state: 'reading' | 'ok' | 'failed'
}

const AIS = (['chatgpt', 'claude', 'gemini'] satisfies Poe2AccountAi[]).filter(
  (ai) => ai !== 'gemini' || isAiHere('antigravity')
)
const UNREAD: Poe2AccountLimits = { fiveHours: null, week: null, readAt: null, state: 'unknown' }

/**
 * Every account of the person and what its AI says is left of it. It only ever changes the account in
 * use when asked to: a limit that ran out changes nothing here.
 */
export class Poe2Accounts {
  private readonly known = new Map<string, Known>()
  private readonly reading = new Map<string, Promise<void>>()

  constructor(
    private readonly ais: Record<Poe2AccountAi, AccountsOfAi>,
    private readonly changed: (state: Poe2AccountsState) => void,
    private readonly now: () => number = Date.now
  ) {}

  /** Answers with what is known, and starts reading the accounts in use nobody read yet. */
  async get(): Promise<Poe2AccountsState> {
    const lists = await this.lists()
    for (const { ai, accounts, activeId } of lists) {
      const active = accounts.find((account) => account.id === activeId)
      if (
        active &&
        !this.ais[ai].onlyWhenAsked &&
        this.known.get(active.id)?.signedInAt !== active.signedInAt
      ) {
        void this.read(ai, active.id, active.home, active.signedInAt)
      }
    }
    return this.state(lists)
  }

  async select(id: string): Promise<void> {
    const { ai, account } = await this.find(id)
    if (account.old) {
      throw new Error('That account has to be signed in to again.')
    }
    await this.ais[ai].select(id)
    await this.tell()
  }

  async refreshLimits(id?: string): Promise<void> {
    if (id !== undefined) {
      const { ai, account } = await this.find(id)
      if (account.old) {
        return
      }
      await this.read(ai, id, account.home, account.signedInAt)
      return
    }
    await Promise.all(
      (await this.lists()).map(({ ai, accounts, activeId }) => {
        const active = accounts.find((account) => account.id === activeId)
        return active ? this.read(ai, active.id, active.home, active.signedInAt) : undefined
      })
    )
  }

  async rename(id: string, name: string | null): Promise<void> {
    const { ai } = await this.find(id)
    await this.ais[ai].rename(id, name)
    await this.tell()
  }

  async remove(id: string): Promise<void> {
    const { ai } = await this.find(id)
    await this.ais[ai].remove(id)
    this.known.delete(id)
    await this.tell()
  }

  /** Something about the accounts changed: whoever shows them gets the whole state again. */
  async tell(): Promise<void> {
    this.changed(await this.get())
  }

  private lists() {
    return Promise.all(AIS.map(async (ai) => ({ ai, ...(await this.ais[ai].list()) })))
  }

  private async find(id: string): Promise<{ ai: Poe2AccountAi; account: SavedAccount }> {
    for (const { ai, accounts } of await this.lists()) {
      const account = accounts.find((entry) => entry.id === id)
      if (account) {
        return { ai, account }
      }
    }
    throw new Error('That account no longer exists.')
  }

  /** One reading at a time per account: whoever asks meanwhile gets the same one. */
  private read(ai: Poe2AccountAi, id: string, home: string, signedInAt: number): Promise<void> {
    const key = `${id} ${signedInAt}`
    const running = this.reading.get(key)
    if (running) {
      return running
    }
    const before = this.known.get(id)
    const kept = before?.signedInAt === signedInAt ? before : null
    this.known.set(id, {
      signedInAt,
      reading: kept?.reading ?? null,
      readAt: kept?.readAt ?? null,
      state: 'reading'
    })
    const failed = (): Omit<Known, 'signedInAt'> => ({
      // The last numbers stay, with the time they were read.
      reading: kept?.reading ?? null,
      readAt: kept?.readAt ?? null,
      state: 'failed'
    })
    const settle = (known: Omit<Known, 'signedInAt'>): void => {
      // Removed, or signed in to again meanwhile: this answer speaks of what is gone.
      if (this.known.get(id)?.signedInAt === signedInAt) {
        this.known.set(id, { signedInAt, ...known })
      }
    }
    const run = this.ais[ai]
      .read(home)
      .then(
        ({ limitsFailed, ...reading }) =>
          settle(
            limitsFailed
              ? {
                  ...failed(),
                  reading: {
                    ...reading,
                    plan: reading.plan ?? kept?.reading?.plan ?? null,
                    fiveHours: kept?.reading?.fiveHours ?? null,
                    week: kept?.reading?.week ?? null,
                    other: kept?.reading?.other ?? null
                  }
                }
              : { reading, readAt: this.now(), state: 'ok' }
          ),
        () => settle(failed())
      )
      .finally(() => this.reading.delete(key))
      .then(() => this.tell())
      .catch((error: unknown) => console.warn('[poe2] the accounts were not told:', error))
    this.reading.set(key, run)
    void this.lists().then(
      (lists) => this.changed(this.state(lists)),
      () => {}
    )
    return run
  }

  private state(lists: Awaited<ReturnType<Poe2Accounts['lists']>>): Poe2AccountsState {
    return {
      withoutAccount: lists
        .filter(({ accounts, activeId }) => !accounts.some(({ id }) => id === activeId))
        .map(({ ai }) => ai),
      accounts: lists.flatMap(({ ai, accounts, activeId }) => {
        return accounts.map((account): Poe2Account => {
          const known = this.known.get(account.id)
          const current = known?.signedInAt === account.signedInAt ? known : undefined
          const email = current?.reading?.email ?? account.email
          return {
            id: account.id,
            person: account.person,
            ai,
            name: account.nickname ?? email ?? '',
            email,
            plan: current?.reading?.plan ?? null,
            active: account.id === activeId,
            old: account.old === true,
            needsSignIn:
              account.old === true || account.needsSignIn || current?.reading?.signedIn === false,
            limits: this.limits(current),
            ...(account.versions && { versions: account.versions })
          }
        })
      })
    }
  }

  private limits(known: Known | undefined): Poe2AccountLimits {
    return known
      ? {
          fiveHours: known.reading?.fiveHours ?? null,
          week: known.reading?.week ?? null,
          ...(known.reading?.other && { other: known.reading.other }),
          readAt: known.readAt,
          state: known.state
        }
      : UNREAD
  }
}
