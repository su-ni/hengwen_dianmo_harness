#!/usr/bin/env node
/**
 * 动效设计稿自检：designs/v16/motion-design/（多文件：index.html + design.css + design.js + 设计说明.md）
 * 用法：node scripts/motion-design-check.mjs
 * 查：四份文件存在且够大；1440×900 打开无报错；≥6 幕（[data-scene]）；用了 ≥4 张真实截图（../*.png 加载成功）；
 *     每幕切过去能截到图，点 [data-trigger] 后有动画在跑；无横向溢出；截图存 _shots/。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'designs/v16/motion-design')
const SHOTS = path.join(OUT, '_shots')
const errors = []
const info = {}

for (const [name, min] of [['index.html', 12000], ['design.css', 6000], ['design.js', 4000], ['设计说明.md', 1500]]) {
  const p = path.join(OUT, name)
  if (!fs.existsSync(p)) errors.push('缺文件 ' + name)
  else {
    const sz = fs.statSync(p).size
    info[name + 'Bytes'] = sz
    if (sz < min) errors.push(`${name} 太小（${sz}B < ${min}B）`)
  }
}
fs.mkdirSync(SHOTS, { recursive: true })

if (fs.existsSync(path.join(OUT, 'index.html'))) {
  const req = createRequire(path.join(ROOT, 'app', 'package.json'))
  const { chromium } = req('playwright-core')
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--disable-gpu', '--force-device-scale-factor=1', '--allow-file-access-from-files'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    const pageErrors = []
    page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)))
    page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()) })
    const shot = (name) => page.screenshot({ path: path.join(SHOTS, name) })
    const wait = (ms) => page.waitForTimeout(ms)

    await page.goto(pathToFileURL(path.join(OUT, 'index.html')).href, { waitUntil: 'load' })
    await wait(1200)
    await shot('01-cover.png')

    const boot = await page.evaluate(() => ({
      title: document.title,
      scenes: Array.from(document.querySelectorAll('[data-scene]')).map((e) => e.getAttribute('data-scene')),
      navs: document.querySelectorAll('[data-go]').length,
      triggers: document.querySelectorAll('[data-trigger]').length,
      realImgs: Array.from(document.images).filter((i) => i.naturalWidth > 0 && /\.png(\?|$)/.test(i.getAttribute('src') || '')).length,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      slow: document.querySelectorAll('[data-slow]').length,
      reduce: document.querySelectorAll('[data-reduce]').length,
    }))
    info.boot = boot
    if (!boot.title || boot.title.length < 2) errors.push('缺 title')
    if (boot.scenes.length < 6) errors.push('场景太少（[data-scene]）：' + boot.scenes.length)
    if (boot.triggers < 5) errors.push('触发按钮太少（[data-trigger]）：' + boot.triggers)
    if (boot.realImgs < 4) errors.push('真实屏截图太少（../*.png 加载成功的）：' + boot.realImgs)
    if (boot.navs < boot.scenes.length) errors.push('场景索引 [data-go] 少于场景数：' + boot.navs + '/' + boot.scenes.length)
    if (boot.scrollW > boot.innerW + 2) errors.push('横向溢出：' + boot.scrollW + ' > ' + boot.innerW)

    const ran = []
    for (const id of boot.scenes) {
      const go = await page.$(`[data-go="${id}"]`)
      if (go) {
        await go.click().catch(() => {})
        await wait(420)
      }
      await shot(`scene-${id}.png`)
      const clicked = await page.evaluate((sid) => {
        const sec = document.querySelector(`[data-scene="${sid}"]`)
        if (!sec) return false
        const t = sec.querySelector('[data-trigger]')
        if (!t) return false
        if (t.offsetParent === null && getComputedStyle(t).position !== 'fixed') return false
        t.click()
        return true
      }, id)
      await wait(170)
      const anims = await page.evaluate(() => document.getAnimations({ subtree: true }).length)
      ran.push({ id, clicked, anims })
      await shot(`scene-${id}-run.png`)
      await wait(520)
    }
    info.ran = ran
    const animatedScenes = ran.filter((r) => r.clicked && r.anims > 0).length
    if (animatedScenes < 3) errors.push('点击触发的动画太少：' + animatedScenes + ' 幕有动画在跑')
    const clickableScenes = ran.filter((r) => r.clicked).length
    if (clickableScenes < 4) errors.push('能点到的触发按钮太少：' + clickableScenes)

    for (const sel of ['[data-slow]', '[data-reduce]']) {
      const el = await page.$(sel)
      if (el) { await el.click().catch(() => {}); await wait(120) }
    }
    await shot('02-controls.png')

    info.pageErrorCount = pageErrors.length
    if (pageErrors.length) errors.push('页面报错（' + pageErrors.length + '）：' + pageErrors.slice(0, 6).join(' | '))
  } catch (e) {
    errors.push('运行失败：' + (e && e.message ? e.message : e))
  } finally {
    await browser.close()
  }
}

console.log(JSON.stringify({ ok: errors.length === 0, errors, info }, null, 2))
if (errors.length) process.exit(1)
console.log('✓ 动效设计稿自检通过；截图在 ' + SHOTS)
