// Lightweight smoke check for the running Nirmaan app (local or deployed).
// Usage: node e2e/smoke.mjs [url]
import assert from 'node:assert/strict'

const base = (process.argv[2] || 'http://localhost:5173').replace(/\/$/, '')

async function checkHttp() {
  const res = await fetch(`${base}/`)
  assert.equal(res.status, 200, `GET / expected 200, got ${res.status}`)
  const html = await res.text()
  assert.match(html, /<title>Nirmaan:/, 'Missing Nirmaan title')
  assert.match(html, /manifest\.webmanifest/, 'Missing web manifest link')
  assert.match(html, /og:title/, 'Missing Open Graph title')

  const manifest = await fetch(`${base}/manifest.webmanifest`)
  assert.equal(manifest.status, 200, 'Manifest should return 200')
  const json = await manifest.json()
  assert.equal(json.name, 'Nirmaan', 'Manifest name should be Nirmaan')

  const sw = await fetch(`${base}/sw.js`)
  assert.equal(sw.status, 200, 'Service worker should return 200')
  const swText = await sw.text()
  assert.match(swText, /nirmaan-shell-/, 'Service worker should define shell cache')

  const office = await fetch(`${base}/#office`)
  assert.equal(office.status, 200, 'Office route should return 200')

  const robots = await fetch(`${base}/robots.txt`)
  assert.equal(robots.status, 200, 'robots.txt should return 200')

  const sitemap = await fetch(`${base}/sitemap.xml`)
  assert.equal(sitemap.status, 200, 'sitemap.xml should return 200')

  process.stdout.write(`Smoke checks passed against ${base}\n`)
}

// Optional Playwright browser check when playwright-core is installed locally.
async function checkBrowser() {
  let chromium
  try {
    ({ chromium } = await import('playwright-core'))
  } catch {
    process.stdout.write('Skipping browser check (install playwright-core to enable UI smoke checks).\n')
    return
  }
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.waitForSelector('h1, h2, form', { timeout: 10_000 })
  assert.equal(errors.length, 0, `Browser errors found: ${errors.join('; ')}`)
  await browser.close()
  process.stdout.write(`Browser smoke check passed against ${base}\n`)
}

await checkHttp()
await checkBrowser()
