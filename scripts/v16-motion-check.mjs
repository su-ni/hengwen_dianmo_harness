#!/usr/bin/env node
/**
 * v16-motion-check.mjs —— 正式入口（全屏铺满 + 墨引纸覆动效）自检
 *
 * 与 designs/v16/motion-mvp 的动效设计稿一一对应地验证「正式 app」：
 *   首屏全屏铺满 / 常驻壳与墨块 / hash 路由 / 纸面转场与方向 / 连点 / 共享元素接力 /
 *   内容入场与数字补间 / 微交互 / 慢放与减少动效 / 键盘即时 / 37 屏逐屏与全屏尺寸
 *
 * 用法：node scripts/v16-motion-check.mjs [baseUrl]
 * 默认 baseUrl = http://localhost:5199/app/v16.html（需 dev 或生产在跑）
 *
 * 真实数据：本脚本按真实后端数据校验（同一 origin 取 /api 参照值对照界面），
 * 请对隔离/临时实例运行（会点背单词「下一个」等会写库的交互）。不再写死演示数值。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ASSET_DIR = path.join(ROOT, 'app', 'public', 'v16', 'motion')
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = process.argv[2] || process.env.V16_URL || 'http://localhost:5199/app/v16.html'
const ORIGIN = (() => { try { return new URL(BASE).origin } catch { return '' } })()
async function apiJson(pathname) {
  try { const r = await fetch(ORIGIN + pathname); return await r.json() } catch { return null }
}
async function apiTool(name, args = {}) {
  try {
    const r = await fetch(ORIGIN + '/api/tool/' + name, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ args }),
    })
    const j = await r.json()
    return (j && j.data) || null
  } catch { return null }
}

const fails = []
const passes = []
function ok(cond, msg, detail) {
  if (cond) { passes.push(msg); console.log('✓ ' + msg) }
  else { fails.push(msg + (detail ? '（' + detail + '）' : '')); console.log('✗ ' + msg + (detail ? '（' + detail + '）' : '')) }
  return !!cond
}
function section(name) { console.log('\n— ' + name) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------------------------------------------ 1 静态 */
section('1 资产与静态规则')
const manifest = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, 'screens', 'manifest.json'), 'utf8'))
const entries = Object.values(manifest.screens)
ok(entries.length === 38, 'manifest 38 屏（含问点墨 chat.html）', '实际 ' + entries.length)
ok(entries.filter((x) => x.shell).length === 24 && entries.filter((x) => !x.shell).length === 14, '有壳 24 / 无壳 14')
let miss = []
for (const e of entries) {
  for (const ext of ['.html', '.css', '.js']) {
    if (!fs.existsSync(path.join(ASSET_DIR, 'screens', e.id + ext))) miss.push(e.id + ext)
  }
}
ok(miss.length === 0, '38 屏 html/css/js 齐', miss.slice(0, 6).join(','))
ok(fs.existsSync(path.join(ASSET_DIR, 'vendor', 'proto.js')), 'vendor/proto.js 存在（__v16File 判屏）')
ok(!!manifest.screens['chat.html'] && manifest.screens['chat.html'].name === '问点墨', '问点墨独立对话页 chat.html 在 manifest 中')
const navFiles = manifest.nav.flatMap((g) => g.items.map((it) => it.file))
ok(navFiles.length === 14 && navFiles.includes('haloflux.html') && !navFiles.includes('skills.html') && !navFiles.includes('stats.html'),
  '侧栏导航 14 项（工作台含光环；技能中心与统计不进侧栏）', String(navFiles.length))
const shellLeak = []
const layoutLeak = []
for (const e of entries) {
  const c = fs.readFileSync(path.join(ASSET_DIR, 'screens', e.id + '.css'), 'utf8')
  if (/\.v16-root\s+\.(?:side|topbar|tb-)|(^|\n)\s*\.side-item\s*\{/.test(c)) shellLeak.push(e.id)
  const bare = c.replace(/\/\*[\s\S]*?\*\//g, '')
  if (/(^|\})\s*(?:\.v16-root\s+)?\.(?:page(?:-head)?|stage)\b[^{}]*\{/m.test(bare)) layoutLeak.push(e.id)
}
ok(shellLeak.length === 0, '屏 CSS 不含持久壳覆盖规则', shellLeak.slice(0, 5).join(','))
ok(layoutLeak.length === 0, '屏 CSS 通用布局规则已收进本屏层内', layoutLeak.slice(0, 5).join(','))

/* ------------------------------------------------------------------ 浏览器 */
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
page.setDefaultTimeout(6000)
const pageErrors = []
page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)))
page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()) })
const external = []
page.on('request', (r) => {
  const u = r.url()
  if (!/^https?:/i.test(u)) return
  let host = ''
  try { host = new URL(u).hostname } catch { host = '' }
  if (host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || host === '::1') return
  external.push(u)
})
const errMark = () => pageErrors.length
const newErrs = (m) => pageErrors.slice(m)
const screen = () => page.locator('.v16-root').getAttribute('data-screen')
const waitScreen = (id, timeout = 6000) => page.waitForFunction((s) => document.querySelector('.v16-root')?.getAttribute('data-screen') === s, id, { timeout })
const waitStable = (timeout = 5000) => page.waitForFunction(
  () => {
    if (document.documentElement.classList.contains('mv-transitioning')) return false
    const l = document.querySelector('.mv-layer:not(.mv-leaving)')
    if (!l || l.dataset.v16Shown !== '1') return false
    return document.getAnimations().filter((a) => a.playState === 'running').length <= 2
  },
  null, { timeout },
).catch(() => {})
const goStable = async (file) => {
  await page.evaluate((f) => window.MotionDraft.go(f), file)
  await page.waitForFunction((f) => {
    const l = document.querySelector('.mv-layer:not(.mv-leaving)')
    return l && l.getAttribute('data-mv-file') === f && l.dataset.v16Ready && !document.documentElement.classList.contains('mv-transitioning')
  }, file, { timeout: 15000 }).catch(() => {})
  await waitStable()
  await sleep(450)
}
const inkInfo = () => page.evaluate(() => {
  const nav = document.querySelector('#mv-side')
  const ink = nav && nav.querySelector('.mv-nav-ink')
  const on = nav && nav.querySelector('.mv-nav-base .side-item.on')
  if (!ink || !on) return { ok: false, hasOn: !!on, hasInk: !!ink }
  const a = ink.getBoundingClientRect(), b = on.getBoundingClientRect()
  const cs = getComputedStyle(ink)
  return {
    ok: Math.abs(a.left - b.left) <= 3 && Math.abs(a.top - b.top) <= 3 && Math.abs(a.width - b.width) <= 3 && Math.abs(a.height - b.height) <= 3,
    opacity: parseFloat(cs.opacity), h: Math.round(a.height), itemH: Math.round(b.height), onText: (on.textContent || '').trim().slice(0, 6),
  }
})

