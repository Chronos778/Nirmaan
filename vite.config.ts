import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: { setupFiles: ['src/setup.test-env.ts'], include: ['src/**/*.test.ts', 'server/**/*.test.js'] },
})
