import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  server: { port: 5180 },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  plugins: [
    tailwindcss(),
    tanstackStart({
      prerender: {
        enabled: true,
        crawlLinks: true,
        failOnError: true,
        // A query string is the same page. The crawler also appends a slash to it, and since filters are retained on
        // every link, following one yields ever longer URLs and the build never ends.
        filter: page => !page.path.includes('?'),
      },
    }),
    react(), // must come after tanstackStart()
  ],
})
