#!/usr/bin/env node
/**
 * 前端重构质量门（docs/前端重构-设计与执行.md 第 1 周地基）
 *
 * 用法（仓库根目录）：
 *   node scripts/gate.mjs
 *
 * 依次执行三件事：
 *   1. 类型检查：app/ 下 node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
 *   2. 构建：    app/ 下 npx vite build（shell:true，Windows 上 npx 才能起）
 *   3. 静态审计：
 *      a) app/src 里 "as any" / ": any" 的出现次数
 *      b) 所有 CSS 里 --tx3 / --ptx3 的定义值，按各自落脚的底
 *         （--tx3 → --card #111111；--ptx3 → 纸面 #EFE7D6）算 WCAG 对比度
 *      c) app/src 里自定义 window 事件（sd:* / cv:*）的去重列表
 *      d) app/src 里 ErrorBoundary / componentDidCatch 的命中数
 *      e) 页面清单一致性：app/src/routes.ts 是唯一真源，server/nav.py 的
 *         CATALOG / TAB_KEYS / rail 归属、server/tools.py 的 _GS_PAGES
 *         必须是它的子集/镜像；写 location.hash 的入口只剩 App.go() 与 lib/go.ts 兜底
 *
 * 退出码：tsc 非 0、build 非 0、任一文本对比度 < 4.5、页面清单漂移 → 1，否则 0。
 * （--tx3 / --ptx3 一个都找不到也算红：门禁不能因为令牌被删而静默放行。）
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const APP_DIR = path.join(ROOT, 'app')
const SRC_DIR = path.join(APP_DIR, 'src')

// 与设计文档 3.4 / 1.3 节一致的验收基准
const CARD = '#111111' // --card
const PAPER = '#EFE7D6' // 纸面
const MIN_CONTRAST = 4.5 // WCAG AA 正文

const red = [] // 所有变红项，最后统一决定退出码

/* ---------------------------------------------------------------- 工具 */

function log(msg = '') {
  process.stdout.write(msg + '\n')
}

function section(title) {
  log('')
  log('─'.repeat(64))
  log(title)
  log('─'.repeat(64))
}

/** 递归列出目录下所有文件（不跟随符号链接，node_modules 不在 src 内） */
function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, out)
    else if (entry.isFile()) out.push(full)
  }
  return out
}

function rel(file) {
  return path.relative(ROOT, file).replace(/\\/g, '/')
}

/**
 * 运行一个子进程步骤。输出直接继承到终端，便于看 tsc/build 原始报错。
 * shell 参数显式传入：Windows 上 npx 必须走 shell。
 */
function runStep(label, command, args, { cwd, shell = false } = {}) {
  section(label)
  log(`$ ${command} ${args.join(' ')}`)
  log(`  cwd: ${rel(cwd)}`)

  const started = Date.now()
  const result = spawnSync(command, args, {
    cwd,
    shell,
    stdio: 'inherit',
    env: process.env,
  })
  const seconds = ((Date.now() - started) / 1000).toFixed(1)

  if (result.error) {
    log(`[FAIL] ${label}：无法启动子进程 —— ${result.error.message}`)
    red.push(label)
    return false
  }
  if (result.status !== 0) {
    log(`[FAIL] ${label}：退出码 ${result.status}，用时 ${seconds}s`)
    red.push(label)
    return false
  }
  log(`[PASS] ${label}：退出码 0，用时 ${seconds}s`)
  return true
}

/* ------------------------------------------------------- 静态审计：any */

function auditAny() {
  section('3a. 静态审计：any 计数（app/src）')
  const files = walkFiles(SRC_DIR)
  let asAnyLines = 0
  let asAnyOccurrences = 0
  let colonAnyLines = 0
  let colonAnyOccurrences = 0

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8')
    const lines = text.split(/\r?\n/)
    for (const line of lines) {
      if (line.includes('as any')) asAnyLines++
      if (line.includes(': any')) colonAnyLines++
    }
    asAnyOccurrences += (text.match(/as any/g) || []).length
    colonAnyOccurrences += (text.match(/: any/g) || []).length
  }

  log(`扫描文件：${files.length} 个（app/src 全部文本文件）`)
  log(`"as any" ：${asAnyLines} 行命中 / ${asAnyOccurrences} 处`)
  log(`": any"  ：${colonAnyLines} 行命中 / ${colonAnyOccurrences} 处`)
  log('（行命中口径 = grep -rn | wc -l，与设计文档 1.5/E1 的 101 / 205 对齐）')

  return {
    asAny: { lines: asAnyLines, occurrences: asAnyOccurrences },
    colonAny: { lines: colonAnyLines, occurrences: colonAnyOccurrences },
  }
}

