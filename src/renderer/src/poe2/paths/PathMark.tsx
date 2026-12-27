import { useState } from 'react'
import { Check, ChevronDown, Split, Undo2 } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { backToOriginal, followPath, usePathInUse, usePaths, type NotFollowed } from './path-store'
import { pathTitle, sinceSaid } from './path-words'
import '../styles/poe2-paths.css'

/** Which path every screen goes by, the way to another and back to the original. A build with no
 *  path but its own shows nothing. */
export function PathMark(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const inUse = usePathInUse()
  const paths = usePaths((state) => state.paths)
  const isReading = useBuild((state) => state.reading)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState<NotFollowed | null>(null)
  if (!isBuild || !inUse) {
    return null
  }
  const { build, path } = inUse
  const name = pathTitle(text, path)
  const go = async (change: () => Promise<NotFollowed | null>): Promise<void> => {
    setOpen(false)
    setFailed(await change())
  }
  const label = t('pathInUse', { name })
  return (
    <span className="path-mark" data-own={path.kind !== 'original' || undefined}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={label} title={label} disabled={isReading}>
            <Split size={14} aria-hidden />
            <span>{name}</span>
            <ChevronDown size={14} aria-hidden />
          </button>
        </PopoverTrigger>
        {/* Out of the screens, so it takes the app's look by itself. */}
        <PopoverContent
          align="start"
          data-activity-portal-container=""
          className="path-menu-box scrollbar-sleek max-h-80 w-80 overflow-auto p-2"
        >
          <ul className="path-menu" aria-label={t('paths')}>
            {paths.map((one) => (
              <li key={one.id}>
                <button
                  type="button"
                  className="poe2-menu-row"
                  aria-current={one.current || undefined}
                  disabled={one.current || isReading}
                  onClick={() => void go(() => followPath(build, one.id))}
                >
                  <span>
                    <b>{pathTitle(text, one)}</b>
                    {one.since ? <small>{sinceSaid(text, one.since)}</small> : null}
                  </span>
                  {one.current ? (
                    <small className="in-use">
                      <Check size={14} aria-hidden />
                      {t('setInUse')}
                    </small>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
      {path.kind === 'original' ? null : (
        <button
          type="button"
          aria-label={t('pathBack')}
          title={t('pathBack')}
          disabled={isReading}
          onClick={() => void go(() => backToOriginal(build))}
        >
          <Undo2 size={14} aria-hidden />
        </button>
      )}
      {failed ? <small role="alert">{t(failed)}</small> : null}
    </span>
  )
}
