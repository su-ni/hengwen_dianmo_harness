#!/usr/bin/env node
/**
 * v16 React 壳冒烟测试（Playwright + 本机 Chrome；需先起 dev 或已构建的生产服务）
 * 用法：node scripts/v16-smoke.mjs [baseUrl]
 * 默认 baseUrl = http://localhost:5173/app/v16.html
 *
 * 真实数据：按真实后端数据断言（不再依赖设计稿里的演示数字），请对隔离/临时实例运行
 * （背单词「下一个」/ 考场交卷会真实写库）。
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = process.argv[2] || 'http://localhost:5173/app/v16.html'

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + (e && e.message ? e.message : e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
let failed = 0
function assert(c, msg) { if (!c) throw new Error(msg) }
async function step(name, fn) {
  try { await fn(); console.log('✓ ' + name) }
  catch (e) { failed += 1; console.log('✗ ' + name + ' — ' + e.message) }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const screen = () => page.locator('.v16-root').getAttribute('data-screen')
const waitReady = async (file, timeout = 20000) => {
  const id = file.replace(/\.html$/, '')
  await page.waitForFunction((s) => document.querySelector('.v16-root')?.getAttribute('data-screen') === s, id, { timeout: 8000 }).catch(() => {})
  await page.waitForFunction((f) => {
    const l = document.querySelector('.mv-layer:not(.mv-leaving)')
    return l && l.getAttribute('data-mv-file') === f && l.dataset.v16Ready && !document.documentElement.classList.contains('mv-transitioning')
  }, file, { timeout }).catch(() => {})
  await sleep(350)
}
const go = async (file) => {
  if ((await screen()) !== file.replace(/\.html$/, '')) {
    await page.evaluate((f) => window.MotionDraft.go(f), file)
  }
  await waitReady(file)
}

await page.goto(BASE, { waitUntil: 'load' })
await waitReady('home.html', 30000)

await step('初始屏 = home（无壳整屏 stage）', async () => {
  assert((await screen()) === 'home', 'screen=' + (await screen()))
  assert((await page.locator('.v16-root .stage').count()) === 1, '缺 .stage')
  assert(!(await page.locator('.v16-root .side').isVisible()), '无壳屏不应显示侧栏')
  const ready = await page.evaluate(() => document.querySelector('.mv-layer[data-mv-file="home.html"]')?.dataset.v16Ready)
  assert(ready === 'ok', 'home data-v16-ready=' + ready)
})
await step('首页「进入工作区」→ today（有壳：侧栏+顶栏）', async () => {
  // 真实数据下「进入工作区」回执卡只在有 agent 结果时出现；没有结果时点可见的「直接看今日总览」
  await page.locator('a.hm-enter:visible, .hm-ai-acts a[href="today.html"]:visible').first().click()
  await waitReady('today.html')
  assert((await screen()) === 'today', 'screen=' + (await screen()))
  assert(await page.locator('.v16-root .side').isVisible(), '缺侧栏')
  assert(await page.locator('.v16-root header.topbar').isVisible(), '缺顶栏')
  const crumb = await page.locator('.tb-crumb').textContent()
  assert(/今日/.test(crumb || ''), 'crumbs=' + crumb)
  const wsName = await page.locator('.side-ws-name').textContent()
  assert(wsName && !/演示 · 专升本备考/.test(wsName), '侧栏工作区名还是演示值：' + wsName)
})
await step('侧栏点「课堂」→ classroom，侧栏高亮', async () => {
  await page.locator('.side-item[href="classroom.html"]').click()
  await waitReady('classroom.html')
  assert((await screen()) === 'classroom', 'screen=' + (await screen()))
  const on = await page.locator('.side-item.on').textContent()
  assert(/课堂/.test(on || ''), 'on=' + on)
})
await step('顶栏搜索 pill → search', async () => {
  await page.locator('.tb-search').click()
  await waitReady('search.html')
  assert((await screen()) === 'search', 'screen=' + (await screen()))
})
await step('背单词：点「认识」直接判词换词 + 进度 +1', async () => {
  await go('vocab.html')
  assert((await screen()) === 'vocab', 'screen=' + (await screen()))
  const parseProg = (t) => {
    const m = /(\d+)\s*\/\s*(\d+)/.exec(t || '')
    return m ? [Number(m[1]), Number(m[2])] : null
  }
  const p0 = parseProg(await page.locator('.vc-prog-n').textContent())
  assert(!!p0, '读不到进度')
  const w1 = await page.locator('.vc-word').textContent()
  // 三档按钮点下即 grade_word 落库并自动进下一词；不能再点「下一个」，否则会连跳两词
  await page.locator('.vc-tier').nth(2).click()
  await page.waitForFunction((w) => ((document.querySelector('.vc-word') || {}).textContent || '').trim() !== w, (w1 || '').trim(), { timeout: 10000 }).catch(() => {})
  await sleep(300)
  const w2 = await page.locator('.vc-word').textContent()
  assert(w1 !== w2, `词没换（${w1}）`)
  const p1 = parseProg(await page.locator('.vc-prog-n').textContent())
  assert(p1 && p1[1] === p0[1] && p1[0] === (p0[0] >= p0[1] ? 1 : p0[0] + 1), `进度不对（${p0.join('/')} → ${p1 ? p1.join('/') : '?'}）`)
})
await step('exam → examrun：取卷 · 倒计时走 · 点选项 · 交卷 → examresult 出成绩', async () => {
  await go('exam.html')
  assert((await screen()) === 'exam', 'screen=' + (await screen()))
  const goCount = await page.locator('.mv-layer:not(.mv-leaving) .xm-go').count()
  assert(goCount > 0, '考场没有可开始的卷子')
  await page.locator('.mv-layer:not(.mv-leaving) .xm-go').first().click()
  await waitReady('examrun.html', 25000)
  assert((await screen()) === 'examrun', 'screen=' + (await screen()))
  const ready = await page.evaluate(() => document.querySelector('.mv-layer[data-mv-file="examrun.html"]')?.dataset.v16Ready)
  assert(ready === 'ok', 'examrun data-v16-ready=' + ready)
  const t1 = await page.locator('.er-timer b').textContent()
  // 计时每秒 +1（setInterval 1s，按 startedAt 取整）；等到文本真的变了再断言
  await page.waitForFunction((t) => (document.querySelector('.er-timer b')?.textContent || '') !== t, t1, { timeout: 3500 }).catch(() => {})
  const t2 = await page.locator('.er-timer b').textContent()
  assert(t1 !== t2, `倒计时没动（${t1}→${t2}）`)
  const optA = page.locator('.er-opt[data-k="A"]').first()
  assert((await optA.count()) > 0, '当前题没有 A 选项')
  await optA.click()
  assert((await page.locator('.er-opt.on[data-k="A"]').count()) === 1, '选项 A 没选中')
  await page.locator('.er-submit').click()
  const okBtn = page.locator('#er-ok')
  await okBtn.waitFor({ state: 'visible', timeout: 5000 })
  await okBtn.click()
  await waitReady('examresult.html', 25000)
  assert((await screen()) === 'examresult', 'screen=' + (await screen()))
  const txt = await page.locator('.mv-layer[data-mv-file="examresult.html"]').innerText()
  assert(/交卷完成/.test(txt) && /\/ 100/.test(txt), '结果层没出现交卷完成 / 满分 100')
})
await step('explain：带真题参数讲题（真实解析）+ 动手件适配（无匹配时如实空态）', async () => {
  await page.evaluate(() => window.V16Data.go('explain.html', { source: 'grammar780', ref: '1', chosen: 'A' }))
  await waitReady('explain.html', 25000)
  assert((await screen()) === 'explain', 'screen=' + (await screen()))
  const st = await page.evaluate(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="explain.html"]')
    const fit = l?.querySelector('.artifact-fit')
    const ifr = fit?.querySelector('iframe')
    const art = l?.querySelector('.ex-art')
    const emptyEl = l?.querySelector('.ex-art-empty')
    return {
      ready: l?.dataset.v16Ready,
      text: (l?.innerText || '').replace(/\s+/g, ' '),
      hasFit: !!fit,
      scale: fit?.getAttribute('data-scale'),
      visibleIframe: !!ifr && getComputedStyle(ifr).display !== 'none' && !!ifr.getAttribute('src'),
      artDisplay: art ? getComputedStyle(art).display : null,
      artEmptyText: (emptyEl?.textContent || '').trim(),
    }
  })
  assert(st.ready === 'ok', 'explain data-v16-ready=' + st.ready)
  assert(/依据/.test(st.text) && /We need to go shopping/.test(st.text), '真实解析没渲染：' + st.text.slice(0, 80))
  assert(st.hasFit, '缺 .artifact-fit 适配容器')
  if (st.visibleIframe) {
    await sleep(350)
    const k = await page.locator('.artifact-fit').getAttribute('data-scale')
    assert(k && Number(k) > 0, 'data-scale=' + k)
  } else {
    // 没有匹配到动手件：右栏直接隐藏并放大讲题，空态说明仍保留在 DOM（不显示假 iframe）
    assert(st.artDisplay === 'none' && /暂无动手件/.test(st.artEmptyText), '没匹配到动手件时应隐藏右栏并保留空态说明：' + JSON.stringify({ artDisplay: st.artDisplay, artEmptyText: st.artEmptyText.slice(0, 40) }))
  }
})
await step('canvas：图库 tab 切态（按需显示）', async () => {
  await go('canvas.html')
  assert((await screen()) === 'canvas', 'screen=' + (await screen()))
  const wallBefore = await page.locator('.cv-wall').isVisible()
  assert(!wallBefore, '默认不应显示图库墙')
  await page.locator('.cv-tab[href$="#gallery"]').click()
  await sleep(200)
  const wallAfter = await page.locator('.cv-wall').isVisible()
  assert(wallAfter, '点图库 tab 后图库墙应显示')
})

console.log('errors:', errors.length ? errors.slice(0, 4).join(' | ') : 'none')
await browser.close()
if (errors.length) failed += 1
console.log(failed === 0 ? '✓ v16 smoke 全过' : `✗ ${failed} 项失败`)
process.exit(failed ? 1 : 0)
