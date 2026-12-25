#!/usr/bin/env node
/**
 * v16 控件清单：列出每屏可见的交互控件（button / a[href] / input / textarea / select / [role=button] / [contenteditable]）
 * 用法：node scripts/v16-controls.mjs [ids...]   （dev 需在跑）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const BASE = process.env.V16_URL || 'http://localhost:5173/app/v16.html'
const ids = process.argv.slice(2)
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'designs', 'v16', 'screens.json'), 'utf8'))
const list = manifest.screens.filter((s) => ids.length === 0 || ids.includes(s.id))

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
for (const s of list) {
  await page.goto(`${BASE}#/${s.file}`, { waitUntil: 'load' })
  await page.waitForTimeout(200)
  const controls = await page.evaluate((file) => {
    const out = []
    const els = document.querySelectorAll('.stage button, .stage a[href], .stage input, .stage textarea, .stage select, .stage [role="button"], .stage [contenteditable]')
    for (const el of els) {
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) continue
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) continue
      const tag = el.tagName.toLowerCase()
      const href = el.getAttribute('href') || ''
      let kind = 'action'
      if (tag === 'a') kind = (href && href.split('#')[0] && href.split('#')[0] !== file && /\.html$/.test(href.split('#')[0])) ? 'nav' : 'same'
      else if (tag === 'input' || tag === 'textarea' || tag === 'select') kind = 'input'
      else if (el.getAttribute('contenteditable') === 'true' || el.isContentEditable) kind = 'edit'
      const lab = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 28)
      const cls = (typeof el.className === 'string' ? el.className : '').trim().split(/\s+/).slice(0, 2).join('.')
      out.push(`${kind}\t${tag}${cls ? '.' + cls : ''}\t${el.disabled ? '[disabled] ' : ''}${lab}${href ? ' → ' + href : ''}`)
    }
    return out
  }, s.file)
  const count = (k) => controls.filter((c) => c.startsWith(k + '\t')).length
  console.log(`\n## ${s.id} (${s.name})  total=${controls.length} nav=${count('nav')} same=${count('same')} action=${count('action')} input=${count('input')} edit=${count('edit')}`)
  for (const c of controls) if (!c.startsWith('nav\t')) console.log('  ' + c)
}
await browser.close()
