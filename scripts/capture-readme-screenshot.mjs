import { mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outputPath = resolve(root, 'docs/claim-check-preview.png')
const port = '3011'
const baseUrl = `http://127.0.0.1:${port}`
const server = spawn(process.execPath, ['dist/index.js'], {
  cwd: resolve(root, 'server'),
  env: { ...process.env, DATABASE_PATH: ':memory:', PORT: port },
  stdio: ['ignore', 'ignore', 'pipe'],
})

let serverError = ''
server.stderr.setEncoding('utf8')
server.stderr.on('data', (chunk) => {
  serverError += chunk
})

let browser

try {
  let ready = false
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) {
      throw new Error(`Preview server exited before becoming ready. ${serverError}`)
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`)
      if (response.ok) {
        ready = true
        break
      }
    } catch {
      await new Promise((resolveWait) => setTimeout(resolveWait, 250))
    }
  }
  if (!ready) {
    throw new Error(`Preview server did not become ready. ${serverError}`)
  }

  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForSelector('.hero-section', { timeout: 15000 })
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  mkdirSync(dirname(outputPath), { recursive: true })
  await page.screenshot({ path: outputPath, animations: 'disabled' })
  console.log(`Updated ${outputPath}`)
} finally {
  await browser?.close()
  if (server.exitCode === null) {
    server.kill('SIGTERM')
    await Promise.race([
      once(server, 'exit'),
      new Promise((resolveWait) => setTimeout(resolveWait, 5000)),
    ])
  }
}
