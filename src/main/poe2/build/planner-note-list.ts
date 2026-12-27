import type { Poe2PlannerNote } from '../../../shared/poe2/build'
import { isTip } from '../../../shared/poe2/build/planner-notes'
import type { PlannerEntry } from './planner-file'

const MAX_NOTES = 200

/** The author's notes as they are found: only those that say something, and each text once. */
export function noteList(): {
  notes: readonly Poe2PlannerNote[]
  note: (
    kind: Poe2PlannerNote['kind'],
    about: string,
    entry: PlannerEntry,
    said: string,
    skill?: string
  ) => void
} {
  const notes: Poe2PlannerNote[] = []
  const note = (
    kind: Poe2PlannerNote['kind'],
    about: string,
    entry: PlannerEntry,
    said: string,
    skill?: string
  ) => {
    if (!isTip({ kind, about, text: said })) {
      return
    }
    const { from, to } = entry
    // The sites write the same words again in every stage.
    const again = notes.findIndex(
      (one) =>
        one.kind === kind &&
        one.about === about &&
        one.skill === skill &&
        one.text === said &&
        from <= one.to + 1 &&
        one.from <= to + 1
    )
    const before = notes[again]
    if (before) {
      notes[again] = {
        ...before,
        from: Math.min(before.from, from),
        to: Math.max(before.to, to)
      }
    } else if (notes.length < MAX_NOTES) {
      notes.push({
        kind,
        about,
        ...(skill && { skill }),
        from,
        to,
        trust: 'untrusted-third-party',
        text: said
      })
    }
  }
  return { notes, note }
}
