#!/usr/bin/env node
/**
 * 真页面动效稿自检：designs/v16/motion-live/（真实 37 屏复制 + motion.css/motion.js）
 * 用法：node scripts/motion-live-check.mjs
 * 查：文件齐（37 屏+index+common+motion.*+说明）且每页已注入；本地起静态服务用 Chrome 打开：
 *     无 pageerror/console error；侧栏当前项有 .m-nav-ink；跨文档转场在跑（pagereveal 有 viewTransition）；
 *     落定后没有卡住的 .m-rise-pre；按压/墨波生效；37 屏逐屏可开；截图存 _shots/。
 */
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'designs/v16')
const LIVE = path.join(SRC, 'motion-live')
const SHOTS = path.join(LIVE, '_shots')
const errors = []
const info = {}

if (fs.existsSync(SRC + '/screens.json')) {
  const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'screens.json'), 'utf8'))
  info.expectedScreens = manifest.screens.length
}

for (const [name, min] of [['motion.css', 3000], ['motion.js', 4000], ['动效说明.md', 800]]) {
  const p = path.join(LIVE, name)
  if (!fs.existsSync(p)) errors.push('缺文件 ' + name)
  else {
    const sz = fs.statSync(p).size
    info[name + 'Bytes'] = sz
    if (sz < min) errors.push(name + ' 太小（' + sz + 'B < ' + min + 'B）')
  }
}
// 页面是否已复制+注入
if (!fs.existsSync(LIVE)) {
  errors.push('motion-live 目录不存在（先跑 node scripts/build-motion-live.mjs）')
} else {
  const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'screens.json'), 'utf8'))
  const need = manifest.screens.map((s) => s.file).concat(['index.html'])
  let ok = 0
  for (const f of need) {
    const p = path.join(LIVE, f)
    if (!fs.existsSync(p)) { errors.push('缺页面 ' + f); continue }
    const h = fs.readFileSync(p, 'utf8')
    if (h.indexOf('href="motion.css"') >= 0 && h.indexOf('src="motion.js"') >= 0) ok++
    else errors.push(f + ' 未注入 motion.css/motion.js')
  }
  info.pagesInjected = ok + '/' + need.length
  for (const f of ['common.css', 'common.js', 'proto.js']) if (!fs.existsSync(path.join(LIVE, f))) errors.push('缺 ' + f)
}

fs.mkdirSync(SHOTS, { recursive: true })

