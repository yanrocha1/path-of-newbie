import { app, BrowserWindow, ipcMain, utilityProcess } from 'electron'
import { isPoe2TreeVersion, type Poe2TreeVersion } from '../../../shared/poe2/build'
import {
  POE2_ENGINE_CHANNELS,
  type Poe2CalculatedStats,
  type Poe2CheckUp,
  type Poe2GemGain,
  type Poe2ItemSwapParams,
  type Poe2NodeSwapParams,
  type Poe2PhaseCalculationResult,
  type Poe2PhaseReading,
  type Poe2PhaseSelection,
  type Poe2PieceWishesRequest
} from '../../../shared/poe2/engine'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import type { Poe2BuildStore } from '../build/build-store'
import { createElectronUtilityProcessSpawner } from './pob-engine-process'
import { PobEngineService } from './pob-engine-service'

const ALLOWED_SLOTS: ReadonlySet<string> = new Set([
  'Weapon 1',
  'Weapon 2',
  'Weapon 1 Swap',
  'Weapon 2 Swap',
  'Helmet',
  'Body Armour',
  'Gloves',
  'Boots',
  'Belt',
  'Amulet',
  'Ring 1',
  'Ring 2',
  'Flask 1',
  'Flask 2',
  'Charm 1',
  'Charm 2',
  'Charm 3'
])

const PHASE_KEYS: ReadonlySet<string> = new Set([
  'spec',
  'itemSet',
  'weaponSet',
  'skillSet',
  'configSet',
  'level',
  'mainSocketGroup'
])

const MAX_ITEM_RAW_CHARS = 4096

function assertAppRenderer(sender: Electron.WebContents): void {
  if (!isOrcaAppWindowRenderer(sender)) {
    throw new Error('Unauthorized renderer for PoE 2 engine IPC')
  }
}

function broadcastPoe2EngineChanged(result: Poe2PhaseCalculationResult): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send(POE2_ENGINE_CHANNELS.changed, result)
    }
  }
}

function boundedInt(value: unknown, min: number, max: number): number | undefined {
  if (value === undefined) {
    return undefined
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new Error('Invalid numeric parameter for PoE 2 engine')
  }
  return value
}

/** Validates phase selection from renderer: only known bounded integer keys, never paths or code. */
export function validatePhaseSelectionInput(raw: unknown): Poe2PhaseSelection {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid phase selection')
  }
  const obj = raw as Record<string, unknown>
  for (const key of Object.keys(obj)) {
    if (!PHASE_KEYS.has(key)) {
      throw new Error(`Unknown phase selection key: ${key}`)
    }
  }
  const weaponSet = boundedInt(obj.weaponSet, 1, 2)
  return {
    ...(obj.spec !== undefined ? { spec: boundedInt(obj.spec, 1, 100) } : {}),
    ...(obj.itemSet !== undefined ? { itemSet: boundedInt(obj.itemSet, 1, 100) } : {}),
    ...(weaponSet !== undefined ? { weaponSet: weaponSet as 1 | 2 } : {}),
    ...(obj.skillSet !== undefined ? { skillSet: boundedInt(obj.skillSet, 1, 100) } : {}),
    ...(obj.configSet !== undefined ? { configSet: boundedInt(obj.configSet, 1, 100) } : {}),
    ...(obj.level !== undefined ? { level: boundedInt(obj.level, 1, 100) } : {}),
    ...(obj.mainSocketGroup !== undefined
      ? { mainSocketGroup: boundedInt(obj.mainSocketGroup, 1, 100) }
      : {})
  }
}

/** Validates item swap from renderer: closed slot allowlist, bounded itemId, bounded plain item text. */
export function validateItemSwapInput(raw: unknown): Poe2ItemSwapParams {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid item swap payload')
  }
  const obj = raw as Record<string, unknown>
  if (typeof obj.slot !== 'string' || !ALLOWED_SLOTS.has(obj.slot)) {
    throw new Error('Invalid equipment slot')
  }
  const itemId = boundedInt(obj.itemId, 0, 10_000)
  let rawItem: string | undefined
  if (obj.raw !== undefined) {
    if (
      typeof obj.raw !== 'string' ||
      obj.raw.length > MAX_ITEM_RAW_CHARS ||
      obj.raw.includes('\0')
    ) {
      throw new Error('Invalid raw item text')
    }
    rawItem = obj.raw
  }
  if (itemId === undefined && rawItem === undefined) {
    throw new Error('Either itemId or raw item text is required')
  }
  return {
    slot: obj.slot,
    ...(itemId !== undefined ? { itemId } : {}),
    ...(rawItem !== undefined ? { raw: rawItem } : {})
  }
}