/* ------------------------------------------------------------------ 2 首屏 */
section('2 首屏（home，无壳、全屏铺满）')
await page.goto(BASE, { waitUntil: 'load' })
await waitScreen('home').catch(() => {})
await waitStable()
ok((await screen()) === 'home', '初始屏 = home')
ok(newErrs(0).length === 0, '首屏无 pageerror/console error', newErrs(0).slice(0, 4).join(' | '))
const homeState = await page.evaluate(() => {
  const st = document.querySelector('#stage')
  const sr = st.getBoundingClientRect()
  const shell = document.getElementById('mv-shell')
  return {
    stage: [Math.round(sr.width), Math.round(sr.height)], vp: [innerWidth, innerHeight],
    transform: getComputedStyle(st).transform,
    shellDisplay: getComputedStyle(shell).display,
    layers: [...document.querySelectorAll('.mv-layer')].map((l) => l.getAttribute('data-mv-file')),
    hash: location.hash,
    sideItems: document.querySelectorAll('#mv-side .side-item').length,
    inkOpacity: (() => { const ink = document.querySelector('.mv-nav-ink'); return ink ? getComputedStyle(ink).opacity : null })(),
    inkOn: (document.querySelector('.mv-nav-base .side-item.on')?.textContent || '').trim(),
    cssOrder: Array.from(document.head.querySelectorAll('style')).map((s) => s.getAttribute('data-mv-app-css') || (s.hasAttribute('data-mv-screen') ? 'screen' : '?')),
  }
})
ok(homeState.stage[0] === homeState.vp[0] && homeState.stage[1] === homeState.vp[1], '#stage 铺满视口 1440×900', JSON.stringify(homeState.stage))
ok(homeState.transform === 'none', '无 1440×900 缩放（stage transform none）', homeState.transform)
ok(homeState.shellDisplay === 'none' && homeState.layers.length === 1 && homeState.layers[0] === 'home.html', '无壳屏隐藏 #mv-shell、仅挂 home 层')
ok(homeState.hash === '#/home.html', '初始 hash 规范为 #/home.html', homeState.hash)
ok(homeState.sideItems === 14, '常驻壳侧栏 14 个 .side-item（含光环）', String(homeState.sideItems))
ok(homeState.inkOpacity === '1' && homeState.inkOn.includes('首页'), 'home 在导航：墨块就位首页（无壳时壳隐藏不可见）', homeState.inkOpacity + '/' + homeState.inkOn)
const orderOK = homeState.cssOrder.join('>') === 'common>screen>fill>shell>micro>content'
ok(orderOK, '样式顺序 common → screen → fill → shell → micro → content', homeState.cssOrder.join('>'))

// 标记持久节点
await page.evaluate(() => {
  document.getElementById('mv-side').dataset.mark = 'keep'
  document.getElementById('mv-topbar').dataset.mark = 'keep'
  document.querySelector('.mv-nav-ink').dataset.mark = 'keep'
})

/* ------------------------------------------------------------------ 3 home → today */
section('3 首页 → 今日（有壳常驻 + 墨块 + 内容入场）')
// 真实数据下「进入工作区」回执卡只在有 agent 结果时出现；没有结果时走可见的「直接看今日总览」
const enterLink = page.locator('a.hm-enter:visible, .hm-ai-acts a[href="today.html"]:visible').first()
await enterLink.click()
await waitScreen('today')
await waitStable()
const todayState = await page.evaluate(() => {
  const layer = document.querySelector('.mv-layer[data-mv-file="today.html"]')
  const side = document.getElementById('mv-side'), bar = document.getElementById('mv-topbar'), ink = document.querySelector('.mv-nav-ink')
  const anim = (s) => { const el = layer && layer.querySelector(s); return el ? getComputedStyle(el).animationName : '' }
  return {
    hash: location.hash,
    layers: document.querySelectorAll('.mv-layer').length,
    sideDisp: getComputedStyle(document.getElementById('mv-shell')).display,
    marks: [side.dataset.mark, bar.dataset.mark, ink.dataset.mark],
    crumb: document.querySelector('.tb-crumb')?.textContent || '',
    play: !!(layer && layer.classList.contains('mv-play')),
    kpi: anim('.st-kpi'), verdict: anim('.st-verdict'), meter: anim('.st-meter b'), cal: anim('.st-cal i'),
    ai: (() => { const e = layer && layer.querySelector('#st-ai-text'); return e ? e.textContent.trim().slice(0, 12) : '' })(),
    chatBtn: !!(layer && layer.querySelector('.td-qchat[href="chat.html"]')),
    settled: !!(layer && layer.classList.contains('mv-settled')),
    sideH: document.querySelector('#mv-side .side-item').offsetHeight,
  }
})
ok(todayState.hash === '#/today.html', 'URL 变为 #/today.html', todayState.hash)
ok(todayState.sideDisp === 'grid' && todayState.layers === 1 && todayState.settled, '新层落定、壳显示、只剩一层')
ok(todayState.marks.join(',') === 'keep,keep,keep', 'side/topbar/墨块仍是同一 DOM 节点', todayState.marks.join(','))
ok(/今日/.test(todayState.crumb), '面包屑含今日', todayState.crumb)
const inkT = await inkInfo()
ok(inkT.ok && inkT.opacity > 0.9 && inkT.h === inkT.itemH, '墨块对齐今日项（位置/宽高/高）', JSON.stringify(inkT))
ok(todayState.play && /mv-c-stamp/.test(todayState.kpi) && /mv-c-unroll/.test(todayState.verdict) &&
  /mv-c-grow-x/.test(todayState.meter) && /mv-c-cell/.test(todayState.cal),
  '今日（统计总览）内容入场：KPI 盖章 + 建议条展开 + 进度条生长 + 打卡格落墨', JSON.stringify(todayState))
