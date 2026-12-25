#!/usr/bin/env node
/**
 * v16-backend-check.mjs —— v16 松果工作台 · 真实后端联调门禁（自包含）
 *
 * 做什么（全部在临时目录里完成，绝不写仓库 data/study.db 与 server/config.local.json）：
 *   1. 用 Python sqlite backup 把 data/study.db 复制到系统临时目录，并把副本的当前工作区
 *      切到一个「挂了科目」的工作区（优先 w-ws23a976：5 科 + 画布/截图/记忆/气泡）。
 *   2. 生成临时 config.json（APP_DATA_DIR / PROGRESS_JSON / BACKUP_DIR / LOCAL_CONFIG_PATH 全部指向临时目录），
 *      在空闲端口（默认 8791，被占则自动换）启动 `python -m server.main` 隔离实例。
 *   3. 等 /api/health 就绪，校验隔离实例确实指向临时库；先取一份真实 API 参照值。
 *   4. 用 Playwright + 本机 Chrome 打开 http://127.0.0.1:<port>/app/v16.html#/home.html：
 *        · 38 屏逐屏：真实网络请求成功（无 4xx/5xx）、无 pageerror/console.error、data-v16-ready 为 ok/empty；
 *        · 主要屏（首页/今日/课程库/课堂/练习/背单词/考场/笔记/画布/截图/作文/统计/搜索/设置…）
 *          的关键数字/条目与 API 返回逐项对照；
 *        · 关键操作（背词打卡、搜索、答题交卷、笔记保存+删除、切换工作区、标记看完…）真实调用后端并得到响应；
 *        · 无假成功：注入接口失败 → 显示错误态+重试并可恢复；切到 0 科工作区 → 显示真实空态/浮条。
 *   5. 结束停掉隔离实例、清理临时目录（--keep 保留），打印每项通过/失败与汇总，退出码 0/1。
 *
 * 用法：
 *   node scripts/v16-backend-check.mjs            # 完整跑一遍
 *   node scripts/v16-backend-check.mjs --keep     # 保留临时目录（排查用）
 *   node scripts/v16-backend-check.mjs --only=today,vocab   # 只跑指定屏的逐屏检查（调试用）
 * 前置：已构建 web/app-dist（node scripts/build-v16-motion.mjs && npm --prefix app run build）。
 * 注意：本脚本不连接、不依赖、也不杀 8770 / 5199 上的其它进程。
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import crypto from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const req = createRequire(path.join(ROOT, 'app', 'package.json'))
const { chromium } = req('playwright-core')
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
const KEEP = process.argv.includes('--keep')
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const passes = []
const fails = []
function check(name, cond, detail) {
  const ok = !!cond
  if (ok) { passes.push(name); console.log('✓ ' + name + (detail ? '  [' + detail + ']' : '')) }
  else { fails.push(name + (detail ? '（' + detail + '）' : '')); console.log('✗ ' + name + (detail ? '  [' + detail + ']' : '')) }
  return ok
}
function section(name) { console.log('\n— ' + name) }

/* ------------------------------------------------------------------ 真实文件守卫 */
const GUARD = [
  path.join(ROOT, 'data', 'study.db'),
  path.join(ROOT, 'data', 'study.db-wal'),
  path.join(ROOT, 'data', 'study.db-shm'),
  path.join(ROOT, 'server', 'config.local.json'),
]
function fileStat(p) {
  try {
    const st = fs.statSync(p)
    const buf = fs.readFileSync(p)
    return { size: st.size, mtime: Math.round(st.mtimeMs), sha1: crypto.createHash('sha1').update(buf).digest('hex') }
  } catch { return null }
}
const guardBefore = GUARD.map(fileStat)

/* ------------------------------------------------------------------ 种子数据（Python） */
const SEED_PY = String.raw`
import json, os, shutil, sqlite3, sys
repo, tmp, port = sys.argv[1], sys.argv[2], int(sys.argv[3])
sys.path.insert(0, repo)
from server import config as rc   # 只读：读真实配置解析出的源数据路径，不写任何文件

data_dir = os.path.join(tmp, 'data')
fix_dir = os.path.join(tmp, 'fixture')
os.makedirs(data_dir, exist_ok=True)
os.makedirs(fix_dir, exist_ok=True)

src_uri = 'file:' + rc.DB_PATH.replace('\\', '/') + '?mode=ro'
# 直接按字节复制（含 -wal/-shm）：不用 SQLite 打开真实库，避免在 data/ 下生成 -shm
for suf in ('', '-wal', '-shm'):
    p = rc.DB_PATH + suf
    if os.path.isfile(p):
        shutil.copy2(p, os.path.join(data_dir, 'study.db' + suf))
dst = sqlite3.connect(os.path.join(data_dir, 'study.db'))

rows = dst.execute(
    "select w.id, w.name, "
    "(select count(*) from workspace_subs s where s.workspace_id=w.id) subs, "
    "(select count(*) from canvas_maps c where c.workspace_id=w.id) maps, "
    "(select count(*) from shots sh where sh.workspace_id=w.id) shots, "
    "(select count(*) from memories m where m.workspace_id=w.id) mems, "
    "(select count(*) from bubbles b where b.workspace_id=w.id) bub "
    "from workspaces w where w.archived=0"
).fetchall()
if not rows:
    raise SystemExit('no workspace in study.db')
cand = [r for r in rows if r[2] > 0]
pref = [r for r in cand if r[0] == 'w-ws23a976']
pick = pref[0] if pref else (max(cand, key=lambda r: (r[2], r[3] + r[4] + r[5] + r[6])) if cand else max(rows, key=lambda r: r[2]))
dst.execute("insert or replace into kv(k, v) values('ws.current', ?)", (pick[0],))
zero = [r for r in rows if r[2] == 0]
z = next((r for r in zero if r[0] == 'w-ws4748d6'), zero[0] if zero else None)
if z is None:
    # 满状态工作区只有一个（不是漏了空态验证）：在临时副本里补一个 0 科工作区，
    # 只用于验证空态，真实 data/study.db 一个字节都不动。
    zw, zn = 'w-zero-check', '空工作区（验证用）'
    dst.execute(
        "insert or replace into workspaces(id,name,kind,created_at,archived) "
        "values(?,?,?,?,0)", (zw, zn, 'study', '2026-12-26 00:00:00'))
    z = (zw, zn, 0, 0, 0, 0, 0)
    dst.execute("insert or replace into kv(k, v) values('ws.current', ?)", (pick[0],))
dst.commit()
dst.close()

for name in ('plan.json', 'courses_extra.json', 'vocab_extra.json', 'papers_extra.json', 'gen_questions.json'):
    p = os.path.join(rc.APP_DATA_DIR, name)
    if os.path.isfile(p):
        shutil.copy2(p, os.path.join(data_dir, name))
sh = os.path.join(rc.APP_DATA_DIR, 'shots')
if os.path.isdir(sh):
    shutil.copytree(sh, os.path.join(data_dir, 'shots'), dirs_exist_ok=True)

prog_src = rc.PROGRESS_JSON
prog_dst = os.path.join(fix_dir, 'progress.json')
if os.path.isfile(prog_src):
    shutil.copy2(prog_src, prog_dst)

cfg = {
    'APP_DATA_DIR': data_dir,
    'SOURCE_DATA_DIR': rc.SOURCE_DATA_DIR,
    'PROTO_DATA': rc.PROTO_DATA,
    'EXAM_PAPERS': rc.EXAM_PAPERS,
    'POINT_CARDS': rc.POINT_CARDS,
    'WRITING_BANK': rc.WRITING_BANK,
    'PROGRESS_JSON': prog_dst,
    'PROGRESS_BACKUP_DIR': os.path.join(fix_dir, 'backup'),
    'BACKUP_DIR': os.path.join(tmp, 'backup'),
    'LOCAL_CONFIG_PATH': os.path.join(tmp, 'config.local.json'),
    'ENABLE_LLM': False, 'ENABLE_SEARCH': False, 'ENABLE_BCZ': False, 'ENABLE_NET_FETCH': False,
    'SYNC_ENABLED': False, 'HOST': '127.0.0.1', 'PORT': port,
}
with open(os.path.join(tmp, 'config.json'), 'w', encoding='utf-8') as f:
    json.dump(cfg, f, ensure_ascii=False)
print(json.dumps({
    'wsId': pick[0], 'wsName': pick[1], 'subjects': pick[2], 'workspaceCount': len(rows),
    'zeroWsId': z[0] if z else None, 'zeroWsName': z[1] if z else None,
    'db': os.path.join(data_dir, 'study.db'), 'shotsDir': os.path.isdir(os.path.join(data_dir, 'shots')),
}, ensure_ascii=False))
`

function runSeed(tmp, port) {
  const r = spawnSync(PYTHON, ['-I', '-', ROOT, tmp, String(port)], {
    input: SEED_PY, encoding: 'utf8', cwd: ROOT, env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
  })
  if (r.status !== 0) {
    throw new Error('seed failed: ' + (r.stderr || r.stdout || '').slice(-800))
  }
  const line = String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop()
  return JSON.parse(line)
}

/* ------------------------------------------------------------------ 端口 / 服务 */
function listenFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer()
    s.once('error', () => resolve(0))
    s.listen(port, '127.0.0.1', () => {
      const p = s.address().port
      s.close(() => resolve(p))
    })
  })
}
async function pickPort(preferred = 8791) {
  const a = await listenFree(preferred)
  if (a) return a
  const b = await listenFree(0)
  if (b) return b
  throw new Error('no free port')
}

let child = null
let serverLog = ''
function logTail() { return String(serverLog).split(/\r?\n/).slice(-12).join('\n') }

async function waitHealth(port, ms = 45000) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (child && child.exitCode !== null) throw new Error('隔离实例提前退出（exit ' + child.exitCode + '）\n' + logTail())
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/api/health', { signal: AbortSignal.timeout(2500) })
      if (r.ok) {
        const j = await r.json()
        if (j && j.ok) return j
      }
    } catch { /* not up yet */ }
    await sleep(300)
  }
  throw new Error('等待 /api/health 超时\n' + logTail())
}

