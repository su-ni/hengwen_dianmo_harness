#!/usr/bin/env node
/**
 * 设计稿 · 总目录生成器（通用版）
 *
 * 用法：node scripts/design-index.mjs <设计稿目录>
 * 读 <dir>/screens.json，写 <dir>/index.html：总览数字 + 主链路 + 左侧栏分组 + 每屏缩略图卡片。
 * 页面样式自包含（不依赖该版设计稿的 common.css），任何一版设计稿都能用。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dirArg = process.argv[2]
if (!dirArg) { console.error('用法：node scripts/design-index.mjs <设计稿目录>'); process.exit(2) }
const DIR = path.resolve(ROOT, dirArg)
const m = JSON.parse(fs.readFileSync(path.join(DIR, 'screens.json'), 'utf8'))
const screens = m.screens || []
const chain = m.chain || []
const nav = m.nav || []
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const cards = screens.map((s, i) => `      <a class="shot" href="${esc(s.file)}">
        <span class="shot-n">${String(i + 1).padStart(2, '0')}</span>
        <img src="${esc(s.id)}.png" alt="${esc(s.name)}" loading="lazy">
        <span class="shot-b"><b>${esc(s.name)}</b><em>${esc(s.file)}</em></span>
        <span class="shot-d">${esc(s.note || '')}</span>
      </a>`).join('\n')

const chainHtml = chain.map((f, i) => {
  const s = screens.find((x) => x.file === f)
  return s ? `<a href="${esc(f)}">${esc(s.name)}</a>${i < chain.length - 1 ? '<i>→</i>' : ''}` : ''
}).join('')

const navHtml = nav.map((g) => `        <div class="ng"><h4>${esc(g.group)}</h4>${(g.items || []).map((it) => {
  const s = screens.find((x) => x.file === it.file)
  return `<a href="${esc(it.file)}">${esc(it.label || (s ? s.name : it.file))}</a>`
}).join('')}</div>`).join('')

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>衡文点墨 HARNESS · ${esc(m.title || '设计稿')} 总目录</title>
<style>
:root{--bg:#F3F4F6;--card:#fff;--ink:#16181D;--ink2:#4B5260;--ink3:#8A90A0;--line:#E4E6EB;--sh:0 1px 2px rgba(20,22,30,.05),0 10px 30px rgba(20,22,30,.07)}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.6 -apple-system,"PingFang SC","Microsoft YaHei","Segoe UI",sans-serif}
a{color:inherit;text-decoration:none}
.wrap{max-width:1360px;margin:0 auto;padding:40px 28px 72px}
.top{display:flex;align-items:baseline;gap:10px;margin-bottom:30px}
.top b{font-size:18px}
.top span{font-size:12px;color:var(--ink3);letter-spacing:.08em}
.hero h1{font-size:34px;line-height:1.2;margin:0 0 10px;letter-spacing:.01em}
.hero p{margin:0;color:var(--ink2);max-width:820px}
.go{display:flex;gap:10px;margin:20px 0 0;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;height:38px;padding:0 16px;border-radius:999px;background:var(--ink);color:#fff;font-weight:600;font-size:13.5px}
.btn.w{background:var(--card);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:30px 0 8px}
.kpi{background:var(--card);border-radius:18px;padding:16px 18px;box-shadow:var(--sh)}
.kpi b{display:block;font-size:30px;line-height:1.1;font-variant-numeric:tabular-nums}
.kpi span{font-size:12.5px;color:var(--ink2);font-weight:600}
.lead{display:flex;align-items:baseline;gap:12px;margin:36px 0 12px}
.lead h2{font-size:19px;margin:0}
.lead span{font-size:12.5px;color:var(--ink3)}
.flow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;font-weight:600}
.flow a{padding:6px 12px;border-radius:999px;background:var(--card);box-shadow:inset 0 0 0 1px var(--line)}
.flow a:hover{box-shadow:inset 0 0 0 1.5px var(--ink)}
.flow i{font-style:normal;color:var(--ink3)}
.sidenav{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:14px 0 0}
.ng{background:var(--card);border-radius:16px;padding:12px 14px;box-shadow:var(--sh);display:flex;flex-direction:column;gap:4px}
.ng h4{margin:0 0 4px;font-size:12px;color:var(--ink3);letter-spacing:.06em}
.ng a{font-size:13.5px;font-weight:600;padding:3px 0}
.ng a:hover{text-decoration:underline}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:14px}
@media (max-width:1100px){.grid{grid-template-columns:repeat(2,1fr)}.kpis{grid-template-columns:repeat(2,1fr)}}
.shot{display:flex;flex-direction:column;background:var(--card);border-radius:18px;padding:10px 10px 12px;box-shadow:var(--sh);position:relative;transition:transform .18s ease-out,box-shadow .18s ease-out}
.shot:hover{transform:translateY(-3px)}
.shot img{width:100%;display:block;border-radius:12px;background:#fff;border:1px solid var(--line);aspect-ratio:16/10;object-fit:cover;object-position:top left}
.shot-n{position:absolute;left:18px;top:18px;background:var(--ink);color:#fff;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}
.shot-b{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:10px 6px 0}
.shot-b b{font-size:15px}
.shot-b em{font-style:normal;font-size:12px;color:var(--ink3);font-family:ui-monospace,Consolas,monospace}
.shot-d{padding:2px 6px 0;font-size:12.5px;color:var(--ink2)}
.foot{margin-top:36px;border-top:1px solid var(--line);padding-top:16px;font-size:12.5px;color:var(--ink2);line-height:1.9}
code{font-family:ui-monospace,Consolas,monospace;font-size:12px;background:rgba(20,22,30,.06);padding:2px 6px;border-radius:5px}
</style>
</head>
<body>
<div class="wrap">
  <div class="top"><b>衡文点墨 HARNESS</b><span>${esc(m.title || '设计稿')}</span></div>
  <div class="hero">
    <h1>${esc(m.headline || m.title || '设计稿')}</h1>
    <p>${esc(m.summary || '')}</p>
    <div class="go"><a class="btn" href="${esc(m.entry || 'home.html')}">从首页开始点</a><a class="btn w" href="README.md">设计契约 README</a></div>
  </div>
  <div class="kpis">
    <div class="kpi"><b>${screens.length}</b><span>屏完整设计稿</span></div>
    <div class="kpi"><b>${nav.reduce((n, g) => n + (g.items || []).length, 0)}</b><span>个侧栏入口</span></div>
    <div class="kpi"><b>${screens.length}/${screens.length}</b><span>从首页可达</span></div>
    <div class="kpi"><b>${(m.mustLink || []).length}</b><span>条必须入口</span></div>
  </div>
  <div class="lead"><h2>先走主链路</h2><span>点任一屏都能直接打开；每屏都能原路返回</span></div>
  <div class="flow">${chainHtml}</div>
  <div class="lead"><h2>左侧栏</h2><span>有壳的屏都带这一条</span></div>
  <div class="sidenav">${navHtml}</div>
  <div class="lead"><h2>全部页面</h2><span>${screens.length} 屏</span></div>
  <div class="grid">
${cards}
  </div>
  <div class="foot">
    验证：<code>node scripts/design-gate.mjs ${esc(dirArg)}</code> 入口闭合门 · <code>node scripts/design-shoot.mjs ${esc(dirArg)}</code> 逐屏 1440×900 截图 + 体检（结果在 <code>_audit.json</code>）<br>
    文件：<code>common.css</code> 设计系统 · <code>common.js</code> 壳 · <code>screens.json</code> 屏幕清单
  </div>
</div>
</body>
</html>
`
fs.writeFileSync(path.join(DIR, 'index.html'), html)
console.log(`wrote ${path.relative(ROOT, path.join(DIR, 'index.html')).replace(/\\/g, '/')}（${screens.length} 屏）`)
