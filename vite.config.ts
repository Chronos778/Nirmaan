import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { changesApi } from './server/changes.js'

/** The server that shows the app also keeps the shared list, so there is nothing else to start. */
function sharedChanges(): Plugin {
  const api = changesApi(`${import.meta.dirname}/changes.json`)
  const use = (server: { middlewares: { use: (path: string, handler: typeof api) => unknown } }) => { server.middlewares.use('/api/changes', api) }
  return { name: 'shared-changes', configureServer: use, configurePreviewServer: use }
}

export default defineConfig({ plugins: [react(), sharedChanges()] })
