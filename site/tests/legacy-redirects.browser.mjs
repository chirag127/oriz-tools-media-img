import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const require = createRequire(new URL('../../../../../../site/package.json', import.meta.url))
const { chromium } = require('playwright')
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const redirects = {
  qr: '/tools/images/qr/',
  'alt-text': '/tools/ai/alt-text/',
  'ai-generate': '/tools/ai/image-generate/',
  compress: '/tools/images/compress/',
}
const requests = []
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' }
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const match = url.pathname.match(/^\/apps\/images\/(qr|alt-text|ai-generate|compress)\/?$/)
  if (match) {
    const location = redirects[match[1]] + url.search
    requests.push({ path: url.pathname, search: url.search, status: 301, location })
    res.writeHead(301, { location }).end()
    return
  }
  if (Object.values(redirects).includes(url.pathname)) {
    requests.push({ path: url.pathname, search: url.search, status: 200 })
    res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Redirect destination</title>')
    return
  }
  if (!url.pathname.startsWith('/apps/images/')) { res.writeHead(404).end(); return }
  const file = path.join(dist, url.pathname.slice('/apps/images/'.length) || 'index.html')
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(body)
  } catch { res.writeHead(404).end() }
})
let browser
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch({ headless: true })
  const context = await browser.newContext()
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  await page.goto(`${origin}/apps/images/`)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  // Model entries left behind by an older worker; the new route must ignore them.
  await page.evaluate(async slugs => {
    const cache = await caches.open('oriz-app-images-runtime')
    for (const slug of slugs) for (const slash of ['', '/']) for (const query of ['', '?source=legacy&next=%2Fa%3Fb']) {
      await cache.put(`/apps/images/${slug}${slash}${query}`, new Response('stale legacy shell', { headers: { 'content-type': 'text/html' } }))
    }
  }, Object.keys(redirects))
  let checked = 0
  for (const [slug, destination] of Object.entries(redirects)) for (const slash of ['', '/']) for (const query of ['', '?source=legacy&next=%2Fa%3Fb']) {
    await page.goto(`${origin}/apps/images/`)
    const start = requests.length
    const response = await page.goto(`${origin}/apps/images/${slug}${slash}${query}`)
    const observed = requests.slice(start)
    assert.equal(page.url(), `${origin}${destination}${query}`)
    assert.equal(response.status(), 200)
    assert.deepEqual(observed[0], { path: `/apps/images/${slug}${slash}`, search: query, status: 301, location: destination + query })
    checked++
  }
  await page.goto(`${origin}/apps/images/`)
  await context.setOffline(true)
  for (const slug of Object.keys(redirects)) for (const slash of ['', '/']) for (const query of ['', '?source=legacy&next=%2Fa%3Fb']) {
    const offlinePage = await context.newPage()
    try {
      await assert.rejects(offlinePage.goto(`${origin}/apps/images/${slug}${slash}${query}`), /ERR_INTERNET_DISCONNECTED/)
    } finally {
      await offlinePage.close()
    }
  }
  const root = await page.goto(`${origin}/apps/images/`)
  assert.equal(root.status(), 200)
  assert.equal(root.fromServiceWorker(), true)
  assert.match(await page.title(), /Oriz Image/i)
  const notice = await page.goto(`${origin}/apps/images/THIRD_PARTY_NOTICES.txt`)
  assert.equal(notice.status(), 200)
  assert.equal(notice.fromServiceWorker(), true)
  assert.deepEqual(await notice.body(), await readFile(path.join(dist, 'THIRD_PARTY_NOTICES.txt')))
  console.log(JSON.stringify({ passed: true, controlledRedirects: checked, offlineRedirectMisses: checked, offlineRoot: true, offlineNoticeBytesMatch: true }))
  await context.close()
} finally {
  await browser?.close()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
}