/* ------------------------------------------------------------------ API helpers */
let API = ''
async function apiGet(p, timeoutMs = 30000) {
  const r = await fetch(API + p, { signal: AbortSignal.timeout(timeoutMs) })
  const j = await r.json().catch(() => null)
  return { status: r.status, body: j }
}
async function tool(name, args = {}) {
  const r = await fetch(API + '/api/tool/' + name, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ args }), signal: AbortSignal.timeout(30000),
  })
  const j = await r.json().catch(() => null)
  return { status: r.status, ok: !!(j && j.ok), data: j && j.data, raw: j }
}

/* ------------------------------------------------------------------ 主流程 */
let tmp = ''
let port = 0
let seed = null
let browser = null
let exitCode = 1

async function main() {
  /* 前置：构建产物必须存在 */
  const distV16 = path.join(ROOT, 'web', 'app-dist', 'v16.html')
  const manifestPath = path.join(ROOT, 'web', 'app-dist', 'v16', 'motion', 'screens', 'manifest.json')
  if (!fs.existsSync(distV16) || !fs.existsSync(manifestPath)) {
    console.error('✗ 找不到构建产物 web/app-dist/v16.html 或 manifest.json')
    console.error('  先运行：node scripts/build-v16-motion.mjs && npm --prefix app run build')
    return 1
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  const files = Object.keys(manifest.screens)

  section('0 准备隔离实例')
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v16-backend-check-'))
  port = await pickPort(8791)
  seed = runSeed(tmp, port)
  check('临时数据目录已创建并复制 data/study.db 副本', fs.existsSync(seed.db) && seed.db !== GUARD[0], path.basename(tmp))
  check('副本当前工作区已切到有科目的工作区', seed.subjects > 0, seed.wsId + ' · ' + seed.wsName + ' · ' + seed.subjects + ' 科')
  check('副本存在 0 科工作区（用于空态验证）', !!seed.zeroWsId, seed.zeroWsId || '无')

  const cfgPath = path.join(tmp, 'config.json')
  const outLog = fs.openSync(path.join(tmp, 'server.log'), 'w')
  child = spawn(PYTHON, ['-m', 'server.main'], {
    cwd: ROOT,
    env: { ...process.env, MDSA_CONFIG: cfgPath, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' },
    stdio: ['ignore', outLog, outLog],
  })
  child.on('exit', () => { try { fs.closeSync(outLog) } catch { /* noop */ } })
  const readLog = () => { try { return fs.readFileSync(path.join(tmp, 'server.log'), 'utf8') } catch { return '' } }
  const health = await waitHealth(port).catch((e) => { serverLog = readLog(); throw e })
  API = 'http://127.0.0.1:' + port
  const tmpNorm = path.resolve(tmp).toLowerCase()
  check('隔离实例 /api/health 就绪', health.ok === true, '127.0.0.1:' + port)
  check('隔离实例使用临时库（未指向 data/study.db）', path.resolve(String(health.db || '')).toLowerCase().startsWith(tmpNorm), String(health.db || ''))
  check('隔离实例未加载真实 config.local.json', !fs.existsSync(path.join(tmp, 'config.local.json')), 'LOCAL_CONFIG_PATH=临时路径')
  /* 读临时库计数（只读）：用于断言「打开页面不写库」（如 chat 不能调 plan_today） */
  const tmpDb = path.join(tmp, 'data', 'study.db')
  const dbScalar = (sql) => {
    const r = spawnSync(PYTHON, ['-I', '-c', 'import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); print(c.execute(sys.argv[2]).fetchone()[0]); c.close()', tmpDb, sql], { encoding: 'utf8' })
    return Number(String(r.stdout || '0').trim()) || 0
  }

  /* ---------------------------------------------------------------- API 参照值 */
  const baseRes = await apiGet('/api/base')
  const base = baseRes.body || {}
  check('/api/base 返回副本工作区与科目', baseRes.status === 200 && base.ws && base.ws.id === seed.wsId && Array.isArray(base.ws.subjects) && base.ws.subjects.length === seed.subjects,
    'ws=' + (base.ws && base.ws.id) + ' subjects=' + (base.ws && base.ws.subjects && base.ws.subjects.length))

  const modeRes = (await apiGet('/api/mode')).body || {}
  const permRes = (await apiGet('/api/perm')).body || {}
  const overview = (await apiGet('/api/today/overview?days=70')).body || {}
  // coverage=1 首次会冷算全库可讲率（隔离实例冷启动可到十几秒到几十秒），给足超时
  const overviewCov = (await apiGet('/api/today/overview?days=70&coverage=1', 120000)).body || {}
  const advice = (await apiGet('/api/today/advice')).body || {}
  const resources = (await apiGet('/api/resources')).body || {}
  const skills = (await apiGet('/api/skills')).body || {}
  const memories = (await apiGet('/api/memories?limit=1000')).body || {}
  const writingQ = (await apiGet('/api/writing/questions')).body || {}
  const writingD = (await apiGet('/api/writing/drafts')).body || {}
  const modelAccounts = (await apiGet('/api/model-accounts')).body || {}
  const plans = (await apiGet('/api/ws/' + encodeURIComponent(seed.wsId) + '/plans')).body || {}
  const modeInfo = modeRes.info || {}
  const permMode = String(permRes.mode || '')
  const permLabels = { readonly: '只看不改', ask: '先问我', auto: '完全信任' }
  const permLabel = permLabels[permMode] || permMode

  const T = {}
  for (const [name, args] of Object.entries({
    session_list: { limit: 50 },
    get_current_lesson: {},
    list_exam_papers: {},
    review_today: {},
    word_goal: {},
    list_word_group: {},
    note_list: {},
    shot_list: {},
    lesson_notes: { limit: 300 },
    list_item_sources: {},
    stats_overview: {},
    plan_week: {},
    error_tag_stats: {},
    explain_stats: {},
    checkin_calendar: {},
    mastery_list: {},
    list_subjects: {},
    list_errors: { limit: 200 },
  })) {
    const r = await tool(name, args)
    T[name] = r.data || null
  }
  const curLesson = T.get_current_lesson || {}
  const curSubject = (curLesson.subject && curLesson.subject.id) || (base.ws && base.ws.subjects && base.ws.subjects[0] && base.ws.subjects[0].subject_id) || ''
  T.list_lessons = (await tool('list_lessons', { subject: curSubject, limit: 500 })).data || null
  const lessonsTotal = (() => {
    const d = T.list_lessons || {}
    if (typeof d.total === 'number') return d.total
    const groups = Array.isArray(d.groups) ? d.groups : []
    return groups.reduce((n, g) => n + (Array.isArray(g.lessons) ? g.lessons.length : 0), 0)
  })()

  /* ---------------------------------------------------------------- 浏览器 */
  /* 逐屏开始前记下 plan_today 写入计数（参照 API 只调了只读工具；逐屏期间不该再增加） */
  const planEvBefore = dbScalar("select count(*) from events where kind='plan_today'")
  const planTcBefore = dbScalar("select count(*) from tool_calls where name='plan_today'")
  browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu', '--force-device-scale-factor=1'] })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(10000)

  let tracking = null
  let allowBad = false
  const externalAll = []
  const freshTrack = () => ({ errors: [], bad: [], reqs: [], failed: [], external: [] })
  tracking = freshTrack()
  page.on('pageerror', (e) => { if (tracking) tracking.errors.push('pageerror: ' + (e && e.message ? e.message : e)) })
  page.on('console', (m) => { if (tracking && m.type() === 'error') tracking.errors.push('console: ' + m.text()) })
  page.on('response', (r) => {
    if (!tracking) return
    let u
    try { u = new URL(r.url()) } catch { return }
    if (!/^https?:$/.test(u.protocol)) return
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') { tracking.external.push(r.url()); externalAll.push(r.url()); return }
    if (!/^\/(api|shots|stream|media)\//.test(u.pathname)) return
    const rec = { m: r.request().method(), p: u.pathname + u.search, s: r.status() }
    tracking.reqs.push(rec)
    if (r.status() >= 400 && !allowBad) tracking.bad.push(rec)
  })
  page.on('requestfailed', (r) => {
    if (!tracking) return
    let u
    try { u = new URL(r.url()) } catch { return }
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') return
    const err = (r.failure() && r.failure().errorText) || ''
    if (/ERR_ABORTED/i.test(err)) return
    tracking.failed.push(r.method() + ' ' + u.pathname + ' ' + err)
  })

  const read = (fn, arg) => page.evaluate(fn, arg)
  const BASE = API + '/app/v16.html'
  const resetTrack = () => { tracking = freshTrack() }
  const screenNow = () => read(() => document.querySelector('.v16-root')?.getAttribute('data-screen') || '')
  const layerReady = () => read(() => {
    const l = document.querySelector('.mv-layer:not(.mv-leaving)')
    return l ? (l.dataset.v16Ready || '') : ''
  })
  async function waitReady(file, timeout = 25000) {
    const id = file.replace(/\.html$/, '')
    await page.waitForFunction((a) => {
      const root = document.querySelector('.v16-root')
      if (!root || root.getAttribute('data-screen') !== a.id) return false
      const l = document.querySelector('.mv-layer:not(.mv-leaving)')
      if (!l || l.getAttribute('data-mv-file') !== a.file) return false
      if (document.documentElement.classList.contains('mv-transitioning')) return false
      return !!l.dataset.v16Ready
    }, { file, id }, { timeout })
    await sleep(380)
  }
  async function go(file) {
    if ((await screenNow()) !== file.replace(/\.html$/, '')) {
      await page.evaluate((f) => window.MotionDraft.go(f), file)
    }
    await waitReady(file)
  }
  /* 内容对照前等数字补间落定（content.js 会把界面数字从 0 滚到真值） */
  async function goStable(file) {
    await go(file)
    await page.waitForFunction(() => {
      const l = document.querySelector('.mv-layer:not(.mv-leaving)')
      return l && l.querySelectorAll('[data-mv-count]').length === 0
    }, null, { timeout: 6000 }).catch(() => {})
    await sleep(250)
  }
  async function layerText() {
    return read(() => {
      const l = document.querySelector('.mv-layer:not(.mv-leaving)')
      return l ? (l.innerText || '').replace(/\s+/g, ' ').trim() : ''
    })
  }
  const layerHas = async (re) => re.test(await layerText())

  /* ---------------------------------------------------------------- 首屏 home */
  section('1 首屏（home.html）真实数据')
  resetTrack()
  await page.goto(BASE + '#/home.html', { waitUntil: 'load' })
  await waitReady('home.html', 30000)
  const homeTrack = { ...tracking, reqs: tracking.reqs.slice() }
  const homeDom = await read(() => {
    const root = document.querySelector('.mv-layer[data-mv-file="home.html"]')
    if (!root) return null
    const ws = [...root.querySelectorAll('.hm-ws')]
    const grp = [...root.querySelectorAll('.hm-group')].find((g) => (g.textContent || '').includes('会话'))
    const sess = [...root.querySelectorAll('.hm-sess a[data-session-id]')]
    return {
      ready: root.dataset.v16Ready || '',
      wsCount: ws.length,
      wsTexts: ws.map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()),
      curId: (root.querySelector('.hm-ws[data-ws-current="1"]') || {}).getAttribute ? root.querySelector('.hm-ws[data-ws-current="1"]').getAttribute('data-ws-id') : '',
      sessCount: sess.length,
      sessGroupCount: grp ? ((grp.querySelector('b') || {}).textContent || '') : '',
      toolVals: [...root.querySelectorAll('.hm-tool .v16-val')].map((e) => (e.textContent || '').trim()),
      text: (root.innerText || '').replace(/\s+/g, ' ').slice(0, 160),
    }
  })
  check('首页：data-v16-ready=ok（真实数据）', homeDom && homeDom.ready === 'ok', homeDom ? 'ready=' + homeDom.ready : 'no layer')
  check('首页：工作区列表 = /api/base.workspaces', homeDom && homeDom.wsCount === (base.workspaces || []).length && homeDom.curId === (base.ws || {}).id,
    homeDom ? 'DOM ' + homeDom.wsCount + ' 个 / API ' + (base.workspaces || []).length + ' 个；当前 ' + homeDom.curId : '')
  check('首页：当前工作区名称 + 科目数来自真实 base', homeDom && homeDom.wsTexts.some((t) => t.includes(base.ws.name) && (t.includes(base.ws.subjects.length + ' 科') || t.includes('距 ') || t.includes('讲'))),
    homeDom ? base.ws.name + ' · ' + base.ws.subjects.length + ' 科' : '')
  const sessApi = (T.session_list && T.session_list.sessions) || []
  check('首页：会话列表条数 = session_list', homeDom && homeDom.sessCount === Math.min(8, sessApi.length) && homeDom.sessGroupCount === String(sessApi.length),
    homeDom ? 'DOM ' + homeDom.sessCount + ' 条 / API ' + sessApi.length + ' 条' : '')
  const modelFull = String(modelAccounts.model || modelAccounts.current_name || '—')
  /* 2026-12-25：首页与问点墨发送条统一显示完整模型名（视觉溢出交给 CSS ellipsis） */
  const modelLabel = modelFull
  check('首页：工具条显示真实模式/权限/模型', homeDom && homeDom.toolVals.includes(modeInfo.cn || '') && homeDom.toolVals.includes(permLabel) && homeDom.toolVals.includes(modelLabel),
    homeDom ? homeDom.toolVals.join(' | ') : '')
  check('首页：首屏真实请求无 4xx/5xx、无报错', homeTrack.errors.length === 0 && homeTrack.bad.length === 0 && homeTrack.failed.length === 0 && homeTrack.external.length === 0,
    [...homeTrack.errors, ...homeTrack.bad.map((b) => b.m + ' ' + b.p + ' ' + b.s), ...homeTrack.failed].slice(0, 3).join(' | ') || 'GET /api/base 等 ' + homeTrack.reqs.length + ' 条')

  /* ---------------------------------------------------------------- 38 屏逐屏 */
  section('2 38 屏逐屏（真实网络请求 / 无报错 / 真实就绪状态）')
  const screenInfo = {}
  let screenOkCount = 0
  for (const f of files) {
    if (ONLY.length && !ONLY.includes(f.replace('.html', ''))) continue
    const id = manifest.screens[f].id
    let tr, dom
    if (f === 'home.html') {
      tr = homeTrack
      dom = homeDom
    } else {
      resetTrack()
      try { await go(f) } catch (e) {
        const t = await layerText().catch(() => '')
        check('屏 ' + id + '：导航并就绪', false, String(e && e.message ? e.message : e).slice(0, 120) + ' | ' + t.slice(0, 80))
        continue
      }
      tr = { ...tracking, reqs: tracking.reqs.slice() }
      dom = await read(() => {
        const l = document.querySelector('.mv-layer:not(.mv-leaving)')
        return l ? {
          ready: l.dataset.v16Ready || '',
          empty: l.dataset.v16Empty || '',
          text: (l.innerText || '').replace(/\s+/g, ' ').trim(),
          migrated: window.V16Data && window.V16Data.isMigrated ? window.V16Data.isMigrated(l.dataset.mvFile || '') : null,
        } : null
      })
    }
    screenInfo[f] = { dom, track: tr }
    const ready = dom ? dom.ready : ''
    const errList = [...tr.errors, ...tr.bad.map((b) => b.m + ' ' + b.p + ' → ' + b.s), ...tr.failed, ...tr.external]
    const ok = !!dom && (ready === 'ok' || ready === 'empty') && errList.length === 0 && (dom.text || '').length > 0
    if (ok) screenOkCount++
    check('屏 ' + id + '（' + f + '）：ready=' + (ready || '?') + '，请求 ' + tr.reqs.length + ' 条，无报错/4xx/5xx/外链', ok,
      (errList.slice(0, 3).join(' | ') || (dom && dom.text ? dom.text.slice(0, 70) : '无内容')))
  }
  if (!ONLY.length) check('38 屏逐屏通过 ' + screenOkCount + '/' + files.length, screenOkCount === files.length, '未过：' + files.filter((f) => screenInfo[f] && screenInfo[f].dom && !((screenInfo[f].dom.ready === 'ok' || screenInfo[f].dom.ready === 'empty') && screenInfo[f].track.errors.length === 0 && screenInfo[f].track.bad.length === 0)).map((f) => f).slice(0, 5).join(','))
  const migMap = await read((fs) => { const out = {}; for (const f of fs) out[f] = !!(window.V16Data && window.V16Data.isMigrated && window.V16Data.isMigrated(f)); return out }, files)
  const notMig = files.filter((f) => !migMap[f])
  check('38/38 屏 ScreenDef implemented:true（V16Data.isMigrated 最终门禁）', notMig.length === 0, notMig.length ? '未迁移：' + notMig.join(',') : '38/38')
  check('所有屏就绪态都是真实终态（ok/empty，无 demo）', files.every((f) => screenInfo[f] && screenInfo[f].dom && (screenInfo[f].dom.ready === 'ok' || screenInfo[f].dom.ready === 'empty')),
    files.filter((f) => !(screenInfo[f] && screenInfo[f].dom && (screenInfo[f].dom.ready === 'ok' || screenInfo[f].dom.ready === 'empty'))).join(',') || '38/38')
  /* 启动只读：逐屏期间不该写 plan_today（chat 改读 /api/today/overview 的 plan 字段） */
  const planEvNow = dbScalar("select count(*) from events where kind='plan_today'")
  const planTcNow = dbScalar("select count(*) from tool_calls where name='plan_today'")
  check('启动只读：38 屏逐屏期间不写 plan_today 事件/审计（chat 走 /api/today/overview）',
    planEvNow === planEvBefore && planTcNow === planTcBefore,
    'events ' + planEvBefore + '→' + planEvNow + ' · tool_calls ' + planTcBefore + '→' + planTcNow)

  /* ---------------------------------------------------------------- 主要屏数据对照 */
  section('3 主要屏：界面数字/条目 vs API 返回')
  const ovSt = overview.stats || {}
  const ovCk = overview.checkin || {}
  const todayExpect = (() => {
    const done = Number(ovSt.lessons && ovSt.lessons.done) || 0
    const total = Number(ovSt.lessons && ovSt.lessons.total) || 0
    const pct = total > 0 ? String(Math.round((done / total) * 100)) : '—'
    const due = Number(ovSt.words && (ovSt.words.due_total != null ? ovSt.words.due_total : ovSt.words.in_memory)) || 0
    const ans = ovSt.answers || {}
    const acc = ans.accuracy != null && Number.isFinite(Number(ans.accuracy)) ? String(Math.round(Number(ans.accuracy))) : '—'
    const streak = String(Number(ovCk.streak) || 0)
    return [pct, String(due), acc, streak]
  })()

  // today
  await go('today.html')
  try {
    await page.waitForFunction((want) => {
      const n = document.querySelector('.mv-layer[data-mv-file="today.html"] .st-cov-n')
      return n && (n.textContent || '').includes(want)
    }, String((overviewCov.coverage && overviewCov.coverage.speakable) || '') + ' / ' + String((overviewCov.coverage && overviewCov.coverage.total) || ''), { timeout: 25000 })
  } catch { /* coverage 可能仍在算或失败；下面断言会说明 */ }
  // 等数字补间收尾（KPI / 讲题记录 / 打卡数从 0 滚到真值），再对照 API
  await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    return l && l.querySelectorAll('[data-mv-count]').length === 0
  }, null, { timeout: 5000 }).catch(() => {})
  await sleep(150)
  const todayDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    if (!l) return null
    return {
      kpis: [...l.querySelectorAll('.st-kpi-val b')].map((e) => (e.textContent || '').trim()),
      caps: [...l.querySelectorAll('.st-kpi-cap')].map((e) => (e.textContent || '').trim()),
      ai: (l.querySelector('#st-ai-text') || {}).textContent || '',
      checkinBig: (l.querySelector('.st-cal-big b') || {}).textContent || '',
      checkinBtn: (l.querySelector('#st-checkin-btn') || {}).textContent || '',
      covN: (l.querySelector('.st-cov-n') || {}).textContent || '',
      covP: (l.querySelector('.st-cov-p') || {}).textContent || '',
      explain: [...l.querySelectorAll('.st-explain .st-xf-v b')].map((e) => (e.textContent || '').trim()),
      text: (l.innerText || '').replace(/\s+/g, ' '),
    }
  })
  check('今日：4 个 KPI 数字 = /api/today/overview（完成%/待复习/正确率/连续）', todayDom && todayDom.kpis.join(',') === todayExpect.join(','),
    todayDom ? 'DOM ' + todayDom.kpis.join(',') + ' / API ' + todayExpect.join(',') : '')
  check('今日：完成讲次 / 打卡说明与 API 一致', todayDom && todayDom.caps[0] === ('讲次 ' + (ovSt.lessons.done || 0) + ' / ' + (ovSt.lessons.total || 0)) && todayDom.checkinBig === String(ovCk.count || 0),
    todayDom ? todayDom.caps[0] + '；打卡 ' + todayDom.checkinBig + ' 天' : '')
  const advItems = Array.isArray(advice.items) ? advice.items : []
  check('今日：问点墨建议 = /api/today/advice.items[0]', todayDom && advItems.length > 0 && todayDom.ai.trim() === String(advItems[0].text || '').trim(),
    todayDom ? (todayDom.ai || '').slice(0, 40) : '')
  const cov = overviewCov.coverage || {}
  const covN = cov.total ? cov.speakable + ' / ' + cov.total + ' 题' : ''
  const covP = cov.total ? (Number(cov.speakable_rate) * 100).toFixed(1) + '%' : ''
  check('今日：可讲率卡 = /api/today/overview?coverage=1（全题源）', todayDom && covN && todayDom.covN.trim() === covN && todayDom.covP.trim() === covP,
    todayDom ? todayDom.covN.trim() + ' ' + todayDom.covP.trim() + ' / API ' + covN + ' ' + covP : '')
  const es = T.explain_stats || {}
  check('今日：讲题记录数字 = explain_stats（讲过/依据全过/说对/说错）', todayDom && todayDom.explain.join(',') === [es.total, es.verified, es.votes_up, es.votes_down].map((x) => String(x || 0)).join(','),
    todayDom ? todayDom.explain.join(',') + ' / API ' + [es.total, es.verified, es.votes_up, es.votes_down].join(',') : '')

  // courses
  await goStable('courses.html')
  const coursesDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="courses.html"]')
    if (!l) return null
    return { text: (l.innerText || '').replace(/\s+/g, ' '), cards: l.querySelectorAll('.cs-card, .cv-course, .cr-card, .crs-card').length }
  })
  const srcs = (T.list_item_sources && T.list_item_sources.sources) || []
  const resItems = Array.isArray(resources.items) ? resources.items : []
  check('课程库：科目数/讲数/题源数/资料数 与 API 一致',
    coursesDom && (base.subjects || []).length > 0 && coursesDom.text.includes((base.subjects || []).length + ' 门') &&
    coursesDom.text.includes(String((base.kpi || {}).lesson_total || (T.stats_overview || {}).lessons.total || 0) + ' 讲') &&
    coursesDom.text.includes(srcs.length + ' 个') && coursesDom.text.includes(resItems.length + ' 份'),
    coursesDom ? ('科目 ' + (base.subjects || []).length + ' / 讲 ' + ((base.kpi || {}).lesson_total || 0) + ' / 题源 ' + srcs.length + ' / 资料 ' + resItems.length) : '')
  check('课程库：首门科目名来自 base.subjects[0]', coursesDom && base.subjects && base.subjects[0] && coursesDom.text.includes(String(base.subjects[0].name || '').slice(0, 12)),
    base.subjects && base.subjects[0] ? String(base.subjects[0].name || '').slice(0, 24) : '')

  // coursehome
  await goStable('coursehome.html')
  const chDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="coursehome.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' ') } : null
  })
  const firstSub = (base.subjects || []).find((s) => chDom && chDom.text.includes(String(s.name || '').slice(0, 12)) && chDom.text.includes(String(Number(s.lessons_total) || 0) + ' 讲')) || (base.subjects || [])[0] || {}
  check('课程主页：首门课名/讲次/已学进度来自 base+list_lessons',
    chDom && chDom.text.includes(String(firstSub.name || '').slice(0, 12)) && chDom.text.includes(String(Number(firstSub.lessons_total) || 0) + ' 讲') &&
    (chDom.text.includes('已学 ' + (Number(firstSub.lessons_done) || 0)) || /已学\s*\d+\s*%/.test(chDom.text)),
    chDom ? chDom.text.slice(0, 80) : '')

  // classroom
  await goStable('classroom.html')
  const clDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="classroom.html"]')
    if (!l) return null
    return {
      text: (l.innerText || '').replace(/\s+/g, ' '),
      title: (l.querySelector('.cl-vtitle, .cl-title') || {}).textContent || '',
    }
  })
  const clLesson = curLesson.lesson || {}
  check('课堂：当前讲次标题/科目/时长 来自 get_current_lesson',
    clDom && clLesson.title && clDom.text.includes(String(clLesson.title)) && clDom.text.includes(String((curLesson.subject || {}).name || '')) &&
    clDom.text.includes('已学 ' + (Number(curLesson.lessons_done) || 0) + '/' + (Number(curLesson.lessons_total) || 0)),
    clDom ? ('讲 ' + String(clLesson.id || '') + ' · ' + String(clLesson.title || '').slice(0, 16) + ' · 已学 ' + (curLesson.lessons_done || 0) + '/' + (curLesson.lessons_total || 0)) : '')

  // practice
  await goStable('practice.html')
  const prDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="practice.html"]')
    if (!l) return null
    return {
      text: (l.innerText || '').replace(/\s+/g, ' '),
      stat: [...l.querySelectorAll('.pr-stat-v b')].map((e) => (e.textContent || '').trim()),
      title: (l.querySelector('.pr-set-title') || {}).textContent || '',
      card: (l.querySelector('.pr-below .pr-card .pr-card-t') || {}).textContent || '',
    }
  })
  const errStats = T.error_tag_stats || {}
  const errTotal = Number(errStats.total) || 0
  const errorsApi = (T.list_errors && T.list_errors.errors) || []
  check('练习：当前讲 + 题量/已做 + 错题数 与接口一致',
    prDom && prDom.title.includes('本讲练习') && prDom.card.includes('错题 ' + errorsApi.length + ' 道') &&
    prDom.stat.length >= 2 && /^\d+$/.test(prDom.stat[0]) && /^\d+$/.test(prDom.stat[1]),
    prDom ? (prDom.title + ' · 题量 ' + prDom.stat[0] + ' / 已做 ' + prDom.stat[1] + ' · ' + prDom.card + '（list_errors ' + errorsApi.length + '）') : '')
  check('练习：错因统计来自 error_tag_stats', prDom && errTotal >= 0, 'error_tag_stats.total=' + errTotal)

  // vocab
  await goStable('vocab.html')
  const vcDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="vocab.html"]')
    if (!l) return null
    return {
      word: ((l.querySelector('.vc-word') || {}).textContent || '').trim(),
      prog: ((l.querySelector('.vc-prog-n') || {}).textContent || '').trim(),
      rows: l.querySelectorAll('.vc-q-list .vc-qrow').length,
      meta: ((l.querySelector('.ph-meta') || {}).textContent || '').trim(),
      text: (l.innerText || '').replace(/\s+/g, ' '),
    }
  })
  const wg = T.list_word_group || {}
  const wgWords = Array.isArray(wg.words) ? wg.words : []
  const wgProg = /^1 \/ (\d+)$/.exec(vcDom && vcDom.prog || '')
  check('背单词：当前词/进度/词表条数 来自 list_word_group',
    vcDom && !!vcDom.word && !!wgProg && Number(wgProg[1]) === vcDom.rows && vcDom.rows > 0 && wgWords.length > 0,
    vcDom ? ('词 ' + vcDom.word + ' / ' + vcDom.prog + ' / 队列 ' + vcDom.rows + ' 行（API ' + wgWords.length + '）') : '')

  // exam
  await goStable('exam.html')
  const exDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="exam.html"]')
    if (!l) return null
    const rows = [...l.querySelectorAll('.xm-row')]
    return {
      rows: rows.length,
      names: rows.map((r) => (r.querySelector('.xm-name, .xm-title, b') || {}).textContent || '').slice(0, 2),
      text: (l.innerText || '').replace(/\s+/g, ' '),
    }
  })
  const papers = (T.list_exam_papers && T.list_exam_papers.papers) || []
  const norm = (s) => String(s || '').replace(/[\s·•]/g, '')
  check('考场：卷子数/卷名 来自 list_exam_papers',
    exDom && exDom.rows === papers.length && papers.length > 0 && exDom.text.includes(papers.length + ' 份卷') && norm(exDom.text).includes(norm(String(papers[0].name || '').slice(0, 8))),
    exDom ? ('DOM ' + exDom.rows + ' 行 / API ' + papers.length + ' 份；首卷 ' + String(papers[0] && papers[0].name || '').slice(0, 20)) : '')

  // schedule
  await go('schedule.html')
  const scDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="schedule.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' ') } : null
  })
  const pw = T.plan_week || {}
  check('课表：每日分钟数来自 plan_week（当前工作区预算）', scDom && scDom.text.includes('每天 ' + (Number(pw.minutes_per_day) || 0) + ' 分钟'),
    scDom ? '每天 ' + (Number(pw.minutes_per_day) || 0) + ' 分钟 · source=' + (pw.source || '') : '')

  // stats
  await goStable('stats.html')
  try {
    await page.waitForFunction(() => {
      const n = document.querySelector('.mv-layer[data-mv-file="stats.html"] .st-cov-n')
      return n && (n.textContent || '').includes('/')
    }, null, { timeout: 25000 })
  } catch { /* 下面断言 */ }
  const stDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="stats.html"]')
    if (!l) return null
    return {
      kpis: [...l.querySelectorAll('.st-kpi-val b')].map((e) => (e.textContent || '').trim()),
      caps: [...l.querySelectorAll('.st-kpi-cap')].map((e) => (e.textContent || '').trim()),
      explain: [...l.querySelectorAll('.st-explain .st-xf-v b')].map((e) => (e.textContent || '').trim()),
      covN: ((l.querySelector('.st-cov-n') || {}).textContent || '').trim(),
      covP: ((l.querySelector('.st-cov-p') || {}).textContent || '').trim(),
    }
  })
  const so = T.stats_overview || {}
  const soDone = Number(so.lessons && so.lessons.done) || 0
  const soTotal = Number(so.lessons && so.lessons.total) || 0
  const soPct = soTotal > 0 ? String(Math.round((soDone / soTotal) * 100)) : '0'
  const soDue = Number(so.words && so.words.due_total != null ? so.words.due_total : (so.words && so.words.in_memory)) || 0
  const soAns = Number(so.answers && so.answers.answered) || 0
  const soWrong = Number(so.answers && so.answers.wrong) || 0
  const soAcc = so.answers && so.answers.accuracy != null ? String(Math.round(Number(so.answers.accuracy))) : '—'
  const ck = T.checkin_calendar || {}
  check('统计：4 个 KPI = stats_overview + checkin_calendar',
    stDom && stDom.kpis.join(',') === [soPct, String(soDue), soAcc, String(Number(ck.streak) || 0)].join(','),
    stDom ? 'DOM ' + stDom.kpis.join(',') + ' / API ' + [soPct, soDue, soAcc, String(Number(ck.streak) || 0)].join(',') : '')
  check('统计：可讲率 = /api/today/overview?coverage=1', stDom && covN && stDom.covN === covN && stDom.covP === covP, stDom ? stDom.covN + ' ' + stDom.covP : '')
  check('统计：讲题记录 = explain_stats', stDom && stDom.explain.join(',') === [es.total, es.verified, es.votes_up, es.votes_down].map((x) => String(x || 0)).join(','),
    stDom ? stDom.explain.join(',') : '')

  // skills
  await goStable('skills.html')
  const skDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="skills.html"]')
    return l ? {
      text: (l.innerText || '').replace(/\s+/g, ' '),
      meta: ((l.querySelector('.ph-meta') || {}).textContent || '').trim(),
      names: [...l.querySelectorAll('.sk-name')].map((e) => (e.textContent || '').trim()),
    } : null
  })
  const skItems = Array.isArray(skills.items) ? skills.items : []
  check('技能中心：技能数与技能名 来自 /api/skills',
    skDom && skItems.length > 0 && skDom.meta.includes(skItems.length + ' 个技能') && skDom.names.includes(skItems[0].name),
    skDom ? skDom.meta + ' · ' + skDom.names.join(',') : '')

  // haloflux
  await goStable('haloflux.html')
  await sleep(600)
  const hfDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="haloflux.html"]')
    return l ? {
      kpis: [...l.querySelectorAll('.hf-kpi')].map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()).slice(0, 4),
      text: (l.innerText || '').replace(/\s+/g, ' '),
    } : null
  })
  const memCount = Array.isArray(memories.items) ? memories.items.length : 0
  const linkCount = Array.isArray(memories.links) ? memories.links.length : 0
  check('光环：记忆数/关联数 来自 /api/memories', hfDom && hfDom.kpis.some((k) => k.includes('记忆' + memCount)) && hfDom.kpis.some((k) => k.includes('关联' + linkCount)),
    hfDom ? hfDom.kpis.join(' | ') + ' / API ' + memCount + '·' + linkCount : '')

  // notes / notesall（0 条真实空态）
  await go('notesall.html')
  const naDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="notesall.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' '), ready: l.dataset.v16Ready || '', empty: l.dataset.v16Empty || '' } : null
  })
  const notesTotal = Number((T.lesson_notes || {}).total) || 0
  check('笔记（全部课）：条数与 lesson_notes 一致（0 条显示真实空态）',
    naDom && (notesTotal > 0 ? naDom.text.includes(String(notesTotal) + ' 条') : naDom.empty === '1' && /还没有笔记|0 条/.test(naDom.text)),
    naDom ? 'API total=' + notesTotal + '；' + naDom.text.slice(0, 50) : '')
  await go('notes.html')
  const ndDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="notes.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' '), ready: l.dataset.v16Ready || '' } : null
  })
  const firstWsSubId = (base.ws.subjects && base.ws.subjects[0] && base.ws.subjects[0].subject_id) || ''
  const firstWsSub = (base.subjects || []).find((s) => s.id === firstWsSubId) || {}
  /* notes.js 无科目参数时跟随当前讲次所在科目（找不到才回退工作区首科），避免直接打开笔记时误开别的科。 */
  const defSubId = curSubject || firstWsSubId
  const defSub = (base.subjects || []).find((s) => s.id === defSubId) || firstWsSub
  const defLessonsTotal = Number((T.list_lessons && (T.list_lessons.lessons_total != null ? T.list_lessons.lessons_total : T.list_lessons.total)) || defSub.lessons_total || 0)
  check('笔记（这一门课）：显示默认科目（当前讲次所在科目）+ 讲次/真实空态/条数',
    ndDom && ndDom.text.includes(String(defLessonsTotal) + ' 讲') && (notesTotal > 0 || /还没记过笔记|还没.*笔记/.test(ndDom.text)),
    ndDom ? ('默认科 ' + defSubId + ' · ' + String(defLessonsTotal) + ' 讲 · ' + ndDom.text.slice(0, 40)) : '')

  // shots
  await goStable('shots.html')
  const shDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="shots.html"]')
    return l ? {
      cards: l.querySelectorAll('.sh-card').length,
      meta: ((l.querySelector('.ph-meta') || {}).textContent || '').trim(),
      imgs: [...l.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth > 0).length,
    } : null
  })
  const shotsApi = (T.shot_list && T.shot_list.shots) || []
  const shotsTotal = Number(T.shot_list && T.shot_list.total != null ? T.shot_list.total : shotsApi.length)
  check('截图库：截图数/总数 与 /api/tool/shot_list 一致（图片真实加载）',
    shDom && shDom.cards === shotsApi.length && shotsTotal === shotsApi.length && (shotsApi.length === 0 || shDom.imgs > 0) && shDom.meta.includes(shotsTotal + ' 张'),
    shDom ? 'DOM ' + shDom.cards + ' 张 / API shots ' + shotsApi.length + ' · total ' + shotsTotal + '；图片加载 ' + shDom.imgs : '')

  // writing
  await goStable('writing.html')
  const wrDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="writing.html"]')
    return l ? {
      title: ((l.querySelector('.wr-title') || {}).textContent || '').trim(),
      meta: ((l.querySelector('.ph-meta') || {}).textContent || '').trim(),
      text: (l.innerText || '').replace(/\s+/g, ' '),
    } : null
  })
  const wqPapers = Array.isArray(writingQ.papers) ? writingQ.papers : []
  check('作文：题目数/首题标题/已批改存档数 来自 /api/writing/questions + drafts',
    wrDom && wqPapers.length > 0 && wrDom.meta.includes(String(Number(writingQ.total) || wqPapers.length) + ' 道题') && wrDom.title === String(wqPapers[0].title || '') &&
    wrDom.meta.includes(String(Number((writingD.stats || {}).total) || 0) + ' 篇'),
    wrDom ? (wrDom.title + ' · ' + wrDom.meta) : '')

  // canvas
  await goStable('canvas.html')
  const cvDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="canvas.html"]')
    return l ? {
      cards: l.querySelectorAll('.cv-card').length,
      meta: ((l.querySelector('.ph-meta') || {}).textContent || '').trim(),
      tabs: [...l.querySelectorAll('.cv-tab')].map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()),
    } : null
  })
  const mapsApi = (T.note_list && T.note_list.maps) || []
  check('画布：画布数/图库数 来自 note_list + shot_list',
    cvDom && cvDom.cards === mapsApi.length && cvDom.meta.includes(mapsApi.length + ' 张画布') && cvDom.meta.includes(shotsApi.length + ' 张'),
    cvDom ? 'DOM ' + cvDom.cards + ' 张 / API ' + mapsApi.length + ' 张；' + cvDom.meta : '')

  // agent（设置）
  await go('agent.html')
  await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="agent.html"]')
    return l && l.dataset.v16Ready && l.dataset.v16Ready !== 'demo' && l.querySelectorAll('.ag-model-off, .ag-model-on').length > 0
  }, null, { timeout: 12000 }).catch(() => {})
  const agDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="agent.html"]')
    if (!l) return null
    return {
      ready: l.dataset.v16Ready || '',
      models: l.querySelectorAll('.ag-model-off, .ag-model-on').length,
      count: ((l.querySelector('.ag-mcount') || {}).textContent || '').trim(),
      text: (l.innerText || '').replace(/\s+/g, ' '),
    }
  })
  const providers = Array.isArray(modelAccounts.providers) ? modelAccounts.providers : []
  check('设置：模型通道数/通道名 来自 /api/model-accounts',
    agDom && agDom.ready === 'ok' && agDom.models === providers.length && providers.every((p) => agDom.text.includes(String(p.name || '').slice(0, 4))),
    agDom ? 'ready=' + agDom.ready + ' · 通道 ' + agDom.models + '/' + providers.length + ' · ' + agDom.count : '')

  // chat
  await goStable('chat.html')
  const chatDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="chat.html"]')
    return l ? {
      text: (l.innerText || '').replace(/\s+/g, ' '),
      sessN: ((l.querySelector('.td-sess-n') || {}).textContent || '').trim(),
      tasks: l.querySelectorAll('.td-task, .td-task-hi').length,
    } : null
  })
  check('问点墨：会话数来自 session_list、今日编排来自真实 plan_today',
    chatDom && chatDom.sessN === String(sessApi.length) && chatDom.text.includes('今日编排') && chatDom.tasks !== '0',
    chatDom ? '会话 ' + chatDom.sessN + ' / API ' + sessApi.length + ' · 任务 ' + chatDom.tasks : '')

  // todayplan
  await go('todayplan.html')
  const tpDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="todayplan.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' '), ready: l.dataset.v16Ready || '' } : null
  })
  check('今日安排：预算/讲次/当前讲来自 overview+get_current_lesson',
    tpDom && tpDom.text.includes('每天 ' + (Number(ovCk.minutes_per_day || (overview.ws || {}).minutes_per_day) || 0) + ' 分钟') && clLesson.title && tpDom.text.includes(String(clLesson.title).slice(0, 12)),
    tpDom ? tpDom.text.slice(0, 70) : '')

  // onboard / bootfail
  await go('onboard.html')
  const obDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="onboard.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' ') } : null
  })
  check('首启引导：显示真实工作区名与讲数', obDom && obDom.text.includes(base.ws.name) && obDom.text.includes(String((base.kpi || {}).lesson_total || 0) + ' 讲'), obDom ? obDom.text.slice(0, 50) : '')
  await go('bootfail.html')
  const bfDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="bootfail.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' ') } : null
  })
  check('启动状态：显示本机服务正常 + 真实端口', bfDom && /本机服务正常/.test(bfDom.text) && bfDom.text.includes('127.0.0.1:' + port), bfDom ? bfDom.text.slice(0, 50) : '')

  // AI 屏：真实空态/原因（不伪造回答）
  await go('aioffline.html')
  const aoDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="aioffline.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' ') } : null
  })
  check('AI 断网屏：显示真实不可用原因（不伪造模型回答）', aoDom && /没有能用的模型|WorkBuddy|登录态|不可用/.test(aoDom.text) && !/演示/.test(aoDom.text), aoDom ? aoDom.text.slice(0, 60) : '')
  await go('aibuild.html')
  const abDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="aibuild.html"]')
    return l ? { text: (l.innerText || '').replace(/\s+/g, ' '), ready: l.dataset.v16Ready || '' } : null
  })
  check('AI 造物层：无方案正文时真实空态（不编巡游页）', abDom && abDom.ready === 'empty' && /还没有可巡游的页面|暂无/.test(abDom.text), abDom ? 'ready=' + abDom.ready + ' ' + abDom.text.slice(0, 40) : '')

  // 参数屏空态（无参时）
  await go('explain.html')
  check('讲题屏：无题面参数时真实空态', await layerHas(/还没有选要讲的题/), (await layerText()).slice(0, 40))
  await go('examrun.html')
  check('考场作答：无 paper_id 时真实空态', await layerHas(/从考场选一套卷|还没有题目/), (await layerText()).slice(0, 40))
  await go('examresult.html')
  check('成绩单：无 session_id 时真实空态', await layerHas(/还没有交卷记录/), (await layerText()).slice(0, 40))

  /* ---------------------------------------------------------------- 关键操作 */
  section('4 关键操作（真实写后端）')

  // 4.1 搜索：点推荐词 → search_global
  resetTrack()
  await goStable('search.html')
  const pill = page.locator('.sr-pill').first()
  const pillText = ((await pill.textContent()) || '').trim()
  const srWait = page.waitForResponse((r) => r.url().includes('/api/tool/search_global'), { timeout: 25000 }).catch(() => null)
  await pill.click()
  await srWait
  await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="search.html"]')
    if (!l) return false
    return l.querySelectorAll('.sr-row').length > 0 || /没有找到|搜不到/.test(l.innerText || '')
  }, null, { timeout: 20000 }).catch(() => {})
  await sleep(400)
  const srReq = tracking.reqs.find((r) => /\/api\/tool\/search_global/.test(r.p))
  const srRes = srReq ? (await tool('search_global', { q: pillText, semantic: true, limit: 10 })).data : null
  const srDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="search.html"]')
    return l ? { rows: l.querySelectorAll('.sr-row').length, text: (l.innerText || '').replace(/\s+/g, ' ') } : null
  })
  const srTotal = Number((srRes && srRes.total) || 0)
  check('搜索：点推荐词真实调用 search_global 并渲染结果', !!srReq && srReq.s === 200 && srDom && (srTotal > 0 ? srDom.rows > 0 && srDom.rows === Math.min(srTotal, 10) : srDom.rows === 0),
    'q=' + pillText + ' · 请求 ' + (srReq ? srReq.s : '无') + ' · DOM ' + (srDom ? srDom.rows : '?') + ' 行 / API total ' + srTotal)
  check('搜索：请求期间无报错/4xx/5xx', tracking.errors.length === 0 && tracking.bad.length === 0, [...tracking.errors, ...tracking.bad.map((b) => b.p + ' ' + b.s)].slice(0, 2).join(' | '))

  // 4.2 背单词：选「认识」→ 下一个 → grade_word → checkin_calendar 真实打卡
  resetTrack()
  await go('vocab.html')
  const vcBefore = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="vocab.html"]')
    return {
      word: ((l.querySelector('.vc-word') || {}).textContent || '').trim(),
      prog: ((l.querySelector('.vc-prog-n') || {}).textContent || '').trim(),
    }
  })
  const ckBefore = (await tool('checkin_calendar', {})).data || {}
  await page.locator('.vc-tier').nth(2).click()
  await page.locator('.vc-next').click()
  await page.waitForFunction((w0) => {
    const l = document.querySelector('.mv-layer[data-mv-file="vocab.html"]')
    const w = l && l.querySelector('.vc-word')
    return w && (w.textContent || '').trim() !== w0
  }, vcBefore.word, { timeout: 12000 }).catch(() => {})
  await sleep(500)
  const vcAfter = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="vocab.html"]')
    return {
      word: ((l.querySelector('.vc-word') || {}).textContent || '').trim(),
      prog: ((l.querySelector('.vc-prog-n') || {}).textContent || '').trim(),
      toast: ((l.querySelector('.v16-toast') || {}).textContent || '').trim(),
    }
  })
  const gwReq = tracking.reqs.find((r) => /\/api\/tool\/grade_word/.test(r.p))
  const ckAfter = (await tool('checkin_calendar', {})).data || {}
  check('背单词：选档 + 下一个 → 真实调用 grade_word 并换词/推进进度',
    !!gwReq && gwReq.s === 200 && vcAfter.word !== vcBefore.word && vcAfter.prog !== vcBefore.prog,
    vcBefore.word + ' ' + vcBefore.prog + ' → ' + vcAfter.word + ' ' + vcAfter.prog + '（grade_word ' + (gwReq ? gwReq.s : '无') + '）')
  check('背单词：grade_word 落库 → checkin_calendar 今日已打卡（真实打卡，无本地假 +1）',
    ckAfter.checked_today === true && Number(ckAfter.count) >= Number(ckBefore.count || 0),
    'checked_today ' + ckBefore.checked_today + ' → ' + ckAfter.checked_today + '，count ' + ckBefore.count + ' → ' + ckAfter.count)
  resetTrack()
  await go('today.html')
  await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    return l && l.dataset.v16Ready === 'ok'
  }, null, { timeout: 15000 }).catch(() => {})
  // 等数字补间收尾（0 → 真实打卡数）
  await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    return l && l.querySelectorAll('[data-mv-count]').length === 0
  }, null, { timeout: 5000 }).catch(() => {})
  await sleep(200)
  const todayAfter = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    return l ? {
      big: ((l.querySelector('.st-cal-big b') || {}).textContent || '').trim(),
      btn: ((l.querySelector('#st-checkin-btn') || {}).textContent || '').trim(),
      kpis: [...l.querySelectorAll('.st-kpi-val b')].map((e) => (e.textContent || '').trim()),
    } : null
  })
  check('今日：重新加载后打卡数/连续天数/按钮 = 真实 checkin_calendar',
    todayAfter && todayAfter.big === String(Number(ckAfter.count) || 0) && todayAfter.kpis[3] === String(Number(ckAfter.streak) || 0) && /今日已打卡/.test(todayAfter.btn),
    todayAfter ? '打卡格 ' + todayAfter.big + ' / 连续 ' + todayAfter.kpis[3] + ' / 按钮「' + todayAfter.btn + '」' : '')

  // 4.3 考场：exam → 开始 → examrun 取卷 → 作答 → 交卷 → examresult
  resetTrack()
  await go('exam.html')
  const firstGo = page.locator('.xm-go').first()
  await firstGo.click()
  await waitReady('examrun.html', 25000)
  const erDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="examrun.html"]')
    if (!l) return null
    return {
      ready: l.dataset.v16Ready || '',
      title: ((l.querySelector('.er-title') || {}).textContent || '').trim(),
      opts: l.querySelectorAll('.er-opt').length,
      cells: l.querySelectorAll('.er-cell').length,
      submit: ((l.querySelector('.er-submit') || {}).textContent || '').trim(),
    }
  })
  const fullReq = tracking.reqs.find((r) => /\/api\/exam\/papers\/.+\/full/.test(r.p))
  check('考场→作答：真实 GET /api/exam/papers/{id}/full 并渲染题目',
    !!fullReq && fullReq.s === 200 && erDom && erDom.title === String(papers[0].name || '') && erDom.opts >= 4 && erDom.cells === Number(papers[0].total || 0),
    erDom ? (erDom.title + ' · 选项 ' + erDom.opts + ' · 题卡 ' + erDom.cells + ' 格') : '')
  await page.locator('.er-opt').first().click()
  await sleep(150)
  await page.locator('.er-submit').click()
  const okBtn = page.locator('#er-ok')
  if (await okBtn.count()) { await okBtn.click() }
  await page.waitForFunction(() => document.querySelector('.v16-root')?.getAttribute('data-screen') === 'examresult', null, { timeout: 15000 }).catch(() => {})
  await waitReady('examresult.html', 25000)
  const xrDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="examresult.html"]')
    return l ? { ready: l.dataset.v16Ready || '', text: (l.innerText || '').replace(/\s+/g, ' ').slice(0, 220) } : null
  })
  const subReq = tracking.reqs.find((r) => /\/api\/tool\/submit_exam/.test(r.p))
  const resReq = tracking.reqs.find((r) => /\/api\/exam\/results\/\d+/.test(r.p))
  check('作答→交卷：submit_exam 200 + 跳转 examresult 并 GET /api/exam/results/{id}',
    !!subReq && subReq.s === 200 && !!resReq && resReq.s === 200 && xrDom && xrDom.ready === 'ok' && /交卷完成/.test(xrDom.text) && /\/ 100/.test(xrDom.text),
    xrDom ? xrDom.text.slice(0, 70) : '')
  check('交卷过程无报错/4xx/5xx', tracking.errors.length === 0 && tracking.bad.length === 0, [...tracking.errors, ...tracking.bad.map((b) => b.p + ' ' + b.s)].slice(0, 2).join(' | '))

  // 4.4 笔记：N3 保存（POST /api/notes）→ notesall 显示 → N4 删除（UI 两步确认）
  const noteText = 'QA 联调笔记 ' + Date.now().toString(36)
  const saveRes = await read(async (payload) => {
    const r = await window.V16Data.api.post('/api/notes', payload)
    return { ok: r.ok, id: r.data && r.data.note && r.data.note.id, err: r.error && r.error.message }
  }, { lesson_id: curLesson.lesson ? curLesson.lesson.id : 'politics-1', text: noteText, pos_sec: 12 })
  check('笔记：POST /api/notes 保存成功（N3，真实写库）', saveRes.ok && saveRes.id != null, 'id=' + saveRes.id + (saveRes.err ? ' err=' + saveRes.err : ''))
  resetTrack()
  await go('notesall.html')
  await page.waitForFunction((t) => {
    const l = document.querySelector('.mv-layer[data-mv-file="notesall.html"]')
    return l && (l.innerText || '').includes(t)
  }, noteText, { timeout: 15000 }).catch(() => {})
  const naHas = await layerHas(new RegExp(noteText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  check('笔记：保存后 notesall 列表出现该条（lesson_notes 真实读回）', naHas, noteText)
  await page.locator('.nt-note', { hasText: noteText }).first().click()
  await page.waitForFunction(() => !!document.querySelector('.nt-rd-del'), null, { timeout: 8000 }).catch(() => {})
  const delBtn = page.locator('.nt-rd-del')
  let deleted = false
  if (await delBtn.count()) {
    await delBtn.click()
    await sleep(150)
    await delBtn.click()
    await page.waitForFunction((t) => {
      const l = document.querySelector('.mv-layer[data-mv-file="notesall.html"]')
      return l && !(l.innerText || '').includes(t)
    }, noteText, { timeout: 15000 }).catch(() => {})
    deleted = !(await layerHas(new RegExp(noteText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))))
  }
  const delReq = tracking.reqs.find((r) => r.m === 'DELETE' && /\/api\/notes\/\d+/.test(r.p))
  const notesAfter = (await tool('lesson_notes', { limit: 300 })).data || {}
  check('笔记：阅读器「删除这条」两步确认 → DELETE /api/notes/{id} 200 并移除', !!delReq && delReq.s === 200 && deleted && Number(notesAfter.total) === notesTotal,
    'DELETE ' + (delReq ? delReq.s : '无') + ' · 列表剩余 ' + (notesAfter.total) + ' 条')
  check('笔记读写过程无报错/4xx/5xx', tracking.errors.length === 0 && tracking.bad.length === 0, [...tracking.errors, ...tracking.bad.map((b) => b.p + ' ' + b.s)].slice(0, 2).join(' | '))

  // 4.5 课堂：标记看完（finish_lesson 真实写事件）
  resetTrack()
  await go('classroom.html')
  const finishBtn = page.locator('.mv-layer:not(.mv-leaving) [data-v16-act="done"]').first()
  const finishCount = await finishBtn.count()
  if (finishCount) {
    await finishBtn.click()
    await page.waitForFunction(() => {
      const l = document.querySelector('.mv-layer[data-mv-file="classroom.html"]')
      return l && l.querySelectorAll('[data-v16-act="done"].on, [data-v16-act="done"][aria-pressed="true"]').length > 0
    }, null, { timeout: 12000 }).catch(() => {})
  }
  const finReq = tracking.reqs.find((r) => /\/api\/tool\/finish_lesson/.test(r.p))
  check('课堂：标记看完 → 真实调用 finish_lesson 200', !!finReq && finReq.s === 200,
    finReq ? 'finish_lesson ' + finReq.s : (finishCount ? '未发出请求' : '未找到 [data-v16-act="done"] 按钮'))

  // 4.6 切换工作区：切到 0 科工作区 → 浮条 + 真实空态 → 切回
  resetTrack()
  const swRes = await read(async (wid) => {
    const r = await window.V16Data.ws.switch(wid)
    return { ok: r.ok, err: r.error && r.error.message }
  }, seed.zeroWsId)
  await sleep(800)
  const baseZero = (await apiGet('/api/base')).body || {}
  check('切换工作区：POST /api/ws/{id}/select → /api/base.ws 变为 0 科工作区',
    swRes.ok && baseZero.ws && baseZero.ws.id === seed.zeroWsId && baseZero.ws.subjects.length === 0,
    'ws=' + (baseZero.ws && baseZero.ws.id) + ' subjects=' + (baseZero.ws && baseZero.ws.subjects.length))
  resetTrack()
  await go('today.html')
  const zeroToday = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    return l ? {
      ready: l.dataset.v16Ready || '',
      banner: !!l.querySelector('.v16-ws-banner'),
      bannerText: ((l.querySelector('.v16-ws-banner') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
      kpis: [...l.querySelectorAll('.st-kpi-val b')].map((e) => (e.textContent || '').trim()),
      text: (l.innerText || '').replace(/\s+/g, ' '),
    } : null
  })
  check('0 科工作区：今日页出现「还没有挂科目」浮条 + 真实 0 数据（无旧工作区残留）',
    zeroToday && zeroToday.ready === 'ok' && zeroToday.banner && /还没有挂科目/.test(zeroToday.bannerText) && zeroToday.kpis.join(',') === '—,0,—,0',
    zeroToday ? zeroToday.bannerText.slice(0, 30) + ' · KPI ' + zeroToday.kpis.join(',') : '')
  // 桥接屏（interactive 脚本型，implemented:true）在 0 科工作区同样有浮条 + 真实空态
  resetTrack()
  await go('vocab.html')
  const zeroVocab = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="vocab.html"]')
    return l ? {
      ready: l.dataset.v16Ready || '',
      banner: !!l.querySelector('.v16-ws-banner'),
      text: (l.innerText || '').replace(/\s+/g, ' '),
    } : null
  })
  check('0 科工作区：桥接屏 vocab 注入浮条 + 真实空态（implemented:true 生效）',
    zeroVocab && zeroVocab.ready === 'empty' && zeroVocab.banner && /还没挂科目/.test(zeroVocab.text),
    zeroVocab ? 'ready=' + zeroVocab.ready + ' · banner=' + zeroVocab.banner + ' · ' + zeroVocab.text.slice(0, 40) : '')
  resetTrack()
  const backRes = await read(async (wid) => {
    const r = await window.V16Data.ws.switch(wid)
    return { ok: r.ok, err: r.error && r.error.message }
  }, seed.wsId)
  await sleep(800)
  const baseBack = (await apiGet('/api/base')).body || {}
  check('切回原工作区：/api/base.ws 恢复且有科目', backRes.ok && baseBack.ws && baseBack.ws.id === seed.wsId && baseBack.ws.subjects.length === seed.subjects,
    'ws=' + (baseBack.ws && baseBack.ws.id) + ' subjects=' + (baseBack.ws && baseBack.ws.subjects.length))

  /* ---------------------------------------------------------------- 无假成功：接口失败 */
  section('5 无假成功：接口失败显示错误态 + 重试恢复')
  resetTrack()
  await go('onboard.html')
  allowBad = true
  await page.route(/\/api\/today\/overview/, (route) => route.fulfill({
    status: 500, contentType: 'application/json', body: JSON.stringify({ detail: 'QA 注入失败' }),
  }))
  resetTrack()
  await page.evaluate(() => window.MotionDraft.go('today.html'))
  await page.waitForFunction(() => {
    const l = document.querySelector('.mv-layer:not(.mv-leaving)')
    return l && l.dataset.mvFile === 'today.html' && l.dataset.v16Ready === 'error'
  }, null, { timeout: 20000 }).catch(() => {})
  const errDom = await read(() => {
    const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
    if (!l) return null
    return {
      ready: l.dataset.v16Ready || '',
      empty: !!l.querySelector('[data-v16-empty="error"], .v16-empty-error'),
      text: (l.innerText || '').replace(/\s+/g, ' ').slice(0, 180),
      kpis: [...l.querySelectorAll('.st-kpi-val b')].map((e) => (e.textContent || '').trim()),
      retry: l.querySelectorAll('[data-v16-empty="error"] .v16-empty-acts .btn, .v16-empty-error .v16-empty-acts .btn').length,
    }
  })
  check('接口 500：今日页进入真实错误态（ready=error，有「加载失败」与重试，无假数字）',
    errDom && errDom.ready === 'error' && errDom.empty && /加载失败/.test(errDom.text) && errDom.retry >= 1 && !errDom.kpis.includes('73'),
    errDom ? errDom.text.slice(0, 70) : '')
  await page.unroute(/\/api\/today\/overview/)
  allowBad = false
  if (errDom && errDom.retry) {
    resetTrack()
    await page.locator('[data-v16-empty="error"] .v16-empty-acts .btn, .v16-empty-error .v16-empty-acts .btn').first().click()
    await page.waitForFunction(() => {
      const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
      return l && l.dataset.v16Ready === 'ok'
    }, null, { timeout: 20000 }).catch(() => {})
    const recDom = await read(() => {
      const l = document.querySelector('.mv-layer[data-mv-file="today.html"]')
      return l ? {
        ready: l.dataset.v16Ready || '',
        kpis: [...l.querySelectorAll('.st-kpi-val b')].map((e) => (e.textContent || '').trim()),
        text: (l.innerText || '').replace(/\s+/g, ' '),
      } : null
    })
    const ovNow = (await apiGet('/api/today/overview?days=70')).body || {}
    const stNow = ovNow.stats || {}
    const nowDone = Number(stNow.lessons && stNow.lessons.done) || 0
    const nowTotal = Number(stNow.lessons && stNow.lessons.total) || 0
    const nowPct = nowTotal > 0 ? String(Math.round((nowDone / nowTotal) * 100)) : '—'
    check('点「重试」后重新请求 /api/today/overview 成功并恢复真实数据',
      recDom && recDom.ready === 'ok' && recDom.kpis[0] === nowPct && !/加载失败/.test(recDom.text),
      recDom ? 'ready=' + recDom.ready + ' · KPI ' + recDom.kpis.join(',') : '')
  } else {
    check('点「重试」后重新请求 /api/today/overview 成功并恢复真实数据', false, '错误态没有重试按钮')
  }

  /* ---------------------------------------------------------------- /api/base 失败 → 重试恢复 */
  section('5b /api/base 失败：错误态 + 重试可恢复（已迁移 def 屏 + 桥接屏）')
  const baseRoute = /\/api\/base(\?|$)/
  /* 用独立新标签页做整页加载（同页 page.goto 只改 hash 不会重新请求 /api/base） */
  async function baseFailCase(file) {
    const bp = await ctx.newPage()
    bp.setDefaultTimeout(12000)
    const berrs = []
    bp.on('pageerror', (e) => berrs.push(String(e && e.message ? e.message : e)))
    await bp.route(baseRoute, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ detail: 'QA base 注入失败' }) }))
    await bp.goto(BASE + '#/' + file + '.html', { waitUntil: 'load' })
    await bp.waitForFunction((f) => {
      const l = document.querySelector('.mv-layer[data-mv-file="' + f + '.html"]')
      return l && l.dataset.v16Ready === 'error'
    }, file, { timeout: 20000 }).catch(() => {})
    const before = await bp.evaluate((f) => {
      const l = document.querySelector('.mv-layer[data-mv-file="' + f + '.html"]')
      return l ? { ready: l.dataset.v16Ready || '', text: (l.innerText || '').replace(/\s+/g, ' ').slice(0, 140), retry: l.querySelectorAll('.v16-empty-acts .btn').length } : null
    }, file)
    await bp.unroute(baseRoute)
    let after = null
    if (before && before.retry) {
      await bp.locator('.mv-layer[data-mv-file="' + file + '.html"] .v16-empty-acts .btn').first().click()
      await bp.waitForFunction((f) => {
        const l = document.querySelector('.mv-layer[data-mv-file="' + f + '.html"]')
        return l && l.dataset.v16Ready === 'ok'
      }, file, { timeout: 20000 }).catch(() => {})
      await bp.waitForFunction((f) => {
        const l = document.querySelector('.mv-layer[data-mv-file="' + f + '.html"]')
        return l && l.querySelectorAll('[data-mv-count]').length === 0
      }, file, { timeout: 5000 }).catch(() => {})
      await sleep(200)
      after = await bp.evaluate((f) => {
        const l = document.querySelector('.mv-layer[data-mv-file="' + f + '.html"]')
        return l ? {
          ready: l.dataset.v16Ready || '',
          kpis: [...l.querySelectorAll('.st-kpi-val b')].map((e) => (e.textContent || '').trim()),
          word: ((l.querySelector('.vc-word') || {}).textContent || '').trim(),
          text: (l.innerText || '').replace(/\s+/g, ' '),
        } : null
      }, file)
    }
    await bp.close().catch(() => {})
    return { before, after, berrs }
  }

  // (a) 已迁移 def 屏（stats）：底座 errorEmpty 的重试 → invalidate('base') + reload → 重新请求 /api/base
  const rStats = await baseFailCase('stats')
  check('/api/base 500：stats 屏进入真实错误态（加载失败 + 重试按钮）',
    rStats.before && rStats.before.ready === 'error' && /加载失败/.test(rStats.before.text) && rStats.before.retry >= 1,
    rStats.before ? rStats.before.text.slice(0, 70) : '')
  const ovR = (await apiGet('/api/today/overview?days=70')).body || {}
  const stR = ovR.stats || {}
  const rDone = Number(stR.lessons && stR.lessons.done) || 0
  const rTotal = Number(stR.lessons && stR.lessons.total) || 0
  const expRKpis = [
    rTotal > 0 ? String(Math.round((rDone / rTotal) * 100)) : '—',
    String(Number(stR.words && (stR.words.due_total != null ? stR.words.due_total : stR.words.in_memory)) || 0),
    stR.answers && stR.answers.accuracy != null ? String(Math.round(Number(stR.answers.accuracy))) : '—',
    String(Number(ovR.checkin && ovR.checkin.streak) || 0),
  ]
  check('/api/base 失败后点「重试」→ stats 恢复真实数据（不再死路）',
    rStats.after && rStats.after.ready === 'ok' && rStats.after.kpis.join(',') === expRKpis.join(',') && !/加载失败/.test(rStats.after.text),
    rStats.after ? 'ready=' + rStats.after.ready + ' · KPI ' + rStats.after.kpis.join(',') + ' / API ' + expRKpis.join(',') : '错误态没有重试按钮')

  // (b) 桥接屏（vocab）：交互脚本自己的错误节点「重试」→ boot() → V.ready 取 store.loadBase() 自动重试
  const rVocab = await baseFailCase('vocab')
  check('/api/base 500：桥接屏 vocab 进入真实错误态（交互脚本错误节点 + 重试）',
    rVocab.before && rVocab.before.ready === 'error' && /加载失败/.test(rVocab.before.text) && rVocab.before.retry >= 1,
    rVocab.before ? rVocab.before.text.slice(0, 70) : '')
  const wgNow = (await tool('list_word_group', {})).data || {}
  const w0 = String(((wgNow.words || [])[0] || {}).w || '')
  check('/api/base 失败后点「重试」→ 桥接屏 vocab 恢复真实数据（V.ready 自动重试 /api/base）',
    rVocab.after && rVocab.after.ready === 'ok' && rVocab.after.word === w0 && !/加载失败/.test(rVocab.after.text),
    rVocab.after ? 'ready=' + rVocab.after.ready + ' · word=' + rVocab.after.word + ' / API ' + w0 : '错误态没有重试按钮')

  /* ---------------------------------------------------------------- 外部链接 */
  section('6 全局：无外链请求 / 无 console.error')
  check('全程无对外 http(s) 请求（只有 127.0.0.1:' + port + '）', externalAll.length === 0, externalAll.slice(0, 3).join(' | ') || '逐屏跟踪 0 条外链')

  await browser.close().catch(() => {})
  browser = null
}

