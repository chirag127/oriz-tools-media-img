import { describe, expect, it, vi } from 'vitest'

vi.mock('@vite-pwa/astro', () => ({
  AstroPWAIntegration: (options: unknown) => ({ name: 'test-pwa', options }),
}))

import config from '../astro.config.mjs'

const integration = config.integrations!.find((item: { name: string }) => item.name === 'test-pwa') as any
const workbox = integration.options.workbox
const runtime = workbox.runtimeCaching[0].urlPattern

// Workbox NavigationRoute matches pathname + search, with denylist precedence.
function routes(href: string) {
  const url = new URL(href, 'https://oriz.in')
  const target = url.pathname + url.search
  return {
    fallback: workbox.navigateFallbackAllowlist.some((pattern: RegExp) => pattern.test(target))
      && !workbox.navigateFallbackDenylist.some((pattern: RegExp) => pattern.test(target)),
    runtime: runtime({ url }),
  }
}

vi.stubGlobal('self', { location: { origin: 'https://oriz.in' } })

describe('Image worker redirect boundaries', () => {
  for (const slug of ['qr', 'alt-text', 'ai-generate', 'compress']) {
    for (const suffix of ['', '/']) {
      for (const query of ['', '?source=legacy&next=%2Fa%3Fb']) {
        const path = `/apps/images/${slug}${suffix}${query}`
        it(`leaves ${path} to the network`, () => {
          expect(routes(path)).toEqual({ fallback: false, runtime: false })
        })
      }
    }
  }

  it.each([
    ['/apps/images/', true, true],
    ['/apps/images/?view=editor', true, true],
    ['/apps/images/editor/', true, true],
    ['/apps/images/qr-code', true, true],
    ['/apps/images/qr/more', true, true],
    ['/apps/images/compress-image/', true, true],
    ['/apps/images/THIRD_PARTY_NOTICES.txt?view=1', false, true],
    ['/apps/images/icons/icon-192.png', true, true],
    ['/apps/images/api/v1', false, false],
    ['/apps/images/.well-known/assetlinks.json', false, false],
    ['/apps/qr/', false, false],
    ['https://elsewhere.invalid/apps/images/editor/', true, false],
  ])('preserves other path %s', (path, fallback, runtimeMatch) => {
    expect(routes(path)).toEqual({ fallback, runtime: runtimeMatch })
  })
})