/* ------------------------------------------------- 静态审计：对比度 */

/** 解析 #RGB / #RRGGBB / rgb() / rgba()，返回 {r,g,b}；无法解析返回 null */
function parseColor(raw) {
  const value = String(raw).trim().toLowerCase()
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/)
  if (hex) {
    let h = hex[1]
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    }
  }
  const rgb = value.match(/^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/)
  if (rgb) {
    const [r, g, b] = [rgb[1], rgb[2], rgb[3]].map(Number)
    if ([r, g, b].every((n) => n >= 0 && n <= 255)) return { r, g, b }
  }
  return null
}

/** WCAG 2.x 相对亮度 */
function relativeLuminance({ r, g, b }) {
  const channel = (v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG 2.x 对比度，返回值 ≥ 1 */
function contrastRatio(a, b) {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  const [light, dark] = la >= lb ? [la, lb] : [lb, la]
  return (light + 0.05) / (dark + 0.05)
}

function auditContrast() {
  section('3b. 静态审计：--tx3 / --ptx3 对比度（WCAG）')

  const cssFiles = walkFiles(SRC_DIR).filter((f) => f.endsWith('.css'))
  const definitions = []
  // 同时匹配 --tx3 与 --ptx3；值截到分号/右花括号/换行
  const pattern = /--(tx3|ptx3)\s*:\s*([^;}\n]+)/g

  for (const file of cssFiles) {
    const text = fs.readFileSync(file, 'utf8')
    for (const match of text.matchAll(pattern)) {
      const token = `--${match[1]}`
      const value = match[2].trim()
      const line = text.slice(0, match.index).split(/\r?\n/).length
      definitions.push({ token, value, file, line })
    }
  }

  log(`扫描 CSS：${cssFiles.length} 个文件，找到 ${definitions.length} 处定义`)

  /* 每种三级文字只在它真正落脚的底上验收（SPEC 3.4 令牌表）：
       --tx3  深色壳的三级字 → 底色取 --card #111111（bg/bg2/card2/card3 里最亮，对比最低、最严）
       --ptx3 纸面的三级字   → 底色取 --paper #EFE7D6（paper/paper2/paper3 里最亮，对比最低、最严）
     不能拿同一个值同时压两侧：对 #111 需要亮度 ≥0.200，对 #EFE7D6 需要 ≤0.140，
     两个区间没有交集 —— 交叉验收在数学上永远红，不是令牌改得不对。 */
  const SURFACES = {
    '--tx3': { hex: CARD, label: '--card' },
    '--ptx3': { hex: PAPER, label: '纸面' },
  }
  log('验收底：--tx3 → --card；--ptx3 → 纸面（各取该侧最亮底 = 最严）')

  const rows = []
  let worst = Infinity

  for (const def of definitions) {
    const where = `${rel(def.file)}:${def.line}`
    const color = parseColor(def.value)

    if (!color) {
      log(`[FAIL] ${def.token} = ${def.value}  (${where}) —— 颜色无法解析，不能验收`)
      red.push(`${def.token} 颜色无法解析`)
      continue
    }

    const surface = SURFACES[def.token]
    if (!surface) {
      log(`[FAIL] ${def.token} = ${def.value}  (${where}) —— 没有登记验收底，不能静默放行`)
      red.push(`${def.token} 未登记验收底`)
      continue
    }

    const ratio = contrastRatio(color, parseColor(surface.hex))
    const ok = ratio >= MIN_CONTRAST
    worst = Math.min(worst, ratio)
    if (!ok) {
      red.push(`${def.token} 对${surface.label}对比度 ${ratio.toFixed(2)} < ${MIN_CONTRAST}`)
    }

    log(`${def.token} = ${def.value}  (${where})`)
    log(`  vs ${surface.label} ${surface.hex} : ${ratio.toFixed(2)}:1  ${ok ? 'PASS' : `FAIL (< ${MIN_CONTRAST})`}`)
    rows.push({ token: def.token, value: def.value, where, surface: surface.label, ratio, ok })
  }

  for (const token of ['--tx3', '--ptx3']) {
    if (!definitions.some((d) => d.token === token)) {
      log(`[FAIL] 未找到 ${token} 的定义（令牌被删或改名，门禁不能放行）`)
      red.push(`缺少 ${token} 定义`)
    }
  }

  return { definitions: rows, worst: definitions.length ? worst : null }
}

/* --------------------------------------- 静态审计：window 事件 / 边界 */

function auditEventsAndBoundaries() {
  section('3c. 静态审计：自定义 window 事件（sd:* / cv:*）')
  const files = walkFiles(SRC_DIR)
  const events = new Set()
  // 只认带引号的字面量：'sd:xxx' / "sd:xxx" / `sd:xxx`
  const eventPattern = /['"`]((?:sd|cv):[A-Za-z0-9_-]+)['"`]/g

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8')
    for (const match of text.matchAll(eventPattern)) events.add(match[1])
  }

  const sorted = [...events].sort()
  log(`去重后 ${sorted.length} 个：`)
  for (const name of sorted) log(`  - ${name}`)

  section('3d. 静态审计：错误边界命中数')
  let boundaryHits = 0
  let boundaryFiles = 0
  const boundaryPattern = /ErrorBoundary|componentDidCatch/

  for (const file of files) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
    const hits = lines.filter((line) => boundaryPattern.test(line)).length
    if (hits > 0) {
      boundaryHits += hits
      boundaryFiles++
    }
  }

  log(`ErrorBoundary / componentDidCatch ：${boundaryHits} 行命中（${boundaryFiles} 个文件）`)
  log('（0 命中 = 还没有任何错误边界，见设计文档 1.1/A2）')

  return { events: sorted, boundaryHits, boundaryFiles }
}

