#!/usr/bin/env node
/**
 * motion-mvp-check.mjs —— v16 动效稿（designs/v16/motion-mvp/）自检
 *
 * 覆盖：文件齐 / 今日首屏 / 壳层持久 + 关联转场 / 墨块对齐 / 重播 /
 *      微交互（practice、vocab、agent、today、search）/ 慢放 / 减少动效 / 37 屏逐屏
 *
 * 用法：node scripts/motion-mvp-check.mjs
 * 依赖：app/node_modules/playwright-core + 本机 Chrome（headless）
 * 输出：逐条 ✓/✗；有失败 exit 1；截图在 designs/v16/motion-mvp/_shots/
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { startServer } from './serve-motion-mvp.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MVP = path.join(ROOT, 'designs', 'v16', 'motion-mvp')
const SHOTS = path.join(MVP, '_shots')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'

/* ------------------------------------------------------------------ 结果收集 */
const fails = []
const passes = []
function ok(cond, msg, detail) {
  if (cond) { passes.push(msg); console.log('✓ ' + msg) }
  else { fails.push(msg + (detail ? '（' + detail + '）' : '')); console.log('✗ ' + msg + (detail ? '（' + detail + '）' : '')) }
  return !!cond
}
function section(name) { console.log('\n— ' + name) }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------------------------------------------ 文件检查 */
section('1 文件齐')
fs.mkdirSync(SHOTS, { recursive: true })
for (const f of ['index.html', 'shell.css', 'shell.js', 'micro.css', 'micro.js', 'content.css', 'content.js', '设计说明.md', 'vendor/common.css', 'vendor/proto.js', 'screens/manifest.json']) {
  ok(fs.existsSync(path.join(MVP, f)), '文件存在 ' + f)
}
let manifestDisk = null
try {
  manifestDisk = JSON.parse(fs.readFileSync(path.join(MVP, 'screens/manifest.json'), 'utf8'))
} catch (e) {
  ok(false, 'screens/manifest.json 可解析', e.message)
}
if (manifestDisk) {
  const entries = Object.values(manifestDisk.screens || {})
  ok(entries.length === 37, 'manifest 37 屏', '实际 ' + entries.length)
  let miss = []
  for (const e of entries) {
    for (const ext of ['.html', '.css', '.js']) {
      if (!fs.existsSync(path.join(MVP, 'screens', e.id + ext))) miss.push(e.id + ext)
    }
  }
  ok(miss.length === 0, '37 屏 html/css/js 齐', miss.slice(0, 8).join(','))
  ok(fs.existsSync(SHOTS) && fs.statSync(SHOTS).isDirectory(), '_shots 目录存在')
}

/* ------------------------------------------------------------------ 浏览器 */
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
let chromium
try { ({ chromium } = req('playwright-core')) } catch (e) {
  ok(false, '加载 playwright-core', e.message)
  finish()
}
if (!chromium) finish()

let serverInfo = null
let browser = null

function finish() {
  const total = passes.length + fails.length
  console.log('\n==== 汇总：' + passes.length + '/' + total + ' 通过，' + fails.length + ' 失败 ====')
  if (fails.length) {
    for (const f of fails) console.log('✗ ' + f)
    process.exit(1)
  }
  console.log('✓ 全部通过')
  process.exit(0)
}