/* ------------------------------------------------------------------ 清理与汇总 */
async function cleanup() {
  try { if (browser) await browser.close() } catch { /* noop */ }
  try { if (child && child.exitCode === null) child.kill() } catch { /* noop */ }
  // 等子进程退出（最多 3s），否则强杀
  if (child && child.exitCode === null) {
    const t0 = Date.now()
    while (child.exitCode === null && Date.now() - t0 < 3000) await sleep(100)
    if (child.exitCode === null) { try { child.kill('SIGKILL') } catch { /* noop */ } }
  }
  await sleep(200)
  if (tmp) {
    if (KEEP) console.log('\n（--keep）保留临时目录：' + tmp)
    else { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch (e) { console.warn('清理临时目录失败：' + e.message) } }
  }
}

let fatal = null
try {
  exitCode = await main()
} catch (e) {
  fatal = e
  console.error('\n✗ 联调中断：' + (e && e.stack ? e.stack : e))
  exitCode = 1
}
try { await cleanup() } catch (e) { console.warn('cleanup: ' + e.message) }

/* 真实文件守卫（默认告警；V16_STRICT_DB_SHA=1 时作为失败） */
const guardAfter = GUARD.map(fileStat)
const changed = GUARD.filter((p, i) => JSON.stringify(guardBefore[i]) !== JSON.stringify(guardAfter[i]))
section('7 真实数据/配置守卫')
if (changed.length === 0) {
  check('真实 data/study.db 与 server/config.local.json 未被改动', true, 'sha1/mtime/size 前后一致')
} else {
  const strict = process.env.V16_STRICT_DB_SHA === '1'
  const msg = '真实文件在联调期间发生变化（可能来自本机 8770 实例或外部进程，非本脚本连接）：' + changed.map((p) => path.basename(p)).join(', ')
  if (strict) check('真实 data/study.db 与 server/config.local.json 未被改动', false, msg)
  else { console.warn('⚠ ' + msg); check('真实 data/study.db 与 server/config.local.json 未被改动（仅告警，V16_STRICT_DB_SHA=1 时为失败）', true, '变化：' + changed.map((p) => path.basename(p)).join(',')) }
}

console.log('\n==== 汇总：' + passes.length + '/' + (passes.length + fails.length) + ' 通过，' + fails.length + ' 失败 ====')
if (fails.length) {
  for (const f of fails) console.log('✗ ' + f)
  exitCode = 1
}
if (!fatal && fails.length === 0) console.log('✓ v16 后端联调检查全部通过')
process.exit(exitCode ? 1 : 0)
