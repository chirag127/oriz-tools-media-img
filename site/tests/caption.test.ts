import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as OrizAi from '@chirag127/oriz-ai'
import type { LoadedImage } from '../src/lib/canvas'

const offline = vi.hoisted(() => ({
  loadAi: vi.fn(),
  createClient: vi.fn(),
  fetch: vi.fn<typeof fetch>(),
  resize: vi.fn(),
}))

vi.mock('../src/lib/canvas', () => ({ toDataURL: offline.resize }))
vi.mock('@chirag127/oriz-ai', async (importOriginal) => {
  const actual = await importOriginal<typeof OrizAi>()
  offline.loadAi()
  return {
    ...actual,
    createAiClient: () => {
      offline.createClient()
      return actual.createAiClient({
        enabled: Object.fromEntries(actual.PROVIDERS.map(({ id }) => [id, id === 'custom'])),
        keys: { custom: 'offline-fixture' },
        customUrl: 'https://caption.invalid/v1',
        storage: null,
        defaultRetries: 0,
        fetch: offline.fetch,
      })
    },
  }
})

const image: LoadedImage = {
  bitmap: {} as ImageBitmap,
  width: 1200,
  height: 800,
  name: 'red-kite.png',
  type: 'image/png',
  size: 24000,
}
const dataUrl = 'data:image/jpeg;base64,b2ZmbGluZS1pbWFnZQ=='

beforeEach(() => {
  vi.clearAllMocks()
  offline.resize.mockResolvedValue(dataUrl)
  vi.stubGlobal('fetch', vi.fn(() => {
    throw new Error('Live network access is forbidden in caption tests')
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('native AI caption action', () => {
  it('loads AI only on invocation and preserves text plus image through chat.text', async () => {
    // Import inside the test to observe the optional AI module-loading boundary.
    const { generateCaption } = await import('../src/lib/caption')
    expect(offline.loadAi).not.toHaveBeenCalled()
    expect(offline.createClient).not.toHaveBeenCalled()
    expect(offline.resize).not.toHaveBeenCalled()
    expect(offline.fetch).not.toHaveBeenCalled()

    offline.fetch.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: '  A red kite flies above a grassy field.\n' } }],
    }), { headers: { 'content-type': 'application/json' } }))

    const result = await generateCaption(image)

    expect(result).toEqual({ text: 'A red kite flies above a grassy field.', error: '' })
    expect(offline.loadAi).toHaveBeenCalledTimes(1)
    expect(offline.createClient).toHaveBeenCalledTimes(1)
    expect(offline.resize).toHaveBeenCalledWith(image, 512, 'jpeg', 65)
    expect(offline.fetch).toHaveBeenCalledTimes(1)
    const [url, init] = offline.fetch.mock.calls[0]
    expect(url).toBe('https://caption.invalid/v1/chat/completions')
    expect(init?.method).toBe('POST')
    const request = JSON.parse(init?.body as string)
    expect(request.messages.filter((message: { role: string }) => message.role === 'user')).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Write one concise, descriptive alt-text sentence (max 18 words) for this image. Plain text only, no quotes.' },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ])
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('returns the existing core-tools fallback when the native provider chain is unavailable', async () => {
    // Use the same module-loading boundary as the user-triggered success case.
    const { generateCaption } = await import('../src/lib/caption')
    offline.fetch.mockResolvedValue(new Response('Provider unavailable', { status: 503 }))

    const result = await generateCaption(image)

    expect(result).toEqual({
      text: '',
      error: 'AI unavailable right now — all providers busy. Core tools still work.',
    })
    expect(offline.resize).toHaveBeenCalledWith(image, 512, 'jpeg', 65)
    expect(offline.createClient).toHaveBeenCalledTimes(1)
    expect(offline.fetch).toHaveBeenCalledTimes(1)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })
})
