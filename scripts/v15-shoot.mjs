#!/usr/bin/env node
/**
 * v15 · 逐屏截图 + 运行时体检（Playwright + 本机 Chrome）
 * 用法：node scripts/v15-shoot.mjs
 * 输出：designs/v15/<id>.png、designs/v15/_audit.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const V15 = path.join(ROOT, 'designs', 'v15')
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const manifest = JSON.parse(fs.readFileSync(path.join(V15, 'screens.json'), 'utf8'))

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const audit = []

for (const s of manifest.screens) {
  const page = await ctx.newPage()
  const url = pathToFileURL(path.join(V15, s.file)).href
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(120)
  const info = await page.evaluate(() => {
    const st = document.getElementById('stage')
    const over = []
    let maxB = 0, maxR = 0
    for (const el of document.querySelectorAll('*')) {
      const r = el.getBoundingClientRect()
      if (r.width || r.height) { if (r.bottom > maxB) maxB = r.bottom; if (r.right > maxR) maxR = r.right }
    }
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el)
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) over.push((el.className || el.tagName) + ' ' + el.clientHeight + '→' + el.scrollHeight)
    }
    return {
      title: document.title,
      stageH: st ? st.scrollHeight : 0,
      docW: document.documentElement.scrollWidth,
      docH: document.documentElement.scrollHeight,
      innerW: innerWidth,
      innerH: innerHeight,
      nav: [...document.querySelectorAll('.nav a')].map((a) => a.textContent + (a.classList.contains('on') ? '*' : '')).join(' '),
      links: [...new Set([...document.querySelectorAll('a[href$=".html"]')].map((a) => a.getAttribute('href')))].length,
      over,
      maxB: Math.round(maxB),
      maxR: Math.round(maxR),
    }
  })
  await page.screenshot({ path: path.join(V15, s.id + '.png'), fullPage: false })
  audit.push({ id: s.id, file: s.file, ...info })
  const bad = info.stageH > 904 || info.docW > 1440 || info.docH > 900 || info.maxB > 900.5 || info.maxR > 1440.5
  console.log(`${bad ? '✗' : '✓'} ${s.id.padEnd(10)} title="${info.title}" stageH=${info.stageH} maxB=${info.maxB} maxR=${info.maxR} links=${info.links} over=${info.over.length}`)
  if (info.over.length) console.log('    overflow: ' + info.over.slice(0, 6).join(' | '))
  await page.close()
}

fs.writeFileSync(path.join(V15, '_audit.json'), JSON.stringify(audit, null, 2))
await browser.close()
console.log('audit → designs/v15/_audit.json')
