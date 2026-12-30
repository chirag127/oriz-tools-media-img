import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const require = createRequire(new URL('../../../../../../site/package.json', import.meta.url))
const { chromium } = require('playwright')
const root = fileURLToPath(new URL('../', import.meta.url))
const mocks = {
  canvas: `export const loadImage = f => window.fixture.load(f); export const toDataURL = async i => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='; export const resize = (_img, _opts, fmt) => window.fixture.work('edit', fmt); export const crop = resize; export const convert = resize;`,
  caption: `export const generateCaption = () => window.fixture.work('caption');`,
}
const server = await createServer({ root, configFile: false, optimizeDeps: { noDiscovery: true, include: ['react', 'react-dom/client', 'react/jsx-dev-runtime', '@chirag127/oriz-ui/badge', '@chirag127/oriz-ui/button', '@chirag127/oriz-ui/card', '@chirag127/oriz-ui/input', '@chirag127/oriz-ui/label', '@chirag127/oriz-ui/native-select', '@chirag127/oriz-ui/tabs', 'browser-image-compression'] }, server: { host: '127.0.0.1', port: 0 }, plugins: [{
  name: 'isolated-studio-operations',
  enforce: 'pre',
  resolveId(id, importer) {
    if (importer?.replaceAll('\\', '/').endsWith('/src/components/Studio.tsx')) {
      for (const name of Object.keys(mocks)) if (id === '../lib/' + name) return '\0fixture:' + name
    }
  },
  load(id) { if (id.startsWith('\0fixture:')) return mocks[id.slice(9)] },
  configureServer(s) { s.middlewares.use('/fixture', async (_req, res, next) => {
    try {
      res.setHeader('Content-Type', 'text/html')
      res.end(await s.transformIndexHtml('/fixture.html', `<div id="root"></div><script type="module">import React from 'react'; import {createRoot} from 'react-dom/client'; import Studio from '/src/components/Studio.tsx'; window.fixtureRoot = createRoot(document.getElementById('root')); window.fixtureRoot.render(React.createElement(Studio));</script>`))
    } catch (error) { next(error) }
  }) },
}] })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  page.on('pageerror', error => { console.error(error) })
  await page.addInitScript(() => {
    window.fixture = {
      pending: {}, closed: [], delayLoad: false, formats: {}, urls: new Map(), revoked: [],
      work(kind, fmt) {
        const deferred = Promise.withResolvers()
        this.pending[kind] = deferred
        this.formats[kind] = fmt
        return deferred.promise
      },
      async load(f) {
        if (this.delayLoad) await this.work('load:' + f.name)
        return { name: f.name, type: f.type, size: f.size, width: 1, height: 1, bitmap: { close: () => this.closed.push(f.name) } }
      },
      async finish(kind) {
        let value = { text: 'STALE CAPTION', error: '' }
        if (kind !== 'caption') {
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = 1
          const encoded = Promise.withResolvers()
          canvas.toBlob(encoded.resolve, this.formats[kind] === 'jpeg' ? 'image/jpeg' : 'image/png')
          value = await encoded.promise
        }
        this.pending[kind].resolve(value); delete this.pending[kind]
      },
    }
    const create = URL.createObjectURL.bind(URL)
    const revoke = URL.revokeObjectURL.bind(URL)
    URL.createObjectURL = blob => { const url = create(blob); window.fixture.urls.set(url, blob); return url }
    URL.revokeObjectURL = url => { window.fixture.revoked.push(url); revoke(url) }
  })
  await page.route('https://esm.sh/**', route => route.fulfill({ contentType: 'text/javascript', body: `export const removeBackground = () => window.fixture.work('background')` }))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1' || url.hostname === 'esm.sh') return route.fallback()
    return route.abort()
  })
  const address = server.httpServer.address()
  const upload = name => page.locator('input[type=file]').setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from('fixture') })
  const pending = kind => page.waitForFunction(k => !!window.fixture.pending[k], kind)
  const finish = kind => page.evaluate(k => window.fixture.finish(k), kind)
  const flush = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await page.goto(`http://127.0.0.1:${address.port}/fixture`)
  await page.locator('input[type=file]').waitFor({ state: 'attached' })
  await page.evaluate(() => { window.fixture.delayLoad = true })
  await upload('A.png'); await pending('load:A.png')
  await upload('B.png'); await pending('load:B.png')
  await finish('load:B.png'); await flush()
  await finish('load:A.png'); await flush()
  assert.equal(await page.locator('strong').filter({ hasText: /^B.png$/ }).count(), 1)
  assert.deepEqual(await page.evaluate(() => window.fixture.closed), ['A.png'])
  await page.evaluate(() => { window.fixture.delayLoad = false })
  for (const [kind, label] of [['edit', 'Resize'], ['caption', 'Generate alt-text'], ['background', 'Remove background']]) {
    for (const change of ['replacement', 'tool']) {
      await page.getByRole('tab', { name: 'Resize', exact: true }).click()
      await page.getByRole('button', { name: new RegExp(label + '$') }).click()
      await pending(kind)
      if (change === 'replacement') await upload(`${kind}-B.png`)
      else await page.getByRole('tab', { name: 'Convert', exact: true }).click()
      await flush()
      await finish(kind); await flush()
      assert.equal(await page.getByText('STALE CAPTION', { exact: false }).count(), 0)
      assert.equal(await page.getByRole('button', { name: /Download/ }).isDisabled(), true)
      assert.equal(await page.getByText('Working…', { exact: true }).count(), 0)
    }
  }
  // A current completion still enables export: stale suppression must not disable editing.
  await page.getByRole('tab', { name: 'Resize', exact: true }).click()
  await page.getByRole('button', { name: 'Resize', exact: true }).click()
  await pending('edit')
  await page.locator('select').selectOption('png')
  await finish('edit'); await flush()
  assert.equal(await page.getByRole('button', { name: /Download/ }).isEnabled(), true)
  for (const format of ['png', 'webp']) {
    await page.locator('select').selectOption(format)
    const downloadEvent = page.waitForEvent('download')
    await page.getByRole('button', { name: /Download/ }).click()
    const download = await downloadEvent
    assert.match(download.suggestedFilename(), /-resize\.jpg$/)
    const stream = await download.createReadStream()
    const chunks = []
    for await (const chunk of stream) chunks.push(chunk)
    assert.deepEqual([...Buffer.concat(chunks).subarray(0, 3)], [255, 216, 255])
    assert.equal(await page.evaluate(() => [...window.fixture.urls.values()].at(-1).type), 'image/jpeg')
  }
  await page.getByRole('button', { name: 'Resize', exact: true }).click()
  await pending('edit')
  await page.getByRole('tab', { name: 'Convert', exact: true }).click()
  await page.evaluate(() => { window.fixture.pending.edit.reject(new Error('stale rejection')); delete window.fixture.pending.edit })
  await flush()
  assert.equal(await page.getByText('stale rejection').count(), 0)
  await page.evaluate(() => window.fixtureRoot.unmount())
  await flush()
  await page.waitForFunction(() => [...window.fixture.urls.keys()].every(url => window.fixture.revoked.includes(url)))
  assert.equal(await page.evaluate(() => window.fixture.closed.filter(name => name === 'background-B.png').length), 1)
  console.log('PASS mounted Studio: A→B decode; edit/caption/background replacement and tool races; immutable JPEG download name/MIME/signature across format changes; stale rejection; unmount bitmap/URL cleanup')
} finally {
  await browser?.close()
  await server.close()
}
