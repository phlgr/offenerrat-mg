import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves the site under /<repo>/; set BASE_PATH=/ratsmonitor-mg/ for that build
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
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
