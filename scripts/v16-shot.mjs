#!/usr/bin/env node
/**
 * v16 截图助手（dev：cd app && npx vite --port 5173）
 * 用法：node scripts/v16-shot.mjs [--size 1920x1080,1536x730] id [id...]
 * 输出：C:/Users/Administrator/AppData/Local/Temp/v16app/<id>_<w>x<h>.jpg（宽 ≤1100 便于看）
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const OUT = 'C:/Users/Administrator/AppData/Local/Temp/v16app'
fs.mkdirSync(OUT, { recursive: true })
const a = process.argv.slice(2)
let SIZES = [[1920, 1080], [1536, 730]]
const ids = []
for (let i = 0; i < a.length; i++) { if (a[i] === '--size') SIZES = a[++i].split(',').map((x) => x.split('x').map(Number)); else ids.push(a[i]) }
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
for (const [w, h] of SIZES) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  const p = await ctx.newPage()
  for (const id of ids) {
    await p.goto(`http://localhost:5173/app/v16.html#/${id}.html`, { waitUntil: 'load' })
    await p.waitForTimeout(300)
    const png = `${OUT}/${id}_${w}x${h}.png`
    await p.screenshot({ path: png })
    // 缩成 jpg（用 chrome 无法，简用 node 无图像库 → 保留 png；提示大小）
    console.log(png)
  }
  await ctx.close()
}
await b.close()
