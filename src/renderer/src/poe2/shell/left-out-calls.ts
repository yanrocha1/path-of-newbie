import { isPoe2AllowedRuntimeRpcMethod } from '../../../../shared/poe2/rpc-allowlist'

let isInApp = false

/** Said once by main.tsx. Orca's own tests run without it and go on checking the parts left out here. */
export function leaveOutRefusedCalls(on = true): void {
  isInApp = on
}

/** Whether this app never answers it, so Orca's conversation does not even ask. Main refuses it all
 *  the same: this only spares the question, and the failure it would write in the log. */
export const isLeftOut = (method: string): boolean =>
  isInApp && !isPoe2AllowedRuntimeRpcMethod(method)