if (!errors.some((e) => e.indexOf('motion-live 目录不存在') >= 0)) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.json': 'application/json' }
  const srv = http.createServer((req, res) => {
    let p
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { res.writeHead(400); res.end(); return }
    const file = path.join(ROOT, p)
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('404'); return }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' })
    fs.createReadStream(file).pipe(res)
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port
  const base = 'http://127.0.0.1:' + port + '/designs/v16/motion-live/'

  const req = createRequire(path.join(ROOT, 'app', 'package.json'))
  const { chromium } = req('playwright-core')
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--disable-gpu', '--force-device-scale-factor=1'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    const pageErrors = []
    page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)))
    page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()) })
    const shot = (n) => page.screenshot({ path: path.join(SHOTS, n) })
    const wait = (ms) => page.waitForTimeout(ms)

    await page.goto(base + 'today.html', { waitUntil: 'load' })
    await wait(1400)
    await shot('01-today.png')
    const boot = await page.evaluate(() => ({
      title: document.title,
      sides: document.querySelectorAll('.side-item').length,
      active: document.querySelector('.side-item.on')?.getAttribute('href') || null,
      ink: !!document.querySelector('.side-item.on .m-nav-ink'),
      stage: !!document.querySelector('.stage'),
      risePre: document.querySelectorAll('.m-rise-pre').length,
      scrollW: document.documentElement.scrollWidth,
      innerW: innerWidth,
    }))
    info.boot = boot
    if (!boot.stage) errors.push('today 没渲染出 .stage')
    if (boot.sides !== 16) errors.push('侧栏项不是 16：' + boot.sides)
    if (!boot.ink) errors.push('侧栏当前项没有 .m-nav-ink（motion.js 没注入墨条）')
    if (boot.scrollW > boot.innerW + 2) errors.push('横向溢出 ' + boot.scrollW + '>' + boot.innerW)

    // 跨文档转场：点侧栏 课堂
    await Promise.all([
      page.waitForFunction(() => location.pathname.endsWith('classroom.html'), null, { timeout: 20000 }),
      page.click('a.side-item[href="classroom.html"]'),
    ])
    await wait(900)
    await shot('02-after-nav.png')
    const nav = await page.evaluate(() => ({
      url: location.pathname.split('/').pop(),
      active: document.querySelector('.side-item.on')?.getAttribute('href') || null,
      ink: !!document.querySelector('.side-item.on .m-nav-ink'),
      vtReveal: !!window.__vtReveal,
      risePre: document.querySelectorAll('.m-rise-pre').length,
    }))
    info.nav = nav
    if (nav.active !== 'classroom.html') errors.push('跳转后侧栏当前项不是课堂：' + nav.active)
    if (!nav.vtReveal) errors.push('跨文档 View Transition 没跑（pagereveal 没有 viewTransition；检查 @view-transition 与 pageswap/pagereveal）')
    if (nav.risePre > 0) errors.push('落定后仍有 .m-rise-pre 没清（内容会被藏住）：' + nav.risePre)

    // 卡片/链接点击
    const card = await page.evaluate(() => {
      const cur = location.pathname.split('/').pop()
      const cands = Array.from(document.querySelectorAll('main.page a[href$=".html"]')).filter((a) => {
        const href = (a.getAttribute('href') || '').split('#')[0]
        const r = a.getBoundingClientRect()
        return href && href !== cur && r.width >= 140 && r.height >= 64 && r.width * r.height >= 9000 && r.top > 70 && r.bottom < innerHeight
      })
      if (!cands.length) return null
      const a = cands[0]; const r = a.getBoundingClientRect()
      return { href: a.getAttribute('href'), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
    })
    info.card = card
    if (card) {
      await Promise.all([
        page.waitForFunction((h) => location.pathname.endsWith(h), card.href.split('#')[0], { timeout: 20000 }).catch(() => {}),
        page.mouse.click(card.x, card.y),
      ])
      await wait(1100)
      await shot('03-card-nav.png')
      info.cardNav = await page.evaluate(() => ({ url: location.pathname.split('/').pop(), vtReveal: !!window.__vtReveal, risePre: document.querySelectorAll('.m-rise-pre').length }))
      if (info.cardNav.risePre > 0) errors.push('卡片跳转后仍有 .m-rise-pre 没清')
      if (!info.cardNav.vtReveal) errors.push('卡片跳转没走 View Transition')
    }

    // 微交互：按压 + 墨波（vocab）
    await page.goto(base + 'vocab.html', { waitUntil: 'load' })
    await wait(1100)
    await shot('04-vocab.png')
    const b = await page.evaluate(() => {
      const el = document.querySelector('main.page .vc-tier') || document.querySelector('main.page .btn')
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
    })
    if (b) {
      await page.mouse.move(b.x, b.y)
      await page.mouse.down()
      await wait(70)
      const press = await page.evaluate(() => ({ down: document.querySelectorAll('.m-down').length, ripple: document.querySelectorAll('.m-ripple').length }))
      info.press = press
      await page.mouse.up()
      if (press.down < 1) errors.push('按压没加 .m-down')
      if (press.ripple < 1) errors.push('按压没出 .m-ripple 墨波')
    } else errors.push('vocab 找不到可点组件')

    await page.goto(base + 'agent.html', { waitUntil: 'load' })
    await wait(900)
    await shot('05-agent.png')
    await page.goto(base + 'home.html', { waitUntil: 'load' })
    await wait(900)
    await shot('06-home.png')
    await page.goto(base + 'examresult.html', { waitUntil: 'load' })
    await wait(900)
    await shot('07-examresult.png')

    // 37 屏逐屏打开
    const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'screens.json'), 'utf8'))
    const bad = []
    for (const s of manifest.screens) {
      const errBefore = pageErrors.length
      try {
        await page.goto(base + s.file, { waitUntil: 'domcontentloaded', timeout: 15000 })
        await wait(260)
        const okStage = await page.evaluate(() => !!document.querySelector('.stage'))
        if (!okStage) bad.push(s.file + '(无.stage)')
        if (pageErrors.length > errBefore) bad.push(s.file + '(报错)')
      } catch { bad.push(s.file + '(打不开)') }
    }
    info.screensChecked = manifest.screens.length
    info.screensBad = bad
    if (bad.length) errors.push('这些屏有问题：' + bad.join(', '))

    info.pageErrorCount = pageErrors.length
    if (pageErrors.length) errors.push('页面报错（' + pageErrors.length + '）：' + pageErrors.slice(0, 6).join(' | '))
  } catch (e) {
    errors.push('运行失败：' + (e && e.message ? e.message : e))
  } finally {
    await browser.close()
    srv.close()
  }
}

console.log(JSON.stringify({ ok: errors.length === 0, errors, info }, null, 2))
if (errors.length) process.exit(1)
console.log('✓ 真页面动效稿自检通过；截图在 ' + SHOTS)
