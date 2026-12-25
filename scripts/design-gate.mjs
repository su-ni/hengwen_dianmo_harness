#!/usr/bin/env node
/**
 * 设计稿 · 入口闭合门（通用版，v16 起各版设计稿共用）
 *
 * 用法：node scripts/design-gate.mjs <设计稿目录>
 * 例：  node scripts/design-gate.mjs designs/v16
 *
 * 读 <dir>/screens.json，检查：
 *  1) 清单里的屏文件都在；<title> 带「衡文点墨」；引了 common.css / common.js；
 *     <body data-face> 与清单一致；有壳的屏有 <header id="topbar">，无壳的屏没有
 *  2) 每个 href 要么指向本套屏、要么是盘上真实存在的资源文件（无死链、无外链）
 *  3) 把 common.js 注入的壳链接（清单 shellLinks）算进去后，从 entry 出发能走到全部屏
 *  4) 清单 mustLink 全部满足
 *  5) 没有 data-toast / wire.js / pt-dock / onclick=location 这类假入口
 *  6) 没有 emoji（✓ ✗ ☐ 这类符号放行）；没有一批明令禁止的提示性文案
 *
 * 有任何一条不过，退出码 1，并把逐条错误打到 stdout。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dirArg = process.argv[2]
if (!dirArg) {
  console.error('用法：node scripts/design-gate.mjs <设计稿目录>')
  process.exit(2)
}
const DIR = path.resolve(ROOT, dirArg)
const manifestPath = path.join(DIR, 'screens.json')
if (!fs.existsSync(manifestPath)) {
  console.error(`找不到清单：${manifestPath}`)
  process.exit(2)
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))

const screens = manifest.screens || []
const files = new Set(screens.map((s) => s.file))
const entry = manifest.entry || 'home.html'
const shellLinks = manifest.shellLinks || []
const errors = []
const warnings = []
const edges = new Map()

function addEdge(from, to) {
  if (!edges.has(from)) edges.set(from, new Set())
  edges.get(from).add(to)
}

/* emoji：只认「图形符号」区段；对勾、叉、方框这类排版符号放行 */
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu
const EMOJI_ALLOW_RE = /[\u2713\u2717\u2715\u2718\u2610\u2611\u2612]/gu
/* 用户明令禁止出现在界面里的文案（提示性小字 / 讨好式标题 / 批注字） */
const BANNED_TEXT = [
  '这题怎么算', '共享库命中', '断言 7/7', '设计说明', '演示样例', '示例数据',
  'lorem ipsum', 'TODO', 'FIXME',
]

if (!files.has(entry)) errors.push(`清单里的入口 ${entry} 不在 screens 里`)

for (const s of screens) {
  const p = path.join(DIR, s.file)
  const shell = s.shell !== false
  if (!fs.existsSync(p)) { errors.push(`MISSING file ${s.file}`); continue }
  const html = fs.readFileSync(p, 'utf8')

  if (!/<title>[^<]*衡文点墨[^<]*<\/title>/.test(html)) errors.push(`${s.file}: <title> 缺 衡文点墨`)
  if (!/rel=["']stylesheet["'][^>]*href=["']common\.css["']/.test(html)) errors.push(`${s.file}: 没引 common.css`)
  if (!/<script[^>]*src=["']common\.js["']/.test(html)) errors.push(`${s.file}: 没引 common.js`)

  const mFace = html.match(/<body[^>]*data-face=["']([^"']*)["']/)
  if (!mFace) errors.push(`${s.file}: <body data-face> 缺失`)
  else if (mFace[1] !== (s.face || '')) errors.push(`${s.file}: data-face="${mFace[1]}" ≠ 清单 "${s.face || ''}"`)

  const hasTopbar = /<header[^>]*id=["']topbar["'][^>]*>/.test(html)
  if (shell) {
    if (!hasTopbar) errors.push(`${s.file}: 缺 <header id="topbar">`)
    // common.js 注入的壳：每个有壳的屏都能走到全部壳链接
    for (const f of shellLinks) addEdge(s.file, f)
  } else if (hasTopbar) errors.push(`${s.file}: 无壳的屏不应有顶栏`)

  for (const mm of html.matchAll(/href=["']([^"'#]+\.html)[^"']*["']/g)) {
    const href = mm[1]
    if (files.has(href)) addEdge(s.file, href)
    else if (fs.existsSync(path.resolve(DIR, href))) {
      // 资源链接（如动手看的 ../../explorables/jifen/artifact.html）：允许，但不算屏幕边
    } else errors.push(`${s.file}: href="${href}" 不是本套屏幕且文件不存在`)
  }
  if (/(?:href|src)=["']https?:/i.test(html)) errors.push(`${s.file}: 有 http(s) 外链`)
  if (/data-toast|wire\.js|pt-dock|onclick\s*=\s*["'][^"']*location/i.test(html)) errors.push(`${s.file}: 有假入口痕迹`)

  const emoji = (html.replace(EMOJI_ALLOW_RE, '').match(EMOJI_RE) || [])
  if (emoji.length) errors.push(`${s.file}: 有 emoji ${[...new Set(emoji)].slice(0, 8).join(' ')}（图标一律内联 SVG）`)
  for (const t of BANNED_TEXT) if (html.includes(t)) errors.push(`${s.file}: 有被禁止的文案「${t}」`)

  if (/\b(eval\(|new Function\()/i.test(html)) warnings.push(`${s.file}: eval/Function`)
}

/* 可达性：从 entry 出发做广度优先 */
const seen = new Set([entry])
const q = [entry]
while (q.length) {
  const cur = q.shift()
  for (const nxt of edges.get(cur) || []) if (!seen.has(nxt)) { seen.add(nxt); q.push(nxt) }
}
for (const f of files) if (!seen.has(f)) errors.push(`UNREACHABLE 从 ${entry} 到不了: ${f}`)

/* mustLink：每个模块的归属入口必须在 */
for (const m of manifest.mustLink || []) {
  if (!files.has(m.from)) { errors.push(`mustLink 的 from 不在清单: ${m.from}`); continue }
  if (!(edges.get(m.from)?.has(m.to))) errors.push(`mustLink 缺失: ${m.from} → ${m.to}（${m.why}）`)
}

console.log(`design gate · ${DIR.replace(ROOT, '').replace(/^[\\/]/, '')} · ${screens.length} 屏 · ${edges.size} 屏有出链 · 可达 ${seen.size}/${files.size} · mustLink ${(manifest.mustLink || []).length} 条`)
if (errors.length) {
  console.log(`\n✗ ${errors.length} 个错误`)
  for (const e of errors) console.log('  - ' + e)
} else {
  console.log(`\n✓ 入口闭合通过：${screens.length} 屏全部从 ${entry} 可达，mustLink 全部满足，无外链 / 无假入口 / 无 emoji / 无被禁文案`)
}
if (warnings.length) { console.log('\n警告：'); for (const w of warnings) console.log('  · ' + w) }
process.exit(errors.length ? 1 : 0)