ok(!!todayState.ai && todayState.chatBtn, '今日含问点墨建议条与「问点墨」独立入口', JSON.stringify({ ai: todayState.ai }))

/* ------------------------------------------------------------------ 4 转场方向 / 连点 / 路由 */
section('4 侧栏转场、方向、连点与路由')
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

// today(1) → classroom(2)：从下来
resetShifts()
await page.locator('.side-item[href="classroom.html"]').click()
await sleep(80)
const midDown = await page.evaluate(() => {
  const ent = document.querySelector('.mv-layer.mv-entering')
  const old = document.querySelector('.mv-layer.mv-leaving')
  return {
    ent: ent && ent.getAttribute('data-mv-file'),
    old: old && old.getAttribute('data-mv-file'),
    oldCovered: !!(old && old.classList.contains('mv-covered') && old.classList.contains('mv-cover-down')),
    tr: document.documentElement.classList.contains('mv-transitioning'),
    edge: !!document.querySelector('.mv-edge'),
  }
})
ok(midDown.ent === 'classroom.html' && midDown.old === 'today.html' && midDown.oldCovered && midDown.tr && !midDown.edge,
  '今日→课堂：新层下行覆上、旧层让位，无横扫墨线', JSON.stringify(midDown))
await waitScreen('classroom')
await waitStable()
const classState = await page.evaluate(() => ({
  hash: location.hash,
  layers: document.querySelectorAll('.mv-layer').length,
  file: document.querySelector('.mv-layer')?.getAttribute('data-mv-file'),
  settled: document.querySelector('.mv-layer')?.classList.contains('mv-settled'),
  tr: document.documentElement.classList.contains('mv-transitioning'),
  marks: [document.getElementById('mv-side').dataset.mark, document.querySelector('.mv-nav-ink').dataset.mark],
  crumb: document.querySelector('.tb-crumb')?.textContent || '',
  sideH: document.querySelector('#mv-side .side-item').offsetHeight,
}))
ok(classState.hash === '#/classroom.html' && classState.file === 'classroom.html' && classState.layers === 1 && classState.settled && !classState.tr,
  '课堂落定：hash / 单层 / 无残留转场标记', JSON.stringify(classState))
ok(classState.marks.join(',') === 'keep,keep', '换屏后 side / 墨块仍是同一节点')
ok(/课堂/.test(classState.crumb) && !/高等数学/.test(classState.crumb), '面包屑换为课堂（不含写死的演示科目）', classState.crumb)
const inkC = await inkInfo()
ok(inkC.ok && inkC.opacity > 0.9, '墨块对齐课堂项', JSON.stringify(inkC))
ok(classState.sideH === todayState.sideH, '换屏后持久壳侧栏项高不变（无二次重排）', todayState.sideH + ' → ' + classState.sideH)
await sleep(1300)
ok((await readShifts()).length === 0, '今日→课堂 转场无布局偏移', JSON.stringify(await readShifts()))

// classroom(2) → today(1)：从上沿覆下（新层裁切从「下边距 100%」收到 0）
await page.locator('.side-item[href="today.html"]').click()
const upMid = await page.waitForFunction(() => {
  const ent = document.querySelector('.mv-layer.mv-entering')
  if (!ent || ent.getAttribute('data-mv-file') !== 'today.html') return null
  const m = /inset\(([^)]+)\)/.exec(getComputedStyle(ent).clipPath || '')
  if (!m) return null
  const parts = m[1].trim().split(/\s+/)
  const top = parseFloat(parts[0])
  const bottom = parseFloat(parts[2] ?? parts[0])
  if (!(bottom > 1 && bottom < 99)) return null
  return { top, bottom, clip: getComputedStyle(ent).clipPath }
}, null, { timeout: 1500 }).then((h) => h.jsonValue()).catch(() => null)
ok(!!upMid && upMid.top <= 1 && upMid.bottom > 1 && upMid.bottom < 99, '课堂→今日：新层从上沿覆下（裁切自下边收）', JSON.stringify(upMid))
await waitStable()

// 连点三项：最新目标胜出
await page.locator('.side-item[href="courses.html"]').click()
await sleep(30)
await page.locator('.side-item[href="vocab.html"]').click()
await sleep(30)
await page.locator('.side-item[href="practice.html"]').click()
await waitScreen('practice')
await waitStable()
const rapid = await page.evaluate(() => ({
  hash: location.hash, screen: document.querySelector('.v16-root').getAttribute('data-screen'),
  layers: document.querySelectorAll('.mv-layer').length,
  styles: document.querySelectorAll('style[data-mv-screen]').length,
  tr: document.documentElement.classList.contains('mv-transitioning'),
}))
ok(rapid.hash === '#/practice.html' && rapid.screen === 'practice' && rapid.layers === 1 && rapid.styles === 1 && !rapid.tr,
  '连点三项：最新目标胜出、只剩一层一份屏样式', JSON.stringify(rapid))
