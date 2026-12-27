import { resolve } from 'node:path'
import { mergeConfig } from 'vite'
import fixtures from '../../config/vite.fixtures.config.ts'

// Built once and kept by the browser: from the sources every page takes ten times longer.
export default mergeConfig(fixtures, {
  logLevel: 'error',
  build: { outDir: resolve('.cache/fixtures/room'), emptyOutDir: true },
  preview: {
    host: '127.0.0.1',
    port: 5198,
    strictPort: true,
    headers: { 'Cache-Control': 'max-age=3600' }
  }
})
