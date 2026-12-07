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
      // every page is rendered to static HTML at build time; the crawler follows links from "/",
      // which reaches /mitglieder and from there every member and Fraktion page
      prerender: { enabled: true, crawlLinks: true, failOnError: true },
    }),
    react(), // must come after tanstackStart()
  ],
})