const inkP = await inkInfo()
ok(inkP.ok && inkP.opacity > 0.9, '连点后墨块停在最后点击项（练习）', JSON.stringify(inkP))

// 未知路由 → 回 home；后退/前进
await page.evaluate(() => { location.hash = '#/not-exist.html' })
await waitScreen('home')
await waitStable()
ok((await screen()) === 'home', '未知 hash 路由回 home')
await page.goBack()
await waitStable()
const backHash = await page.evaluate(() => location.hash)
ok(backHash === '#/practice.html', '浏览器后退回上一屏 #/practice.html', backHash)

/* ------------------------------------------------------------------ 5 共享元素接力 */
section('5 共享元素接力（问点墨计划行 → 课堂播放器）')
await goStable('chat.html')
await resetShifts()
// 真实数据到达后课堂右栏（笔记/截图）会从占位换成真实条目，这是数据加载后的正常重排；
// 这里只断言「转场期间」无布局偏移：在 mv-transitioning 移除的瞬间给当前 shifts 拍快照。
await page.evaluate(() => {
  window.__mvShiftsAtSettle = null
  if (window.__mvShiftMo) window.__mvShiftMo.disconnect()
  const html = document.documentElement
  window.__mvShiftMo = new MutationObserver(() => {
    if (!html.classList.contains('mv-transitioning') && window.__mvShiftsAtSettle === null) {
      window.__mvShiftsAtSettle = (window.__mvShifts || []).slice()
    }
  })
  window.__mvShiftMo.observe(html, { attributes: true, attributeFilter: ['class'] })
})
await page.locator('.td-task-hi a.td-act[href="classroom.html"]').click()
await sleep(120)
const morphMid = await page.evaluate(() => {
  const layer = document.querySelector('.mv-layer[data-mv-file="classroom.html"]')
  const g = document.querySelector('.mv-ghost')
  const dst = layer ? layer.querySelector('.cl-player') : null
  return {
    ghost: !!g, ghostKids: g ? g.children.length : 0,
    morph: !!(layer && layer.classList.contains('mv-morph')),
    dstHidden: !!dst && getComputedStyle(dst).visibility === 'hidden',
    hidden: document.querySelectorAll('[data-mv-hidden]').length,
  }
})
ok(morphMid.ghost && morphMid.ghostKids === 2 && morphMid.morph && morphMid.dstHidden && morphMid.hidden > 0,
  '转场中：幽灵卡（源/目标快照）+ 新层从目标卡矩形长出 + 目标卡临时隐藏', JSON.stringify(morphMid))
await waitScreen('classroom')
await waitStable()
await sleep(120)
const morphAfter = await page.evaluate(() => {
  const layer = document.querySelector('.mv-layer[data-mv-file="classroom.html"]')
  const dst = layer ? layer.querySelector('.cl-player') : null
  const anim = (s) => { const el = layer && layer.querySelector(s); return el ? getComputedStyle(el).animationName : '' }
  return {
    ghost: !!document.querySelector('.mv-ghost'),
    hidden: document.querySelectorAll('[data-mv-hidden]').length,
    dstVis: dst ? getComputedStyle(dst).visibility : null,
    settled: !!(layer && layer.classList.contains('mv-settled') && !layer.classList.contains('mv-morph')),
    curve: anim('.cl-curve'), bars: anim('.cl-bars rect'), title: anim('.cl-vtitle'),
    quiz: anim('.cl-quiz'), lesson: anim('.cl-lesson'),
  }
})
ok(morphAfter.ghost === false && morphAfter.hidden === 0 && morphAfter.dstVis === 'visible' && morphAfter.settled,
  '接力落点：幽灵撤走、真实目标卡显现、无残留隐藏', JSON.stringify(morphAfter))
ok(morphAfter.curve === 'none' && morphAfter.bars === 'none' && morphAfter.title === 'none',
  '课堂视频区保持静止（不做入场）', JSON.stringify({ curve: morphAfter.curve, bars: morphAfter.bars }))
ok(/mv-c-rise/.test(morphAfter.quiz) && /mv-c-slide-r/.test(morphAfter.lesson),
  '落点后内容接手：当堂测托起 + 右侧目录滑入', JSON.stringify({ quiz: morphAfter.quiz, lesson: morphAfter.lesson }))
await sleep(1300)
const settleShifts = await page.evaluate(() => window.__mvShiftsAtSettle)
ok(Array.isArray(settleShifts) && settleShifts.length === 0, '问点墨→课堂 共享元素接力转场期间无布局偏移', JSON.stringify(settleShifts === null ? await readShifts() : settleShifts))

/* ------------------------------------------------------------------ 6 内容动效 + 数字补间 */
section('6 内容动效 + 数字补间（今日总览）')
await page.evaluate(() => { window.__mvStats = null })
await page.locator('.side-item[href="today.html"]').click()
const statsFirst = await page.waitForFunction(() => {
  const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
  if (!l || !l.classList.contains('mv-play')) return null
  const anim = (s) => { const el = l.querySelector(s); return el ? getComputedStyle(el).animationName : '' }
  return {
    kpi: anim('.st-kpi'), cal: anim('.st-cal i'),
    counts: l.querySelectorAll('[data-mv-count]').length,
    stagger: l.querySelectorAll('.st-kpi')[1]?.style.getPropertyValue('--mv-i') || '',
  }
}, null, { timeout: 2500 }).then((h) => h.jsonValue()).catch(() => null)
ok(!!statsFirst && /mv-c-stamp/.test(statsFirst.kpi) && /mv-c-cell/.test(statsFirst.cal),
  '今日总览进入：KPI 盖章 + 打卡格逐格落墨', JSON.stringify(statsFirst))
