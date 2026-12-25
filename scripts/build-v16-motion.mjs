#!/usr/bin/env node
/**
 * build-v16-motion.mjs —— 把动效稿的屏运行时资产生成到正式入口（app/public/v16/motion/）
 *
 * 与 scripts/build-motion-mvp.mjs 同一套提取/作用域规则（独立的动效设计稿仍由它生成），区别只有产物位置与路径：
 *   app/public/v16/motion/screens/<id>.html   壳屏 = <main class="page"> 内部；无壳屏 = <div class="stage"> 内部
 *   app/public/v16/motion/screens/<id>.css    原 <style> + app/src/v16/responsive/<id>.css
 *                                             （剔除持久壳规则 stripShellRules；.page/.page-head/.stage 收进本屏层 scopeLayoutRules）
 *   app/public/v16/motion/screens/<id>.js     原 body 内联脚本 + app/src/v16/interactive/<id>.js
 *   app/public/v16/motion/screens/manifest.json
 *   app/public/v16/motion/vendor/proto.js     用 app/src/v16/proto.js（按 window.__v16File 判屏，适配 hash 路由）
 *
 * 资源路径改写为正式 app 的公开路径：../../explorables/ → /app/v16/explorables/；src="home.html" → /app/v16/embed/home.html
 * 侧栏导航（manifest.nav）：技能中心、光环不进主导航（与动效稿一致，仍可直达/被页内链接进入）
 *
 * 只读 designs/v16 原稿与 app/src/v16/{responsive,interactive,proto.js}，只写 app/public/v16/motion/。
 * 用法：node scripts/build-v16-motion.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'designs', 'v16')
const OUT = path.join(ROOT, 'app', 'public', 'v16', 'motion')
const OUT_SCREENS = path.join(OUT, 'screens')
const OUT_VENDOR = path.join(OUT, 'vendor')
const RESP_DIR = path.join(ROOT, 'app', 'src', 'v16', 'responsive')
const INT_DIR = path.join(ROOT, 'app', 'src', 'v16', 'interactive')
const APP_PROTO = path.join(ROOT, 'app', 'src', 'v16', 'proto.js')

const readUtf8 = (p) => fs.readFileSync(p, 'utf8')
const exists = (p) => fs.existsSync(p) && fs.statSync(p).isFile()

/** 取 HTML 开标签上的属性值（宽松匹配，取不到返回 ''） */
function attr(openTag, name) {
  const m = openTag.match(new RegExp(name + '=["\']([^"\']*)["\']'))
  return m ? m[1] : ''
}

/** 去掉所有 <script ...>...</script>（含带 src 的） */
function stripScripts(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
}

/**
 * 从响应式 CSS 里剔除会改「持久壳」的规则（同 build-motion-mvp）：
 * 壳是常驻的，屏 CSS 跟着屏进出若改 .side* / .topbar / .tb-* 会让壳每换一屏重排一次。
 */
