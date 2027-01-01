import { app } from 'electron'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DEFAULT_MINI,
  DEFAULT_OVER,
  readMiniSettings,
  readOverSettings,
  type MiniSettings,
  type OverSettings
} from '../../../shared/poe2/windows/windows-state'
import {
  DEFAULT_PANEL,
  readPanelSettings,
  type PanelSettings
} from '../../../shared/poe2/windows/panel'
import {
  DEFAULT_WHOLE,
  readWholeSettings,
  type WholeSettings
} from '../../../shared/poe2/windows/whole'
import { putInPlace, readText } from '../saved-data/held-files'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'

const FILE = 'poe2-windows.json'

export type SavedWindows = {
  mini: MiniSettings
  miniBounds: WindowRect | null
  secondBounds: WindowRect | null
  secondMaximized: boolean
  /** The conversation beside the panel, on the second screen. */
  secondChat: boolean
  over: OverSettings
  panel: PanelSettings
  whole: WholeSettings
  /** When the app last said that the game hides the answer. */
  hiddenToldAt: number | null
  language: 'pt' | 'en'
}

let saved: SavedWindows = {
  mini: DEFAULT_MINI,
  miniBounds: null,
  secondBounds: null,
  secondMaximized: false,
  secondChat: false,
  over: DEFAULT_OVER,
  panel: DEFAULT_PANEL,
  whole: DEFAULT_WHOLE,
  hiddenToldAt: null,
  language: 'pt'
}
let loading: Promise<void> | null = null
let writing: Promise<void> = Promise.resolve()

function readRect(raw: unknown): WindowRect | null {
  const from = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const [x, y, width, height] = [from.x, from.y, from.width, from.height].map((value) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null
  )
  return x == null || y == null || !width || !height ? null : { x, y, width, height }
}

async function read(): Promise<void> {
  try {
    const parsed: unknown = JSON.parse(await readText(join(app.getPath('userData'), FILE)))
    const raw = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>
    saved = {
      mini: readMiniSettings(raw.mini),
      miniBounds: readRect(raw.miniBounds),
      secondBounds: readRect(raw.secondBounds),
      secondMaximized: raw.secondMaximized === true,
      secondChat: raw.secondChat === true,
      over: readOverSettings(raw.over),
      panel: readPanelSettings(raw.panel),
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

/** How the person left the two windows. */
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

export function saveMini(patch: Partial<MiniSettings>): void {
  saveWindows({ mini: { ...saved.mini, ...patch } })
}
