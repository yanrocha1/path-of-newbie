import { isOwnSlot, socketOf, type OwnSlot } from '../../../../shared/poe2/live'
import type { Poe2LineRole, Poe2PieceWish } from '../../../../shared/poe2/engine'
import type { TradeQuery } from '../../../../shared/poe2/trade/trade-link'
import { openTrade } from '../browser/open-trade'
import { goToChecked } from '../check-up/go-to-checked'
import { useText } from '../i18n/use-text'
import type { TextKey } from '../i18n/texts'
import { Icon, type IconName } from '../shell/Icon'
import { sayBare } from '../live/own-pieces-store'
import { lookLines } from '../shopping/improve-words'
import { linesOf } from '../shopping/piece-look'
import { Button } from '../system/Button'
import { Change } from '../system/Numbers'
import { keepSquares } from '../system/PiecePlaces'
import type { Known } from './found-words'
import { givesWords, moreWords, VERDICT, whyWords } from './verdict-words'
import { CellFigure } from './WornBoard'
import type { WornCell } from './worn-cells'

const ROLE = {
  holds: { icon: 'accept', word: 'wornLineGood' },
  weak: { icon: 'down', word: 'wornLineWeak' },
  spare: { icon: 'less', word: 'wornLineSpare' },
  silent: { icon: null, word: 'wornLineSilent' },
  unknown: { icon: null, word: 'wornLineUnknown' }
} as const satisfies Record<
  Poe2LineRole['is'] | 'unknown',
  { icon: IconName | null; word: TextKey }
>

/** The lines of the worn piece, each with what it does for the character. */
function Today({ cell, known }: { cell: WornCell; known: Known }): React.JSX.Element {
  const { texts, words } = known
  const { t } = texts
  const lines = linesOf(cell.item)
  const roles = new Map(cell.report?.lines.map((one) => [words.line(one.line), one]))
  return (
    <section className="wn-today">
      <h3>{t('wornToday')}</h3>
      {lines.length === 0 ? <p>{t('wornNoLines')}</p> : null}
      <ul>
        {lines.map((line, at) => {
          const role = roles.get(line)
          const gives = role?.gives ? moreWords(role.gives, line, known) : null
          const { icon, word } = ROLE[role?.is ?? 'unknown']
          return (
            <li key={at} data-is={role?.is}>
              <span>{line}</span>
              {cell.report && cell.report.lines.length > 0 ? (
                <small>
                  {icon ? <Icon name={icon} inherit size={14} /> : null}
                  {t(word)}
                  {role?.is === 'holds' && role.asked ? `: ${t('wornLineAsked')}` : null}
                  {role?.usual
                    ? `: ${t('wornUsual', { line: words.line(role.usual) })}`
                    : gives && `: ${gives}`}
                </small>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** What to look for, with how much each line gives in damage and in defence by itself. */
function ToSeek(props: {
  cell: WornCell | null
  wishes: readonly Poe2PieceWish[]
  known: Known
}): React.JSX.Element | null {
  const { cell, wishes, known } = props
  const { texts, words } = known
  const { t, n } = texts
  const worn = cell ? linesOf(cell.item) : []
  const share = (by: number): React.ReactNode => {
    const percent = by * 100
    return Math.abs(percent) < 0.5 ? (
      '–'
    ) : (
      <Change turn={by > 0 ? 'better' : 'worse'}>
        {n(Math.abs(percent), Math.abs(percent) < 10 ? 1 : 0)}%
      </Change>
    )
  }
  const hasBoth = wishes.every(({ both }) => both)
  return wishes.length === 0 ? null : (
    <section className="wn-seek">
      <h3>{t('improveLook')}</h3>
      <table aria-label={t('improveLook')}>
        <thead>
          <tr>
            <td />
            {hasBoth ? (
              <>
                <th scope="col">{t('wornDamage')}</th>
                <th scope="col">{t('wornDefence')}</th>
              </>
            ) : (
              <th scope="col">{t('wornGives')}</th>
            )}
          </tr>
        </thead>
        <tbody>
          {wishes.map((wish, at) => {
            const [look] = lookLines([{ ...wish, lines: words.lines(wish.lines) }], worn, texts)
            const wanted = look ? `${look.name}: ${look.wanted}` : words.lines(wish.lines).join(' ')
            const more = wish.gain.is === 'share' ? null : moreWords(wish.gain, wanted, known)
            return (
              <tr key={at}>
                <th scope="row">
                  {wanted}
                  {more ? <small>{more}</small> : null}
                </th>
                {wish.both && hasBoth ? (
                  <>
                    <td>{share(wish.both.damage)}</td>
                    <td>{share(wish.both.defence)}</td>
                  </>
                ) : (
                  <td>
                    <Change turn="better">{givesWords(wish.gain, known)}</Change>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p>{t('wornEach')}</p>
    </section>
  )
}

function IsBare({ slot }: { slot: OwnSlot }): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="wn-acts">
      <Button onClick={() => void sayBare([slot])}>{t('foundIsBare')}</Button>
    </div>
  )
}

/** The chosen place: its piece as it is today, and what to look for in another. */
export function PieceBeside(props: {
  cell: WornCell | null
  /** What the step asks for, which may be less than all the piece could have. */
  wishes?: readonly Poe2PieceWish[]
  search?: TradeQuery
  known: Known
  /** What the damage lacks is the weapon, which the person can copy. */
  lacksWeapon: boolean
  /** The title is already of this piece. */
  isStep: boolean
}): React.JSX.Element {
  const { cell, known, isStep } = props
  const { t } = useText()
  const wishes = props.wishes ?? cell?.report?.wishes ?? []
  const search = props.search ?? cell?.report?.search ?? null
  const socket = cell ? socketOf(cell.slot) : null
  return (
    <>
      {cell ? (
        <div className="wn-one" data-verdict={cell.verdict}>
          <span className="wn-picture" onLoadCapture={keepSquares}>
            <CellFigure cell={cell} />
          </span>
          <div>
            {isStep ? <h3>{cell.item.name ?? cell.item.slotName}</h3> : null}
            <b>
              <Icon name={VERDICT[cell.verdict].icon} inherit size={16} />
              {cell.why.is === 'ask' || cell.why.is === 'stopped'
                ? t('wornNotYet')
                : t(VERDICT[cell.verdict].word)}
            </b>
            <p>{whyWords(cell.why, known)}</p>
            {cell.why.is === 'without-damage' ? (
              <p>{t(props.lacksWeapon ? 'wornDamageWeapon' : 'wornDamageHow')}</p>
            ) : null}
            {cell.report && cell.slot.endsWith('Swap') && !cell.report.idle ? (
              <p>{t('wornSecondSet')}</p>
            ) : null}
          </div>
        </div>
      ) : null}
      {cell?.verdict === 'unseen' && isOwnSlot(cell.slot) ? <IsBare slot={cell.slot} /> : null}
      {search ? (
        <div className="wn-acts">
          <Button kind="main" onClick={() => void openTrade(search)}>
            {t('foundSearch')}
          </Button>
          <small>{t('improvePriceSite')}</small>
        </div>
      ) : socket !== null ? (
        <div className="wn-acts">
          <Button onClick={() => goToChecked({ targets: ['tree'], point: socket })}>
            {t('foundOnTree')}
          </Button>
        </div>
      ) : null}
      {cell && cell.item.name !== null ? <Today cell={cell} known={known} /> : null}
      <ToSeek cell={cell} wishes={wishes} known={known} />
    </>
  )
}