/** Validates the question about one piece: closed slot allowlist and a level the game has. */
export function validatePieceWishesInput(raw: unknown): Poe2PieceWishesRequest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid piece question')
  }
  const { slot, level: asked, ...rest } = raw as Record<string, unknown>
  const level = boundedInt(asked, 1, 100)
  if (typeof slot !== 'string' || !ALLOWED_SLOTS.has(slot)) {
    throw new Error('Invalid equipment slot')
  }
  if (level === undefined || Object.keys(rest).length > 0) {
    throw new Error('Invalid piece question')
  }
  return { slot, level }
}

/** Validates passive node swap from renderer: bounded nodeId and closed action. */
export function validateNodeSwapInput(raw: unknown): Poe2NodeSwapParams {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid node swap payload')
  }
  const obj = raw as Record<string, unknown>
  const nodeId = boundedInt(obj.nodeId, 1, 100_000)
  if (nodeId === undefined || (obj.action !== 'alloc' && obj.action !== 'dealloc')) {
    throw new Error('Invalid nodeId or action')
  }
  return { nodeId, action: obj.action }
}

/** Validates tree version from renderer strictly against closed POE2_TREE_VERSIONS. */
export function validateTreeVersionInput(raw: unknown): Poe2TreeVersion {
  if (typeof raw !== 'string' || !isPoe2TreeVersion(raw)) {
    throw new Error('Invalid passive tree version')
  }
  return raw
}

/** Registers main-process IPC for the PoB2 utilityProcess calculation engine and compact tree data. */
export function registerPoe2EngineHandlers(buildStore: Poe2BuildStore): PobEngineService {
  const service = new PobEngineService({
    buildStore,
    spawnProcess: createElectronUtilityProcessSpawner(utilityProcess),
    onChanged: broadcastPoe2EngineChanged
  })

  ipcMain.handle(
    POE2_ENGINE_CHANNELS.getCalculated,
    (event): Promise<Poe2PhaseCalculationResult> => {
      assertAppRenderer(event.sender)
      return service.getCalculated()
    }
  )

  ipcMain.handle(
    POE2_ENGINE_CHANNELS.selectPhase,
    (event, raw: unknown): Promise<Poe2PhaseCalculationResult> => {
      assertAppRenderer(event.sender)
      return service.selectPhase(validatePhaseSelectionInput(raw))
    }
  )

  ipcMain.handle(
    POE2_ENGINE_CHANNELS.numbersAt,
    (event, raw: unknown): Promise<Poe2PhaseReading<Poe2CalculatedStats>> => {
      assertAppRenderer(event.sender)
      return service.readings.numbersAt(validatePhaseSelectionInput(raw))
    }
  )

  ipcMain.handle(
    POE2_ENGINE_CHANNELS.swapItem,
    (event, raw: unknown): Promise<Poe2PhaseCalculationResult> => {
      assertAppRenderer(event.sender)
      return service.swapItem(validateItemSwapInput(raw))
    }
  )

  ipcMain.handle(
    POE2_ENGINE_CHANNELS.swapNode,
    (event, raw: unknown): Promise<Poe2PhaseCalculationResult> => {
      assertAppRenderer(event.sender)
      return service.swapNode(validateNodeSwapInput(raw))
    }
  )

  ipcMain.handle(POE2_ENGINE_CHANNELS.undo, (event): Promise<Poe2PhaseCalculationResult> => {
    assertAppRenderer(event.sender)
    return service.undo()
  })

  ipcMain.handle(
    POE2_ENGINE_CHANNELS.checkUp,
    (event, ...given: unknown[]): Promise<Poe2PhaseReading<Poe2CheckUp>> => {
      assertAppRenderer(event.sender)
      if (given.length > 0) {
        throw new Error('The PoE 2 check-up takes nothing')
      }
      return service.readings.checkUp()
    }
  )

  let lastGains: AbortController | null = null
  ipcMain.handle(
    POE2_ENGINE_CHANNELS.gemGains,
    (event, ...given: unknown[]): Promise<Poe2PhaseReading<readonly Poe2GemGain[]>> => {
      assertAppRenderer(event.sender)
      if (given.length > 0) {
        throw new Error('The PoE 2 gem gains take nothing')
      }
      lastGains?.abort()
      lastGains = new AbortController()
      return service.readings.gemGains(lastGains.signal)
    }
  )

  ipcMain.handle(POE2_ENGINE_CHANNELS.stopGemGains, (event): void => {
    assertAppRenderer(event.sender)
    lastGains?.abort()
  })

  ipcMain.handle(
    POE2_ENGINE_CHANNELS.getTreeData,
    (event, rawVersion: unknown): Promise<Poe2CompactTree | null> => {
      assertAppRenderer(event.sender)
      return service.getTreeData(validateTreeVersionInput(rawVersion))
    }
  )

  app.once('will-quit', () => {
    void service.close()
  })

  return service
}
