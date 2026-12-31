import { useState } from 'react'
import {
  MASTERS,
  masters,
  masterToOpen,
  nextOption,
  orderOf,
  REFUSED,
  STRONG,
  type Master,
  type MasterId,
  type MasterOption
} from '../../../../../shared/poe2/atlas-masters/atlas-masters'
import { MASTER_LINE, OPTION_WHY } from '../../../../../shared/poe2/atlas-masters/masters-words'
import { useText } from '../../i18n/use-text'
import { MapRoom } from '../../map-room/MapRoom'
import { useEscape } from '../../map-room/use-escape'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { IconButton } from '../../system/Button'
import { Choice } from '../../system/Choice'
import { Progress } from '../../system/Numbers'
import { ScreenTitle } from '../../system/ScreenTitle'
import { emberOf } from '../../system/Titled'
import { AtlasPainting } from '../AtlasPainting'
import { changeAtlas, undoAtlas, useTreeProgress } from '../atlas-progress'
import { MasterSide } from './MasterSide'

type Marks = ReturnType<typeof useTreeProgress>

const withoutKey = (options: Marks['options'], key: number | string): Marks['options'] =>
  Object.fromEntries(Object.entries(options).filter(([one]) => one !== String(key)))

function mark(marks: Marks, { id }: MasterOption, has: boolean): void {
  const placed = marks.placed.filter((one) => one !== id)
  changeAtlas(MASTERS, {
    placed: has ? [...placed, id] : placed,
    ...(Object.hasOwn(marks.options, id) ? { options: withoutKey(marks.options, id) } : {})
  })
}

/** One of the four: a press on the words opens it at the side, and the one at the end marks it. */
function OptionRow(props: {
  option: MasterOption
  number: number
  marks: Marks
  isOpen: boolean
  onOpen: () => void
}): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const { option, number, marks, isOpen, onOpen } = props
  const { id, row, name } = option
  const has = marks.placed.includes(id)
  return (
    <li>
      <button type="button" aria-current={isOpen || undefined} onClick={onOpen}>
        <b>{number}</b>
        <span>
          <strong lang="en">{name.text}</strong>
          <small>{OPTION_WHY[id]?.[language]}</small>
        </span>
        <small>
          {marks.options[id] === REFUSED ? t('mastersWasRefused') : t('mastersRow', { n: row })}
        </small>
      </button>
      <IconButton
        raised
        symbol="accept"
        tip="left"
        chosen={has}
        name={t('mastersMarkOf', { name: name.text })}
        onClick={() => mark(marks, option, !has)}
      />
    </li>
  )
}

function MasterList(props: {
  master: Master
  marks: Marks
  openId: number | undefined
  onOpen: (id: number) => void
}): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const { master, marks, openId, onOpen } = props
  return (
    <div className="ma-list">
      <p>{MASTER_LINE[master.id][language]}</p>
      <ol aria-label={t('mastersList')}>
        {orderOf(master, marks).map((option, at) => (
          <OptionRow
            key={option.id}
            option={option}
            number={at + 1}
            marks={marks}
            isOpen={option.id === openId}
            onOpen={() => onOpen(option.id)}
          />
        ))}
      </ol>
    </div>
  )
}

/** The three masters of the Atlas: the four options worth taking in each, and which comes now. */
export function MastersRoom(props: {
  /** The strip under it: the trees. */
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const marks = useTreeProgress(MASTERS)
  const [shown, setShown] = useState<MasterId>(() => masterToOpen(marks).id)
  const [openId, setOpenId] = useState<number | null>(null)
  const master = masters.find(({ id }) => id === shown) ?? masters[0]!
  const next = nextOption(master, marks)
  const order = orderOf(master, marks)
  const open =
    order.find(({ id }) => id === openId) ??
    next?.option ??
    order.find(({ id }) => !marks.placed.includes(id)) ??
    order.at(-1)!
  const had = order.filter(({ id }) => marks.placed.includes(id)).length
  const isWhole = had === order.length
  const [first, last] = emberOf(
    next
      ? next.option.name.text
      : isWhole
        ? t('mastersDone')
        : t('mastersLeft', { n: had, all: order.length })
  )
  useEscape(openId !== null, () => setOpenId(null))
  return (
    <MapRoom
      tallFoot
      picture={<AtlasPainting />}
      map={null}
      words={
        <>
          <div lang={next ? 'en' : undefined}>
            <ScreenTitle
              above={next ? t('mastersNext', { n: next.option.row }) : t('mastersAll')}
              title={first}
              ember={last ?? undefined}
              long
              overPicture
            />
          </div>
          <div className="mr-line">
            <Choice
              label={t('mastersWhich')}
              options={masters.map(({ id, name }) => ({ value: id, name }))}
              value={shown}
              onChange={(id) => {
                setShown(id)
                setOpenId(null)
              }}
            />
            {marks.past.length > 0 ? (
              <IconButton
                raised
                symbol="undo"
                name={t('undo')}
                onClick={() => undoAtlas(MASTERS)}
              />
            ) : null}
          </div>
          <MasterList
            master={master}
            marks={marks}
            openId={openId ?? undefined}
            onOpen={(id) => setOpenId(id === openId ? null : id)}
          />
        </>
      }
      side={
        <MasterSide
          key={master.id}
          master={master}
          option={open}
          next={next}
          has={marks.placed.includes(open.id)}
          isRefused={marks.options[open.id] === REFUSED}
          onMark={(has) => {
            mark(marks, open, has)
            setOpenId(null)
          }}
          onRefused={() => {
            changeAtlas(MASTERS, { options: { ...marks.options, [open.id]: REFUSED } })
            setOpenId(null)
          }}
          onNext={() => setOpenId(null)}
          isStrong={marks.options[master.id] === STRONG}
          onStrong={(on) => {
            const { options } = marks
            changeAtlas(MASTERS, {
              options: on ? { ...options, [master.id]: STRONG } : withoutKey(options, master.id)
            })
          }}
        />
      }
      sideFoot={
        <>
          <Progress
            done={t('atlasCount', { n: had, total: order.length })}
            missing={master.name}
            value={had}
            of={order.length}
          />
          <p className="mr-quiet">
            {t('mastersOwnMark')} {t('mastersSource')}
          </p>
        </>
      }
      foot={props.children}
    />
  )
}
