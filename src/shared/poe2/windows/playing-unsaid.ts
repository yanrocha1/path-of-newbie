import { fields } from './fields'

export type PlayingUnsaid = { readonly level: boolean; readonly pieces: boolean }

export function readUnsaid(raw: unknown): PlayingUnsaid {
  const from = fields(raw, 'unsaid')
  return { level: from.level === true, pieces: from.pieces === true }
}
