import {
  familyOf,
  knownSource,
  shortInFamily,
  uncutName,
  uncutOf
} from '../../../../shared/poe2/gem-order'
import type { ByLevel, GemEffect, GemLine, GemPart, GemRecord } from './game-texts'
import {
  factLine,
  isFilled,
  needsLine,
  recordOf,
  textLine,
  type TipContext,
  type TipLine,
  type TipSubject,
  type TipView
} from './tip-view'

/** The uncut gem it needs, or where it comes from; nothing when the game's data does not say. */
function uncutLines(
  { name, givenBy }: Extract<TipSubject, { kind: 'gem' }>,
  { t, words }: TipContext
): readonly TipLine[] {
  const uncut = givenBy ? null : uncutOf(name)
  const source = givenBy ?? knownSource(name)
  const inFamily = familyOf(name).map((one) => {
    const said = words.name('gems', one.name)
    const known = { name: shortInFamily(one.name, name) ?? said, n: one.level ?? 0 }
    if (one.name === name) {
      return t(one.level === null ? 'tipFamilyThis' : 'tipFamilyThisLevel', known)
    }
    return one.level === null ? known.name : t('tipFamilyLevel', known)
  })
  return [
    ...(uncut
      ? [textLine(t('tipUncut', { gem: uncutName(uncut, words.language), n: uncut.level }))]
      : source
        ? [textLine(t(source === 'item' ? 'gemWhyItem' : 'gemWhyAscendancy'))]
        : []),
    ...(inFamily.length > 0
      ? [textLine(t('tipFamily', { list: inFamily.join(' · ') }), 'muted')]
      : [])
  ]
}

type Values = readonly (string | number)[]
type Shown = { readonly rule: string; readonly values: Values; readonly altered: readonly string[] }

function at<Value>(value: ByLevel<Value> | undefined, level: number): Value | null {
  if (!Array.isArray(value)) {
    return (value as Value | undefined) ?? null
  }
  const list = value as readonly (Value | null)[]
  return list[Math.min(level, list.length) - 1] ?? null
}

/** The line at one level, or null when the gem does not have it there. */
function valuesAt([, ...columns]: GemLine, level: number): Values | null {
  const values = columns.map((column) => at(column, level))
  return values.every((value) => typeof value === 'number' || typeof value === 'string')
    ? (values as Values)
    : null
}

/** "+12" is written with its sign. */
function plus(value: string | number, added: string | number | undefined): string | number {
  if (typeof added !== 'number') {
    return value
  }
  const sum = Number((Number(value) + added).toFixed(4))
  return typeof value === 'string' && sum >= 0 ? `+${sum}` : sum
}

function addTo(shown: Shown, rule: string, more: Values): Shown {
  const values = shown.values.map((value, index) => plus(value, more[index]))
  return {
    rule,
    values,
    altered: values.filter((value, index) => value !== shown.values[index]).map(String)
  }
}

/** The part's lines at the gem's level, with what its quality adds. */
function linesAt({ lines, quality }: GemPart, level: number, points: number): readonly Shown[] {
  const ofQuality = (list: readonly GemLine[] = []): readonly Shown[] =>
    points > 0
      ? list.flatMap((line) => {
          const values = valuesAt(line, points)
          return values ? [{ rule: line[0], values, altered: values.map(String) }] : []
        })
      : []
  const more = ofQuality(quality?.more)
  const own = lines.flatMap((line) => {
    const values = valuesAt(line, level)
    if (!values) {
      return []
    }
    const shown: Shown = { rule: line[0], values, altered: [] }
    const added = more.find(
      ({ rule }) => rule === shown.rule || quality?.instead?.[rule]?.includes(shown.rule)
    )
    return [added ? addTo(shown, added.rule, added.values) : shown]
  })
  return [...own, ...ofQuality(quality?.lines)]
}

const fill = ({ rule, values }: Shown): string =>
  rule.replaceAll(/\{(\d)\}/g, (_, hole: string) => String(values[Number(hole)] ?? ''))

const percentOf = (value: number, { n }: TipContext): string => `${n(value, 2)}%`

/** What an attack deals, and how often it is critical. */
function hitFacts(
  { damage, crit }: Pick<GemPart, 'damage' | 'crit'>,
  level: number,
  context: TipContext
): readonly TipLine[] {
  const { t, n } = context
  const [ofWeapon, chance] = [at(damage, level), at(crit, level)]
  return [
    ...(ofWeapon === null
      ? []
      : [factLine(t('tipDamage'), t('tipOfWeapon', { n: n(ofWeapon * 100) }))]),
    ...(chance === null ? [] : [factLine(t('tipCrit'), percentOf(chance, context))])
  ]
}

function effectLines(
  effect: GemEffect,
  level: number,
  points: number,
  context: TipContext
): readonly (readonly TipLine[])[] {
  const { words } = context
  const hasLabels = effect.parts.filter(({ label }) => label).length > 1
  return effect.parts.map((part) => {
    const lines = [
      ...hitFacts(part, level, context),
      ...linesAt(part, level, points).map((line) =>
        textLine(words.line(fill(line)).replaceAll('\n', ' '), undefined, line.altered)
      )
    ]
    return lines.length > 0 && hasLabels && part.label
      ? [{ kind: 'head', text: words.name('words', part.label) } as const, ...lines]
      : lines
  })
}