/* ------------------------------------------- 静态审计：页面清单唯一真源 */

/** 去掉 // 行注释与块注释：注释里写着「以前这里 location.hash = …」，那不算代码 */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

/**
 * 页面清单只能有一份（docs/前端重构-设计与执行.md 1.2/B1）。
 * 前端真源 = app/src/routes.ts 的 ROUTE_TABLE；
 * 后端不引跨语言构建，靠这里校验手写镜像有没有漂：
 *   server/nav.py  CATALOG（AI 可挑的页） / TAB_KEYS（顶栏胶囊） / rail 归属
 *   server/tools.py _GS_PAGES（全局搜索的「页面」一路）
 * 另查 B4：写 location.hash 的入口必须只剩 App 的 go()/地址同步与 lib/go.ts 兜底。
 */
function auditRoutes() {
  section('3e. 静态审计：页面清单一致性（app/src/routes.ts = 唯一真源）')

  const routesFile = path.join(SRC_DIR, 'routes.ts')
  if (!fs.existsSync(routesFile)) {
    log('[FAIL] 找不到 app/src/routes.ts')
    red.push('缺少 app/src/routes.ts')
    return null
  }

  const src = stripComments(fs.readFileSync(routesFile, 'utf8'))
  /* 表里每项占一行：{ key: 'today', ... }。只认行首这一种写法 ——
     写成跨行会解析成 0 项，下面的数量检查会当场报红，不会静默放行。 */
  const entries = [...src.matchAll(/^\s*\{ key: '([A-Za-z0-9_]+)',([^\n]*)\},?\s*$/gm)]
    .map((m) => ({ key: m[1], rest: m[2] }))
  const keys = entries.map((e) => e.key)

  if (entries.length < 19) {
    log(`[FAIL] ROUTE_TABLE 只解析出 ${entries.length} 项（应 ≥ 19）；条目是不是写成跨行了？`)
    red.push('routes.ts 条目解析不足')
  }
  const dup = keys.filter((k, i) => keys.indexOf(k) !== i)
  if (dup.length) {
    log(`[FAIL] routes.ts 有重复 key：${[...new Set(dup)].join(', ')}`)
    red.push('routes.ts key 重复')
  }

  /* 必填字段：少一个就派不出左栏 / 胶囊 / 后端白名单 */
  const REQUIRED = ['title:', 'face:', 'icon:', 'needsCourse:', 'rail:', 'tab:', 'catalog:']
  const missing = []
  for (const e of entries) {
    for (const f of REQUIRED) if (!e.rest.includes(f)) missing.push(`${e.key} 缺 ${f.replace(':', '')}`)
  }
  if (missing.length) {
    log(`[FAIL] 字段不全：${missing.join('；')}`)
    red.push('routes.ts 字段不全')
  }

  const hasTrue = (e, name) => new RegExp(`\\b${name}: true`).test(e.rest)
  const railKeys = entries.filter((e) => /rail: '(main|tail)'/.test(e.rest)).map((e) => e.key)
  const tabKeys = entries.filter((e) => hasTrue(e, 'tab')).map((e) => e.key)
  const catalogKeys = entries.filter((e) => hasTrue(e, 'catalog')).map((e) => e.key)

  log(`routes.ts：${entries.length} 项；左栏 ${railKeys.length}、胶囊 ${tabKeys.length}、交后端 ${catalogKeys.length}`)
  log(`  key：${keys.join(', ')}`)

  /* ---------------- 后端镜像 1：server/nav.py ---------------- */
  const navPy = fs.readFileSync(path.join(ROOT, 'server', 'nav.py'), 'utf8')
  const catBlock = (navPy.match(/CATALOG:\s*dict\[str,\s*dict\[str,\s*Any\]\]\s*=\s*\{([\s\S]*?)\n\}/) || [])[1] || ''
  const catKeys = [...catBlock.matchAll(/^\s*"([A-Za-z0-9_]+)":/gm)].map((m) => m[1])
  const tabBlock = (navPy.match(/TAB_KEYS\s*=\s*\{([^}]*)\}/) || [])[1] || ''
  const pyTabs = [...tabBlock.matchAll(/"([A-Za-z0-9_]+)"/g)].map((m) => m[1])
  /* 左栏：CATALOG 里没标 rail=False 的项 */
  const railFalse = new Set(
    [...catBlock.matchAll(/^\s*"([A-Za-z0-9_]+)":\s*\{[^\n]*"rail":\s*False/gm)].map((m) => m[1]),
  )
  const pyRail = catKeys.filter((k) => !railFalse.has(k))

  const sameOrder = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
  const sameSet = (a, b) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i])

  if (!sameOrder(catKeys, catalogKeys)) {
    log(`[FAIL] server/nav.py CATALOG 与 routes.ts 的 catalog 项不一致`)
    log(`  nav.py ：${catKeys.join(', ')}`)
    log(`  routes ：${catalogKeys.join(', ')}`)
    red.push('nav.py CATALOG 与 routes.ts 漂移')
  } else {
    log(`[PASS] nav.py CATALOG：${catKeys.length} 项，key 与顺序一致`)
  }

  if (!sameSet(pyTabs, tabKeys)) {
    log(`[FAIL] server/nav.py TAB_KEYS 与 routes.ts 的 tab 项不一致`)
    log(`  nav.py ：${[...pyTabs].sort().join(', ')}`)
    log(`  routes ：${[...tabKeys].sort().join(', ')}`)
    red.push('nav.py TAB_KEYS 与 routes.ts 漂移')
  } else {
    log(`[PASS] nav.py TAB_KEYS：${pyTabs.length} 项，集合一致`)
  }

  if (!sameOrder(pyRail, railKeys)) {
    log(`[FAIL] server/nav.py 的左栏项（CATALOG 去掉 rail=False）与 routes.ts 的 rail 项不一致`)
    log(`  nav.py ：${pyRail.join(', ')}`)
    log(`  routes ：${railKeys.join(', ')}`)
    red.push('nav.py 左栏项与 routes.ts 漂移')
  } else {
    log(`[PASS] nav.py 左栏项：${pyRail.length} 项，key 与顺序一致`)
  }

  /* ---------------- 后端镜像 2：server/tools.py _GS_PAGES ---------------- */
  /* 本步按硬规则不动 tools.py，只校验它的页名仍是 routes.ts 的子集：
     搜索「页面」一路跳过去必须真到得了那一页，不然就是死链接。 */
  const toolsPy = fs.readFileSync(path.join(ROOT, 'server', 'tools.py'), 'utf8')
  const gsBlock = (toolsPy.match(/_GS_PAGES\s*=\s*\[([\s\S]*?)\n\]/) || [])[1] || ''
  const gsKeys = [...gsBlock.matchAll(/\([^()]*?"([A-Za-z0-9_]+)"\)/g)].map((m) => m[1])
  const gsUnknown = gsKeys.filter((k) => keys.indexOf(k) < 0)
  if (!gsKeys.length) {
    log('[FAIL] 解析不到 _GS_PAGES（格式变了？）')
    red.push('tools.py _GS_PAGES 无法解析')
  } else if (gsUnknown.length) {
    log(`[FAIL] tools.py _GS_PAGES 出现 routes.ts 里没有的页名：${gsUnknown.join(', ')}`)
    red.push('tools.py _GS_PAGES 与 routes.ts 漂移')
  } else {
    log(`[PASS] tools.py _GS_PAGES：${gsKeys.length} 项全部是 routes.ts 的合法页名`)
  }

  /* ---------------- B4：location.hash 写入口必须收口 ---------------- */
  /* 允许写 hash 的只有两处：App.tsx（go() 与 [page] 地址同步）、lib/go.ts（未注册时的兜底）。 */
  const WRITE_OK = new Set(['App.tsx', 'lib/go.ts'])
  const stray = []
  for (const file of walkFiles(SRC_DIR)) {
    if (!/\.(ts|tsx)$/.test(file)) continue
    const relPath = path.relative(SRC_DIR, file).replace(/\\/g, '/')
    if (WRITE_OK.has(relPath)) continue
    const code = stripComments(fs.readFileSync(file, 'utf8'))
    const n = (code.match(/location\.hash\s*=/g) || []).length
    if (n) stray.push(`${relPath}（${n} 处）`)
  }
  if (stray.length) {
    log(`[FAIL] 还有组件绕过 go() 直接写地址栏：${stray.join('、')}`)
    red.push('存在绕过 go() 的 location.hash 写入口')
  } else {
    log('[PASS] 写 location.hash 的入口只剩 App.go()/地址同步 与 lib/go.ts 兜底')
  }

  return { keys, railKeys, tabKeys, catalogKeys, pyTabs, gsKeys, stray }
}