try {
  serverInfo = await startServer(0)
  const BASE = 'http://127.0.0.1:' + serverInfo.port + '/designs/v16/motion-mvp/'
  console.log('服务：' + BASE)

  browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  page.setDefaultTimeout(5000)

  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)))
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()) })

  const external = []
  page.on('request', (r) => {
    const u = r.url()
    if (!/^https?:/i.test(u)) return // data:/blob:/about: 放行
    let host = ''
    try { host = new URL(u).hostname } catch { host = '' }
    if (host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || host === '::1') return
    external.push(u)
  })

  const errMark = () => pageErrors.length
  const newErrs = (m) => pageErrors.slice(m)
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n) })
  const waitStable = (timeout = 4000) => page.waitForFunction(
    () => !document.documentElement.classList.contains('mv-transitioning') &&
      document.getAnimations().filter((a) => a.playState === 'running').length <= 2,
    null, { timeout },
  ).catch(() => {})

  /* ---------------------------------------------------------------- 2 今日首屏 */
  section('2 今日首屏')
  await page.goto(BASE + 'today.html', { waitUntil: 'load' })
  await sleep(900)
  ok(newErrs(0).length === 0, '打开 today 无 pageerror/console error', newErrs(0).slice(0, 4).join(' | '))
  ok(external.length === 0, 'today 无对外 http(s) 请求', external.slice(0, 3).join(' | '))

  const deck = await page.evaluate(() => ({
    slow: !!document.querySelector('#mv-deck button[data-mv-slow]'),
    reduce: !!document.querySelector('#mv-deck button[data-mv-reduce]'),
    replay: !!document.querySelector('#mv-deck button[data-mv-replay]'),
    status: !!document.querySelector('#mv-deck [data-mv-status]'),
    deckH: Math.round((document.getElementById('mv-deck') || { getBoundingClientRect: () => ({ height: 0 }) }).getBoundingClientRect().height),
  }))
  ok(deck.slow && deck.reduce && deck.replay, '#mv-deck 三个按钮齐')
  ok(deck.status, '[data-mv-status] 存在')
  ok(deck.deckH >= 30 && deck.deckH <= 60, 'deck 高约 44px', deck.deckH + 'px')

  const sides = await page.$$eval('#mv-side .side-item', (els) => els.length)
  ok(sides === 14, '.side-item 14 个（技能中心/光环不进侧栏）', '实际 ' + sides)

  const inkInfo = await page.evaluate(() => {
    const inks = document.querySelectorAll('.mv-nav-ink')
    const act = document.querySelector('#mv-side .side-item.on')
    if (!inks.length || !act) return { count: inks.length, act: !!act }
    const a = inks[0].getBoundingClientRect(), b = act.getBoundingClientRect()
    // rect 是 #stage 缩放后的设备像素；设计规格（高 32）是画布逻辑像素，先除回 --mv-fit 再比
    const fit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mv-fit')) || 1
    return { count: inks.length, dx: Math.abs(a.left - b.left), dy: Math.abs(a.top - b.top), dw: Math.abs(a.width - b.width), dh: Math.abs(a.height - b.height), w: a.width / fit, h: a.height / fit, fit }
  })
  ok(inkInfo.count === 1, '唯一 .mv-nav-ink', '实际 ' + inkInfo.count)
  ok(inkInfo.count === 1 && inkInfo.dx <= 3 && inkInfo.dy <= 3 && inkInfo.dw <= 3 && inkInfo.dh <= 3,
    '墨块 rect 对齐当前 .side-item.on', JSON.stringify(inkInfo))
  ok(inkInfo.h > 0 && Math.abs(inkInfo.h - 32) <= 1, '墨块高 32', String(inkInfo.h))

  // 页面层合成常驻：入场动画期间与结束后文字抗锯齿一致（只压 .mv-layer，不动持久壳）
  const comp = await page.evaluate(() => {
    const l = document.querySelector('.mv-layer')
    const st = document.getElementById('stage')
    return { layer: l ? getComputedStyle(l).willChange : null, stage: st ? getComputedStyle(st).willChange : null }
  })
  ok(!!comp.layer && comp.layer.split(',').map((s) => s.trim()).includes('transform') && comp.stage !== 'transform',
    '页面层常驻合成层（文字抗锯齿不随动画结束跳变）', JSON.stringify(comp))

  // 入场期间滚动容器只隐藏滚动条（scrollbar-width:none），不能把 overflow 改成 clip：
  // overflow 一变，整列文字会从子像素抗锯齿切成灰度抗锯齿，.mv-play 移除那一刻全页字突然变锐。
  const todayScroll = await page.evaluate(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    const th = l && l.querySelector('.td-thread')
    if (!l || !th) return null
    return { play: l.classList.contains('mv-play'), ov: getComputedStyle(th).overflowY, sb: getComputedStyle(th).scrollbarWidth }
  })
  ok(!!todayScroll && todayScroll.ov === 'auto' && (!todayScroll.play || todayScroll.sb === 'none'),
    '今日入场期间滚动容器不改 overflow（文字抗锯齿不跳变）', JSON.stringify(todayScroll))

  const stage = await page.evaluate(() => {
    const s = document.getElementById('stage')
    if (!s) return null
    const r = s.getBoundingClientRect()
    return {
      left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height,
      iw: innerWidth, ih: innerHeight,
      sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
    }
  })
  ok(!!stage, '#stage 存在')
  if (stage) {
    ok(stage.left >= -0.5 && stage.top >= -0.5 && stage.right <= stage.iw + 0.5 && stage.bottom <= stage.ih + 0.5,
      '#stage 完整在视口内', JSON.stringify(stage))
    ok(Math.abs(stage.w / stage.h - 1440 / 900) < 0.01, '#stage 等比缩放', (stage.w / stage.h).toFixed(4) + ' vs 1.6')
    ok(stage.sw <= stage.iw + 1 && stage.sh <= stage.ih + 1, '无页面滚动/横向溢出', stage.sw + 'x' + stage.sh + ' vs ' + stage.iw + 'x' + stage.ih)
  }

  // 记录壳层节点引用（后续验证不重建）
  await page.evaluate(() => {
    window.__mvProbe = {
      side: document.getElementById('mv-side'),
      topbar: document.getElementById('mv-topbar'),
      ink: document.querySelector('.mv-nav-ink'),
    }
  })
  await shot('01-shell-today.png')

  const sameShell = () => page.evaluate(() => {
    const p = window.__mvProbe || {}
    return {
      side: !!p.side && p.side === document.getElementById('mv-side'),
      topbar: !!p.topbar && p.topbar === document.getElementById('mv-topbar'),
      ink: !!p.ink && p.ink === document.querySelector('.mv-nav-ink'),
    }
  })
  const inkAlign = (activeSel) => page.evaluate((sel) => {
    const ink = document.querySelector('.mv-nav-ink')
    const act = document.querySelector(sel)
    if (!ink || !act) return { ok: false, why: 'ink=' + !!ink + ' act=' + !!act }
    const a = ink.getBoundingClientRect(), b = act.getBoundingClientRect()
    return {
      ok: Math.abs(a.left - b.left) <= 3 && Math.abs(a.top - b.top) <= 3 && Math.abs(a.width - b.width) <= 3,
      dx: a.left - b.left, dy: a.top - b.top, dw: a.width - b.width,
    }
  }, activeSel)
  const runningAnims = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)

  /* 壳未就绪（index/shell.js 还没写）时，后续交互与转场检查没有意义，直接标记失败并跳过 */
  const readyForNav = sides === 14 && !!stage
  if (!readyForNav) {
    ok(false, '壳未就绪，跳过 3–6 节交互/转场/逐屏检查（等 index.html、shell.js 落盘后重跑）')
    throw { __mvSkip: true }
  }

  /* ---------------------------------------------------------------- 3 壳层持久 + 关联转场 */
  section('3 壳层持久 + 关联转场')
  await page.click('#mv-side a.side-item[href="classroom.html"]')
  const midTriggered = await page.waitForFunction(
    () => document.documentElement.classList.contains('mv-transitioning') ||
      document.getAnimations().filter((a) => a.playState === 'running').length > 0,
    null, { timeout: 200 },
  ).then(() => true).catch(() => false)
  ok(midTriggered, '点击后 ≤200ms 转场已触发')
  await shot('03-transition-mid.png')
  await sleep(800)
  await waitStable()

  const navState = await page.evaluate(() => ({
    url: location.pathname,
    transitioning: document.documentElement.classList.contains('mv-transitioning'),
    player: !!document.querySelector('.cl-player'),
    active: (document.querySelector('#mv-side .side-item.on') || {}).getAttribute ? document.querySelector('#mv-side .side-item.on').getAttribute('href') : null,
    anims: document.getAnimations().filter((a) => a.playState === 'running').length,
  }))
  ok(navState.url.endsWith('/classroom.html'), 'URL 以 /classroom.html 结尾', navState.url)
  ok(navState.player, '课堂目标 .cl-player 存在')
  ok(navState.active === 'classroom.html', '侧栏当前项为课堂', String(navState.active))
  const same1 = await sameShell()
  ok(same1.side && same1.topbar && same1.ink, 'side/topbar/ink 仍是同一 DOM 节点', JSON.stringify(same1))
  const ink1 = await inkAlign('#mv-side .side-item.on')
  ok(ink1.ok, '墨块对齐新 .side-item.on', JSON.stringify(ink1))
  ok(!navState.transitioning, 'html.mv-transitioning 已移除')
  ok(navState.anims <= 2, '落定后无长跑动画', 'running=' + navState.anims)
  await shot('02-shell-classroom.png')

  /* ---------------------------------------------------------------- 3b 转场中间帧质量 */
  section('3b 转场中间帧：旧层样式 / 纸背连续 / 接缝互补')
  await page.evaluate(() => window.MotionDraft.go('today.html'))
  await waitStable()
  await page.click('#mv-side a.side-item[href="classroom.html"]')
  await page.waitForFunction(() => document.querySelectorAll('.mv-layer').length === 2, null, { timeout: 2000 }).catch(() => {})
  // 等裁切真正走起来再量（首帧两层都还在起始态 100%/0%）
  await page.waitForFunction(() => {
    const nl = document.querySelector('.mv-layer.mv-entering')
    if (!nl) return false
    const m = String(getComputedStyle(nl).clipPath).match(/inset\(([\d.]+)%/)
    const top = m ? parseFloat(m[1]) : 100
    return top > 3 && top < 97
  }, null, { timeout: 1500 }).catch(() => {})
  const midInfo = await page.evaluate(() => {
    const nl = document.querySelector('.mv-layer.mv-entering')
    const ol = document.querySelector('.mv-layer.mv-leaving')
    if (!nl || !ol) return { two: false }
    const td = ol.querySelector('.td-col')
    const ink = document.querySelector('.mv-nav-ink')
    const fit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mv-fit')) || 1
    // inset(a b c) / inset(a b c d)：取组件值，px 与 % 都换算成相对高度的百分比
    const parts = (s) => {
      const m = String(s).match(/inset\(([^)]+)\)/)
      if (!m) return null
      const toks = m[1].trim().split(/\s+/)
      const h = nl.getBoundingClientRect().height || 1
      return toks.map((t) => t.endsWith('%') ? parseFloat(t) : parseFloat(t) / h * 100)
    }
    const nc = parts(getComputedStyle(nl).clipPath) || []
    const oc = parts(getComputedStyle(ol).clipPath) || []
    // inset 的 4 值依次为 top / right / bottom / left；3 值为 top / 左右 / bottom
    const top = (a) => (a.length === 3 ? a[0] : a[0])
    const bottom = (a) => (a.length === 3 ? a[2] : a[2])
    // 纸面转场不再有横扫墨线/顶栏墨线：边界只靠裁切与旧层让位对齐
    const edge = document.querySelector('.mv-edge')
    const inkline = document.getElementById('mv-topbar').classList.contains('mv-inkline')
    return {
      two: true,
      edge: !!edge,
      inkline,
      oldTdDisplay: td ? getComputedStyle(td).display : null,
      oldTdH: td ? Math.round(td.getBoundingClientRect().height / fit) : null,
      styleTags: document.querySelectorAll('style[data-mv-screen]').length,
      layerBg: getComputedStyle(nl).backgroundColor,
      nTop: nc.length ? +top(nc).toFixed(2) : null,
      oBottom: oc.length ? +bottom(oc).toFixed(2) : null,
      nClip: getComputedStyle(nl).clipPath, oClip: getComputedStyle(ol).clipPath,
      oldCovered: ol.classList.contains('mv-covered'),
      inkH: ink ? +((ink.getBoundingClientRect().height / fit)).toFixed(2) : null,
      inkDy: ink ? +((ink.getBoundingClientRect().top - (document.querySelector('#mv-side .side-item.on') || { getBoundingClientRect: () => ({ top: 0 }) }).getBoundingClientRect().top) / fit).toFixed(2) : null,
    }
  })
  ok(midInfo.two, '转场中同时存在新旧两层')
  if (midInfo.two) {
    ok(midInfo.oldTdDisplay === 'flex' && midInfo.oldTdH >= 600,
      '旧层保留本屏样式（.td-col 仍是 flex、高 ≈721）', JSON.stringify({ display: midInfo.oldTdDisplay, h: midInfo.oldTdH }))
    ok(midInfo.styleTags >= 2, '转场中新旧屏样式同时在场', 'style 数 ' + midInfo.styleTags)
    ok(/rgba?\(0, 0, 0, 0\)|transparent/.test(midInfo.layerBg),
      '新纸不铺不透明底色（光斑点阵可透出）', midInfo.layerBg)
    ok(midInfo.nTop !== null && midInfo.oBottom !== null && Math.abs(midInfo.nTop + midInfo.oBottom - 100) <= 1,
      '新旧层裁切互补（无重影缝）', JSON.stringify({ nTop: midInfo.nTop, oBottom: midInfo.oBottom }))
    ok(midInfo.oldCovered, '旧层带让位裁切 .mv-covered')
    ok(midInfo.edge === false && midInfo.inkline === false,
      '转场不再有横扫墨线与顶栏墨线（纸面直接覆上）', JSON.stringify({ edge: midInfo.edge, inkline: midInfo.inkline }))
  }
  await page.screenshot({ path: path.join(SHOTS, '03-transition-mid2.png') })
  await sleep(700)
  await waitStable()

  /* 侧栏选中态：奶油色字必须始终与墨块同位置（不得出现浅字压米纸 / 深字压深墨） */
  section('3c 侧栏选中态：文字对比度与组标题遮挡')
  async function navContrast(label, target, hold) {
    await page.evaluate(() => { window.MotionDraft.go('today.html') })
    await waitStable()
    const box = await page.locator('#mv-side a.side-item[href="' + target + '"]').boundingBox()
    const holdBox = await page.locator('#mv-side a.side-item[href="' + hold + '"]').boundingBox()
    const clipOf = (b) => ({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) })
    const stripT = clipOf(box)
    const stripH = clipOf(holdBox)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    // 逐帧抓两个条带的像素，量「笔画像素与自身邻域背景」的对比度
    const rec = []
    for (let i = 0; i < 26; i++) {
      const a = await page.screenshot({ clip: stripT })
      const b = await page.screenshot({ clip: stripH })
      const inkBox = await page.evaluate(() => {
        const r = document.querySelector('.mv-nav-ink').getBoundingClientRect()
        return { top: r.top, bottom: r.bottom }
      })
      await sleep(43)
      const m = await page.evaluate(async ({ a64, b64 }) => {
        const load = async (b64) => {
          const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          c.getContext('2d').drawImage(img, 0, 0)
          return c
        }
        const lum = (r, g, bl) => {
          const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl)
        }
        /* 一条导航项条的「文字可读性」：
           - 跳过左侧 4px 甜橙缺口（它是装饰，与墨底/纸底都不构成「文字」）；
           - 底色 = 该条带出现最多的亮度（纸底或墨底）；
           - 笔画 = 与底色差 >0.12 的像素，取它们与底色对比度的中位数：
             中位数天然忽略抗锯齿边缘（边缘永远是过渡值），量的是笔画本体。 */
        const readStrip = (cv) => {
          const w = cv.width, h = cv.height
          const d = cv.getContext('2d').getImageData(0, 0, w, h).data
          const skipX = 28
          const all = []
          const hist = new Map()
          for (let y = 0; y < h; y++) for (let x = skipX; x < w; x++) {
            const i = (y * w + x) * 4
            const L = lum(d[i], d[i + 1], d[i + 2])
            all.push(L)
            const k = Math.round(L * 40)
            hist.set(k, (hist.get(k) || 0) + 1)
          }
          if (!all.length) return null
          let bestKey = 0, bestN = -1
          hist.forEach((n, k) => { if (n > bestN) { bestN = n; bestKey = k } })
          const bg = bestKey / 40
          const strokes = all.filter((v) => Math.abs(v - bg) > 0.12)
          if (strokes.length < 12) return null      // 该帧没有可辨识笔画
          const ratios = strokes.map((v) => (Math.max(v, bg) + 0.05) / (Math.min(v, bg) + 0.05)).sort((a, b) => a - b)
          const med = ratios[Math.floor(ratios.length / 2)]
          return +med.toFixed(2)
        }
        return { tgt: readStrip(await load(a64)), hold: readStrip(await load(b64)) }
      }, { a64: a.toString('base64'), b64: b.toString('base64') })
      rec.push(m)
    }
    await waitStable()
    const nums = rec.map((r) => r.tgt).filter((v) => typeof v === 'number')
    const numsH = rec.map((r) => r.hold).filter((v) => typeof v === 'number')
    const worstT = nums.length ? Math.min(...nums) : 0
    const worstH = numsH.length ? Math.min(...numsH) : 0
    ok(worstT >= 3, label + ' 目标项文字全程可读（像素对比度 ≥3）', 'worst=' + worstT)
    ok(worstH >= 3, label + ' 离场项文字全程可读（像素对比度 ≥3）', 'worst=' + worstH)
  }
  await navContrast('今日→课堂', 'classroom.html', 'today.html')
  await navContrast('今日→背单词', 'vocab.html', 'today.html')
  await page.click('#mv-deck button[data-mv-slow]')
  await navContrast('慢放 今日→课堂', 'classroom.html', 'today.html')
  await navContrast('慢放 今日→背单词', 'vocab.html', 'today.html')
  await page.click('#mv-deck button[data-mv-slow]')

  /* 组标题被墨块滑过时仍需可读（shell.css 把 .side-h 抬到墨块之上） */
  const headProbe = await page.evaluate(async () => {
    const h = [...document.querySelectorAll('#mv-side .side-h')].find((x) => x.textContent.trim() === '学习')
    const ink = document.querySelector('.mv-nav-ink')
    if (!h || !ink) return { ok: false, why: 'no head/ink' }
    const r = h.getBoundingClientRect()
    ink.style.transition = 'none'
    ink.style.opacity = '1'
    ink.style.setProperty('--mv-ink-y', h.offsetTop + 'px')
    await new Promise((res) => setTimeout(res, 60))
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    // 命中的元素是否仍是组标题（或其祖先链里有它），即墨块没有盖在它上方
    const onTop = !!(top && (top === h || h.contains(top) || top.closest('#mv-side .side-h')))
    const zInk = getComputedStyle(ink).zIndex
    const zHead = getComputedStyle(h).zIndex
    ink.style.visibility = ''
    ink.style.transition = ''
    ink.style.removeProperty('--mv-ink-y')
    ink.style.opacity = ''
    return { ok: true, onTop, zInk, zHead }
  })
  ok(headProbe.ok && headProbe.zHead > headProbe.zInk && headProbe.onTop,
    '墨块滑过组标题时组名仍在上层可读', JSON.stringify(headProbe))

  /* 组标题被墨块横穿时，组名必须仍然落在侧栏底色上（不能深字压墨绿） */
  const headPix = await page.evaluate(async () => {
    const h = [...document.querySelectorAll('#mv-side .side-h')].find((x) => x.textContent.trim() === '学习')
    const ink = document.querySelector('.mv-nav-ink')
    if (!h || !ink) return { ok: false, why: 'no head' }
    const before = ink.style.getPropertyValue('--mv-ink-y')
    ink.style.transition = 'none'
    ink.style.opacity = '1'
    ink.style.setProperty('--mv-ink-y', (h.offsetTop + 6) + 'px')
    await new Promise((r) => setTimeout(r, 80))
    const st = getComputedStyle(h)
    const res = { ok: true, bg: st.backgroundColor, z: st.zIndex, inkZ: getComputedStyle(ink).zIndex }
    ink.style.transition = ''
    if (before) ink.style.setProperty('--mv-ink-y', before)
    else ink.style.removeProperty('--mv-ink-y')
    ink.style.opacity = ''
    return res
  })
  // 侧栏底是 rgb(251,248,239)；只要组标题自己铺了不透明底色，就不会被墨块颜色污染
  ok(headPix.ok && /rgb\(\s*\d+/.test(headPix.bg || '') && headPix.z > headPix.inkZ,
    '组标题在墨块之上且有侧栏底色（深字不压墨绿）', JSON.stringify(headPix))

  /* 墨块尖端正好切过一个项的文字时，上下两半必须各自可读：
     纸底那半是深字、墨底那半是奶油字，两侧都不能出现「同色压同色」。 */
  await page.evaluate(() => { window.MotionDraft.go('today.html') })
  await waitStable()
  await page.click('#mv-deck button[data-mv-slow]')
  await sleep(120)
  await page.click('#mv-side a.side-item[href="vocab.html"]')
  let cut = null
  for (let i = 0; i < 40; i++) {
    cut = await page.evaluate(() => {
      const ink = document.querySelector('.mv-nav-ink').getBoundingClientRect()
      const it = document.querySelector('#mv-side .side-item[href="practice.html"]')
      if (!it) return null
      const lab = it.querySelector('span').getBoundingClientRect()
      if (!(ink.top > lab.top + 2 && ink.top < lab.bottom - 2)) return null
      return { inkTop: ink.top, labTop: lab.top, labBot: lab.bottom }
    })
    if (cut) break
    await sleep(25)
  }
  if (cut) {
    // 先冻结再回读位置：截图与裁剪数值必须来自同一个静止状态，
    // 否则墨块还在滑，截图里它的位置和 inkTop 对不上，会误报反相。
    await page.evaluate(() => document.querySelectorAll('.mv-nav-ink').forEach((e) => e.getAnimations().forEach((a) => a.pause())))
    await sleep(60)
    cut = await page.evaluate(() => {
      const ink = document.querySelector('.mv-nav-ink').getBoundingClientRect()
      const it = document.querySelector('#mv-side .side-item[href="practice.html"]')
      const lab = it.querySelector('span').getBoundingClientRect()
      return { inkTop: ink.top, labTop: lab.top, labBot: lab.bottom }
    })
    const box = await page.locator('#mv-side a.side-item[href="practice.html"]').boundingBox()
    const clip = { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
    const buf = await page.screenshot({ clip })
    const polar = await page.evaluate(async ({ b64, inkTop, clipY }) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      c.getContext('2d').drawImage(img, 0, 0)
      const g = c.getContext('2d')
      const relInk = inkTop - clipY
      // 只看文字所在的中间横带，避开墨块圆角
      /* 逐行判极性：先取该行的「底色」= 出现最多的亮度档，再看笔画是更深还是更浅。
         纸底（米白）上的字必须更深；墨底（墨绿）上的字必须更浅。
         不能直接用绝对亮暗计数 —— 纸底本身就很亮，会被误当成「浅色字」。 */
      let wrongAbove = 0, wrongBelow = 0
      for (let y = 4; y < c.height - 4; y++) {
        const d = g.getImageData(0, y, c.width, 1).data
        const Ls = []
        for (let i = 0; i < d.length; i += 4) Ls.push((d[i] + d[i + 1] + d[i + 2]) / 3)
        const hist = new Map()
        for (const v of Ls) { const k = Math.round(v / 6); hist.set(k, (hist.get(k) || 0) + 1) }
        let bk = 0, bn = -1
        hist.forEach((n, k) => { if (n > bn) { bn = n; bk = k } })
        const bg = bk * 6
        const darker = Ls.filter((v) => bg - v > 30).length
        const lighter = Ls.filter((v) => v - bg > 30).length
        // 墨块边界自带 1–2px 抗锯齿过渡行，落在边界 ±2px 的行不参与判定
        if (y < relInk - 2) { if (lighter > 20) wrongAbove++ }      // 纸底出现成片浅字 = 反相
        else if (y > relInk + 2) { if (darker > 20) wrongBelow++ }  // 墨底出现成片深字 = 反相
      }
      return { wrongAbove, wrongBelow, relInk: +relInk.toFixed(1) }
    }, { b64: buf.toString('base64'), inkTop: cut.inkTop, clipY: clip.y })
    ok(polar.wrongAbove === 0 && polar.wrongBelow === 0,
      '墨块切过文字时上下两半各自可读（无同色压同色）', JSON.stringify(polar))
    await page.screenshot({ path: path.join(SHOTS, '03-nav-cut.png'), clip })
    await page.evaluate(() => document.querySelectorAll('.mv-nav-ink').forEach((e) => e.getAnimations().forEach((a) => a.play())))
    await waitStable(6000)
  } else {
    ok(false, '墨块切过文字时取到中间帧（未取到）')
    await waitStable(6000)
  }
  await page.click('#mv-deck button[data-mv-slow]')
  await page.evaluate(() => { window.MotionDraft.go('today.html') })
  await waitStable()

  /* 转场中「点回当前屏」必须照做（最新目标胜出），不能被去重吞掉 */
  await page.evaluate(() => { window.MotionDraft.go('stats.html') })
  await sleep(60)
  await page.evaluate(() => { window.MotionDraft.go('writing.html') })
  await sleep(60)
  await page.evaluate(() => { window.MotionDraft.go('classroom.html') })
  await sleep(60)
  await page.evaluate(() => { window.MotionDraft.go('today.html') })
  await sleep(1400)
  await waitStable()
  const rapid = await page.evaluate(() => ({
    url: location.pathname,
    active: document.querySelector('#mv-side .side-item.on')?.getAttribute('href') || null,
    layers: document.querySelectorAll('.mv-layer').length,
    clip: [...document.querySelectorAll('.mv-layer')].map((l) => getComputedStyle(l).clipPath).join(','),
    styles: document.querySelectorAll('style[data-mv-screen]').length,
    transitioning: document.documentElement.classList.contains('mv-transitioning'),
  }))
  ok(rapid.url.endsWith('/today.html') && rapid.active === 'today.html',
    '连点（含点回当前屏）最终落在最后点击的屏', JSON.stringify(rapid))
  ok(rapid.layers === 1 && !rapid.transitioning, '连点后只剩一层且已落定', JSON.stringify({ layers: rapid.layers, tr: rapid.transitioning }))
  ok(rapid.styles === 1, '连点后屏样式只剩当前屏一份（无泄漏）', 'style 数 ' + rapid.styles)

  const hops = [
    ['practice.html', '.pr-seg'],
    ['vocab.html', '.vc-word'],
    ['stats.html', '.side-item.on'],
  ]
  for (const [file, marker] of hops) {
    await page.click('#mv-side a.side-item[href="' + file + '"]')
    await page.waitForFunction((f) => location.pathname.endsWith('/' + f), file, { timeout: 5000 }).catch(() => {})
    await waitStable()
    const st = await page.evaluate((m) => ({
      url: location.pathname,
      active: document.querySelector('#mv-side .side-item.on')?.getAttribute('href') || null,
      marker: !!document.querySelector(m === '.side-item.on' ? '.main-col main.page' : m),
    }), marker)
    ok(st.url.endsWith('/' + file), '切到 ' + file + ' URL 正确', st.url)
    ok(st.active === file, file + ' 侧栏当前项正确', String(st.active))
    const ink = await inkAlign('#mv-side .side-item.on')
    ok(ink.ok, file + ' 墨块对齐', JSON.stringify(ink))
    const same = await sameShell()
    ok(same.side && same.topbar && same.ink, file + ' 壳节点未重建', JSON.stringify(same))
    ok(st.marker, file + ' 目标标志元素存在（' + marker + '）')
    if (file === 'vocab.html') await shot('04-shell-vocab.png')
  }

  /* ---------------------------------------------------------------- 4 重播 */
  section('4 重播')
  await page.click('#mv-deck button[data-mv-replay]')
  const replayTriggered = await page.waitForFunction(
    () => document.documentElement.classList.contains('mv-transitioning') ||
      document.getAnimations().filter((a) => a.playState === 'running').length > 0,
    null, { timeout: 200 },
  ).then(() => true).catch(() => false)
  ok(replayTriggered, 'replay 触发转场')
  const replayStable = await page.waitForFunction(
    () => !document.documentElement.classList.contains('mv-transitioning') &&
      document.getAnimations().filter((a) => a.playState === 'running').length <= 2,
    null, { timeout: 800 },
  ).then(() => true).catch(() => false)
  ok(replayStable, '800ms 内回到稳定')

  /* ---------------------------------------------------------------- 5 微交互 */
  section('5 微交互 · practice')
  await page.evaluate(() => window.MotionDraft.go('practice.html'))
  await waitStable()
  await page.click('.pr-seg-p:nth-child(2)')
  await sleep(350)
  const seg = await page.evaluate(() => {
    const btn = document.querySelectorAll('.pr-seg-p')[1] || document.querySelector('.pr-seg-p.on')
    const cont = document.querySelector('.pr-seg')
    const ink = cont && cont.querySelector('.mv-seg-ink')
    const act = cont && cont.querySelector('.pr-seg-p.on')
    if (!btn || !cont || !ink || !act) return { ok: false, hasInkClass: !!(cont && cont.classList.contains('mv-has-ink')), hasInk: !!ink }
    const a = ink.getBoundingClientRect(), b = act.getBoundingClientRect()
    return {
      ok: Math.abs(a.left - b.left) <= 3 && Math.abs(a.top - b.top) <= 3 && Math.abs(a.width - b.width) <= 3,
      on: act === btn, hasInkClass: cont.classList.contains('mv-has-ink'), hasInk: true,
      dx: a.left - b.left, dy: a.top - b.top,
    }
  })
  ok(seg.on, 'practice 分段 2 选中 .on')
  ok(seg.hasInkClass && seg.hasInk, 'practice .pr-seg.mv-has-ink 且 .mv-seg-ink 存在')
  ok(seg.ok, '分段墨块 rect 对齐 active', JSON.stringify(seg))

  await page.click('.pr-filter')
  await sleep(150)
  const toast = await page.evaluate(() => {
    const t = document.querySelector('#v16-toast, .v16-toast')
    if (!t) return { ok: false }
    const cs = getComputedStyle(t)
    const r = t.getBoundingClientRect()
    const trans = (cs.transitionDuration || '0s').split(',').map((s) => parseFloat(s) || 0)
    return { ok: parseFloat(cs.opacity) > 0.5 && r.width > 0 && r.height > 0, opacity: cs.opacity, h: r.height, trans: Math.max(...trans) }
  })
  ok(toast.ok, 'practice 过滤后 toast 可见', JSON.stringify(toast))

  await page.click('.pr-why:not(.on)')
  const whyOn = await page.evaluate(() => !!document.querySelector('.pr-why.on'))
  ok(whyOn, 'practice .pr-why 切换 .on')

  section('5 微交互 · vocab')
  await page.evaluate(() => window.MotionDraft.go('vocab.html'))
  await waitStable()
  const tierBefore = await page.evaluate(() => Array.from(document.querySelectorAll('.vc-tier')).map((t) => t.classList.contains('on')))
  await page.click('.vc-tier:nth-child(2)')
  await sleep(250)
  const tierState = await page.evaluate(() => {
    const tier = document.querySelectorAll('.vc-tier')[1]
    return { on: !!tier && tier.classList.contains('on'), pressed: tier && tier.getAttribute('aria-pressed') }
  })
  ok(tierState.on && tierState.pressed === 'true', 'vocab .vc-tier 选中且 aria-pressed 更新', JSON.stringify(tierState))

  const wordBefore = (await page.textContent('.vc-word')) || ''
  await page.click('.vc-next')
  await sleep(350)
  const wordAfter = (await page.textContent('.vc-word')) || ''
  ok(wordBefore !== wordAfter, 'vocab .vc-next 换词（.vc-word 变化）', wordBefore + ' → ' + wordAfter)
  const prog = await page.evaluate(() => {
    const i = document.querySelector('.vc-prog-track i')
    if (!i) return { ok: false, why: 'no .vc-prog-track i' }
    const d = getComputedStyle(i).transitionDuration.split(',').map((s) => parseFloat(s) || 0)
    return { ok: Math.max(...d) > 0, dur: d }
  })
  ok(prog.ok, 'vocab 进度条 transitionDuration 非 0s', JSON.stringify(prog))
  await shot('04-micro-vocab.png')

  section('5 微交互 · agent')
  await page.evaluate(() => window.MotionDraft.go('agent.html'))
  await waitStable()
  const errA = errMark()
  const voiceOk = await page.evaluate(() => !!document.querySelector('.ag-nav-item[href$="#voice"]'))
  ok(voiceOk, 'agent 分区导航 #voice 存在')
  if (voiceOk) {
    await page.click('.ag-nav-item[href$="#voice"]')
    await sleep(250)
    // 分区内容在 .ag-panel 里按 hidden 切换，首个 .ag-switch 属于已隐藏的 account 分区；
    // 取当前可见分区里的开关（断言强度不变：仍要求真开关、真 aria-checked 变化、真过渡）
    const switchInfo = await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('.ag-switch'))
      const sw = all.find((s) => s.getBoundingClientRect().width > 0)
      if (!sw) return null
      window.__mvSwitch = sw
      const after = getComputedStyle(sw, '::after')
      const d = (after.transitionDuration || '0s').split(',').map((s) => parseFloat(s) || 0)
      return { checked: sw.getAttribute('aria-checked'), dur: Math.max(...d), total: all.length }
    })
    ok(!!switchInfo, 'agent 找到可见 .ag-switch')
    if (switchInfo) {
      const clickSwitch = () => page.evaluate(() => { const s = window.__mvSwitch; if (s) s.click(); return !!s })
      await clickSwitch()
      await sleep(300)
      const after1 = await page.evaluate(() => window.__mvSwitch.getAttribute('aria-checked'))
      ok(after1 !== switchInfo.checked, 'agent 开关 aria-checked 改变', switchInfo.checked + ' → ' + after1)
      ok(switchInfo.dur > 0, 'agent .ag-switch::after transitionDuration 非 0s', String(switchInfo.dur))
      await clickSwitch()
      await sleep(300)
      const after2 = await page.evaluate(() => window.__mvSwitch.getAttribute('aria-checked'))
      ok(after2 === switchInfo.checked, 'agent 开关可切回', String(after2))
    }
  }
  ok(newErrs(errA).length === 0, 'agent 交互无报错', newErrs(errA).slice(0, 3).join(' | '))

  section('5 微交互 · today')
  await page.evaluate(() => window.MotionDraft.go('today.html'))
  await waitStable()
  await page.click('.td-sess')
  await sleep(300)
  const pop = await page.evaluate(() => {
    const p = document.querySelector('.v16-pop')
    if (!p) return { ok: false, why: 'no .v16-pop' }
    const cs = getComputedStyle(p)
    const r = p.getBoundingClientRect()
    return { ok: parseFloat(cs.opacity) > 0.8 && r.width > 0, opacity: cs.opacity, tag: p.getAttribute('data-mv-pop') }
  })
  ok(pop.ok && pop.tag === '1', 'today .v16-pop 可见且 data-mv-pop="1"', JSON.stringify(pop))
  // 点页面空白关闭
  const blank = await page.evaluate(() => {
    const s = document.getElementById('stage').getBoundingClientRect()
    return { x: Math.round(s.right - 12), y: Math.round(s.top + s.height / 2) }
  })
  await page.mouse.click(blank.x, blank.y)
  await sleep(250)
  const popClosed = await page.evaluate(() => {
    const p = document.querySelector('.v16-pop')
    if (!p) return true
    const cs = getComputedStyle(p)
    return parseFloat(cs.opacity) < 0.5 || cs.display === 'none' || cs.visibility === 'hidden'
  })
  ok(popClosed, 'today 点空白关闭 .v16-pop')

  section('5 微交互 · search')
  await page.evaluate(() => window.MotionDraft.go('search.html'))
  await waitStable()
  const errS = errMark()
  const srq = await page.$('.sr-q')
  ok(!!srq, 'search .sr-q 存在')
  if (srq) {
    await srq.click()
    await page.keyboard.type('积')
    await sleep(250)
    const focusState = await page.evaluate(() => {
      const q = document.querySelector('.sr-q')
      return { active: document.activeElement === q, text: (q.textContent || '').trim() }
    })
    ok(focusState.active, 'search 聚焦 .sr-q')
    ok(focusState.text.includes('积'), 'search 输入字符生效', focusState.text.slice(0, 20))
  }
  ok(newErrs(errS).length === 0, 'search 输入过滤无报错', newErrs(errS).slice(0, 3).join(' | '))

  section('5 慢放')
  await page.evaluate(() => window.MotionDraft.go('vocab.html'))
  await waitStable()
  await page.click('#mv-deck button[data-mv-slow]')
  const slowOn = await page.evaluate(() => document.documentElement.classList.contains('mv-slow'))
  ok(slowOn, '开启后 html.mv-slow')
  await page.click('#mv-side a.side-item[href="stats.html"]')
  const slowProbe = await page.evaluate(() => new Promise((resolve) => {
    const t0 = performance.now()
    const samples = []
    const iv = setInterval(() => {
      const t = performance.now() - t0
      samples.push({ t: Math.round(t), tr: document.documentElement.classList.contains('mv-transitioning') })
      if (t > 950) {
        clearInterval(iv)
        resolve({
          samples,
          anims: document.getAnimations().map((a) => ({
            rate: a.playbackRate,
            dur: a.effect && a.effect.getTiming ? a.effect.getTiming().duration : null,
            state: a.playState,
          })),
        })
      }
    }, 50)
  }))
  const longTransition = slowProbe.samples.some((s) => s.t > 800 && s.tr)
  const slowAnim = slowProbe.anims.some((a) => (typeof a.rate === 'number' && a.rate > 0.15 && a.rate <= 0.3) || (typeof a.dur === 'number' && a.dur >= 900))
  ok(longTransition || slowAnim, '慢放转场持续 >800ms 或 playbackRate≈0.25', JSON.stringify({ longTransition, anims: slowProbe.anims.slice(0, 4) }))
  await waitStable(6000)

  /* 面包屑换字在慢放下也要退完再换：旧字最先一帧的透明度必须已明显下降才允许换字 */
  await page.evaluate(() => window.MotionDraft.go('today.html'))
  await waitStable(6000)
  await page.click('#mv-side a.side-item[href="classroom.html"]')
  const crumbProbe = await page.evaluate(() => new Promise((resolve) => {
    const leaf = document.querySelector('[data-mv-leaf]')
    const t0 = performance.now()
    const out = []
    const iv = setInterval(() => {
      if (!leaf) { clearInterval(iv); resolve({ ok: false, why: 'no [data-mv-leaf]' }); return }
      out.push({ t: Math.round(performance.now() - t0), txt: (leaf.textContent || '').slice(0, 8), op: +parseFloat(getComputedStyle(leaf).opacity).toFixed(2) })
      if (performance.now() - t0 > 900) {
        clearInterval(iv)
        const first = out[0]
        const change = out.find((x, i) => i > 0 && x.txt !== first.txt)
        resolve({ ok: !!change, firstTxt: first.txt, firstOp: first.op, change, swapCount: out.filter((x, i) => i > 0 && x.txt !== out[i - 1].txt).length })
      }
    }, 20)
  }))
  // 慢放（0.25×）下旧字应在换字前退到 ≤0.4；若仍是瞬切，change.op 会停在 1 附近
  ok(crumbProbe.ok && crumbProbe.change && crumbProbe.change.op <= 0.6,
    '慢放下面包屑旧字先退再换（换字帧透明度 ≤0.6）', JSON.stringify(crumbProbe))
  ok(crumbProbe.swapCount === 1, '面包屑只换字一次（不重播整条）', 'swapCount=' + crumbProbe.swapCount)
  await waitStable(6000)
  await page.click('#mv-deck button[data-mv-slow]')
  const slowOff = await page.evaluate(() => !document.documentElement.classList.contains('mv-slow'))
  ok(slowOff, '慢放可关闭')

  section('5 减少动效')
  await page.evaluate(() => window.MotionDraft.go('vocab.html'))
  await waitStable()
  await page.click('#mv-deck button[data-mv-reduce]')
  const reduceOn = await page.evaluate(() => document.documentElement.classList.contains('mv-reduce'))
  ok(reduceOn, '开启后 html.mv-reduce')
  const errR = errMark()
  await page.click('.vc-tier:nth-child(1)')
  await sleep(120)
  const reducedState = await page.evaluate(() => {
    const tier = document.querySelector('.vc-tier')
    const anims = document.getAnimations().map((a) => {
      const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {}
      return { dur: typeof t.duration === 'number' ? t.duration : 0, state: a.playState }
    })
    return {
      on: !!tier && tier.classList.contains('on'),
      pressed: tier && tier.getAttribute('aria-pressed'),
      ink: document.querySelectorAll('.mv-ink').length,
      anims,
    }
  })
  ok(reducedState.on && reducedState.pressed === 'true', '减少动效下 .vc-tier 状态仍切换', JSON.stringify({ on: reducedState.on, pressed: reducedState.pressed }))
  const longAnims = reducedState.anims.filter((a) => a.dur > 150 && a.state === 'running')
  ok(longAnims.length === 0, '减少动效下无 >150ms 运动动画', JSON.stringify(longAnims.slice(0, 3)))
  ok(reducedState.ink === 0, '减少动效下无 .mv-ink 墨波')
  await shot('06-reduced.png')
  ok(newErrs(errR).length === 0, '减少动效交互无报错', newErrs(errR).slice(0, 3).join(' | '))
  await page.click('#mv-deck button[data-mv-reduce]')
  const reduceOff = await page.evaluate(() => !document.documentElement.classList.contains('mv-reduce'))
  ok(reduceOff, '减少动效可关闭')

  /* ---------------------------------------------------------------- 5b 键盘 / 壳层克制 / 矮窗 */
  section('5b 键盘即时、壳层无墨洗、矮窗墨块')
  await page.evaluate(() => window.MotionDraft.go('today.html'))
  await waitStable()
  await page.focus('#mv-side a.side-item[href="stats.html"]')
  await page.keyboard.press('Enter')
  const kbSamples = await page.evaluate(() => new Promise((resolve) => {
    const t0 = performance.now()
    let tr = 0
    const iv = setInterval(() => {
      if (document.documentElement.classList.contains('mv-transitioning')) tr++
      if (performance.now() - t0 > 320) { clearInterval(iv); resolve({ tr, url: location.pathname }) }
    }, 20)
  }))
  ok(kbSamples.url.endsWith('/stats.html'), '键盘 Enter 路由到 stats.html', kbSamples.url)
  ok(kbSamples.tr === 0, '键盘激活零转场（无 mv-transitioning 帧）', 'transitioning 采样 ' + kbSamples.tr)
  await waitStable()

  await page.evaluate(() => window.MotionDraft.go('today.html'))
  await waitStable()
  const shellInk = await page.evaluate(() => {
    const fire = (sel) => {
      const el = document.querySelector(sel)
      if (!el) return
      const r = el.getBoundingClientRect()
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + 8, clientY: r.top + 8 }))
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: r.left + 8, clientY: r.top + 8 }))
    }
    fire('.side-ai'); fire('.side-ws'); fire('.tb-pill'); fire('.tb-ava')
    const shell = document.querySelectorAll('#mv-side .mv-ink, #mv-topbar .mv-ink').length
    fire('.td-sess')
    const content = document.querySelectorAll('.mv-ink').length
    return { shell, content, downCls: document.querySelectorAll('.mv-down').length }
  })
  ok(shellInk.shell === 0, '壳层（侧栏/顶栏）不产生墨洗 .mv-ink', 'shell ink=' + shellInk.shell)
  ok(shellInk.content >= 1, '内容控件仍有墨洗（.mv-ink）', 'content ink=' + shellInk.content)

  const shortWin = []
  for (const vp of [{ width: 1024, height: 768 }, { width: 1366, height: 640 }]) {
    await page.setViewportSize(vp)
    await page.evaluate(() => window.MotionDraft.go('classroom.html'))
    await waitStable()
    shortWin.push(await page.evaluate(() => {
      const it = document.querySelector('#mv-side .side-item.on')
      const ink = document.querySelector('.mv-nav-ink')
      const fit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mv-fit')) || 1
      const ir = ink.getBoundingClientRect(), ar = it.getBoundingClientRect()
      // 墨块不得盖住「其它侧栏行」；组标题（.side-h）被抬到墨块之上，允许经过但仍可读
      let hit = null
      document.querySelectorAll('#mv-side .side-item').forEach((el) => {
        if (el === it) return
        const r = el.getBoundingClientRect()
        const oy = Math.min(ir.bottom, r.bottom) - Math.max(ir.top, r.top)
        const ox = Math.min(ir.right, r.right) - Math.max(ir.left, r.left)
        if (oy > 0.5 && ox > 0.5) hit = (el.textContent || '').trim().slice(0, 12)
      })
      // 组标题若被墨块横穿，必须仍压在墨块之上（z-index 更高）
      let headUnder = null
      document.querySelectorAll('#mv-side .side-h').forEach((el) => {
        const r = el.getBoundingClientRect()
        const oy = Math.min(ir.bottom, r.bottom) - Math.max(ir.top, r.top)
        if (oy <= 1) return
        const zi = parseInt(getComputedStyle(el).zIndex, 10) || 0
        const zk = parseInt(getComputedStyle(document.querySelector('.mv-nav-ink')).zIndex, 10) || 0
        if (!(zi > zk)) headUnder = (el.textContent || '').trim().slice(0, 8)
      })
      return {
        vp: innerWidth + 'x' + innerHeight,
        itemH: +(ar.height / fit).toFixed(2), inkH: +(ir.height / fit).toFixed(2),
        overlapWith: hit,
        headUnder,
        alignDy: +((ir.top - ar.top) / fit).toFixed(2),
      }
    }))
  }
  for (const w of shortWin) {
    ok(Math.abs(w.inkH - w.itemH) <= 1, '矮窗 ' + w.vp + ' 墨块高跟随项高', JSON.stringify(w))
    ok(w.overlapWith === null, '矮窗 ' + w.vp + ' 墨块不压到相邻行', JSON.stringify({ overlapWith: w.overlapWith }))
    ok(w.headUnder === null, '矮窗 ' + w.vp + ' 组标题压在墨块之上', JSON.stringify({ headUnder: w.headUnder }))
  }

  /* 5c 奶油字副本与真实列表逐项对齐：墨块里画的字必须等于当前选中项（矮窗下各屏会改项高/组距） */
  const litWin = []
  for (const vp of [{ width: 1024, height: 768 }, { width: 1366, height: 768 }, { width: 1440, height: 850 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(vp)
    await page.evaluate(() => window.MotionDraft.go('stats.html'))
    await waitStable()
    litWin.push(await page.evaluate(() => {
      const base = [...document.querySelectorAll('#mv-side .side-item')]
      const lit = [...document.querySelectorAll('#mv-side .mv-lit-item')]
      const on = document.querySelector('#mv-side .side-item.on')
      const idx = base.indexOf(on)
      const fit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mv-fit')) || 1
      let maxDrift = 0
      base.forEach((b, i) => {
        const l = lit[i]
        if (!l) { maxDrift = 999; return }
        maxDrift = Math.max(maxDrift, Math.abs((l.getBoundingClientRect().top - b.getBoundingClientRect().top) / fit),
          Math.abs((l.getBoundingClientRect().height - b.getBoundingClientRect().height) / fit))
      })
      const litAt = idx >= 0 ? lit[idx] : null
      return {
        vp: innerWidth + 'x' + innerHeight,
        onText: on ? on.textContent.trim() : '',
        litText: litAt ? litAt.textContent.trim() : '',
        maxDrift: +maxDrift.toFixed(2),
      }
    }))
  }
  for (const w of litWin) {
    ok(w.litText === w.onText, '奶油字与选中项同名 ' + w.vp, JSON.stringify(w))
    ok(w.maxDrift <= 1, '奶油字逐项对齐 ' + w.vp, JSON.stringify({ maxDrift: w.maxDrift }))
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => window.MotionDraft.go('today.html'))
  await waitStable()

  /* ---------------------------------------------------------------- 5d 页面关联 + 内容动效 + 无二次重排 */
  section('5d 页面关联 + 内容动效 + 无二次重排')

  // 静态：屏 CSS 里不得再带会改持久壳的规则（壳尺寸只在 shell.css 一处）
  const shellLeak = []
  for (const s of (manifestDisk ? Object.values(manifestDisk.screens) : [])) {
    const p = path.join(MVP, 'screens', s.id + '.css')
    if (!fs.existsSync(p)) continue
    const c = fs.readFileSync(p, 'utf8')
    if (/\.v16-root\s+\.(?:side|topbar|tb-)|(^|\n)\s*\.side-item\s*\{/.test(c)) shellLeak.push(s.id)
  }
  ok(shellLeak.length === 0, '屏 CSS 不含持久壳覆盖规则', shellLeak.slice(0, 5).join(','))

  // 静态：.page / .page-head / .stage 这类通用布局规则必须收进本屏层内，不能跨屏作用到新层
  const layoutLeak = []
  for (const s of (manifestDisk ? Object.values(manifestDisk.screens) : [])) {
    const p = path.join(MVP, 'screens', s.id + '.css')
    if (!fs.existsSync(p)) continue
    const c = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    if (/(^|\})\s*(?:\.v16-root\s+)?\.(?:page(?:-head)?|stage)\b[^{}]*\{/m.test(c)) layoutLeak.push(s.id)
  }
  ok(layoutLeak.length === 0, '屏 CSS 通用布局规则已收进本屏层内', layoutLeak.slice(0, 5).join(','))

  await page.evaluate(() => {
    window.__mvShifts = []
    if (window.__mvShiftObs) window.__mvShiftObs.disconnect()
    window.__mvShiftObs = new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.__mvShifts.push(+e.value.toFixed(5))
    })
    window.__mvShiftObs.observe({ type: 'layout-shift', buffered: false })
  })
  const readShifts = () => page.evaluate(() => window.__mvShifts)
  const resetShifts = () => page.evaluate(() => { window.__mvShifts = [] })
  const sideItemH = () => page.evaluate(() => document.querySelector('#mv-side .side-item').offsetHeight)

  // 今日 → 统计（侧栏，纸面转场）：内容动效 + 数字补间 + 壳尺寸不变 + 无布局偏移
  const h0 = await sideItemH()
  await resetShifts()
  await page.click('#mv-side a.side-item[href="stats.html"]')
  const statsFirst = await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="stats.html"]')
    if (!l) return null
    return {
      play: l.classList.contains('mv-play'),
      counts: l.querySelectorAll('[data-mv-count]').length,
      kpiAnim: l.querySelector('.st-kpi') ? getComputedStyle(l.querySelector('.st-kpi')).animationName : '',
      calAnim: l.querySelector('.st-cal i') ? getComputedStyle(l.querySelector('.st-cal i')).animationName : '',
      stagger: l.querySelectorAll('.st-kpi')[1] ? l.querySelectorAll('.st-kpi')[1].style.getPropertyValue('--mv-i') : '',
      inkline: document.getElementById('mv-topbar').classList.contains('mv-inkline'),
      edge: !!document.querySelector('.mv-edge'),
    }
  }, null, { timeout: 2500 }).then((h) => h.jsonValue()).catch(() => null)
  ok(!!statsFirst && statsFirst.play && /mv-c-/.test(statsFirst.kpiAnim) && /mv-c-/.test(statsFirst.calAnim),
    '统计进入：KPI 盖章 + 打卡格逐格落墨（内容动效触发）', JSON.stringify(statsFirst))
  ok(!!statsFirst && statsFirst.counts >= 4, '统计数字补间已接管（4 个 KPI 从 0 起算）', JSON.stringify(statsFirst && { counts: statsFirst.counts }))
  ok(!!statsFirst && statsFirst.stagger === '1', '统计列表按序错峰（--mv-i=1）', JSON.stringify(statsFirst && { stagger: statsFirst.stagger }))
  ok(!!statsFirst && statsFirst.inkline === false && statsFirst.edge === false,
    '转场无横扫墨线/顶栏墨线（纸面直接覆上）', JSON.stringify(statsFirst && { inkline: statsFirst.inkline, edge: statsFirst.edge }))
  await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
  await sleep(1300)
  const statsAfter = await page.evaluate(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="stats.html"]')
    return {
      kpis: l ? [...l.querySelectorAll('.st-kpi-val b')].map((e) => e.textContent) : [],
      counts: l ? l.querySelectorAll('[data-mv-count]').length : -1,
      sideH: document.querySelector('#mv-side .side-item').offsetHeight,
      inkline: document.getElementById('mv-topbar').classList.contains('mv-inkline'),
      edge: !!document.querySelector('.mv-edge'),
    }
  })
  ok(statsAfter.kpis.join(',') === '73,42,78,12' && statsAfter.counts === 0, '统计数字补间落回真值且收尾', JSON.stringify(statsAfter))
  ok(statsAfter.sideH === h0, '换屏后持久壳尺寸不变（侧栏项高一致）', h0 + ' → ' + statsAfter.sideH)
  ok(statsAfter.inkline === false && statsAfter.edge === false, '落定后无墨线残留', JSON.stringify({ inkline: statsAfter.inkline, edge: statsAfter.edge }))
  ok((await readShifts()).length === 0, '今日→统计 转场与落定无布局偏移（无二次重排）', JSON.stringify(await readShifts()))

  // 今日内容入场：编排卡展开 / 任务行依次滑入 / 输入坞托起
  await page.evaluate(() => window.MotionDraft.go('today.html'))
  const todayPlay = await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    if (!l || !l.classList.contains('mv-play')) return null
    const anim = (sel) => { const el = l.querySelector(sel); return el ? getComputedStyle(el).animationName : '' }
    return { plan: anim('.td-plan'), task: anim('.td-task'), composer: anim('.td-composer'), prog: anim('.td-prog b') }
  }, null, { timeout: 2500 }).then((h) => h.jsonValue()).catch(() => null)
  ok(!!todayPlay && /mv-c-unroll/.test(todayPlay.plan) && /mv-c-slide-l/.test(todayPlay.task) &&
    /mv-c-rise/.test(todayPlay.composer) && /mv-c-grow-x/.test(todayPlay.prog),
    '今日进入：编排卡展开 + 任务行滑入 + 进度条生长 + 输入坞托起', JSON.stringify(todayPlay))
  await waitStable()

  // 今日 → 课堂（内容区「开始」，共享元素接力：计划行 → 播放器卡）
  await resetShifts()
  await page.click('.td-task-hi a.td-act')
  await sleep(120)
  const morphMid = await page.evaluate(() => {
    const layer = document.querySelector('.mv-layer[data-mv-file="classroom.html"]')
    const g = document.querySelector('.mv-ghost')
    const dst = layer ? layer.querySelector('.cl-player') : null
    return {
      ghost: !!g,
      ghostKids: g ? g.children.length : 0,
      morph: !!(layer && layer.classList.contains('mv-morph')),
      dstHidden: !!dst && getComputedStyle(dst).visibility === 'hidden',
    }
  })
  ok(morphMid.ghost && morphMid.ghostKids === 2 && morphMid.morph && morphMid.dstHidden,
    '今日→课堂：计划行化作幽灵卡飞向播放器，新页从播放器位置长出', JSON.stringify(morphMid))
  await shot('08-morph-classroom-mid.png')
  await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
  await sleep(120)
  const morphAfter = await page.evaluate(() => {
    const layer = document.querySelector('.mv-layer[data-mv-file="classroom.html"]')
    const dst = layer ? layer.querySelector('.cl-player') : null
    const anim = (s) => { const el = layer && layer.querySelector(s); return el ? getComputedStyle(el).animationName : '' }
    return {
      file: layer ? layer.getAttribute('data-mv-file') : null,
      ghost: !!document.querySelector('.mv-ghost'),
      dstVis: dst ? getComputedStyle(dst).visibility : null,
      hidden: document.querySelectorAll('[data-mv-hidden]').length,
      settled: !!(layer && layer.classList.contains('mv-settled')),
      play: !!(layer && layer.classList.contains('mv-play')),
      curve: anim('.cl-curve'),
      bars: anim('.cl-bars rect'),
      title: anim('.cl-vtitle'),
      quiz: anim('.cl-quiz'),
      lesson: anim('.cl-lesson'),
    }
  })
  ok(morphAfter.ghost === false && morphAfter.dstVis === 'visible' && morphAfter.hidden === 0 && morphAfter.settled,
    '今日→课堂 落点：幽灵卡撤走、真实播放器显现、无残留隐藏', JSON.stringify(morphAfter))
  ok(morphAfter.curve === 'none' && morphAfter.bars === 'none' && morphAfter.title === 'none',
    '课堂视频区保持静止（播放器内公式/柱形/折线不做入场）', JSON.stringify({ curve: morphAfter.curve, bars: morphAfter.bars, title: morphAfter.title }))
  ok(/mv-c-rise/.test(morphAfter.quiz) && /mv-c-slide-r/.test(morphAfter.lesson),
    '课堂落点后内容接手：右侧目录滑入 + 当堂测托起', JSON.stringify({ quiz: morphAfter.quiz, lesson: morphAfter.lesson }))
  await sleep(1300)
  ok((await readShifts()).length === 0, '今日→课堂 转场与落定无布局偏移（无二次重排）', JSON.stringify(await readShifts()))
  await shot('09-morph-classroom-final.png')

  // 今日 → 今日编排（整张编排卡 → 完整计划页）
  await page.evaluate(() => window.MotionDraft.go('today.html'))
  await waitStable()
  await resetShifts()
  await page.click('a.td-going')
  await sleep(120)
  const planMid = await page.evaluate(() => {
    const layer = document.querySelector('.mv-layer[data-mv-file="todayplan.html"]')
    const dst = layer ? layer.querySelector('.tp-hero') : null
    return {
      ghost: !!document.querySelector('.mv-ghost'),
      morph: !!(layer && layer.classList.contains('mv-morph')),
      dstHidden: !!dst && getComputedStyle(dst).visibility === 'hidden',
    }
  })
  ok(planMid.ghost && planMid.morph && planMid.dstHidden,
    '今日→今日编排：编排卡整张长成「今天先做这个」主卡', JSON.stringify(planMid))
  await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
  await sleep(1300)
  const planAfter = await page.evaluate(() => {
    const layer = document.querySelector('.mv-layer[data-mv-file="todayplan.html"]')
    const dst = layer ? layer.querySelector('.tp-hero') : null
    return {
      dstVis: dst ? getComputedStyle(dst).visibility : null,
      ghost: !!document.querySelector('.mv-ghost'),
      settled: !!(layer && layer.classList.contains('mv-settled')),
      kpiAnim: layer && layer.querySelector('.tp-kpi') ? getComputedStyle(layer.querySelector('.tp-kpi')).animationName : '',
      shifts: window.__mvShifts,
    }
  })
  ok(planAfter.dstVis === 'visible' && planAfter.ghost === false && planAfter.settled && /mv-c-stamp/.test(planAfter.kpiAnim) && planAfter.shifts.length === 0,
    '今日编排落点与内容动效正常、无布局偏移', JSON.stringify(planAfter))

  // 共享元素接力精修：幽灵目标快照继承屏自定义变量（--vc-x 等）、按最终卡片尺寸排版、落点前不回弹成源快照
  async function ghostRefine(label, clickSel, toFile, dstSel, contentSel, expect) {
    await page.evaluate(() => window.MotionDraft.go('today.html', { instant: true }))
    await waitStable()
    await page.click(clickSel)
    const caught = await page.waitForFunction(() => {
      const g = document.querySelector('.mv-ghost')
      if (!g || g.children.length < 2) return false
      const an = g.getAnimations()[0]
      return !!an && an.currentTime >= 260
    }, null, { timeout: 2500 }).then(() => true).catch(() => false)
    const r = caught ? await page.evaluate(({ toFile, dstSel, contentSel }) => {
      const g = document.querySelector('.mv-ghost')
      const l = document.querySelector('.mv-layer[data-mv-file="' + toFile + '"]')
      const a = g.children[0], b = g.children[1]
      const real = l && l.querySelector(dstSel)
      const rb = b.getBoundingClientRect(), rr = real.getBoundingClientRect()
      const content = b.querySelector(contentSel)
      const cs = content ? getComputedStyle(content) : null
      return {
        aOp: +parseFloat(getComputedStyle(a).opacity).toFixed(2),
        bOp: +parseFloat(getComputedStyle(b).opacity).toFixed(2),
        dw: +(Math.abs(rb.width - rr.width)).toFixed(1),
        dh: +(Math.abs(rb.height - rr.height)).toFixed(1),
        fs: cs ? cs.fontSize : null,
        cw: cs ? cs.width : null,
        ch: cs ? cs.height : null,
        varCopy: g.style.getPropertyValue('--vc-x') || null,
      }
    }, { toFile, dstSel, contentSel }) : null
    await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
    await waitStable()
    ok(!!r && r.aOp === 0 && r.bOp === 1 && r.dw <= 25 && r.dh <= 25 &&
      (!expect.fs || r.fs === expect.fs) && (!expect.w || (r.cw === expect.w && r.ch === expect.w)) &&
      (!expect.varName || !!r.varCopy),
      label, JSON.stringify(r))
  }
  await ghostRefine('背单词接力：目标快照继承 --vc-x（大字 72px）、落点前不回弹成空卡',
    '.td-task .td-act[href="vocab.html"]', 'vocab.html', '.vc-card', '.vc-word', { fs: '72px', varName: '--vc-x' })
  await ghostRefine('笔记接力：圆点保持 8px、目标快照不回弹成源胶囊',
    '.td-sugg a[href="notes.html"]', 'notes.html', '.nd-board', '.nd-dot', { w: '8px' })

  // 侧栏不再放技能中心 / 光环；设置页墨块要指向「设置」
  const navNow = await page.evaluate(() => ({
    hrefs: [...document.querySelectorAll('#mv-side .side-item')].map((e) => e.getAttribute('href')),
  }))
  ok(!navNow.hrefs.includes('skills.html') && !navNow.hrefs.includes('haloflux.html') && navNow.hrefs.includes('agent.html'),
    '侧栏 14 项不含技能中心/光环，仍含设置', JSON.stringify(navNow.hrefs))

  // 设置页内容动效 + 墨块选中
  await page.evaluate(() => window.MotionDraft.go('agent.html'))
  const agentPlay = await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="agent.html"]')
    if (!l || !l.classList.contains('mv-play')) return null
    const a = (s) => { const el = l.querySelector(s); return el ? getComputedStyle(el).animationName : '' }
    return {
      nav: a('.ag-nav-item'), model: a('.ag-model-on'), off: a('.ag-model-off'),
      drawer: a('.ag-drawer'), field: a('.ag-field'), probe: a('.ag-probe'),
      stagger: l.querySelectorAll('.ag-nav-item')[2] ? l.querySelectorAll('.ag-nav-item')[2].style.getPropertyValue('--mv-i') : '',
    }
  }, null, { timeout: 2500 }).then((h) => h.jsonValue()).catch(() => null)
  ok(!!agentPlay && /mv-c-slide-l/.test(agentPlay.nav) && /mv-c-stamp/.test(agentPlay.model) &&
    /mv-c-slide-r/.test(agentPlay.drawer) && /mv-c-rise-sm/.test(agentPlay.field) && agentPlay.stagger === '2',
    '设置页进入：分区导航滑入 + 在用模型盖章 + 抽屉滑入 + 字段错峰', JSON.stringify(agentPlay))
  await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
  await sleep(200)
  const agentActive = await page.evaluate(() => ({
    on: document.querySelector('#mv-side .side-item.on')?.getAttribute('href') || null,
    inkOp: getComputedStyle(document.querySelector('.mv-nav-ink')).opacity,
  }))
  ok(agentActive.on === 'agent.html' && parseFloat(agentActive.inkOp) > 0.5, '设置页侧栏墨块指向「设置」', JSON.stringify(agentActive))
  await waitStable()

  // 技能中心：仍可直达、内容动效 + 滚动条适配 + 侧栏无选中项
  await page.evaluate(() => window.MotionDraft.go('skills.html'))
  const skillsPlay = await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="skills.html"]')
    if (!l || !l.classList.contains('mv-play')) return null
    const a = (s) => { const el = l.querySelector(s); return el ? getComputedStyle(el).animationName : '' }
    const doc = l.querySelector('.sk-doc'), card = l.querySelector('.sk-card')
    return {
      card: a('.sk-card'), h1: a('.sk-h1'), sec: a('.sk-md-grid > section'), branch: a('.sk-branch'), step: a('.sk-step'),
      on: document.querySelector('#mv-side .side-item.on')?.getAttribute('href') || null,
      docSb: doc ? getComputedStyle(doc).scrollbarWidth : null,
      cardSb: card ? getComputedStyle(card).scrollbarWidth : null,
      docOv: doc ? getComputedStyle(doc).overflowY : null,
    }
  }, null, { timeout: 2500 }).then((h) => h.jsonValue()).catch(() => null)
  ok(!!skillsPlay && /mv-c-slide-l/.test(skillsPlay.card) && /mv-c-unroll-x/.test(skillsPlay.h1) &&
    /mv-c-rise/.test(skillsPlay.sec) && /mv-c-slide-l/.test(skillsPlay.branch) && /mv-c-rise-sm/.test(skillsPlay.step),
    '技能中心进入：技能卡滑入 + 正文标题展开 + 四块依次起 + 分支/步骤落位', JSON.stringify(skillsPlay))
  ok(!!skillsPlay && skillsPlay.docSb === 'none' && skillsPlay.cardSb === 'none' && skillsPlay.docOv === 'auto',
    '技能中心入场期间不闪滚动条（overflow 保持 auto，仅隐藏滚动条）', JSON.stringify({ docSb: skillsPlay && skillsPlay.docSb, cardSb: skillsPlay && skillsPlay.cardSb, docOv: skillsPlay && skillsPlay.docOv }))
  ok(!!skillsPlay && skillsPlay.on === null, '技能中心不在侧栏：无选中项', JSON.stringify({ on: skillsPlay && skillsPlay.on }))
  await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
  const skillsRest = await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer:not(.mv-covered)[data-mv-file="skills.html"]')
    if (!l || l.classList.contains('mv-play')) return null
    const doc = l.querySelector('.sk-doc'), card = l.querySelector('.sk-card')
    return { docSb: getComputedStyle(doc).scrollbarWidth, cardSb: getComputedStyle(card).scrollbarWidth, docOv: getComputedStyle(doc).overflowY }
  }, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => null)
  ok(!!skillsRest && skillsRest.docSb === 'thin' && skillsRest.cardSb === 'thin' && skillsRest.docOv === 'auto',
    '技能中心落定后恢复细滚动条（.sk-card/.sk-doc）', JSON.stringify(skillsRest))
  await waitStable()

  // 截图库：截图卡依次发牌 + 灯箱滑入 + 公式展开/下划线画出
  await page.evaluate(() => window.MotionDraft.go('shots.html'))
  const shotsPlay = await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="shots.html"]')
    if (!l || !l.classList.contains('mv-play')) return null
    const a = (s) => { const el = l.querySelector(s); return el ? getComputedStyle(el).animationName : '' }
    return {
      card: a('.sh-card'), bar: a('.sh-bar'), selbar: a('.sh-selbar'), lb: a('.sh-lb'),
      formula: a('.sh-lb-f'), uline: a('.sh-lb-ul'),
      stagger: l.querySelectorAll('.sh-card')[2] ? l.querySelectorAll('.sh-card')[2].style.getPropertyValue('--mv-i') : '',
    }
  }, null, { timeout: 2500 }).then((h) => h.jsonValue()).catch(() => null)
  ok(!!shotsPlay && /mv-c-deal/.test(shotsPlay.card) && /mv-c-rise-sm/.test(shotsPlay.bar) &&
    /mv-c-slide-r/.test(shotsPlay.selbar) && /mv-c-slide-r/.test(shotsPlay.lb) &&
    /mv-c-unroll-x/.test(shotsPlay.formula) && /mv-c-grow-x/.test(shotsPlay.uline) && shotsPlay.stagger === '2',
    '截图库进入：截图卡依次发牌 + 灯箱滑入 + 公式展开/下划线画出', JSON.stringify(shotsPlay))
  await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
  await waitStable()

  /* ---------------------------------------------------------------- 5e 全站内容动效覆盖（含二级页与无壳页） */
  section('5e 全站内容动效覆盖')

  // 逐屏断言：每个屏里列出的关键元素都必须带着非 none 的入场动画
  const COVER = {
    'writing.html': ['.wr-kpi', '.wr-bar', '.wr-title', '.wr-pt', '.wr-word', '.wr-sheet p', '.wr-mk', '.wr-live', '.wr-prog b', '.wr-result', '.wr-stat', '.wr-track b', '.wr-erow', '.wr-arow'],
    'canvas.html': ['.cv-bar', '.cv-subj', '.cv-les', '.cv-card'],
    'canvasedit.html': ['.ce-head', '.ce-tools', '.ce-left', '.ce-oi', '.ce-wires path', '.ce-pin'],
    'search.html': ['.sr-searchrow', '.sr-pill', '.sr-h1', '.sr-cats', '.sr-grp', '.sr-row'],
    'askpractice.html': ['.ap-paper', '.ap-popt', '.ap-rail-card', '.ap-wrong'],
    'askclassroom.html': ['.ac-drawer', '.ac-strip', '.ac-msg', '.ac-step', '.ac-sugg'],
    'examrun.html': ['.er-card', '.er-opt', '.er-sheet', '.er-cell', '.er-track i'],
    'practicerun.html': ['.prr-card', '.prr-opt', '.prr-track i'],
    'examresult.html': ['.xr-score', '.xr-score-num b', '.xr-uline', '.xr-ring .arc', '.xr-type', '.xr-track b', '.xr-wrow'],
    'home.html': ['.hm-side', '.hm-exam', '.hm-bubble', '.hm-proc', '.hm-pstep'],
    'onboard.html': ['.ob-card', '.ob-step', '.ob-check', '.ob-pipe-row'],
    'bootfail.html': ['.bf-loading', '.bf-fail', '.bf-cell', '.bf-addr'],
    'haloflux.html': ['.hf-kpi', '.hf-tile', '.hf-call'],
    'airun.html': ['.ar-side', '.ar-head', '.ar-bubble', '.ar-tool', '.ar-card'],
    'aiintake.html': ['.ai-side', '.ai-bubble', '.ai-tool', '.ai-receipt', '.ai-course'],
    'aiask.html': ['.ask-side', '.ask-bubble', '.ask-tool', '.ask-card'],
    'aiconfirm.html': ['.cf-side', '.cf-bubble', '.cf-tool', '.cf-card'],
    'aiplan.html': ['.pl-side', '.pl-bubble', '.pl-tool', '.pl-card', '.pl-les'],
    'aioffline.html': ['.ao-side', '.ao-bubble', '.ao-err'],
    'aistop.html': ['.as-side', '.as-bubble', '.as-tool', '.as-answer'],
    'aibuild.html': ['.bd-build', '.bd-canvas', '.bd-task'],
  }
  const coverBad = []
  let coverOk = 0
  const coverTotal = Object.keys(COVER).length
  for (const [file, sels] of Object.entries(COVER)) {
    const errBefore = pageErrors.length
    await page.evaluate((f) => window.MotionDraft.go(f), file)
    await page.waitForFunction((f) => {
      const l = document.querySelector('.mv-layer[data-mv-file="' + f + '"]')
      return !!l && l.classList.contains('mv-play')
    }, file, { timeout: 2500 }).catch(() => {})
    const list = await page.evaluate(({ file, sels }) => {
      const l = document.querySelector('.mv-layer[data-mv-file="' + file + '"]')
      if (!l) return [{ s: '(layer)', exists: false, anim: null }]
      return sels.map((s) => {
        const e = l.querySelector(s)
        return { s, exists: !!e, anim: e ? getComputedStyle(e).animationName : null }
      })
    }, { file, sels })
    const bad = list.filter((r) => !r.exists || !r.anim || r.anim === 'none')
    if (bad.length || pageErrors.length > errBefore) {
      coverBad.push(file + ': ' + bad.map((b) => b.s + (b.exists ? '(' + b.anim + ')' : '(缺)')).join(' ') + (pageErrors.length > errBefore ? ' [报错]' : ''))
    } else coverOk++
    await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
    await waitStable(3000)
  }
  ok(coverOk === coverTotal, '全站内容动效覆盖 ' + coverOk + '/' + coverTotal + ' 屏（含二级页与无壳页）', coverBad.slice(0, 4).join(' | '))

  // 作文页单独强调：写作纸逐行擦出 + 批改结果右滑 + 分数补间
  await page.evaluate(() => window.MotionDraft.go('writing.html'))
  const wrPlay = await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="writing.html"]')
    if (!l || !l.classList.contains('mv-play')) return null
    const a = (s) => { const el = l.querySelector(s); return el ? getComputedStyle(el).animationName : '' }
    return {
      paper: a('.wr-sheet p'), mk: a('.wr-mk'), result: a('.wr-result'), stat: a('.wr-stat'),
      track: a('.wr-track b'), erow: a('.wr-erow'), count: l.querySelectorAll('[data-mv-count]').length,
      stagger: l.querySelectorAll('.wr-kpi')[1] ? l.querySelectorAll('.wr-kpi')[1].style.getPropertyValue('--mv-i') : '',
    }
  }, null, { timeout: 2500 }).then((h) => h.jsonValue()).catch(() => null)
  ok(!!wrPlay && /mv-c-write/.test(wrPlay.paper) && /mv-c-pop/.test(wrPlay.mk) && /mv-c-slide-r/.test(wrPlay.result) &&
    /mv-c-grow-x/.test(wrPlay.track) && /mv-c-slide-l/.test(wrPlay.erow) && wrPlay.stagger === '1',
    '作文进入：写作纸逐行写出 + 红线批注浮现 + 批改结果右滑 + 维度条生长 + 错处滑入', JSON.stringify(wrPlay))
  ok(!!wrPlay && wrPlay.count >= 3, '作文数字补间已接管（KPI/分数/词数）', JSON.stringify(wrPlay && { count: wrPlay.count }))
  await page.waitForFunction(() => !document.documentElement.classList.contains('mv-transitioning'), null, { timeout: 5000 }).catch(() => {})
  await sleep(1600)
  const wrAfter = await page.evaluate(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="writing.html"]')
    return {
      counts: l ? l.querySelectorAll('[data-mv-count]').length : -1,
      kpis: l ? [...l.querySelectorAll('.wr-kpi-val b')].map((e) => e.textContent) : [],
      score: l && l.querySelector('.wr-stat-v b') ? l.querySelector('.wr-stat-v b').textContent : null,
      clip: l && l.querySelector('.wr-sheet p') ? getComputedStyle(l.querySelector('.wr-sheet p')).clipPath : null,
    }
  })
  ok(wrAfter.counts === 0 && wrAfter.clip === 'none' && wrAfter.kpis.join(',') === '3,1,85,120',
    '作文入场收尾：数字落回真值、写作纸无残留裁切', JSON.stringify(wrAfter))
  await waitStable()

  // 动态数据兜底：真实接入后条目数 / 文案会变 —— 错峰封顶、非数字不补间、refresh 可重跑
  const dynApi = await page.evaluate(() => typeof (window.MotionContent && window.MotionContent.refresh) === 'function')
  ok(dynApi, 'MotionContent.refresh 可用（异步数据渲染后重跑入场）')
  const dynCap = await page.evaluate(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="writing.html"]')
    const sheet = l.querySelector('.wr-sheet')
    const ps = [...sheet.querySelectorAll('p')]
    while (sheet.querySelectorAll('p').length < 20) sheet.insertBefore(ps[0].cloneNode(true), sheet.querySelector('p').nextSibling)
    window.MotionContent.refresh(l, 'writing.html')
    const imax = Math.max(...[...l.querySelectorAll('.wr-sheet p')].map((el) => +getComputedStyle(el).getPropertyValue('--mv-i')))
    return { n: l.querySelectorAll('.wr-sheet p').length, imax, play: l.classList.contains('mv-play') }
  })
  ok(dynCap.n >= 20 && dynCap.imax === 12 && dynCap.play, '长列表错峰封顶（第 13 项起同一拍，不把入场拖长）', JSON.stringify(dynCap))
  await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="writing.html"]')
    return l && !l.classList.contains('mv-play')
  }, null, { timeout: 6000 }).catch(() => {})

  await page.evaluate(() => window.MotionDraft.go('stats.html'))
  await waitStable()
  const dynCount = await page.evaluate(async () => {
    const l = document.querySelector('.mv-layer[data-mv-file="stats.html"]')
    window.MotionContent.stop(l)
    const els = [...l.querySelectorAll('.st-kpi-val b')]
    const raws = ['N/A', '1,234', '77', '-5']
    els.slice(0, 4).forEach((el, i) => { el.textContent = raws[i] })
    window.MotionContent.refresh(l, 'stats.html')
    await new Promise((r) => setTimeout(r, 100))
    const mid = els.slice(0, 4).map((el) => el.textContent)
    await new Promise((r) => setTimeout(r, 900))
    const after = els.slice(0, 4).map((el) => el.textContent)
    const left = l.querySelectorAll('[data-mv-count]').length
    window.MotionContent.stop(l)
    return { mid, after, left }
  })
  ok(dynCount.mid[0] === 'N/A' && dynCount.mid[1] === '1,234' && dynCount.after.join(',') === 'N/A,1,234,77,-5' && dynCount.left === 0,
    '非纯数字文案不补间、纯数字补间后落回真值', JSON.stringify(dynCount))

  /* ---------------------------------------------------------------- 6 37 屏逐屏 */
  section('6 37 屏逐屏')
  const files = manifestDisk ? Object.values(manifestDisk.screens) : []
  const bad = []
  let screenOk = 0
  for (const s of files) {
    const errBefore = pageErrors.length
    const extBefore = external.length
    let res
    try {
      await page.evaluate((f) => window.MotionDraft.go(f), s.file)
      await sleep(550)
      res = await page.evaluate((meta) => {
        const shell = document.getElementById('mv-shell')
        const full = document.getElementById('mv-full')
        const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden'
        return {
          url: location.pathname,
          shell: !!document.querySelector('#mv-side.side'),
          shellVisible: vis(shell),
          fullVisible: vis(full),
          fullText: (full && full.textContent ? full.textContent : '').replace(/\s+/g, '').length,
          hasPage: !!document.querySelector('#mv-page-wrap main.page'),
        }
      }, s)
    } catch (e) {
      bad.push(s.file + '(go 失败 ' + e.message + ')')
      continue
    }
    const errs = pageErrors.slice(errBefore)
    const exts = external.slice(extBefore)
    const cond = errs.length === 0 && exts.length === 0 &&
      (!s.shell || (res.shell && res.shellVisible)) &&
      (s.shell || (res.fullVisible && res.fullText > 0))
    if (!cond) bad.push(s.file + (errs.length ? '[报错:' + errs[0] + ']' : '') + (exts.length ? '[外链:' + exts[0] + ']' : '') + (!s.shell && !(res.fullVisible && res.fullText > 0) ? '[full 空]' : '') + (s.shell && !res.shellVisible ? '[壳不可见]' : ''))
    else screenOk++
    await waitStable(3000)
  }
  ok(screenOk === files.length, '37 屏逐屏通过 ' + screenOk + '/' + files.length, bad.slice(0, 6).join(' , '))

  ok(pageErrors.length === 0, '全程无 pageerror/console error', pageErrors.slice(0, 5).join(' | '))
  ok(external.length === 0, '全程无对外 http(s) 请求', external.slice(0, 5).join(' | '))

  await shot('07-final.png')
} catch (e) {
  if (!(e && e.__mvSkip)) ok(false, '运行异常', e && e.message ? e.message : String(e))
} finally {
  try { if (browser) await browser.close() } catch { /* noop */ }
  try { if (serverInfo && serverInfo.server) serverInfo.server.close() } catch { /* noop */ }
}

finish()
