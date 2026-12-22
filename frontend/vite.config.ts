import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// Same paths as production (see the root vercel.json): the API and case pages belong to FastAPI.
const backend = process.env.API_URL ?? 'http://127.0.0.1:8001'

/** The public address of the site. Set SITE_URL on Vercel when a custom domain is added. */
const SITE_URL = (process.env.SITE_URL ?? 'https://courtroom-of-code.vercel.app').replace(/\/$/, '')

/** Fills in the address, adds the Search Console tag if there is one, and writes robots.txt and the sitemap. */
function seo(): Plugin {
  return {
    name: 'seo',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tags = []
        const verify = process.env.GOOGLE_SITE_VERIFICATION
        if (verify) tags.push({ tag: 'meta', attrs: { name: 'google-site-verification', content: verify }, injectTo: 'head' as const })
        return { html: html.replaceAll('%SITE_URL%', SITE_URL), tags }
      },
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        // Shared cases are kept out of search with a noindex tag instead, because blocking them here
        // would also stop LinkedIn and WhatsApp from fetching the link preview.
        source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${SITE_URL}/</loc>\n    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>\n  </url>\n</urlset>\n`,
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), seo()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5174, strictPort: true, proxy: { '/api': backend, '/c/': backend } },
  test: {
    environment: 'jsdom',
    globals: true,
    // On some Windows setups the default pools lose track of the test runner ("failed to find the
    // runner") and report no tests at all. This pool runs each file in its own isolated context.
    pool: 'vmThreads',
    setupFiles: ['./src/test-setup.ts'],
  },
})
