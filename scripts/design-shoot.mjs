#!/usr/bin/env node
/**
 * 设计稿 · 逐屏截图 + 运行时体检（通用版；Playwright 驱动本机 Chrome）
 *
 * 用法：node scripts/design-shoot.mjs <设计稿目录> [id ...]
 *   不带 id = 截清单里全部屏；带 id = 只截这几屏
 * 输出：<dir>/<id>.png、<dir>/_audit.json（按 id 合并，不覆盖别的屏）
 *
 * 每屏 ✓/✗ 的硬条件（任一不满足即 ✗，进程退出码 1）：
 *   - 整屏 1440×900 排完：文档宽 ≤ 1440、高 ≤ 900，所有元素 bottom ≤ 900.5、right ≤ 1440.5
 *   - 没有可见文字的字号 < 12px
 *   - 渲染出来的文字里没有 emoji
 *   - 没有向 http(s) 发请求（零外链）
 * 软条件（只报告，不算 ✗）：内部滚动区（overflow auto/scroll 且内容比容器高 4px 以上）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dirArg = process.argv[2]
if (!dirArg) {
  console.error('用法：node scripts/design-shoot.mjs <设计稿目录> [id ...]')
  process.exit(2)
}
const DIR = path.resolve(ROOT, dirArg)
const only = new Set(process.argv.slice(3))
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'screens.json'), 'utf8'))
const list = (manifest.screens || []).filter((s) => only.size === 0 || only.has(s.id))
if (!list.length) { console.error('清单里没有这些 id'); process.exit(2) }

/* playwright-core 装在 app/ 里，借它的解析路径 */
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const W = 1440
const H = 900
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })

/* 读回旧体检结果，按 id 合并。多个屏并行自检时会同时写这个文件：
   读的时候容错（别人正写到一半就当空），写的时候先写临时文件再原子改名 */
const auditPath = path.join(DIR, '_audit.json')
let previous = []
try {
  previous = fs.existsSync(auditPath) ? JSON.parse(fs.readFileSync(auditPath, 'utf8')) : []
} catch { previous = [] }
const audit = new Map((Array.isArray(previous) ? previous : []).map((a) => [a.id, a]))

const describe = (el) => {
  const r = el.getBoundingClientRect()
  const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
  return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)} → 右${Math.round(r.right)} 下${Math.round(r.bottom)}]`
}

let failed = 0
for (const s of list) {
  const page = await ctx.newPage()
  const ext = []
  page.on('request', (r) => { if (/^https?:/i.test(r.url())) ext.push(r.url()) })
  const file = path.join(DIR, s.file)
  let loadError = ''
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load' })
    await page.waitForTimeout(350)
  } catch (e) {
    loadError = String(e && e.message ? e.message : e)
  }
  const info = await page.evaluate(() => {
    const out = { maxB: 0, maxR: 0, minFont: 99, minFontText: '', emoji: [], low: [], wide: [], over: [], small: [] }
    const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu
    const ALLOW = /[\u2713\u2717\u2715\u2718\u2610\u2611\u2612]/gu
    const describe = (el) => {
      const r = el.getBoundingClientRect()
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)} → 右${Math.round(r.right)} 下${Math.round(r.bottom)}]`
    }
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      if (r.width || r.height) {
        if (r.bottom > out.maxB) out.maxB = r.bottom
        if (r.right > out.maxR) out.maxR = r.right
        if (r.bottom > 900.5 && out.low.length < 8) out.low.push(describe(el))
        if (r.right > 1440.5 && out.wide.length < 8) out.wide.push(describe(el))
      }
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) {
        out.over.push(describe(el) + ' 内容高' + el.scrollHeight)
      }
      /* 只看自己的文本节点，孩子里的字归孩子管 */
      let text = ''
      for (const n of el.childNodes) if (n.nodeType === 3) text += n.textContent
      text = text.replace(/\s+/g, ' ').trim()
      if (!text || !(r.width > 0 && r.height > 0) || parseFloat(cs.opacity) <= 0.05) continue
      const fs = parseFloat(cs.fontSize)
      if (fs < out.minFont) { out.minFont = fs; out.minFontText = text.slice(0, 24) }
      if (fs < 12 && out.small.length < 10) out.small.push(`${fs}px「${text.slice(0, 16)}」 ${describe(el)}`)
      const m = text.replace(ALLOW, '').match(EMOJI)
      if (m) for (const ch of m) if (out.emoji.length < 8) out.emoji.push(ch)
    }
    const de = document.documentElement
    out.docW = de.scrollWidth
    out.docH = de.scrollHeight
    out.innerW = innerWidth
    out.innerH = innerHeight
    out.title = document.title
    out.links = [...new Set([...document.querySelectorAll('a[href$=".html"]')].map((a) => a.getAttribute('href')))].length
    return out
  })
  if (loadError) info.loadError = loadError
  await page.screenshot({ path: path.join(DIR, s.id + '.png'), fullPage: false })
  await page.close()

  const bad = []
  if (loadError) bad.push('页面打不开：' + loadError)
  if (info.docW > W || info.docH > H) bad.push(`文档尺寸 ${info.docW}×${info.docH} 超出 ${W}×${H}`)
  if (info.maxB > H + 0.5 || info.maxR > W + 0.5) bad.push(`有元素越出屏幕（最下 ${Math.round(info.maxB)} / 最右 ${Math.round(info.maxR)}）`)
  if (info.minFont < 12) bad.push(`最小字号 ${info.minFont}px < 12px`)
  if (info.emoji.length) bad.push(`渲染出 emoji：${[...new Set(info.emoji)].join(' ')}`)
  if (ext.length) bad.push(`向外发请求 ${[...new Set(ext)].slice(0, 3).join(' ')}`)

  audit.set(s.id, { id: s.id, file: s.file, ...info, ext: [...new Set(ext)], bad })
  if (bad.length) failed++
  console.log(`${bad.length ? '✗' : '✓'} ${s.id.padEnd(12)} title="${info.title}" 最大下=${Math.round(info.maxB)} 最大右=${Math.round(info.maxR)} 最小字号=${info.minFont === 99 ? '-' : info.minFont}px 出链=${info.links} 内滚=${info.over.length}`)
  for (const b of bad) console.log('    ✗ ' + b)
  for (const x of info.low.slice(0, 6)) console.log('      越出下边：' + x)
  for (const x of info.wide.slice(0, 6)) console.log('      越出右边：' + x)
  for (const x of info.small.slice(0, 8)) console.log('      小字：' + x)
  for (const x of info.over.slice(0, 4)) console.log('      · 内部滚动：' + x)
}

const tmpAudit = `${auditPath}.${process.pid}.tmp`
fs.writeFileSync(tmpAudit, JSON.stringify([...audit.values()], null, 2))
fs.renameSync(tmpAudit, auditPath)
await browser.close()
console.log(`\n${list.length} 屏截图完成 → ${path.relative(ROOT, DIR).replace(/\\/g, '/')}/*.png；体检 ${list.length - failed}/${list.length} 通过；失败 ${failed}`)
process.exit(failed ? 1 : 0)