/** Path of Building's own rule for what a gem asks at each level. */
function attributeNeed(multiplier: number, level: number): number {
  const need = Math.round((5 + (level - 3) * 1.7) * (multiplier / 100) ** 0.9) + 4
  return multiplier === 0 || need < 8 ? 0 : need
}

const COST = /^([\d.]+%?) (.+?)( per second)?$/

function costOf(cost: string, { t, words }: TipContext): string {
  return cost
    .split(', ')
    .map((one) => {
      const [, amount = '', kind = '', each] = COST.exec(one) ?? []
      const inGame = words.line(one)
      if (inGame !== one) {
        return inGame
      }
      const said = `${amount} ${words.name('words', kind)}`
      return kind ? (each ? t('tipEachSecond', { cost: said }) : said) : one
    })
    .join(', ')
}

function numbersOf(effect: GemEffect, level: number, context: TipContext): readonly TipLine[] {
  const { t, n } = context
  const number = (value: ByLevel | undefined): number | null => at(value, level)
  const fact = (
    label: string,
    value: number | null,
    say: (value: number) => string = (shown) => n(shown, 2)
  ): readonly TipLine[] => (value === null ? [] : [factLine(label, say(value))])
  const seconds = (value: number): string => t('tipSeconds', { n: n(value, 2) })
  const cost = at(effect.cost, level)
  const attackTime = number(effect.attackTime)
  const uses = number(effect.uses)
  return [
    ...(cost ? [factLine(t('tipCost'), costOf(cost, context))] : []),
    ...fact(t('tipReserves'), number(effect.spirit)),
    ...fact(t('tipCostMore'), number(effect.costMore), (value) => `${n(100 + value)}%`),
    ...fact(t('tipCast'), effect.cast || null, seconds),
    ...fact(t('tipAttackTime'), attackTime && attackTime / 1000, seconds),
    ...fact(t('tipAttackSpeed'), number(effect.speed), (value) =>
      t('tipOfWeapon', { n: n(100 + value) })
    ),
    ...hitFacts(effect, level, context),
    ...fact(t('tipCooldown'), number(effect.cooldown), seconds),
    ...fact(t('tipUses'), uses && uses > 1 ? uses : null)
  ]
}

const typeOf = ({ type, tags }: GemRecord, { words }: TipContext): string =>
  [type, ...(tags?.split(', ') ?? [])]
    .map((word) => words.name('words', word))
    .filter((word, index, all) => all.indexOf(word) === index)
    .join(' · ')

function supportsOf(names: readonly string[], context: TipContext): readonly TipLine[] {
  const { t, words, gems } = context
  return names.flatMap((name) => {
    const record = recordOf(gems, name)
    const lines = record ? effectLines(record, 1, 0, context).flat() : []
    return [
      { kind: 'head', text: words.name('gems', name) } as const,
      ...(isFilled(lines) ? lines : [textLine(t('tipNoData'), 'muted')])
    ]
  })
}

export function gemTip(
  subject: Extract<TipSubject, { kind: 'gem' }>,
  context: TipContext
): TipView {
  const { t, words, gems } = context
  const { name, quality = 0, supports = [], note, worn } = subject
  const record = recordOf(gems, name)
  const title = words.name('gems', name)
  const notes = note ? [textLine(note, 'muted')] : []
  const supportLines = supportsOf(supports, context)
  if (!record) {
    return {
      tone: 'gem',
      title,
      type: t('tipGem'),
      sections: [[textLine(t('tipNoData'), 'muted')], notes, supportLines].filter(isFilled)
    }
  }
  const about = record.about ? [textLine(words.about(name, record.about), 'about')] : []
  if (subject.level === null) {
    return {
      tone: 'gem',
      title,
      type: typeOf(record, context),
      sections: [uncutLines(subject, context), about, supportLines, notes].filter(isFilled)
    }
  }
  const level = record.support ? 1 : Math.max(1, subject.level ?? 1)
  const askedLevel = at(record.level, level) ?? 0
  const [str, dex, int] = record.req.map((multiplier) =>
    record.support ? 0 : attributeNeed(multiplier, askedLevel)
  )
  return {
    tone: 'gem',
    title,
    type: typeOf(record, context),
    sections: [
      [
        ...(record.support
          ? []
          : [
              factLine(
                t('tipLevel'),
                // Null: the file does not say it, and the numbers below are the first level's.
                subject.level === null ? t('tipLevelUnsaid') : String(level)
              )
            ]),
        ...(quality > 0 ? [factLine(t('tipQuality'), `+${quality}%`, 'altered')] : []),
        ...numbersOf(record, level, context),
        ...(record.needs
          ? [
              factLine(
                t('tipNeedsWeapon'),
                record.needs
                  .split(', ')
                  .map((kind) => words.name('words', kind))
                  .join(', ')
              )
            ]
          : [])
      ],
      [
        ...uncutLines(subject, context),
        ...needsLine({ level: askedLevel, str, dex, int }, context, worn)
      ],
      about,
      ...effectLines(record, level, quality, context),
      ...(record.more ?? []).flatMap((effect) => [
        [
          { kind: 'head', text: words.name('words', effect.name) } as const,
          ...numbersOf(effect, level, context),
          ...(effect.about ? [textLine(words.about(effect.name, effect.about), 'about')] : [])
        ],
        ...effectLines(effect, level, quality, context)
      ]),
      supportLines,
      notes
    ].filter(isFilled)
  }
}