ok(!!statsFirst && statsFirst.counts >= 4 && statsFirst.stagger === '1', '今日数字补间接管 + 列表错峰', JSON.stringify(statsFirst))
await waitScreen('today')
await waitStable()
await sleep(1300)
const statsAfter = await page.evaluate(() => {
  const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
  return {
    kpis: l ? [...l.querySelectorAll('.st-kpi-val b')].map((e) => e.textContent) : [],
    counts: l ? l.querySelectorAll('[data-mv-count]').length : -1,
  }
})
// 期望值来自真实 API（/api/today/overview），不写死演示数字
const ovNow = await apiJson('/api/today/overview?days=70')
const stNow = (ovNow && ovNow.stats) || {}
const expDone = Number(stNow.lessons && stNow.lessons.done) || 0
const expTotal = Number(stNow.lessons && stNow.lessons.total) || 0
const expKpis = [
  expTotal > 0 ? String(Math.round((expDone / expTotal) * 100)) : '—',
  String(Number(stNow.words && (stNow.words.due_total != null ? stNow.words.due_total : stNow.words.in_memory)) || 0),
  stNow.answers && stNow.answers.accuracy != null ? String(Math.round(Number(stNow.answers.accuracy))) : '—',
  String(Number(ovNow && ovNow.checkin && ovNow.checkin.streak) || 0),
]
ok(statsAfter.kpis.join(',') === expKpis.join(',') && statsAfter.counts === 0, '今日数字补间落回真值且收起（= /api/today/overview）', JSON.stringify(statsAfter) + ' / API ' + expKpis.join(','))

// 今日动态：问点墨建议轮换（只轮换 /api/today/advice 的 items）+ 今日打卡（跳背词页，无本地假 +1）
const advNow = await apiJson('/api/today/advice')
const advItems = (advNow && Array.isArray(advNow.items)) ? advNow.items : []
const tip0 = await page.locator('#st-ai-text').textContent()
if (advItems.length >= 2) {
  await page.locator('#st-ai-next').click()
  await sleep(300)
  const tip1 = await page.locator('#st-ai-text').textContent()
  ok(tip0 !== tip1, '今日建议「换一条」生效', (tip0 || '').slice(0, 10) + ' → ' + (tip1 || '').slice(0, 10))
} else {
  ok((await page.locator('#st-ai-next').isVisible()) === false, '今日建议不足 2 条时隐藏「换一条」', 'items=' + advItems.length)
}
const ckBefore = await apiTool('checkin_calendar', {})
const bigBefore = ((await page.locator('.st-cal-big b').textContent()) || '').trim()
await page.locator('#st-checkin-btn').click()
await waitScreen('vocab')
await waitStable()
const ckAfter = await apiTool('checkin_calendar', {})
ok((await screen()) === 'vocab' && bigBefore === String(Number(ckBefore && ckBefore.count) || 0) &&
  Number(ckAfter && ckAfter.count) === Number(ckBefore && ckBefore.count),
  '今日打卡按钮跳背词页（打卡数=真实 checkin_calendar，不做本地假 +1）',
  '今日显示 ' + bigBefore + ' / API ' + Number(ckBefore && ckBefore.count) + ' → ' + Number(ckAfter && ckAfter.count))

/* ------------------------------------------------------------------ 7 微交互 */
section('7 微交互')
await goStable('practice.html')
if (process.env.V16_MOTION_DEBUG) {
  console.log('  [debug] practice initial:', JSON.stringify(await page.evaluate(async () => {
    const j = await (await fetch('/api/tool/get_current_lesson', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ args: {} }) })).json()
    return {
      title: document.querySelector('.mv-layer:not(.mv-leaving) .pr-set-title')?.textContent,
      meta: document.querySelector('.mv-layer:not(.mv-leaving) .ph-meta')?.textContent,
      params: window.V16Data.params('practice.html'),
      apiCur: j && j.data && j.data.subject && j.data.subject.id,
      hash: location.hash,
    }
  })))
}
// 按在「题型」筛选上：它点击只弹 toast，不会像「科目」那样循环切换并 reload 数据
await page.locator('.pr-filter').nth(1).hover()
await page.mouse.down()
await sleep(40)
const isDown = await page.evaluate(() => document.querySelectorAll('.pr-filter')[1].classList.contains('mv-down'))
await page.mouse.up()
await sleep(40)
const isUp = await page.evaluate(() => document.querySelectorAll('.pr-filter')[1].classList.contains('mv-down'))
ok(isDown && !isUp, '按压反馈：pointerdown 加 .mv-down、松开移除', isDown + '/' + isUp)