/* ---------------------------------------------------------------- 主流程 */

/* ------------------------------------------------- 静态审计：颜色组合 */
/**
 * 3g. 颜色组合审计：同一规则里同时声明 color 与 background 时，算真实对比度。
 * 只看两侧都能解析成实色 var(--token) 的情况；渐变 / 多 token / rgba / transparent 一律跳过，避免误报。
 * 规则体内写 a11y-exempt 可显式豁免（理由写进提交材料）。
 */
function auditColorPairs() {
  section('3g. 静态审计：颜色组合（color on background）')

  const tokenHex = {}
  const themeFile = walkFiles(SRC_DIR).find((f) => f.endsWith('theme.css'))
  if (themeFile) {
    const themeText = fs.readFileSync(themeFile, 'utf8')
    for (const m of themeText.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\b/g)) {
      tokenHex[`--${m[1]}`] = m[2]
    }
  }
  log(`令牌表：${Object.keys(tokenHex).length} 个颜色令牌`)

  const resolve = (value) => {
    const m = /^var\(\s*(--[\w-]+)\s*\)$/.exec(value.trim())
    if (!m) return null
    const hex = tokenHex[m[1]]
    return hex ? parseColor(hex) : null
  }

  const offenders = []
  let blocks = 0
  for (const file of walkFiles(SRC_DIR).filter((f) => f.endsWith('.css'))) {
    const text = fs.readFileSync(file, 'utf8')
    const stack = []
    for (let i = 0; i < text.length; i += 1) {
      if (text[i] === '{') {
        stack.push(i)
      } else if (text[i] === '}') {
        const open = stack.pop()
        if (open === undefined) continue
        const body = text.slice(open + 1, i)
        if (body.includes('{')) continue
        if (!body.includes('color') || !body.includes('background')) continue
        const cm = /(?:^|[;\s])color\s*:\s*([^;}]+)/.exec(body)
        const bm = /background(?:-color)?\s*:\s*([^;}]+)/.exec(body)
        if (!cm || !bm) continue
        blocks += 1
        if (/a11y-exempt/.test(body)) continue
        const fg = resolve(cm[1])
        const bg = resolve(bm[1])
        if (!fg || !bg) continue
        const ratio = contrastRatio(fg, bg)
        if (ratio >= MIN_CONTRAST) continue
        const selectorStart = Math.max(text.lastIndexOf('}', open), text.lastIndexOf(';', open)) + 1
        const selector = text.slice(selectorStart, open).trim().replace(/\s+/g, ' ').slice(-60)
        const line = text.slice(0, open).split(/\r?\n/).length
        // 壳层文字令牌（--tx/--tx2/--tx3/--ptx…）是本次已统一的调色板，必须达标；
        // 画布自己的 --cv* 调色板有明暗两套作用域内重定义，扁平令牌表解析不准，本轮只报不拦。
        const shellText = /^var\(\s*--(tx|tx2|tx3|ptx|ptx2|ptx3)\s*\)$/.test(cm[1].trim())
        offenders.push({
          where: `${rel(file)}:${line}`,
          selector,
          ratio,
          fg: cm[1].trim(),
          bg: bm[1].trim(),
          fatal: shellText,
        })
      }
    }
  }

  const fatalPairs = offenders.filter((o) => o.fatal)
  log(
    `同时含 color+background 的规则：${blocks} 条；两侧可解析且低于 ${MIN_CONTRAST}:1 的：${offenders.length} 条` +
      `（其中壳层文字令牌 ${fatalPairs.length} 条，必须修；画布 --cv* 调色板 ${offenders.length - fatalPairs.length} 条，仅告警）`,
  )
  for (const o of offenders.sort((a, b) => a.ratio - b.ratio).slice(0, 15)) {
    log(`[${o.fatal ? 'FAIL' : 'WARN'}] ${o.where}  ${o.selector}  ${o.fg} on ${o.bg} = ${o.ratio.toFixed(2)}:1`)
  }
  if (offenders.length === 0) log('[PASS] 没有发现低于 4.5:1 的颜色组合')

  return { blocks, offenders, fatalPairs }
}

