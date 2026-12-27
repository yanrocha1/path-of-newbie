import type { StructuredAgentSessionAdapter as Adapter } from '../native-chat/agent-session-wire/providers/structured-agent-session-adapter'
import { nextAnswer, stopAppTools } from './app-tools'

type Stopping = Required<
  Pick<
    Adapter,
    | 'dispatch'
    | 'cancelTurn'
    | 'interruptTurn'
    | 'closeSession'
    | 'forceCloseSession'
    | 'disposeSession'
  >
>

/** The app runs its own tools, so no AI's program stops them: whatever ends an answer ends them too,
 *  and each message of the person begins another. */
export function stoppingAppTools<T extends Stopping>(adapter: T): T {
  const { dispatch, cancelTurn, interruptTurn, closeSession, forceCloseSession, disposeSession } =
    adapter
  const stopping: Stopping = {
    dispatch: (input) => {
      nextAnswer(input.sessionId)
      return dispatch(input)
    },
    cancelTurn: (input) => {
      stopAppTools(input.sessionId)
      return cancelTurn(input)
    },
    interruptTurn: (input) => {
      stopAppTools(input.sessionId)
      return interruptTurn(input)
    },
    closeSession: (...args) => {
      stopAppTools(args[0])
      return closeSession(...args)
    },
    forceCloseSession: (...args) => {
      stopAppTools(args[0])
      return forceCloseSession(...args)
    },
    disposeSession: (...args) => {
      stopAppTools(args[0])
      return disposeSession(...args)
    }
  }
  return Object.assign(adapter, stopping)
}
