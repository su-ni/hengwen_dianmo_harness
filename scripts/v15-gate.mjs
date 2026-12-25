#!/usr/bin/env node
/**
 * v15 拼贴工作台 · 设计稿入口闭合门
 *
 * 检查：
 *  1) screens.json 的 23 屏文件全部存在，<title> 有正确名称
 *  2) 非 home 的屏都有 <header id="topbar"></header> + common.js（顶栏由 common.js 注入）
 *  3) 每个 href 都指向本套 21 个文件之一（无死链、无外链）
 *  4) 把 common.js 的左侧栏边算进去后，从 home.html 出发能走到全部 23 屏
 *  5) README 的 mustLink 全部满足（功能孤岛入口）
 *  6) 没有 data-toast / wire.js / pt-dock / onclick=location 之类的假入口
 *
 * 用法：node scripts/v15-gate.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const V15 = path.join(ROOT, 'designs', 'v15')
const manifest = JSON.parse(fs.readFileSync(path.join(V15, 'screens.json'), 'utf8'))

const files = new Set(manifest.screens.map((s) => s.file))
const byFile = new Map(manifest.screens.map((s) => [s.file, s]))
const errors = []
const warnings = []
const edges = new Map()
// common.js 给每个非 home 屏注入的常驻左侧栏（v15.1） + 顶栏 brand/search/avatar
const SIDE_LINKS = [
  'overview.html', 'today.html', 'classroom.html', 'practice.html', 'library.html',
  'plan.html', 'stats.html', 'chat.html', 'guide.html', 'settings.html', 'search.html', 'home.html',
]

function addEdge(from, to) {
  if (!edges.has(from)) edges.set(from, new Set())
  edges.get(from).add(to)
}

for (const s of manifest.screens) {
  const p = path.join(V15, s.file)
  if (!fs.existsSync(p)) { errors.push(`MISSING file ${s.file}`); continue }
  const html = fs.readFileSync(p, 'utf8')

  if (!/<title>[^<]*衡文点墨[^<]*<\/title>/.test(html)) errors.push(`${s.file}: <title> 缺 衡文点墨`)
  if (!/rel=["']stylesheet["'][^>]*href=["']common\.css["']/.test(html)) errors.push(`${s.file}: 没引 common.css`)
  if (!/<script[^>]*src=["']common\.js["']/.test(html)) errors.push(`${s.file}: 没引 common.js`)

  const mFace = html.match(/<body[^>]*data-face=["']([^"']*)["']/)
  if (!mFace) errors.push(`${s.file}: <body data-face> 缺失`)
  else if (mFace[1] !== s.face) errors.push(`${s.file}: data-face="${mFace[1]}" ≠ manifest "${s.face}"`)

  if (s.id !== 'home') {
    if (!/<header[^>]*id=["']topbar["'][^>]*>/.test(html)) errors.push(`${s.file}: 缺 <header id="topbar">`)
    // common.js 左侧栏：每个非 home 屏都能走到全部 8 个入口 + 怎么用 + 设置 + 搜索 + 回首页
    for (const f of SIDE_LINKS) addEdge(s.file, f)
  } else if (/id=["']topbar["']/.test(html)) errors.push('home.html: 不应有顶栏')

  for (const mm of html.matchAll(/href=["']([^"'#]+\.html)[^"']*["']/g)) {
    const href = mm[1]
    if (files.has(href)) addEdge(s.file, href)
    else if (fs.existsSync(path.resolve(V15, href))) {
      // 资源链接（如 ../../explorables/jifen/artifact.html 的动手看）——允许，但不是屏幕边
    } else errors.push(`${s.file}: href="${href}" 不是本套屏幕且文件不存在`)
  }
  if (/(?:href|src)=["']https?:/i.test(html)) errors.push(`${s.file}: 有 http(s) 外链`)
  if (/data-toast|wire\.js|pt-dock|onclick\s*=\s*["'][^"']*location/i.test(html)) errors.push(`${s.file}: 有假入口痕迹`)
  if (/\b(eval\(|new Function\()/i.test(html)) warnings.push(`${s.file}: eval/Function`)
}

// 可达性
const seen = new Set(['home.html'])
const q = ['home.html']
while (q.length) {
  const cur = q.shift()
  for (const nxt of edges.get(cur) || []) if (!seen.has(nxt)) { seen.add(nxt); q.push(nxt) }
}
for (const f of files) if (!seen.has(f)) errors.push(`UNREACHABLE from home.html: ${f}`)

// mustLink
for (const m of manifest.mustLink) {
  if (!(edges.get(m.from)?.has(m.to))) errors.push(`mustLink 缺失: ${m.from} → ${m.to} (${m.why})`)
}

console.log(`v15 gate · ${manifest.screens.length} screens · ${edges.size} pages have out-links · reachable ${seen.size}/${files.size}`)
if (errors.length) { console.log('\n✗ ' + errors.length + ' 个错误'); for (const e of errors) console.log('  - ' + e) }
else console.log('\n✓ 入口闭合通过：' + manifest.screens.length + ' 屏全部从 home 可达，mustLink 全部满足，无外链/无假入口')
if (warnings.length) { console.log('\n警告：'); for (const w of warnings) console.log('  · ' + w) }
process.exit(errors.length ? 1 : 0)
