#!/usr/bin/env node
/**
 * 真页面动效稿：把 designs/v16 的 37 屏（原样复制）+ index.html + common.* 复制到 designs/v16/motion-live/，
 * 每页 <head> 末尾注入 <link motion.css> + <script motion.js>；explain 的 iframe 路径修正。
 * 不改原稿，不打包。用法：node scripts/build-motion-live.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'designs/v16')
const DST = path.join(SRC, 'motion-live')
const read = (p) => fs.readFileSync(p, 'utf8')

fs.mkdirSync(path.join(DST, '_shots'), { recursive: true })
for (const f of ['common.css', 'common.js', 'proto.js']) {
  fs.copyFileSync(path.join(SRC, f), path.join(DST, f))
}

const manifest = JSON.parse(read(path.join(SRC, 'screens.json')))
const files = manifest.screens.map((s) => s.file)
files.push('index.html')

let injected = 0
const missing = []
for (const f of files) {
  const src = path.join(SRC, f)
  if (!fs.existsSync(src)) { missing.push(f); continue }
  let html = read(src)
  if (f === 'explain.html') {
    html = html.replace('src="../../explorables/jifen/artifact.html"', 'src="../../../explorables/jifen/artifact.html"')
  }
  if (!/href="motion\.css"/.test(html)) {
    if (!/<\/head>/i.test(html)) { missing.push(f + '(无</head>)'); continue }
    const inject = '  <link rel="stylesheet" href="motion.css">\n  <script src="motion.js"></script>\n'
    html = html.replace(/<\/head>/i, inject + '</head>')
    injected++
  }
  fs.writeFileSync(path.join(DST, f), html, 'utf8')
}

// 统计
let pages = 0
for (const f of files) { if (fs.existsSync(path.join(DST, f))) pages++ }
const cssOk = fs.existsSync(path.join(DST, 'motion.css')) ? fs.statSync(path.join(DST, 'motion.css')).size : 0
const jsOk = fs.existsSync(path.join(DST, 'motion.js')) ? fs.statSync(path.join(DST, 'motion.js')).size : 0

console.log('✓ motion-live 已生成：' + pages + '/' + files.length + ' 页（本次注入 ' + injected + ' 页）')
console.log('  motion.css=' + cssOk + 'B  motion.js=' + jsOk + 'B' + (missing.length ? '  缺失：' + missing.join(', ') : ''))
if (missing.length) process.exit(1)