function main() {
  log('前端重构质量门 · 基线口径')
  log(`仓库根目录：${ROOT}`)
  log(`时间：${new Date().toISOString()}`)

  // 1) 类型检查（不用 shell，直接调 node + 本地 tsc，避免 PATH 歧义）
  const tscBin = path.join(APP_DIR, 'node_modules', 'typescript', 'bin', 'tsc')
  const tscOk = fs.existsSync(tscBin)
    ? runStep(
        '1. 类型检查 tsc --noEmit',
        process.execPath,
        ['node_modules/typescript/bin/tsc', '--noEmit', '-p', 'tsconfig.json'],
        { cwd: APP_DIR },
      )
    : (red.push('tsc 不存在（app/node_modules 未安装）'), log('[FAIL] 找不到 app/node_modules/typescript/bin/tsc，先 npm install'), false)

  // 2) 构建（Windows 上 npx 需要 shell:true）
  const buildOk = runStep('2. 构建 vite build', 'npx', ['vite', 'build'], {
    cwd: APP_DIR,
    shell: true,
  })

  // 3) 静态审计
  const any = auditAny()
  const contrast = auditContrast()
  const extras = auditEventsAndBoundaries()
  const routes = auditRoutes()
  const colorPairs = auditColorPairs()

  // 汇总
  section('质量门汇总')
  log(`1. tsc --noEmit          ${tscOk ? 'PASS' : 'FAIL'}`)
  log(`2. vite build            ${buildOk ? 'PASS' : 'FAIL'}`)
  log(`3a. "as any"             ${any.asAny.lines} 行 / ${any.asAny.occurrences} 处`)
  log(`    ": any"              ${any.colonAny.lines} 行 / ${any.colonAny.occurrences} 处`)
  const contrastRows = contrast.definitions.length
  const contrastBad = contrast.definitions.filter((r) => !r.ok).length
  log(
    `3b. 对比度                ${contrastRows} 处定义，${contrastBad} 处低于 ${MIN_CONTRAST}:1` +
      (contrastRows ? `（最低 ${contrast.worst.toFixed(2)}:1）` : ''),
  )
  for (const row of contrast.definitions) {
    log(`      ${row.token} ${row.value}：对 ${row.surface} ${row.ratio.toFixed(2)}:1`)
  }
  log(`3c. 自定义事件            ${extras.events.length} 个去重：${extras.events.join(', ')}`)
  log(`3d. ErrorBoundary 命中    ${extras.boundaryHits} 行`)
  log(`3e. 页面清单              ${routes ? `${routes.keys.length} 项 · 后端镜像 ${routes.catalogKeys.length} 项` : '未审计'}${routes && routes.stray.length ? ` · 绕过 go() 的写入口 ${routes.stray.join('、')}` : ''}`)
  log(
    `3f. 颜色组合              ${colorPairs.blocks} 条规则，${colorPairs.offenders.length} 条低于 ${MIN_CONTRAST}:1` +
      `（壳层文字 ${colorPairs.fatalPairs.length} 条必须修 · 画布 --cv* ${colorPairs.offenders.length - colorPairs.fatalPairs.length} 条仅告警）`,
  )
  if (colorPairs.fatalPairs.length) {
    red.push(`${colorPairs.fatalPairs.length} 条壳层文字 color/background 组合低于 ${MIN_CONTRAST}:1`)
  }

  const failed = red.length > 0
  log('')
  if (failed) {
    log(`结论：RED（退出码 1），${red.length} 项不达标：`)
    for (const item of red) log(`  ✗ ${item}`)
  } else {
    log('结论：GREEN（退出码 0），全部通过')
  }

  process.exit(failed ? 1 : 0)
}

main()
