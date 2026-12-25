#!/usr/bin/env node
/**
 * 动效设计稿交付检查（v16 motion-v2 等）
 * 用法：node scripts/motion-board-check.mjs <目录> [--board board.html] [--shot shot.png]
 * 查：目录里有 spec.md 和 board.html（非空）；board.html 用 Chrome 加载无 pageerror；
 *     有标题、有 ≥8 个可点控件；无横向溢出；截图存到 <目录>/board.png（1440×900 首屏）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const dirArg = args.find((a) => !a.startsWith('--'))
if (!dirArg) { console.error('用法：node scripts/motion-board-check.mjs <目录>'); process.exit(2) }
const DIR = path.resolve(ROOT, dirArg)
const errors = []
const board = path.join(DIR, 'board.html')
const spec = path.join(DIR, 'spec.md')
for (const [p, name] of [[board, 'board.html'], [spec, 'spec.md']]) {
  if (!fs.existsSync(p)) errors.push('缺文件 ' + name)
  else if (fs.statSync(p).size < 8000) errors.push(name + ' 太小（' + fs.statSync(p).size + 'B）')
}

const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)))
  await page.goto(pathToFileURL(board).href, { waitUntil: 'load' })
  await page.waitForTimeout(500)
  const m = await page.evaluate(() => ({
    title: document.title,
    buttons: document.querySelectorAll('button, a[href], [role="button"]').length,
    textLen: (document.body.textContent || '').replace(/\s+/g, '').length,
    scrollW: document.documentElement.scrollWidth,
    innerW: innerWidth,
  }))
  if (pageErrors.length) errors.push('页面报错：' + pageErrors.slice(0, 3).join(' | '))
  if (!m.title || m.title.length < 2) errors.push('缺 <title>')
  if (m.buttons < 8) errors.push('可点控件太少：' + m.buttons)
  if (m.textLen < 60) errors.push('正文太少：' + m.textLen)
  if (m.scrollW > m.innerW + 2) errors.push('横向溢出：' + m.scrollW + ' > ' + m.innerW)
  await page.screenshot({ path: path.join(DIR, 'board.png') })
  console.log(`title="${m.title}" buttons=${m.buttons} text=${m.textLen} scrollW=${m.scrollW}`)
} catch (e) {
  errors.push('加载失败：' + (e && e.message ? e.message : e))
} finally {
  await browser.close()
}

if (errors.length) { console.log('✗ ' + errors.length + ' 个问题：\n - ' + errors.join('\n - ')); process.exit(1) }
console.log('✓ 动效设计稿交付检查通过：' + dirArg)
process.exit(0)
