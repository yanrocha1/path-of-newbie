import { defineConfig } from 'vitest/config'

/** Only by its own command: node config/scripts/poe2/prova-grande.mjs. No check of the project runs it. */
export default defineConfig({
  test: {
    include: ['src/main/poe2/trade-value/wide-proof/*.proof.ts'],
    env: { ORCA_BACKGROUND_LAUNCH: '1' }
  }
})
