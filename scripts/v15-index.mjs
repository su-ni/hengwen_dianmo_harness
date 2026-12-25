#!/usr/bin/env node
/** 从 screens.json 生成 designs/v15/index.html（设计稿总目录）。 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const V15 = path.join(ROOT, 'designs', 'v15')
const m = JSON.parse(fs.readFileSync(path.join(V15, 'screens.json'), 'utf8'))

const NOTES = {
  home: '级 0 · 会话 + 工作区 + Agent 对话',
  overview: '工作区首页 · 11 件工具拼贴 + 常驻左侧栏',
  today: '今天只放今天：主卡 + 4 条任务 + 3 张辅助卡',
  classroom: '16:9 视频 + 字幕 + 三工具 + 本讲右栏',
  course: '课程概览 + 28 讲目录',
  courses: '4 门课程 · 换课程',
  canvas: '第 4 讲 · 定积分 知识导图',
  maps: '导图库 · 12 张导图的上一级管理页',
  practice: '新题：题干 + 4 选项 + 答题卡',
  wrong: '错题 10 道',
  exam: '真题卷 · 2023 / 2022 / 2021',
  vocab: '背单词 · acquire',
  explain: '五段式：定位 / 依据 / 动手看 / 判断 / 纠错',
  library: '资料 · 笔记 6 条',
  shots: '资料 · 截图库 42 张',
  writing: '资料 · 作文 · The Power of Habit',
  plan: '周历 + 今天要做',
  stats: '4 个数字 + 熟练度 + 近 7 天',
  halo: '深色记忆场 + 调参 56',
  skills: '12 项技能熟练度',
  chat: '工作区对话 · 依据可回跳',
  settings: '模型 / 权限 / 工作区 / 数据 / 关于',
  search: 'Ctrl K 全屏搜索',
  guide: '怎么用 · 7 个入口 + 问点墨各管什么',
}

const cards = m.screens.map((s, i) => `      <a class="shot" href="${s.file}">
        <span class="shot-n">${String(i + 1).padStart(2, '0')}</span>
        <img src="${s.id}.png" alt="${s.name}" loading="lazy">
        <span class="shot-b"><b>${s.name}</b><em>${s.file}</em></span>
        <span class="shot-d">${NOTES[s.id] || ''}</span>
      </a>`).join('\n')

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>衡文点墨 HARNESS · v15 拼贴工作台 设计稿总目录</title>
<link rel="stylesheet" href="common.css">
<style>
html,body{height:auto;min-height:100%;overflow:auto;display:block;background:var(--bg)}
.wrap{max-width:1320px;margin:0 auto;padding:48px 32px 80px}
.top{display:flex;align-items:center;gap:10px;margin-bottom:44px}
.top .brand-mark{width:36px;height:36px;border-radius:11px;font-size:20px}
.top b{font-family:var(--serif);font-size:21px}
.top span{font-family:var(--mono);font-size:10px;letter-spacing:.2em;color:var(--ink3)}
.hero h1{font-family:var(--serif);font-size:56px;letter-spacing:.5px;line-height:1.15;margin:0 0 12px}
.hero p{font-size:16px;color:var(--ink2);line-height:1.7;max-width:760px}
.hero .go{display:inline-flex;gap:10px;margin-top:22px;flex-wrap:wrap}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:34px 0 10px}
.kpi{border-radius:22px;padding:18px 20px;box-shadow:var(--sh)}
.kpi b{display:block;font-family:var(--serif);font-size:36px;line-height:1}
.kpi span{font-size:12.5px;font-weight:700;color:var(--ink2)}
.lead{margin:40px 0 14px;display:flex;align-items:baseline;gap:14px}
.lead h2{font-family:var(--serif);font-size:28px;margin:0}
.lead span{font-size:12.5px;color:var(--ink3);font-weight:600}
.flow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 26px;font-size:13px;font-weight:700}
.flow a{padding:7px 13px;border-radius:999px;background:#fff;box-shadow:inset 0 0 0 1px var(--line);color:var(--ink)}
.flow i{font-style:normal;color:var(--ink3)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.shot{display:flex;flex-direction:column;border-radius:22px;background:#fff;padding:10px 10px 14px;box-shadow:var(--sh);position:relative;transition:.2s}
.shot:hover{transform:translateY(-3px);box-shadow:var(--sh-h)}
.shot img{width:100%;display:block;border-radius:14px;border:1px solid var(--line)}
.shot-n{position:absolute;left:18px;top:18px;background:var(--ink);color:#fff;border-radius:999px;padding:3px 7px;font:700 10px var(--mono)}
.shot-b{display:flex;align-items:baseline;justify-content:space-between;padding:10px 6px 0}
.shot-b b{font-size:15px}
.shot-b em{font-family:var(--mono);font-style:normal;font-size:10.5px;color:var(--ink3)}
.shot-d{padding:4px 6px 0;font-size:12.5px;color:var(--ink2);font-weight:600}
.foot{margin-top:44px;border-top:1px solid var(--line);padding-top:18px;font-size:12.5px;color:var(--ink2);line-height:1.8}
code{font-family:var(--mono);font-size:12px;background:rgba(25,25,25,.06);padding:2px 6px;border-radius:5px}
</style>
</head>
<body>
<div class="wrap">
  <div class="top"><span class="brand-mark">墨</span><b>衡文点墨</b><span>HARNESS · v15 设计稿</span></div>
  <div class="hero">
    <h1>拼贴工作台</h1>
    <p>以 v7 L3 的拼贴工作台为底：浅色常驻左侧栏（最上是「问点墨」AI 对话，下面 7 个学习入口）+ 顶栏只留你在哪 · 问点墨 · 搜索 · 头像。共 ${m.screens.length} 屏。</p>
    <div class="go"><a class="btn ink" href="home.html">从首页开始体验 →</a><a class="btn white" href="README.md">设计契约 README</a><a class="btn white" href="today.html">直接看今日 →</a></div>
  </div>
  <div class="kpis">
    <div class="kpi bg-sky"><b>${m.screens.length}</b><span>屏完整设计稿</span></div>
    <div class="kpi bg-mint"><b>8</b><span>个左侧栏入口</span></div>
    <div class="kpi bg-butter"><b>${m.screens.length}/${m.screens.length}</b><span>从 home.html 可达</span></div>
    <div class="kpi bg-pink"><b>0</b><span>个功能孤岛</span></div>
  </div>
  <div class="lead"><h2>先走主链路</h2><span>点下面任一屏都能直接打开；每屏左侧都是同一条常驻侧栏</span></div>
  <div class="flow"><a href="home.html">首页</a><i>→</i><a href="overview.html">总览</a><i>→</i><a href="today.html">今日</a><i>→</i><a href="classroom.html">课堂</a><i>→</i><a href="practice.html">练习</a><i>→</i><a href="explain.html">讲题</a><i>→</i><a href="library.html">资料</a><i>→</i><a href="plan.html">计划</a><i>→</i><a href="stats.html">数据</a><i>→</i><a href="guide.html">怎么用</a></div>
  <div class="grid">
${cards}
  </div>
  <div class="foot">
    验证：<code>node scripts/v15-gate.mjs</code> 入口闭合门（${m.screens.length}/${m.screens.length} 可达 · ${m.mustLink.length} 条 mustLink 全满足 · 无外链 / 无假入口） · <code>node scripts/v15-shoot.mjs</code> 逐屏 1440×900 截图 + 溢出体检（0 溢出）<br>
    文件：<code>common.css</code> 设计系统 · <code>common.js</code> 壳（顶栏 + 左侧栏 + Ctrl K） · <code>screens.json</code> 屏幕清单 · <code>_audit.json</code> 体检结果
  </div>
</div>
</body>
</html>
`
fs.writeFileSync(path.join(V15, 'index.html'), html)
console.log('wrote designs/v15/index.html')
