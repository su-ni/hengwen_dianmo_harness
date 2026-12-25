#!/usr/bin/env node
/**
 * build-motion-mvp.mjs —— 把 designs/v16 的 37 屏提取成动效稿 fragments
 *
 * 产物（每次重跑全量重建 motion-mvp/screens/ 与 motion-mvp/vendor/，不动 motion-mvp 其它文件）：
 *   vendor/common.css     ← designs/v16/common.css
 *   vendor/proto.js       ← designs/v16/proto.js
 *   screens/manifest.json = { nav: screens.json.nav, screens: { "<file>": { id,file,name,face,shell,parent,crumb,leaf } } }
 *   screens/<id>.html     壳屏 = <main class="page"> 内部；无壳屏 = <div class="stage" id="stage"> 内部（去外层 stage 壳）
 *   screens/<id>.css      原 HTML 所有 <style> 内容 + app/src/v16/responsive/<id>.css（若存在；其中改持久壳的规则会被剔除，壳尺寸只在 shell.css 一处）
 *   screens/<id>.js       原 body 内联 <script>（无 src）+ app/src/v16/interactive/<id>.js（若存在），\n;\n 拼接
 *
 * 只读 designs/v16 原稿与 app/src/v16/{responsive,interactive}，只写 designs/v16/motion-mvp/{screens,vendor}。
 * 用法：node scripts/build-motion-mvp.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'designs', 'v16')
const MVP = path.join(SRC, 'motion-mvp')
const OUT_SCREENS = path.join(MVP, 'screens')
const OUT_VENDOR = path.join(MVP, 'vendor')
const RESP_DIR = path.join(ROOT, 'app', 'src', 'v16', 'responsive')
const INT_DIR = path.join(ROOT, 'app', 'src', 'v16', 'interactive')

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
 * 从响应式 CSS 里剔除会改「持久壳」的规则。
 * 原稿每屏都带一份自己的矮窗壳规则（.side-item 25/26/27 各不相同），
 * 动效稿里壳是常驻的：这些规则跟着屏 CSS 进出，每换一屏壳就重新量一次 → 二次重排。
 * 壳的矮窗规则统一收进 shell.css，这里只留屏自己的响应式规则。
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
 * 把会跨屏泄漏的「通用布局选择器」收进本屏自己的层里。
 * 原稿每屏是独立页面，.page / .page-head / .stage 的覆盖规则各写各的；
 * 动效稿里转场期间新旧两层同时挂屏，旧屏 CSS 还在文档里——它的
 * `.v16-root .page { padding: 12px 20px }` 或 `.page-head { height: 36px }`
 * 会先作用到新屏，等落定删掉旧 CSS 时新屏再跳一次（实测 1024×768 今日 padding 20→28）。
 * 只收这三类布局容器，动态挂到 #stage 的 .v16-toast / .v16-note 保持全局，不受影响。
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
        /* 先把前置注释剥掉再拆选择器：原稿常把注释写在规则前，带着注释去匹配会漏掉整条规则 */
        const barePrelude = prelude.replace(/\/\*[\s\S]*?\*\//g, '')
        const sels = barePrelude.split(',').map((x) => x.trim()).filter(Boolean)
        // 注释后不只一条选择器都没命中时，保留原选择器列表（注释也保留）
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

/**
 * 取 <div class="stage" id="stage"> 的内部 HTML（按 div 深度配对，不依赖贪婪正则）。
 * 找不到开标签或未闭合返回 null。
 */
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

/** 取 <main class="... page ..."> 的内部 HTML；找不到返回 null */
function extractMainPageInner(html) {
  const m = html.match(/<main\b[^>]*\bclass=["'][^"']*\bpage\b[^"']*["'][^>]*>([\s\S]*?)<\/main>/i)
  return m ? m[1] : null
}

/** 路径改写：explorables 与 home.html 走仓库根绝对路径（由 serve-motion-mvp 提供真实文件） */
function rewritePaths(frag) {
  return frag
    .replaceAll('../../explorables/', '/explorables/')
    .replaceAll('src="home.html"', 'src="/designs/v16/home.html"')
}

/** 提取 body 内联脚本（无 src 且非空），按文档顺序 */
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

/* 全量重建输出目录 */
fs.rmSync(OUT_SCREENS, { recursive: true, force: true })
fs.mkdirSync(OUT_SCREENS, { recursive: true })
fs.mkdirSync(OUT_VENDOR, { recursive: true })

/* vendor：原样复制 common.css / proto.js */
fs.copyFileSync(path.join(SRC, 'common.css'), path.join(OUT_VENDOR, 'common.css'))
fs.copyFileSync(path.join(SRC, 'proto.js'), path.join(OUT_VENDOR, 'proto.js'))

/* 侧栏导航：技能中心与光环是「系统/实验」页，不进主导航（页面本身仍可直达/被链接进入）。
   只动动效稿的 manifest.nav，不改 designs/v16/screens.json 与 app/src。 */
const NAV_HIDDEN = new Set(['skills.html', 'haloflux.html'])
const navOut = (manifest.nav || [])
  .map((g) => ({ ...g, items: (g.items || []).filter((it) => !NAV_HIDDEN.has(it.file)) }))
  .filter((g) => g.items.length > 0)
const outManifest = { nav: navOut, screens: {} }
const missing = []   // 缺源文件 / 支撑文件
const failures = []  // 片段提取失败（缺 main.page / #stage）
let generated = 0
let totalHtml = 0

for (const s of list) {
  if (!s || !s.id || !s.file) { failures.push('screens.json 项缺 id/file：' + JSON.stringify(s)); continue }
  const htmlPath = path.join(SRC, s.file)
  if (!exists(htmlPath)) { missing.push(s.file); continue }

  let raw
  try { raw = readUtf8(htmlPath) } catch (e) { failures.push(s.file + ': 读取失败 ' + e.message); continue }
  totalHtml += raw.length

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

  /* 样式：原 HTML 所有 <style>（文档顺序）+ responsive/<id>.css */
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

  /* 脚本：body 内联 <script>（无 src）按序 + interactive/<id>.js */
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

  /* manifest 条目：face/crumb/leaf 取原 HTML body 属性，face 用 screens.json 兜底；
     screens.json 里 agent 的 face 是空的，但侧栏有「设置」项 → 按同文件导航项补上 icon 名，
     否则在设置页墨块会消失。shell 用 screens.json */
  let face = attr(bodyOpen, 'data-face') || s.face || ''
  if (!face) {
    const hit = (manifest.nav || []).flatMap((g) => g.items || []).find((it) => it.file === s.file)
    if (hit && hit.icon) face = hit.icon
  }
  const crumb = attr(bodyOpen, 'data-crumb')
  const leaf = attr(bodyOpen, 'data-leaf')
  outManifest.screens[s.file] = {
    id: s.id,
    file: s.file,
    name: s.name || '',
    face,
    shell,
    parent: s.parent || '',
    crumb,
    leaf,
  }
  generated += 1
}

fs.writeFileSync(path.join(OUT_SCREENS, 'manifest.json'), JSON.stringify(outManifest, null, 2) + '\n', 'utf8')

/* 汇总输出 */
const shellCount = Object.values(outManifest.screens).filter((x) => x.shell).length
const shelllessCount = generated - shellCount
console.log('✓ motion-mvp 已生成：' + generated + '/' + list.length + ' 屏（壳屏 ' + shellCount + '，无壳 ' + shelllessCount + '，源 HTML ' + Math.round(totalHtml / 1024) + 'KB）')
console.log('  输出：designs/v16/motion-mvp/screens/（<id>.html/.css/.js + manifest.json）与 vendor/（common.css、proto.js）')
console.log('  缺文件：' + (missing.length ? missing.join(', ') : '无'))

if (failures.length) {
  console.error('✗ 生成失败：\n - ' + failures.join('\n - '))
  process.exit(1)
}
if (missing.length) {
  console.error('✗ 有缺文件，生成不完整')
  process.exit(1)
}
