import { describe, expect, it, vi } from 'vitest'
import type { LoadedImage } from '../src/lib/canvas'
import { Generations } from '../src/lib/generations'

function image(name: string) {
  const close = vi.fn()
  return { value: { name, bitmap: { close } } as unknown as LoadedImage, close }
}

describe('image and operation generations', () => {
  it('discards an older image decode after B is installed and closes its bitmap', async () => {
    const generations = new Generations()
    const a = image('A')
    const b = image('B')
    const pending = Promise.withResolvers<LoadedImage>()
    let selected = ''
    async function accept(load: Promise<LoadedImage>) {
      const generation = generations.invalidateImage()
      const loaded = await load
      if (!generations.isImage(generation)) {
        loaded.bitmap.close()
        return
      }
      generations.install(loaded)
      selected = loaded.name
    }
    const first = accept(pending.promise)
    await accept(Promise.resolve(b.value))
    pending.resolve(a.value)
    await first
    expect(selected).toBe('B')
    expect(a.close).toHaveBeenCalledOnce()
    expect(b.close).not.toHaveBeenCalled()
    generations.invalidateImage()
    expect(b.close).toHaveBeenCalledOnce()
  })

  it.each(['edit', 'caption', 'background'])('ignores a stale %s completion after replacement', async () => {
    const generations = new Generations()
    const a = image('A')
    const b = image('B')
    generations.invalidateImage()
    generations.install(a.value)
    const token = generations.token()
    const release = generations.acquire()
    const pending = Promise.withResolvers<string>()
    let result = ''
    const work = (async () => {
      try {
        const value = await pending.promise
        if (generations.isCurrent(token)) result = value
      } finally { release() }
    })()
    generations.invalidateImage()
    generations.install(b.value)
    expect(a.close).not.toHaveBeenCalled()
    pending.resolve('A result')
    await work
    expect(result).toBe('')
    expect(a.close).toHaveBeenCalledOnce()
    generations.invalidateImage()
    expect(b.close).toHaveBeenCalledOnce()
  })

  it('invalidates pending work on a tool change or a newer operation', () => {
    const generations = new Generations()
    const a = image('A')
    generations.invalidateImage()
    generations.install(a.value)
    const oldTool = generations.token()
    generations.invalidateOperation()
    expect(generations.isCurrent(oldTool)).toBe(false)
    const oldOperation = generations.token()
    generations.invalidateOperation()
    expect(generations.isCurrent(oldOperation)).toBe(false)
    expect(generations.isCurrent(generations.token())).toBe(true)
    generations.invalidateImage()
    expect(a.close).toHaveBeenCalledOnce()
  })
})
