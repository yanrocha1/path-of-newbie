import { app, screen } from 'electron'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DEFAULT_OVER,
  readOverSettings,
  type OverSettings
} from '../../../shared/poe2/windows/windows-state'
import { DEFAULT_PANEL, type PanelSettings } from '../../../shared/poe2/windows/panel'
import type { PanelKept } from '../../../shared/poe2/windows/panel-place'
import { readRect, readSavedPanel } from '../../../shared/poe2/windows/panel-saved'
import {
  DEFAULT_WHOLE,
  readWholeSettings,
  type WholeSettings
} from '../../../shared/poe2/windows/whole'
import { putInPlace, readText } from '../saved-data/held-files'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'

const FILE = 'poe2-windows.json'

export type SavedWindows = {
  secondBounds: WindowRect | null
  secondMaximized: boolean
  /** The conversation beside the panel, on the second screen. */
  secondChat: boolean
  over: OverSettings
  panel: PanelSettings
  /** Null until the person moves it. */
  panelPlace: PanelKept | null
  whole: WholeSettings
  /** When the app last said that the game hides the answer. */
  hiddenToldAt: number | null
  language: 'pt' | 'en'
}

let saved: SavedWindows = {
  secondBounds: null,
  secondMaximized: false,
  secondChat: false,
  over: DEFAULT_OVER,
  panel: DEFAULT_PANEL,
  panelPlace: null,
  whole: DEFAULT_WHOLE,
  hiddenToldAt: null,
  language: 'pt'
}
let loading: Promise<void> | null = null
let writing: Promise<void> = Promise.resolve()

async function read(): Promise<void> {
  try {
    const parsed: unknown = JSON.parse(await readText(join(app.getPath('userData'), FILE)))
    const raw = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>
    saved = {
      secondBounds: readRect(raw.secondBounds),
      secondMaximized: raw.secondMaximized === true,
      secondChat: raw.secondChat === true,
      over: readOverSettings(raw.over),
      ...readSavedPanel(raw, (place) => screen.getDisplayMatching(place).bounds),
      whole: readWholeSettings(raw.whole),
      hiddenToldAt: Number.isFinite(raw.hiddenToldAt) ? Number(raw.hiddenToldAt) : null,
      language: raw.language === 'en' ? 'en' : 'pt'
    }
  } catch {
    // First run, or a damaged file: both start from the defaults.
  }
}

export function loadSavedWindows(): Promise<void> {
  loading ??= read()
  return loading
}

/** How the person left the windows. */
export function savedWindows(): SavedWindows {
  return saved
}

export function saveWindows(patch: Partial<SavedWindows>): void {
  saved = { ...saved, ...patch }
  const path = join(app.getPath('userData'), FILE)
  writing = writing
    .then(async () => {
      await writeFile(`${path}.tmp`, JSON.stringify(saved, null, 2))
      await putInPlace(`${path}.tmp`, path)
    })
    .catch((error: unknown) => {
      // The windows keep working; only the next start forgets this.
      console.error('[poe2] the windows were not saved', error)
    })
}
