#!/usr/bin/env node
/**
 * v16 铺满检查（Playwright + 本机 Chrome；需先起 dev：cd app && npx vite --port 5173）
 * 用法：node scripts/v16-fit.mjs [--size 1920x1080,1536x730] [ids...]
 * 每屏每尺寸检查：
 *  - .stage 铺满视口（宽高 = 视口，误差 ≤1px；无黑边/空边）
 *  - 文档无滚动（scrollWidth/Height ≤ 视口）
 *  - 没有未被裁剪的可见元素越出视口右边/下边
 *  - 不做「空底」硬判，只报告内容最大下/右边界，低于视口 120px 以上标 ⚠ 供人工看
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = process.env.V16_URL || 'http://localhost:5173/app/v16.html'
const args = process.argv.slice(2)
let SIZES = [[1920, 1080], [1536, 730]]
const ids = []
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--size') { SIZES = args[++i].split(',').map((x) => x.split('x').map(Number)) }
  else ids.push(args[i])
}
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'designs', 'v16', 'screens.json'), 'utf8'))
const list = meta.screens.filter((s) => ids.length === 0 || ids.includes(s.id))

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
let bad = 0
for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  console.log(`\n=== ${w}×${h} ===`)
  for (const s of list) {
    await page.goto(`${BASE}#/${s.file}`, { waitUntil: 'load' })
    await page.waitForTimeout(260)
    const m = await page.evaluate(() => {
      const vw = innerWidth, vh = innerHeight
      const st = document.querySelector('.stage')
      const sr = st ? st.getBoundingClientRect() : null
      const clippedBy = (el) => {
        let p = el.parentElement
        while (p && p !== document.body) {
          const cs = getComputedStyle(p)
          if (/(hidden|clip|auto|scroll)/.test(cs.overflow + cs.overflowX + cs.overflowY)) return true
          p = p.parentElement
        }
        return false
      }
      const oob = []
      let maxB = 0, maxR = 0
      for (const el of document.querySelectorAll('.stage *')) {
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) continue
        const r = el.getBoundingClientRect()
        if (!r.width && !r.height) continue
        if (r.bottom > maxB) maxB = r.bottom
        if (r.right > maxR) maxR = r.right
        if (clippedBy(el)) continue
        if (r.right > vw + 1.5 || r.bottom > vh + 1.5 || r.left < -1.5 || r.top < -1.5) {
          if (oob.length < 5) oob.push(`${el.tagName.toLowerCase()}.${String(el.className || '').trim().split(/\s+/).slice(0, 2).join('.')} [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}]`)
        }
      }
      const de = document.documentElement
      return {
        vw, vh,
        stageScroll: st ? [st.scrollWidth, st.scrollHeight] : null,
        stage: sr ? [Math.round(sr.width), Math.round(sr.height)] : null,
        scroll: [de.scrollWidth, de.scrollHeight],
        maxB: Math.round(maxB), maxR: Math.round(maxR),
        oob,
      }
    })
    const issues = []
    if (!m.stage || Math.abs(m.stage[0] - w) > 1 || Math.abs(m.stage[1] - h) > 1) issues.push(`stage ${m.stage ? m.stage.join('×') : 'none'} ≠ ${w}×${h}`)
    if (m.scroll[0] > w + 1 || m.scroll[1] > h + 1) issues.push(`scroll ${m.scroll.join('×')}`)
    if (m.stageScroll && (m.stageScroll[0] > w + 2 || m.stageScroll[1] > h + 2)) issues.push(`被裁 scroll ${m.stageScroll.join('×')}`)
    if (m.oob.length) issues.push('越界: ' + m.oob.join(' ; '))
    const gapB = h - m.maxB, gapR = w - m.maxR
    const warn = []
    if (gapB > 140) warn.push(`底空 ${gapB}px`)
    if (gapR > 140) warn.push(`右空 ${gapR}px`)
    if (issues.length) bad += 1
    console.log(`${issues.length ? '✗' : '✓'} ${s.id.padEnd(12)} maxB=${m.maxB} maxR=${m.maxR}${warn.length ? '  ⚠ ' + warn.join(' · ') : ''}${issues.length ? '  ✗ ' + issues.join(' | ') : ''}`)
  }
  await ctx.close()
}
await browser.close()
console.log(`\n${bad === 0 ? '✓ 铺满检查通过' : '✗ ' + bad + ' 屏次未过'}`)
process.exit(bad ? 1 : 0)
