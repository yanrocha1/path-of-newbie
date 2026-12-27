import { Shirt } from 'lucide-react'
import { classOfBuild, buildOf } from '../../../../shared/poe2/live'
import { artName } from '../art/class-art'
import { keptName, usedText } from '../build/kept-words'
import { useKeptBuilds } from '../build/kept-builds'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { wordsOfAll } from '../live/live-words'
import { OptionRow, RowIcon } from '../settings/rows'

const MOST_SHOWN = 6

/** What the app already knows, from the game's log and the builds: no AI was asked. */
export function CharacterRows(): React.JSX.Element {
  const text = useText()
  const { t } = text
  const state = useLive((live) => live.state)
  const kept = useKeptBuilds((builds) => builds.kept)
  const seen = state?.on ? state.characters.filter(({ className }) => className !== null) : []
  const words = wordsOfAll(text, seen)
  const rows =
    seen.length > 0
      ? seen.map((one) => {
          const who = buildOf(one, kept, state?.characters ?? [])
          const when = one.playedAt
            ? t('characterPlayed', { when: usedText(text, Date.parse(one.playedAt)) })
            : null
          return {
            id: one.id,
            name: words.get(one.id) ?? '',
            about: [who.is === 'build' ? keptName(text, who.build) : null, when]
          }
        })
      : kept.map((build) => {
          const className = classOfBuild(build)
          return {
            id: build.id,
            name: [
              className ? artName(className) : build.className,
              build.level === null ? null : t('level', { n: build.level })
            ]
              .filter(Boolean)
              .join(' · '),
            about: [
              keptName(text, build),
              t('characterUsed', { when: usedText(text, build.usedAt) })
            ]
          }
        })
  return rows.length === 0 ? (
    <p data-settings-row="" className="py-3 text-settings-detail text-muted-foreground">
      {t('charactersNone')}
    </p>
  ) : (
    <>
      {rows.slice(0, MOST_SHOWN).map(({ id, name, about }) => (
        <OptionRow
          key={id}
          icon={<RowIcon icon={Shirt} />}
          label={name}
          text={about.filter(Boolean).join(' · ')}
        />
      ))}
    </>
  )
}
