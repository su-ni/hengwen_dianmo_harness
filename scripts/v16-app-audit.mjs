#!/usr/bin/env node
/**
 * v16 React 前端 · 版面与滚动审计（需 dev 在跑：cd app && npx vite --port 5173）
 * 用法：node scripts/v16-app-audit.mjs [--size 1920x1080,1536x730] [--json] [ids...]
 * 每屏每尺寸查：
 *   A. stage 铺满视口 / stage 无内容被裁 / 文档无滚动
 *   B. 未被裁剪的可见元素越出视口
 *   C. 流内元素重叠（非 absolute/fixed、非包含关系、文本或交互元素、交叠 > 30% 较小者）
 *   D. 未登记的滚动区（overflow auto/scroll 且可滚 > 4px，须匹配 app/src/v16/scroll/<id>.json 的 scrollables）
 *   E. 文字被裁（overflow hidden/clip 且无省略号/行数夹，内容高于容器 > 4px）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIR = path.join(ROOT, 'app', 'src', 'v16')
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = process.env.V16_URL || 'http://localhost:5173/app/v16.html'

const argv = process.argv.slice(2)
let SIZES = [[1920, 1080], [1536, 730]]
let asJson = false
const ids = []
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--size') SIZES = argv[++i].split(',').map((x) => x.split('x').map(Number))
  else if (argv[i] === '--json') asJson = true
  else ids.push(argv[i])
}
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'designs', 'v16', 'screens.json'), 'utf8'))
const list = manifest.screens.filter((s) => ids.length === 0 || ids.includes(s.id))

/* 滚动登记：app/src/v16/scroll/<id>.json = { "scrollables": [".cls", ...] } */
const scrollDir = path.join(DIR, 'scroll')
const policy = {}
if (fs.existsSync(scrollDir)) {
  for (const f of fs.readdirSync(scrollDir)) {
    if (!f.endsWith('.json')) continue
    try {
      const j = JSON.parse(fs.readFileSync(path.join(scrollDir, f), 'utf8'))
      policy[f.replace(/\.json$/, '')] = Array.isArray(j.scrollables) ? j.scrollables : []
    } catch { /* ignore bad json */ }
  }
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
const report = []
let bad = 0

for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  for (const s of list) {
    await page.goto(`${BASE}#/${s.file}`, { waitUntil: 'load' })
    await page.waitForTimeout(240)
    const allow = policy[s.id] || []
    const m = await page.evaluate((allowSelectors) => {
      const vw = innerWidth, vh = innerHeight
      const out = { fill: [], oob: [], overlap: [], scroll: [], cut: [] }
      const st = document.querySelector('.stage')
      if (!st) { out.fill.push('缺 .stage'); return out }
      const sr = st.getBoundingClientRect()
      if (Math.abs(sr.width - vw) > 1.5 || Math.abs(sr.height - vh) > 1.5) out.fill.push(`stage ${Math.round(sr.width)}×${Math.round(sr.height)} ≠ ${vw}×${vh}`)
      if (st.scrollWidth > vw + 2 || st.scrollHeight > vh + 2) out.fill.push(`stage 被裁 ${st.scrollWidth}×${st.scrollHeight}`)
      const de = document.documentElement
      if (de.scrollWidth > vw + 2 || de.scrollHeight > vh + 2) out.fill.push(`文档滚动 ${de.scrollWidth}×${de.scrollHeight}`)

      const desc = (el) => {
        const c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
        return el.tagName.toLowerCase() + (c ? '.' + c : '')
      }
      const visible = (el) => {
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) return false
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0
      }
      const clippedBy = (el) => {
        let p = el.parentElement
        while (p && p !== document.body) {
          const cs = getComputedStyle(p)
          if (/(hidden|clip|auto|scroll)/.test(cs.overflow + cs.overflowX + cs.overflowY)) return true
          p = p.parentElement
        }
        return false
      }
      const cand = []
      for (const el of document.querySelectorAll('.stage *')) {
        if (!visible(el)) continue
        const cs = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        if (!clippedBy(el) && (r.right > vw + 1.5 || r.bottom > vh + 1.5 || r.left < -1.5 || r.top < -1.5)) {
          if (out.oob.length < 6) out.oob.push(`${desc(el)} [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}]`)
        }
        if (cs.pointerEvents === 'none') continue
        const tag = el.tagName
        if (tag === 'SVG' || tag === 'PATH' || tag === 'OPTION') continue
        let own = ''
        for (const n of el.childNodes) if (n.nodeType === 3) own += n.textContent
        own = own.replace(/\s+/g, ' ').trim()
        const inter = tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'IMG'
        if (!inter && own.length < 1) continue
        if (r.width < 6 || r.height < 6) continue
        /* 流内候选（绝对定位浮层/角标按设计叠放，不计入重叠） */
        if (cs.position === 'absolute' || cs.position === 'fixed') continue
        /* 叠层分层：最近的绝对/固定定位祖先（含自身）不同的两个元素属于不同层（如抽屉盖底页），不算重叠 */
        let layer = null
        for (let p = el; p && p !== st && p !== document.body; p = p.parentElement) {
          const ps = getComputedStyle(p).position
          if (ps === 'absolute' || ps === 'fixed') { layer = p; break }
        }
        cand.push({ el, r, tag, own, layer })
        /* 未登记滚动区域 */
        if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) {
          let ok = false
          for (const sel of allowSelectors) { try { if (el.matches(sel)) { ok = true; break } } catch {} }
          if (!ok && out.scroll.length < 5) out.scroll.push(`${desc(el)} 高 ${el.clientHeight}→${el.scrollHeight}`)
        }
        /* 文字被裁（hidden/clip，无省略号/行数夹） */
        if ((cs.overflowY === 'hidden' || cs.overflowY === 'clip') && cs.textOverflow !== 'ellipsis' && !(cs.webkitLineClamp && cs.webkitLineClamp !== 'none') && el.scrollHeight > el.clientHeight + 4 && own.length > 0) {
          if (out.cut.length < 5) out.cut.push(`${desc(el)}「${own.slice(0, 12)}」 高 ${el.clientHeight}→${el.scrollHeight}`)
        }
      }
      /* 重叠（成对） */
      for (let i = 0; i < cand.length && out.overlap.length < 8; i++) {
        for (let j = i + 1; j < cand.length && out.overlap.length < 8; j++) {
          const a = cand[i], b = cand[j]
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue
          if (a.layer !== b.layer) continue
          const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)
          const iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
          if (ix <= 4 || iy <= 4) continue
          const area = ix * iy
          const minA = Math.min(a.r.width * a.r.height, b.r.width * b.r.height)
          if (area > 0.3 * minA) {
            out.overlap.push(`${desc(a.el)}「${a.own.slice(0, 8)}」×${desc(b.el)}「${b.own.slice(0, 8)}」`)
          }
        }
      }
      return out
    }, allow)
    const issues = []
    for (const k of ['fill', 'oob', 'overlap', 'scroll', 'cut']) {
      if (m[k].length) issues.push(`${k}: ${m[k].join(' ; ')}`)
    }
    report.push({ id: s.id, size: `${w}x${h}`, issues, m })
  }
  await ctx.close()
}
await browser.close()

if (asJson) {
  console.log(JSON.stringify(report, null, 2))
} else {
  for (const [w, h] of SIZES) {
    console.log(`\n=== ${w}×${h} ===`)
    for (const r of report.filter((x) => x.size === `${w}x${h}`)) {
      if (r.issues.length) { bad += 1; console.log(`✗ ${r.id.padEnd(12)} ${r.issues.join(' | ')}`) }
      else console.log(`✓ ${r.id}`)
    }
  }
}
const badCount = report.filter((r) => r.issues.length).length
console.log(`\n${badCount === 0 ? '✓ 版面审计全过' : `✗ ${badCount} 屏次有版面问题（共 ${report.length} 屏次）`}`)
process.exit(badCount ? 1 : 0)