await page.locator('.pr-seg-p').nth(1).click()
// 指示块是 240ms FLIP 过渡：冷启动/负载高时固定 sleep 350ms 可能在途中，等它真正对齐再断言
await page.waitForFunction(() => {
  const cont = document.querySelector('.pr-seg'); const ink = cont && cont.querySelector('.mv-seg-ink')
  const act = cont && cont.querySelector('.pr-seg-p.on')
  if (!cont || !ink || !act) return false
  const a = ink.getBoundingClientRect(), b = act.getBoundingClientRect()
  return Math.abs(a.left - b.left) <= 3 && Math.abs(a.top - b.top) <= 3 && Math.abs(a.width - b.width) <= 3
}, null, { timeout: 2500 }).catch(() => {})
const seg = await page.evaluate(() => {
  const cont = document.querySelector('.pr-seg'); const ink = cont && cont.querySelector('.mv-seg-ink')
  const act = cont && cont.querySelector('.pr-seg-p.on')
  if (!cont || !ink || !act) return { ok: false }
  const a = ink.getBoundingClientRect(), b = act.getBoundingClientRect()
  return {
    ok: Math.abs(a.left - b.left) <= 3 && Math.abs(a.top - b.top) <= 3 && Math.abs(a.width - b.width) <= 3,
    hasInk: cont.classList.contains('mv-has-ink'),
  }
})
ok(seg.ok && seg.hasInk, '练习分段：.mv-seg-ink 对齐选中项（FLIP）', JSON.stringify(seg))
await page.locator('.pr-seg-p').nth(1).click()
// 等数字补间收尾（真实 reload 后 .pr-stat-v b 会从 0 滚到真值）再读
await page.waitForFunction(() => {
  const l = document.querySelector('.mv-layer:not(.mv-leaving)')
  return l && l.getAttribute('data-mv-file') === 'practice.html' && l.dataset.v16Ready &&
    !l.classList.contains('mv-play') && l.querySelectorAll('[data-mv-count]').length === 0
}, null, { timeout: 8000 }).catch(() => {})
await sleep(250)
const scope = await page.evaluate(() => ({
  title: document.querySelector('.pr-set-title')?.textContent || '',
  qty: document.querySelectorAll('.pr-stat-v b')[0]?.textContent,
  done: document.querySelectorAll('.pr-stat-v b')[1]?.textContent,
  card: document.querySelector('.pr-card-t')?.textContent || '',
  meta: document.querySelector('.mv-layer:not(.mv-leaving) .ph-meta')?.textContent || '',
  params: (window.V16Data.params ? window.V16Data.params('practice.html') : {}),
}))
// 真实口径：整门课展示所选题源（该科目第一个题源）的 total；没有聚合已做数时显示「—」
const curLesson = await apiTool('get_current_lesson', {})
const curSubId = (curLesson && curLesson.subject && curLesson.subject.id) || ''
const srcList = await apiTool('list_item_sources', {})
const subSrcs = ((srcList && srcList.sources) || []).filter((x) => x.subject === curSubId)
const subQty = Number((subSrcs[0] || {}).total) || 0
ok(/整门课/.test(scope.title) && scope.qty === String(subQty) && scope.done === '—' && /错题 \d+ 道/.test(scope.card),
  '练习「整门课」切换：题量 = 所选题源题数、已做 / 错题数随之切换', JSON.stringify(scope) + ' / API qty=' + subQty + ' subject=' + curSubId + ' sources=' + JSON.stringify(subSrcs.map((x) => [x.id, x.total])))
await page.locator('.pr-seg-p').nth(0).click()
await sleep(200)
await page.locator('.pr-filter').first().click()
await sleep(200)
// 新交互：点「科目」先展开菜单，选中某一项才切换并弹 toast；不再点一下就误切
const pickItem = page.locator('.pr-menu-i:not(.on)').first()
if (await pickItem.count()) await pickItem.click()
await sleep(160)
const toast = await page.evaluate(() => {
  const t = document.querySelector('.v16-toast')
  return t ? { ok: parseFloat(getComputedStyle(t).opacity) > 0.5 && t.getBoundingClientRect().height > 0 } : { ok: false }
})
ok(toast.ok, '练习筛选后 toast 入场可见', JSON.stringify(toast))
// 点「科目」会切换科目并 reload：等新数据就绪再继续点错因
await page.waitForFunction(() => {
  const l = document.querySelector('.mv-layer:not(.mv-leaving)')
  return l && l.dataset.v16Ready && !document.documentElement.classList.contains('mv-transitioning')
}, null, { timeout: 8000 }).catch(() => {})
await sleep(300)
await page.locator('.pr-why:not(.on)').first().click()
ok(await page.evaluate(() => !!document.querySelector('.pr-why.on')), '练习错因多选切换 .on')

await goStable('vocab.html')
// 若今日到期词只有 1 个，先切到当前组新词（多词队列），否则「下一个」只会在同一词上打转
if ((await page.locator('.vc-qrow').count()) <= 1) {
  await page.locator('.vc-clear').click()
  await page.waitForFunction(() => document.querySelectorAll('.vc-qrow').length > 1, null, { timeout: 12000 }).catch(() => {})
  await sleep(500)
}
// 选「认识」（第三档）：grade_word 记为答对，不会把词打回今日到期队列，重复跑也保持多词队列
await page.locator('.vc-tier').nth(2).click()
await sleep(600)
const tierState = await page.evaluate(() => {
  const t = document.querySelectorAll('.vc-tier')[2]
  return { on: !!t && t.classList.contains('on'), pressed: t && t.getAttribute('aria-pressed') }
})
ok(tierState.on && tierState.pressed === 'true', '背单词三档选中 + aria-pressed 更新', JSON.stringify(tierState))
ok(await page.locator('.vc-queue').isVisible(), '背单词左侧词表默认显示')
const mn0 = (await page.locator('.vc-mnemonic-t').textContent()) || ''
const w1 = (await page.textContent('.vc-word')) || ''
await page.locator('.vc-next').click()
// 真实 grade_word 往返 + 下一词渲染需要时间：等词真的换了再读
await page.waitForFunction((w) => ((document.querySelector('.vc-word') || {}).textContent || '').trim() !== w, w1.trim(), { timeout: 10000 }).catch(() => {})
await sleep(200)
const w2 = (await page.textContent('.vc-word')) || ''
ok(w1 !== w2, '背单词「下一个」换词', w1.trim().slice(0, 12) + ' → ' + w2.trim().slice(0, 12))
const mn1 = (await page.locator('.vc-mnemonic-t').textContent()) || ''
ok(mn0 && mn1 && mn0 !== mn1, '背单词图文助记随词切换', mn0.slice(0, 12) + ' → ' + mn1.slice(0, 12))
const prog = await page.evaluate(() => {
  const i = document.querySelector('.vc-prog-track i')
  if (!i) return 0
  return Math.max(...getComputedStyle(i).transitionDuration.split(',').map((s) => parseFloat(s) || 0))
})
ok(prog > 0, '背单词进度条有过渡', String(prog))

