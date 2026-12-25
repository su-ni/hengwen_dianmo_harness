// v15 数据统一修正（评审 P0/P1）—— 一次性的、可重放的字符串修补
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const V15 = path.join(ROOT, 'designs', 'v15')
let n = 0

function rep(file, a, b) {
  const p = path.join(V15, file)
  const s = fs.readFileSync(p, 'utf8')
  const parts = s.split(a)
  if (parts.length !== 2) throw new Error(`EXACT ONE expected in ${file}: ${JSON.stringify(a.slice(0, 80))} got ${parts.length - 1}`)
  fs.writeFileSync(p, parts.join(b), 'utf8')
  n++
}

// --- practice：今日累计写成 78% / 76 题 / 59 题（与 stats 的今日 76 题、78% 对齐）
rep('practice.html', '<span class="stat-num">75%</span>', '<span class="stat-num">78%</span>')
rep('practice.html', 'width:75%;border-radius:99px;background:var(--ink)', 'width:78%;border-radius:99px;background:var(--ink)')
rep('practice.html', '<div><span>已练 </span><b>12 题</b></div>', '<div><span>已练 </span><b>76 题</b></div>')
rep('practice.html', '<div><span>答对 </span><b>9 题</b></div>', '<div><span>答对 </span><b>59 题</b></div>')

// --- stats：待复习 42 = 单词 24 + 错题 10 + 其他 8
rep('stats.html', '<div class="st-kpi-cap">单词 24 词 · 错题 10 道</div>', '<div class="st-kpi-cap">单词 24 词 · 错题 10 道 · 其他 8</div>')

// --- plan：本周 7.3 小时；周四补 错题复习 30′ → 4 项 120 分钟；今日列表补第 4 行
rep('plan.html', '<span class="stat-num">8.5</span>', '<span class="stat-num">7.3</span>')
rep('plan.html', '<div class="pl-extra">＋ 背单词 15′</div>', '<div class="pl-extra">✓ 背单词 15′</div>\n              <div class="pl-task pl-t-butter">\n                <span class="pl-task-name">错题复习 3 道</span>\n                <span class="pl-task-time">30′</span>\n              </div>')
rep('plan.html', '<div class="pl-day-foot"><span>3 项</span><b>90 分钟</b></div>', '<div class="pl-day-foot"><span>4 项</span><b>120 分钟</b></div>')
rep('plan.html', '<div class="pl-today-meta">3 项 · 90 分钟</div>', '<div class="pl-today-meta">4 项 · 120 分钟</div>')
{
  const p = path.join(V15, 'plan.html')
  let s = fs.readFileSync(p, 'utf8')
  const anchor = '<a class="pl-today-row" href="vocab.html"'
  const i = s.indexOf(anchor)
  if (i < 0) throw new Error('vocab row anchor not found')
  const j = s.indexOf('</a>', i) + 4
  const row = '\n          <a class="pl-today-row" href="wrong.html" aria-label="错题复习 · 3 道 · 30 分钟">\n            <span class="pl-row-ico pl-ico-sky"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4 4L19 6.5"/></svg></span>\n            <span class="pl-row-txt"><b>错题复习 3 道</b><em>错题本 · 错 2 次</em></span>\n            <span class="pl-row-time">30′</span>\n            <span class="pl-row-go">去复习 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>\n          </a>'
  s = s.slice(0, j) + row + s.slice(j)
  fs.writeFileSync(p, s, 'utf8'); n++
}

// --- exam：年份口径 2021—2023
rep('exam.html', '高等数学 · 2023—2025 真题 · 3 套', '高等数学 · 2021—2023 真题 · 3 套')
// --- writing：2025 真题 → 2023 真题
for (const f of ['writing.html']) {
  const p = path.join(V15, f); let s = fs.readFileSync(p, 'utf8')
  const c = (s.match(/2025 真题/g) || []).length
  if (!c) throw new Error('no 2025 真题 in ' + f)
  s = s.replaceAll('2025 真题', '2023 真题'); fs.writeFileSync(p, s, 'utf8'); n += c
}

// --- skills：最强改 定积分几何意义 85%；换元积分法归 第 4 讲
rep('skills.html', '<div class="sk-sum-v">换元积分法</div><div class="sk-sum-n">掌握 72% · 近 6 次全对</div>', '<div class="sk-sum-v">定积分几何意义</div><div class="sk-sum-n">掌握 85% · 近 5 次全对</div>')
rep('skills.html', '<b class="sk-row-name">换元积分法</b><em class="sk-row-src">第 5 讲 · 不定积分</em>', '<b class="sk-row-name">换元积分法</b><em class="sk-row-src">第 4 讲 · 定积分</em>')

// --- 本讲笔记数：6 → 3（library 列表里第 4 讲只有 3 条）
rep('library.html', '全部讲次 · 6 条笔记', '全部笔记 · 6 条')
rep('library.html', '<div class="tile-foot"><b>本讲笔记 6 条 →</b></div>', '<div class="tile-foot"><b>本讲笔记 3 条 →</b></div>')
rep('classroom.html', '<div class="cl-lfoot"><b>6</b> 条</div>', '<div class="cl-lfoot"><b>3</b> 条</div>')
rep('course.html', '<span class="co-mat-stat"><b>6</b><em>条本讲笔记</em></span>', '<span class="co-mat-stat"><b>3</b><em>条本讲笔记</em></span>')
rep('chat.html', '<span class="chip">本讲笔记 6 条</span>', '<span class="chip">本讲笔记 3 条</span>')
rep('today.html', '<div class="tile-foot">本讲笔记 6 条</div>', '<div class="tile-foot">本讲笔记 3 条</div>')

// --- home：4 门课（与 courses.html 的 4 门一致）
rep('home.html', '搜到 3 门课', '搜到 4 门课')
rep('home.html', '「专升本 计算机」· 3 门候选', '「专升本 计算机」· 4 门候选')

// --- README 的同一数字
{
  const p = path.join(V15, 'README.md'); let s = fs.readFileSync(p, 'utf8')
  s = s.replace('| 本讲笔记 | 6 条 |', '| 本讲笔记 | 3 条 |')
  fs.writeFileSync(p, s, 'utf8'); n++
}

console.log('v15 fix applied:', n, 'edits')
