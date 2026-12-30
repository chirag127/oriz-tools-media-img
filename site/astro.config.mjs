// @ts-check
import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import { AstroPWAIntegration as AstroPWA } from '@vite-pwa/astro'
import tailwindcss from '@tailwindcss/vite'

// https://astro.build
export default defineConfig({
  site: 'https://oriz.in',
  base: '/apps/images/',
  trailingSlash: 'always',
  output: 'static',
  integrations: [
    react(),
    sitemap(),
    AstroPWA({
      registerType: 'autoUpdate',
      scope: '/apps/images/',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'oriz Image',
        short_name: 'Image',
        id: '/apps/images/',
        start_url: '/apps/images/',
        scope: '/apps/images/',
        display: 'standalone',
        orientation: 'any',
        lang: 'en',
        dir: 'ltr',
        categories: ['productivity'],
        description:
          'Resize, crop, compress, convert and strip EXIF from images — 100% in your browser.',
        background_color: '#ffffff',
        theme_color: '#171717',
        icons: [
          { src: '/apps/images/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/apps/images/icons/icon-256.png', sizes: '256x256', type: 'image/png', purpose: 'any' },
          { src: '/apps/images/icons/icon-384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
          { src: '/apps/images/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/apps/images/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/apps/images/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
        screenshots: [
          {
            src: '/apps/images/screenshots/desktop.png',
            sizes: '1280x800',
            type: 'image/png',
            form_factor: 'wide',
            label: 'oriz Image darkroom studio — desktop',
          },
          {
            src: '/apps/images/screenshots/mobile.png',
            sizes: '412x915',
            type: 'image/png',
            label: 'oriz Image darkroom studio — mobile',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff,woff2}', 'THIRD_PARTY_NOTICES.txt'],
        navigateFallback: '/apps/images/',
        navigateFallbackAllowlist: [/^\/apps\/images\//],
        // These exact legacy paths are redirected by the composite host, not the app.
        navigateFallbackDenylist: [/^\/apps\/images\/(?:api|\.well-known)(?:[/?]|$)/, /^\/apps\/images\/THIRD_PARTY_NOTICES\.txt(?:[?]|$)/, /^\/apps\/images\/(?:qr|alt-text|ai-generate|compress)\/?(?:\?|$)/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === self.location.origin
              && url.pathname.startsWith('/apps/images/')
              && !/^\/apps\/images\/(?:api|\.well-known)(?:\/|$)/.test(url.pathname)
              && !/^\/apps\/images\/(?:qr|alt-text|ai-generate|compress)\/?$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'oriz-app-images-runtime',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
})