await goStable('agent.html')
await page.locator('.ag-nav-item[href$="#voice"]').click()
await sleep(200)
const swInfo = await page.evaluate(() => {
  const sw = Array.from(document.querySelectorAll('.ag-switch')).find((s) => s.getBoundingClientRect().width > 0)
  if (!sw) return null
  window.__mvSwitch = sw
  const st = getComputedStyle(sw, '::after')
  return { checked: sw.getAttribute('aria-checked'), dur: Math.max(...(st.transitionDuration || '0s').split(',').map((s) => parseFloat(s) || 0)) }
})
ok(!!swInfo && swInfo.dur > 0, '设置开关有过渡（.ag-switch::after）', JSON.stringify(swInfo))
if (swInfo) {
  await page.evaluate(() => window.__mvSwitch.click())
  await sleep(250)
  const changed = await page.evaluate(() => window.__mvSwitch.getAttribute('aria-checked'))
  ok(changed !== swInfo.checked, '设置开关可切换 aria-checked', swInfo.checked + ' → ' + changed)
  const inkAgent = await inkInfo()
  ok(inkAgent.ok && inkAgent.onText.includes('设置'), '设置页墨块指向「设置」', JSON.stringify(inkAgent))
}

await goStable('chat.html')
await page.locator('.td-sess').first().click()
await sleep(300)
const pop = await page.evaluate(() => {
  const p = document.querySelector('.v16-pop')
  if (!p) return { ok: false }
  return { ok: parseFloat(getComputedStyle(p).opacity) > 0.8 && p.getBoundingClientRect().width > 0, tag: p.getAttribute('data-mv-pop') }
})
ok(pop.ok && pop.tag === '1', '问点墨会话浮层：data-mv-pop="1" 且可见', JSON.stringify(pop))

await goStable('search.html')
await page.locator('.sr-q').click()
await page.keyboard.type('积')
await sleep(250)
const focusState = await page.evaluate(() => ({ active: document.activeElement === document.querySelector('.sr-q'), text: (document.querySelector('.sr-q').textContent || '').trim() }))
ok(focusState.active && focusState.text.includes('积'), '搜索框聚焦输入生效', JSON.stringify(focusState))

/* ------------------------------------------------------------------ 8 慢放 / 减少动效 / 键盘 */
section('8 慢放、减少动效、键盘即时')
await goStable('vocab.html')
await page.evaluate(() => window.MotionDraft.setSlow(true))
const slowOn = await page.evaluate(() => ({
  cls: document.documentElement.classList.contains('mv-slow'),
  k: getComputedStyle(document.documentElement).getPropertyValue('--mv-k').trim(),
}))
ok(slowOn.cls && slowOn.k === '4', '慢放：html.mv-slow 且 --mv-k=4', JSON.stringify(slowOn))
await page.locator('.side-item[href="today.html"]').click()
await sleep(300)
const slowMid = await page.evaluate(() => document.documentElement.classList.contains('mv-transitioning'))
ok(slowMid, '慢放下 300ms 仍在转场中（×4）')
await waitScreen('today')
await waitStable(4000)
await page.evaluate(() => window.MotionDraft.setSlow(false))
ok(!(await page.evaluate(() => document.documentElement.classList.contains('mv-slow'))), '慢放可关闭')

await page.evaluate(() => window.MotionDraft.setReduce(true))
const redOn = await page.evaluate(() => ({
  cls: document.documentElement.classList.contains('mv-reduce'),
  k: getComputedStyle(document.documentElement).getPropertyValue('--mv-k').trim(),
}))
ok(redOn.cls && redOn.k === '0', '减少动效：html.mv-reduce 且 --mv-k=0', JSON.stringify(redOn))
await page.locator('.side-item[href="classroom.html"]').click()
await sleep(120)
const redState = await page.evaluate(() => ({
  screen: document.querySelector('.v16-root').getAttribute('data-screen'),
  layers: document.querySelectorAll('.mv-layer').length,
  tr: document.documentElement.classList.contains('mv-transitioning'),
  ghosts: document.querySelectorAll('.mv-ghost').length,
  ink: document.querySelectorAll('.mv-ink').length,
}))
ok(redState.screen === 'classroom' && redState.layers === 1 && !redState.tr && redState.ghosts === 0,
  '减少动效：换页即时到终态、无幽灵卡', JSON.stringify(redState))
// 减少动效下从问点墨点任务进课堂：不走接力
await goStable('chat.html')
await page.locator('.td-task-hi a.td-act[href="classroom.html"]').click()
await sleep(60)
ok((await page.evaluate(() => document.querySelectorAll('.mv-ghost').length)) === 0 && (await screen()) === 'classroom',
  '减少动效：内容区入口也不播共享元素接力')
await page.evaluate(() => window.MotionDraft.setReduce(false))

// 键盘激活：零转场（即时）
await goStable('today.html')
await page.evaluate(() => document.querySelector('.side-item[href="courses.html"]').focus())
await page.keyboard.press('Enter')
await sleep(80)
const kb = await page.evaluate(() => ({
  screen: document.querySelector('.v16-root').getAttribute('data-screen'),
  tr: document.documentElement.classList.contains('mv-transitioning'),
  layers: document.querySelectorAll('.mv-layer').length,
}))
ok(kb.screen === 'courses' && !kb.tr && kb.layers === 1, '键盘 Enter 路由即时到位（无转场）', JSON.stringify(kb))

