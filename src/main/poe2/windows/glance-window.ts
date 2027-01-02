import { app, BrowserWindow, type BrowserWindowConstructorOptions } from 'electron'
import { dirname, isAbsolute, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { resolveMainBundleDir } from '../../worker-threads/worker-thread-entry-path'
import { desktopRendererHtmlPath } from '../../window/desktop-bundle-paths'
import { isRendererDocumentNavigation } from '../../window/security/renderer-document-navigation'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import { isBackgroundLaunch } from '../../window/activation/foreground-activation-policy'
import { noteSmallWindow } from './small-windows'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'

/** Over the game, `over` is the answer to a copied item, for some seconds, `panel` what the person opens to
 *  see what to do now, `whole` the search they make there, and `news` what is said once. */
export type GlanceKind = 'second' | 'over' | 'panel' | 'whole' | 'news'

/** Only the page itself and what was built with it. A shared folder on the network has a host. */
function isPageFile(url: string, page: string): boolean {
  let path: string
  try {
    const { protocol, host, pathname } = new URL(url)
    if (protocol !== 'file:' || host || pathname.startsWith('//')) {
      return false
    }
    path = fileURLToPath(`file://${pathname}`)
  } catch {
    // Not the address of a file here.
    return false
  }
  const inAssets = relative(join(dirname(page), 'assets'), path)
  return (
    relative(page, path) === '' ||
    (inAssets !== '' && !isAbsolute(inAssets) && inAssets.split(sep)[0] !== '..')
  )
}

/** Our own page's files, and nothing else on this computer or the internet. */
export function isOwnRequest(url: string, devServer: string | undefined, page: string): boolean {
  if (/^(?:data|blob|devtools):/.test(url)) {
    return true
  }
  if (!devServer) {
    return isPageFile(url, page)
  }
  // In development the page and its live updates come from our own server.
  return URL.canParse(url) && new URL(url).host === new URL(devServer).host
}

/** An ordinary window with our own small page. It has only the preload of `poe2-glance.ts`, opens
 *  no link and may use no device. */
export function createGlanceWindow(
  kind: GlanceKind,
  options: BrowserWindowConstructorOptions
): BrowserWindow {
  const window = new BrowserWindow({
    backgroundColor: '#151312',
    ...options,
    title: POE2_APP_IDENTITY.displayName,
    show: false,
    webPreferences: {
      preload: join(resolveMainBundleDir(__dirname), 'poe2-glance-preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: false,
      partition: 'poe2-glance'
    }
  })
  window.removeMenu()
  const { webContents } = window
  noteSmallWindow(webContents)
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  webContents.on('will-navigate', (event, url) => {
    // It may only load itself again.
    if (!isRendererDocumentNavigation(webContents.getURL(), url)) {
      event.preventDefault()
    }
  })
  webContents.session.setPermissionRequestHandler((_contents, _permission, reply) => reply(false))
  webContents.session.setPermissionCheckHandler(() => false)
  const page = desktopRendererHtmlPath('glance.html')
  const devServer = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL
  webContents.session.webRequest.onBeforeRequest(({ url }, reply) =>
    reply({ cancel: !isOwnRequest(url, devServer, page) })
  )
  window.on('page-title-updated', (event) => event.preventDefault())
  if (devServer) {
    void window.loadURL(`${devServer}/glance.html#${kind}`)
  } else {
    void window.loadFile(page, { hash: kind })
  }
  return window
}

/** Tells where the window was left: after it stops moving, and once more as it closes. */
export function rememberPlace(
  window: BrowserWindow,
  save: (bounds: WindowRect, maximized: boolean) => void
): void {
  let timer: ReturnType<typeof setTimeout> | null = null
  const saveNow = (): void => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (!window.isDestroyed() && !window.isMinimized()) {
      save(window.getNormalBounds(), window.isMaximized())
    }
  }
  const saveSoon = (): void => {
    if (timer) {
      clearTimeout(timer)
    }
    timer = setTimeout(saveNow, 500)
  }
  window.on('move', saveSoon)
  window.on('resize', saveSoon)
  window.on('close', () => {
    if (timer) {
      saveNow()
    }
  })
  window.on('closed', () => {
    if (timer) {
      clearTimeout(timer)
    }
  })
}

/** The person asked for the app's own window. */
export function showApp(): void {
  const window = getTrustedUIRendererWindow()
  if (window && !isBackgroundLaunch()) {
    if (window.isMinimized()) {
      window.restore()
    }
    window.show()
    window.focus()
  }
}
