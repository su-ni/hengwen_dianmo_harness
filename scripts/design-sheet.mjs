#!/usr/bin/env node
/**
 * 设计稿 · 对比大图（把几张截图拼成一张，方便一眼比较几个方向）
 *
 * 用法：node scripts/design-sheet.mjs <输出.png> <列数> <图片所在目录> "<标签>=<图片相对路径>" ...
 * 例：  node scripts/design-sheet.mjs designs/v16/_directions/compare.png 3 designs/v16 \
 *         "A · 首页=_directions/A/home.png" "A · 课堂=_directions/A/classroom.png" ...
 * 输出路径与图片目录都相对于仓库根；每格 720px 宽，按 16:10 截取，顶部对齐。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const [outArg, colsArg, baseArg, ...pairs] = process.argv.slice(2)
if (!outArg || !colsArg || !baseArg || !pairs.length) {
  console.error('用法：node scripts/design-sheet.mjs <输出.png> <列数> <图片所在目录> "<标签>=<相对路径>" ...')
  process.exit(2)
}
const OUT = path.resolve(ROOT, outArg)
const BASE = path.resolve(ROOT, baseArg)
const cols = Math.max(1, Number(colsArg))
const CELL_W = 720
const items = pairs.map((p) => {
  const i = p.indexOf('=')
  const label = i >= 0 ? p.slice(0, i) : p
  const rel = i >= 0 ? p.slice(i + 1) : p
  const abs = path.resolve(BASE, rel)
  if (!fs.existsSync(abs)) { console.error('图片不存在：' + abs); process.exit(2) }
  /* 直接嵌成 data URL：setContent 出来的页面是 about:blank 源，读不了 file:// 图片 */
  const url = 'data:image/png;base64,' + fs.readFileSync(abs).toString('base64')
  return { label, url }
})

const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
const gap = 24
const labelH = 44
const rows = Math.ceil(items.length / cols)
const cellH = labelH + Math.round(CELL_W * 900 / 1440)
const width = gap + cols * (CELL_W + gap)
const height = gap + rows * (cellH + gap)
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
const cells = items.map((it) => `<figure><img src="${it.url}"><figcaption>${it.label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</figcaption></figure>`).join('')
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0}
body{width:${width}px;height:${height}px;background:#E9EAEE;font:600 17px/1.2 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#16181D;display:grid;grid-template-columns:repeat(${cols},${CELL_W}px);gap:${gap}px;padding:${gap}px;align-content:start}
figure{margin:0;width:${CELL_W}px;height:${cellH}px;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 2px 6px rgba(20,22,30,.08),0 14px 34px rgba(20,22,30,.10)}
img{display:block;width:${CELL_W}px;height:${cellH - labelH}px;object-fit:cover;object-position:top left;border-bottom:1px solid #E4E6EB}
figcaption{height:${labelH}px;display:flex;align-items:center;padding:0 16px}
</style></head><body>${cells}</body></html>`, { waitUntil: 'load' })
await page.waitForTimeout(400)
fs.mkdirSync(path.dirname(OUT), { recursive: true })
await page.screenshot({ path: OUT, fullPage: true })
await browser.close()
console.log(`wrote ${path.relative(ROOT, OUT).replace(/\\/g, '/')}（${width}×${height}，${items.length} 张）`)
