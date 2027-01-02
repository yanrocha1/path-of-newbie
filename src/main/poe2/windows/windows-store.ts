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
import { isPanelKeyNew, readRect, readSavedPanel } from '../../../shared/poe2/windows/panel-saved'
import {
  DEFAULT_WHOLE,
  readWholeSettings,
  type WholeSettings
} from '../../../shared/poe2/windows/whole'
import { isMissing, putInPlace, readText } from '../saved-data/held-files'
import { listCopies } from '../saved-data/safe-copies'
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
  /** They opened it with another key before, and were not told of this one. */
  isPanelKeyNew: boolean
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
  isPanelKeyNew: false,
  whole: DEFAULT_WHOLE,
  hiddenToldAt: null,
  language: 'pt'
}
let loading: Promise<void> | null = null
let writing: Promise<void> = Promise.resolve()

/** 0.16 wrote no file for who changed nothing: a copy made by an update tells them from who is new. */
async function readRaw(): Promise<unknown> {
  const folder = app.getPath('userData')
  try {
    return JSON.parse(await readText(join(folder, FILE)))
  } catch (error) {
    if (!isMissing(error)) {
      throw error
    }
    return (await listCopies(folder)).length > 0 ? {} : { panelPlace: null }
  }
}

async function read(): Promise<void> {
  try {
    const parsed = await readRaw()
    const raw = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>
    const ofPanel = readSavedPanel(raw, (place) => screen.getDisplayMatching(place).bounds)
    saved = {
      secondBounds: readRect(raw.secondBounds),
      secondMaximized: raw.secondMaximized === true,
      secondChat: raw.secondChat === true,
      over: readOverSettings(raw.over),
      ...ofPanel,
      isPanelKeyNew: isPanelKeyNew(raw, ofPanel.panel),
      whole: readWholeSettings(raw.whole),
      hiddenToldAt: Number.isFinite(raw.hiddenToldAt) ? Number(raw.hiddenToldAt) : null,
      language: raw.language === 'en' ? 'en' : 'pt'
    }
    if (!('isPanelKeyNew' in raw)) {
      saveWindows({})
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