/* ------------------------------------------------------------------ 9 37 屏 */
section('9 38 屏逐屏 + 内容动效覆盖 + 大屏铺满')
const COVER = {
  'writing.html': ['.wr-kpi', '.wr-title', '.wr-pt', '.wr-word', '.wr-sheet p', '.wr-result', '.wr-stat', '.wr-track b'],
  'canvas.html': ['.cv-bar', '.cv-subj', '.cv-les', '.cv-card'],
  'canvasedit.html': ['.ce-head', '.ce-tools', '.ce-left', '.ce-oi', '.ce-wires path', '.ce-pin'],
  'search.html': ['.sr-searchrow', '.sr-pill', '.sr-h1', '.sr-cats', '.sr-grp', '.sr-row'],
  'askpractice.html': ['.ap-paper', '.ap-popt', '.ap-rail-card', '.ap-wrong'],
  'askclassroom.html': ['.ac-drawer', '.ac-strip', '.ac-msg', '.ac-step', '.ac-sugg'],
  'examrun.html': ['.er-card', '.er-opt', '.er-sheet', '.er-cell', '.er-track i'],
  'practicerun.html': ['.prr-card', '.prr-opt', '.prr-track i'],
  'examresult.html': ['.xr-score', '.xr-score-num b', '.xr-uline', '.xr-ring .arc', '.xr-type', '.xr-track b', '.xr-wrow'],
  'home.html': ['.hm-side', '.hm-exam', '.hm-hero', '.hm-chip', '.hm-input'],
  'onboard.html': ['.ob-card', '.ob-step', '.ob-check', '.ob-pipe-row'],
  'bootfail.html': ['.bf-loading', '.bf-fail', '.bf-cell', '.bf-addr'],
  'haloflux.html': ['.hf-kpi', '.hf-tile', '.hf-call'],
  'airun.html': ['.ar-side', '.ar-head', '.ar-bubble', '.ar-card', '.ar-composer'],
  'aiintake.html': ['.ai-side', '.ai-bubble', '.ai-tool', '.ai-receipt', '.ai-course'],
  'aiask.html': ['.ask-side', '.ask-bubble', '.ask-tool', '.ask-card'],
  'aiconfirm.html': ['.cf-side', '.cf-bubble', '.cf-tool', '.cf-card'],
  'aiplan.html': ['.pl-side', '.pl-bubble', '.pl-tool', '.pl-card', '.pl-les'],
  'aioffline.html': ['.ao-side', '.ao-bubble', '.ao-err'],
  'aistop.html': ['.as-side', '.as-bubble', '.as-tool', '.as-answer'],
  'aibuild.html': ['.bd-build', '.bd-canvas', '.bd-task'],
}
let screenOk = 0
const badScreens = []
let coverOk = 0, coverTotal = 0
const coverBad = []
const files = Object.keys(manifest.screens)
for (const f of files) {
  const errsBefore = errMark()
  const id = manifest.screens[f].id
  await page.evaluate((ff) => window.MotionDraft.go(ff), f)
  const state = await page.waitForFunction((ff) => {
    const layers = document.querySelectorAll('.mv-layer')
    if (layers.length !== 1 || layers[0].getAttribute('data-mv-file') !== ff) return null
    const l = layers[0]
    const st = document.getElementById('stage').getBoundingClientRect()
    return {
      settled: l.classList.contains('mv-settled'),
      play: l.classList.contains('mv-play'),
      stage: [Math.round(st.width), Math.round(st.height)],
      vp: [innerWidth, innerHeight],
      hash: location.hash,
    }
  }, f, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => null)
  const good = !!state && state.settled && state.stage[0] === state.vp[0] && state.stage[1] === state.vp[1] &&
    state.hash === '#/' + f && (await screen()) === id && newErrs(errsBefore).length === 0
  if (good) screenOk++
  else badScreens.push(f)
  if (COVER[f]) {
    coverTotal++
    /* 内容入场现在由数据层在数据落定后统一触发一次：等 shown + mv-play 再查 animationName */
    await page.waitForFunction((ff) => {
      const l = document.querySelector('.mv-layer[data-mv-file="' + ff + '"]')
      return !!(l && l.dataset.v16Shown === '1' && l.classList.contains('mv-play'))
    }, f, { timeout: 6000 }).catch(() => {})
    const list = await page.evaluate(({ ff, sels }) => {
      const l = document.querySelector('.mv-layer[data-mv-file="' + ff + '"]')
      if (!l) return [{ s: '(layer)', exists: false }]
      return sels.map((s) => {
        const e = l.querySelector(s)
        return { s, exists: !!e, anim: e ? getComputedStyle(e).animationName : '' }
      })
    }, { ff: f, sels: COVER[f] })
    const bad = list.filter((r) => !r.exists || !r.anim || r.anim === 'none')
    if (!bad.length) coverOk++
    else coverBad.push(f + ': ' + bad.map((b) => b.s + (b.exists ? '(' + b.anim + ')' : '(缺)')).join(' '))
  }
  await waitStable(4000)
}
ok(screenOk === files.length, '38 屏逐屏通过 ' + screenOk + '/' + files.length, badScreens.slice(0, 5).join(','))
ok(coverOk === coverTotal, '内容入场覆盖 ' + coverOk + '/' + coverTotal + ' 屏', coverBad.slice(0, 3).join(' | '))

await page.setViewportSize({ width: 1920, height: 1080 })
await goStable('today.html')
const big = await page.evaluate(() => {
  const st = document.getElementById('stage').getBoundingClientRect()
  const side = document.getElementById('mv-side').getBoundingClientRect()
  const main = document.querySelector('.main-col').getBoundingClientRect()
  return { stage: [Math.round(st.width), Math.round(st.height)], side: [Math.round(side.width), Math.round(side.height)], main: [Math.round(main.width), Math.round(main.height)], scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight] }
})
ok(big.stage[0] === 1920 && big.stage[1] === 1080 && big.side[0] === 224 && big.main[0] === 1696 && big.scroll[0] <= 1920 && big.scroll[1] <= 1080,
  '1920×1080 铺满：侧栏 224 + 主区 1696、无滚动条', JSON.stringify(big))

ok(pageErrors.length === 0, '全程无 pageerror/console error', pageErrors.slice(0, 5).join(' | '))
ok(external.length === 0, '全程无对外 http(s) 请求', external.slice(0, 3).join(' | '))

console.log('\n==== 汇总：' + passes.length + '/' + (passes.length + fails.length) + ' 通过，' + fails.length + ' 失败 ====')
await browser.close()
if (fails.length) {
  for (const f of fails) console.log('✗ ' + f)
  process.exit(1)
}
console.log('✓ 全部通过')