const SHELL_SELECTOR = /(^|,)\s*(?:\.v16-root\s+)?\.(?:side(?:-[a-z0-9-]+)?|topbar|tb-[a-z0-9-]+|shell|main-col)\b/i
function stripShellRules(css) {
  let out = ''
  let i = 0
  const n = css.length
  function blockEnd(openIdx) {
    let depth = 0
    let j = openIdx
    while (j < n) {
      if (css[j] === '{') depth += 1
      else if (css[j] === '}') { depth -= 1; if (depth === 0) return j + 1 }
      j += 1
    }
    return n
  }
  while (i < n) {
    const brace = css.indexOf('{', i)
    if (brace < 0) { out += css.slice(i); break }
    const prelude = css.slice(i, brace)
    const trimmed = prelude.replace(/\/\*[\s\S]*?\*\//g, '').trim()
    const end = blockEnd(brace)
    if (/^@(?:media|supports|layer|container)\b/i.test(trimmed)) {
      const inner = css.slice(brace + 1, end - 1)
      out += prelude + '{' + stripShellRules(inner) + '}'
      i = end
      continue
    }
    if (/^@/.test(trimmed) || !SHELL_SELECTOR.test(trimmed)) {
      out += css.slice(i, end)
    }
    i = end
  }
  return out.replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * 把会跨屏泄漏的「通用布局选择器」收进本屏自己的层里（同 build-motion-mvp）：
 * 转场期间新旧两层同时挂屏，旧屏 CSS 里的 .page / .page-head / .stage 不能作用到新屏。
 */
function scopeLayoutRules(css, file) {
  const scope = '.mv-layer[data-mv-file="' + file + '"]'
  function scopeOne(sel) {
    const s = sel.trim().replace(/\s+/g, ' ')
    if (!s) return s
    const root = s.replace(/^\.v16-root\s+/, '')
    if (/^\.stage(?=$|[\s.:#\[>+~])/.test(root)) {
      const rest = root.slice('.stage'.length)
      if (!rest || /^::?(?:before|after)$/.test(rest)) return scope + ' > .mv-full-page' + rest
      if (/^[\s>+~]/.test(rest)) return scope + ' ' + rest.replace(/^\s*[>+~]\s*/, '')
      return scope + ' > .mv-full-page' + rest
    }
    if (/^\.page-head(?=$|[\s.:#\[>+~])/.test(root)) {
      return scope + ' ' + root
    }
    if (/^\.page(?=$|[\s.:#\[>+~])/.test(root)) {
      return scope + ' ' + root
    }
    return null
  }
  function rewrite(body) {
    let out = ''
    let i = 0
    const n = body.length
    while (i < n) {
      const brace = body.indexOf('{', i)
      if (brace < 0) { out += body.slice(i); break }
      const prelude = body.slice(i, brace)
      const trimmed = prelude.replace(/\/\*[\s\S]*?\*\//g, '').trim()
      let depth = 0
      let j = brace
      for (; j < n; j++) {
        if (body[j] === '{') depth += 1
        else if (body[j] === '}') { depth -= 1; if (depth === 0) { j += 1; break } }
      }
      if (/^@(?:media|supports|layer|container)\b/i.test(trimmed)) {
        out += prelude + '{' + rewrite(body.slice(brace + 1, j - 1)) + '}'
      } else if (/^@/.test(trimmed)) {
        out += body.slice(i, j)
      } else {
        /* 先剥前置注释再拆选择器，注释后整条规则保留 */
        const barePrelude = prelude.replace(/\/\*[\s\S]*?\*\//g, '')
        const sels = barePrelude.split(',').map((x) => x.trim()).filter(Boolean)
        let changed = false
        const mapped = sels.map((sel) => {
          const r = scopeOne(sel)
          if (r) { changed = true; return r }
          return sel
        })
        out += (changed ? '\n' + mapped.join(', ') : prelude) + '{' + body.slice(brace + 1, j - 1) + '}'
      }
      i = j
    }
    return out
  }
  return rewrite(css).replace(/\n{3,}/g, '\n\n').trim()
}

/** 取 <div class="stage" id="stage"> 的内部 HTML（按 div 深度配对） */
function extractStageInner(html) {
  const open = /<div\b[^>]*\bid=["']stage["'][^>]*>/i.exec(html)
  if (!open) return null
  const start = open.index + open[0].length
  const tagRe = /<div\b[^>]*>|<\/div\s*>/gi
  tagRe.lastIndex = start
  let depth = 1
  let m
  while ((m = tagRe.exec(html))) {
    if (m[0][1] === '/') depth -= 1
    else if (!/\/>$/.test(m[0])) depth += 1
    if (depth === 0) return html.slice(start, m.index)
  }
  return null
}

/** 取 <main class="... page ..."> 的内部 HTML */
function extractMainPageInner(html) {
  const m = html.match(/<main\b[^>]*\bclass=["'][^"']*\bpage\b[^"']*["'][^>]*>([\s\S]*?)<\/main>/i)
  return m ? m[1] : null
}

/** 路径改写：正式 app 的 public 挂载路径（/app/ 是 Vite base） */
function rewritePaths(frag) {
  return frag
    .replaceAll('../../explorables/', '/app/v16/explorables/')
    .replaceAll('src="home.html"', 'src="/app/v16/embed/home.html"')
}

function extractInlineScripts(bodyInner) {
  const out = []
  for (const m of bodyInner.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/.test(m[1])) continue
    const code = m[2].trim()
    if (code) out.push(code)
  }
  return out
}

/* ------------------------------------------------------------------ 主流程 */
if (!exists(path.join(SRC, 'screens.json'))) {
  console.error('✗ 找不到 designs/v16/screens.json')
  process.exit(1)
}
const manifest = JSON.parse(readUtf8(path.join(SRC, 'screens.json')))
const list = Array.isArray(manifest.screens) ? manifest.screens : []

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT_SCREENS, { recursive: true })
fs.mkdirSync(OUT_VENDOR, { recursive: true })

if (!exists(APP_PROTO)) {
  console.error('✗ 找不到 app/src/v16/proto.js')
  process.exit(1)
}
fs.copyFileSync(APP_PROTO, path.join(OUT_VENDOR, 'proto.js'))

/* 侧栏导航：技能中心与光环不进主导航（与动效稿一致），页面本身仍可直达/被链接进入 */
const NAV_HIDDEN = new Set(['skills.html', 'haloflux.html', 'stats.html'])
const navOut = (manifest.nav || [])
  .map((g) => ({ ...g, items: (g.items || []).filter((it) => !NAV_HIDDEN.has(it.file)) }))
  .filter((g) => g.items.length > 0)
const outManifest = { nav: navOut, screens: {} }
const missing = []
const failures = []
let generated = 0

for (const s of list) {
  if (!s || !s.id || !s.file) { failures.push('screens.json 项缺 id/file：' + JSON.stringify(s)); continue }
  const htmlPath = path.join(SRC, s.file)
  if (!exists(htmlPath)) { missing.push(s.file); continue }

  let raw
  try { raw = readUtf8(htmlPath) } catch (e) { failures.push(s.file + ': 读取失败 ' + e.message); continue }

  const bodyOpen = (raw.match(/<body\b([^>]*)>/i) || ['', ''])[1]
  const bodyMatch = raw.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)
  const bodyInner = bodyMatch ? bodyMatch[1] : ''
  const bodyNoScript = stripScripts(bodyInner)

  const shell = s.shell !== false
  let frag = null
  if (shell) {
    frag = extractMainPageInner(bodyNoScript)
    if (frag === null) { failures.push(s.file + ': 缺 <main class="page">'); continue }
  } else {
    frag = extractStageInner(bodyNoScript)
    if (frag === null) { failures.push(s.file + ': 缺 <div class="stage" id="stage">'); continue }
  }
  frag = rewritePaths(stripScripts(frag)).trim()

  /* 样式：原 HTML 所有 <style>（按序）+ responsive/<id>.css */
  const cssParts = []
  for (const m of raw.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    const c = m[1].trim()
    if (c) cssParts.push(scopeLayoutRules(c, s.file))
  }
  const respPath = path.join(RESP_DIR, s.id + '.css')
  if (exists(respPath)) {
    const c = stripShellRules(readUtf8(respPath).trim())
    if (c) cssParts.push(scopeLayoutRules(c, s.file))
  }
  const css = cssParts.join('\n')

  /* 脚本：body 内联脚本 + interactive/<id>.js */
  const jsParts = extractInlineScripts(bodyInner)
  const intPath = path.join(INT_DIR, s.id + '.js')
  if (exists(intPath)) {
    const c = readUtf8(intPath).trim()
    if (c) jsParts.push(c)
  }
  const js = jsParts.join('\n;\n')

  fs.writeFileSync(path.join(OUT_SCREENS, s.id + '.html'), frag, 'utf8')
  fs.writeFileSync(path.join(OUT_SCREENS, s.id + '.css'), css, 'utf8')
  fs.writeFileSync(path.join(OUT_SCREENS, s.id + '.js'), js, 'utf8')

  /* face 缺失时按同文件导航项补 icon 名（agent 设置页），墨块才不会消失 */
  let face = attr(bodyOpen, 'data-face') || s.face || ''
  if (!face) {
    const hit = (manifest.nav || []).flatMap((g) => g.items || []).find((it) => it.file === s.file)
    if (hit && hit.icon) face = hit.icon
  }
  outManifest.screens[s.file] = {
    id: s.id,
    file: s.file,
    name: s.name || '',
    face,
    shell,
    parent: s.parent || '',
    crumb: attr(bodyOpen, 'data-crumb'),
    leaf: attr(bodyOpen, 'data-leaf'),
  }
  generated += 1
}

fs.writeFileSync(path.join(OUT_SCREENS, 'manifest.json'), JSON.stringify(outManifest, null, 2) + '\n', 'utf8')

const shellCount = Object.values(outManifest.screens).filter((x) => x.shell).length
console.log('✓ 正式 app 动效运行时资产生成：' + generated + '/' + list.length + ' 屏（有壳 ' + shellCount + '，无壳 ' + (generated - shellCount) + '）')
console.log('  输出：app/public/v16/motion/screens/ 与 vendor/proto.js')
console.log('  缺文件：' + (missing.length ? missing.join(', ') : '无'))

if (failures.length) {
  console.error('✗ 生成失败：\n - ' + failures.join('\n - '))
  process.exit(1)
}
if (missing.length) {
  console.error('✗ 有缺文件，生成不完整')
  process.exit(1)
}
