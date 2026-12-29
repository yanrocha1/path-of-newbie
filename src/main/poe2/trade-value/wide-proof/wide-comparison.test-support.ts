import { CHECK_WORDS, SAID, VERDICTS, type Looked } from './wide-report.test-support'

/** What a run leaves for a later one to be compared with. */
export type Kept = {
  readonly round: string
  /** Of the files of the proof itself: with another one, a difference may not come from the app. */
  readonly proof: string
  readonly items: readonly Looked[]
}

const ENOUGH = 1.1
const farFrom = ({ value, fair }: Looked): number =>
  value === null ? 0 : Math.abs(Math.log(Math.max(value, 0.01) / fair))
/** Above zero when it got better. A better result first; with the same wrong one, how far it is from fair. */
export function movedBy(before: Looked, after: Looked): number {
  const rank = VERDICTS.indexOf(after.verdict) - VERDICTS.indexOf(before.verdict)
  if (rank !== 0 || after.verdict === 'right') {
    return rank
  }
  const closer = farFrom(before) - farFrom(after)
  return Math.abs(closer) > Math.log(ENOUGH) ? closer : 0
}

const cell = (text: string): string => text.replaceAll('|', '/')
const told = ({ verdict, said }: Looked): string => `${SAID[verdict]}: ${cell(said)}`
const signed = (value: number): string => (value > 0 ? `+${value}` : String(value))

/** In Portuguese, as the report. */
export function comparison(before: Kept, now: Kept): string {
  const old = new Map(before.items.map((one) => [one.id, one]))
  const pairs = now.items.flatMap((after) => {
    const one = old.get(after.id)
    return one && one.text === after.text && one.fair === after.fair
      ? [{ before: one, after, moved: movedBy(one, after) }]
      : []
  })
  const worse = pairs
    .filter(({ moved }) => moved < 0)
    .toSorted(
      (one, other) =>
        VERDICTS.indexOf(one.after.verdict) - VERDICTS.indexOf(other.after.verdict) ||
        one.moved - other.moved
    )
  const better = pairs.filter(({ moved }) => moved > 0)
  const gained = pairs.flatMap(({ before: one, after }) => {
    const had = new Set(one.contradictions.map(({ check }) => check))
    const fresh = [...new Set(after.contradictions.map(({ check }) => check))].filter(
      (check) => !had.has(check)
    )
    return fresh.length > 0 ? [{ id: after.id, fresh }] : []
  })
  const contradicted = (side: 'before' | 'after'): number =>
    pairs.filter((pair) => pair[side].contradictions.length > 0).length
  const line = (name: string, was: number, is: number): string =>
    `| ${name} | ${was} | ${is} | ${signed(is - was)} |`
  const left = now.items.length + before.items.length - 2 * pairs.length
  return [
    '## Comparação com o relatório anterior',
    '',
    `Melhoraram: ${better.length}. Pioraram: ${worse.length}. Iguais: ${pairs.length - better.length - worse.length}.`,
    ...(left > 0 ? [`Fora da conta, porque a peça não é a mesma: ${left}.`] : []),
    ...(before.proof === now.proof
      ? []
      : ['ATENÇÃO: a prova mudou desde o relatório anterior; a diferença pode não ser do motor.']),
    '',
    '| Resultado | Antes | Agora | Diferença |',
    '| --- | --- | --- | --- |',
    ...VERDICTS.map((verdict) =>
      line(
        SAID[verdict],
        pairs.filter((pair) => pair.before.verdict === verdict).length,
        pairs.filter((pair) => pair.after.verdict === verdict).length
      )
    ),
    line('com contradição', contradicted('before'), contradicted('after')),
    '',
    ...(worse.length > 0
      ? [
          '| Piorou | Justo, em exalted | Antes | Agora |',
          '| --- | --- | --- | --- |',
          ...worse.map(
            ({ before: one, after }) =>
              `| ${after.id} | ${Math.round(after.fair)} | ${told(one)} | ${told(after)} |`
          ),
          ''
        ]
      : []),
    ...(gained.length > 0
      ? [
          '| Contradição que não tinha | Qual |',
          '| --- | --- |',
          ...gained.map(
            ({ id, fresh }) => `| ${id} | ${fresh.map((check) => CHECK_WORDS[check]).join('; ')} |`
          ),
          ''
        ]
      : [])
  ].join('\n')
}
