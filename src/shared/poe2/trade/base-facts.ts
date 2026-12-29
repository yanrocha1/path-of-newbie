import { readLine } from './trade-stats'

/** What a base has before any of its mods, as Path of Building writes it. */
export type BaseFact = {
  readonly grants: ReadonlySet<string>
  /** Their words, without the numbers. */
  readonly implicits: ReadonlySet<string>
}
export type BaseFacts = ReadonlyMap<string, BaseFact>

const ENTRY = /\bname = "((?:[^"\\]|\\.)+)",([\s\S]*?)(?=\bitemBases\[|$)/g
const IMPLICIT = /\bimplicit = "((?:[^"\\]|\\.)*)"/
const ROLL = /\(([+-]?\d+(?:\.\d+)?)[-–][+-]?\d+(?:\.\d+)?\)/g
const GRANTS = /^Grants Skill: (?:Level \S+ )?/

export const grantedSkill = (line: string): string => line.replace(GRANTS, '').trim()

export function readBaseFacts(files: readonly string[]): BaseFacts {
  const facts = new Map<string, { grants: Set<string>; implicits: Set<string> }>()
  for (const [, name = '', rest = ''] of files.flatMap((file) => [...file.matchAll(ENTRY)])) {
    const fact = facts.get(name) ?? { grants: new Set(), implicits: new Set() }
    facts.set(name, fact)
    for (const written of (IMPLICIT.exec(rest)?.[1] ?? '').split('\\n')) {
      const line = written.replace(/\{[^{}]*\}/g, '').trim()
      if (GRANTS.test(line)) {
        fact.grants.add(grantedSkill(line))
      } else if (line) {
        fact.implicits.add(readLine(line.replace(ROLL, '$1')).shape)
      }
    }
  }
  return facts
}
