/* aibuild.html · AI 造物层
   - ctx.params.pid → GET /api/plan-doc/{pid} 取方案正文；无 pid 时取 /api/ws/{wid}/plans 最近一份
   - POST /api/tour/pages {text, allowed} → {ok, model, pages, reason}；model:false 时如实标「规则」并按 allowed 回退
   - 实时事件来自 V16Data.agent 快照：活跃工具数 → .bd-hud-n；游标 .bd-cur 用真实工具名；状态句取 trace
   - 幽灵主块（今日编排）来自 GET /api/today/overview 的 plan.rows（纯读，不用 plan_today 工具）
   - 小窗历史来自 agent_history 或当前快照；「收场回今日」→ today.html */
import type { AgentRunSnapshot, ScreenCtx, ScreenDef } from '../../types'

const ALLOWED = ['home', 'today', 'classroom', 'schedule', 'practice', 'vocab', 'exam', 'stats', 'courses', 'shots', 'notesAll']
const PAGE_CN: Record<string, string> = {
  home: '首页', today: '今日', classroom: '课堂', schedule: '日程', practice: '练习',
  vocab: '背单词', exam: '考场', stats: '统计', courses: '课程库', shots: '截图库', notesAll: '笔记',
}
const TOOL_LABEL: Record<string, string> = {
  bili_search: '搜课', bili_verify: '核对', bili_pages: '分集', course_add: '入库',
  course_add_many: '批量入库', plan_today: '排课', plan_doc_write: '写方案', plan_set_budget: '预算',
  get_current_lesson: '断点', list_lessons: '讲次', review_today: '复习', stats_overview: '盘数据',
  list_errors: '错题', checkin: '打卡', note_save: '笔记', session_list: '会话', agent_history: '历史',
}

interface BuildState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  pid: string
  planTitle: string
  pages: string[]
  source: 'model' | 'rule' | ''
  reason: string
  modelName: string
  pageIdx: number
  overview: any | null
  current: any | null
  history: any[]
  runId: number | null
}

function V(): typeof window.V16Data { return window.V16Data }
function el(tag: string, cls?: string | null, text?: string | null, attrs?: Record<string, string | null | undefined>): HTMLElement {
  return V().ui.el(tag, cls || undefined, text, attrs)
}
function q<T extends Element = HTMLElement>(root: ParentNode, sel: string): T | null {
  return root.querySelector(sel) as T | null
}
function todayLabel(): string {
  const d = new Date()
  const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
  return '今天 · ' + V().ui.fmt.date(d) + ' ' + wd
}

function lastUser(history: any[]): string {
  for (let i = history.length - 1; i >= 0; i--) {
    const r = history[i]
    if (r && r.role === 'user' && (r.content || '').trim()) return String(r.content)
  }
  return ''
}

function activeToolCount(snap: AgentRunSnapshot | null): number {
  if (!snap || (snap.status !== 'running' && snap.status !== 'stopping')) return 0
  let n = 0
  const trace = snap.trace || []
  for (let i = 0; i < trace.length; i++) {
    const ev = trace[i]
    if (!ev || typeof ev !== 'object') continue
    if (ev.t === 'run') n += 1
    else if (ev.t === 'tool') n = Math.max(0, n - 1)
  }
  return n
}

function lastSay(snap: AgentRunSnapshot | null): string {
  if (!snap) return '空闲'
  const trace = snap.trace || []
  for (let i = trace.length - 1; i >= 0; i--) {
    const ev = trace[i]
    if (!ev || typeof ev !== 'object') continue
    if (ev.t === 'run' && ev.desc) return String(ev.desc)
    if (ev.t === 'step' && ev.label) return String(ev.label)
    if (ev.t === 'substep' && ev.msg) return String(ev.msg)
  }
  if (snap.text) return String(snap.text).replace(/\s+/g, ' ').slice(0, 28)
  if (snap.status === 'running' || snap.status === 'stopping') return '正在做…'
  if (snap.status === 'done') return snap.pending ? '等确认' : '完成了'
  if (snap.status === 'stopped') return '已停止'
  if (snap.status === 'error') return '出错了'
  return '空闲'
}

function cursorNames(snap: AgentRunSnapshot | null): string[] {
  if (!snap) return []
  const names: string[] = []
  const calls = snap.toolCalls || []
  for (let i = 0; i < calls.length; i++) {
    const n = calls[i] && calls[i].name ? String(calls[i].name) : ''
    if (n && names.indexOf(n) < 0) names.push(n)
  }
  // 正在跑的工具也放进来（trace 里最后一个 run）
  const trace = snap.trace || []
  for (let i = trace.length - 1; i >= 0; i--) {
    const ev = trace[i]
    if (ev && ev.t === 'run' && ev.n && names.indexOf(String(ev.n)) < 0) names.push(String(ev.n))
    if (ev && ev.t === 'tool') break
  }
  return names.slice(-6).reverse()
}

function paint(root: HTMLElement, ctx: ScreenCtx, state: BuildState, snap: AgentRunSnapshot | null): 'ok' | 'empty' {
  const rows: any[] = state.overview && state.overview.plan && Array.isArray(state.overview.plan.rows) ? state.overview.plan.rows : []
  const mpd = ctx.ws && ctx.ws.minutes_per_day != null ? ctx.ws.minutes_per_day : null
  const page = state.pages.length ? state.pages[Math.max(0, Math.min(state.pages.length - 1, state.pageIdx - 1))] : ''
  const pageCn = page ? (PAGE_CN[page] || page) : ''

  // 顶栏日期 / 标题
  const dateEl = q(root, '.bd-date span')
  if (dateEl) dateEl.textContent = todayLabel()
  const miniDate = q(root, '.bd-mini-date span')
  if (miniDate) miniDate.textContent = todayLabel()
  const h1 = q(root, '.bd-title h1')
  if (h1) h1.textContent = pageCn || '—'
  const meta = q(root, '.bd-title .bd-meta')
  if (meta) meta.textContent = rows.length ? String(rows[0].title || '今日编排') : (state.overview ? '今天还没有安排' : '—')

  // HUD
  const activeN = activeToolCount(snap)
  const hudN = q(root, '.bd-hud-n')
  if (hudN) {
    hudN.textContent = activeN + ' 只在跑'
    hudN.classList.toggle('v16-idle', activeN === 0)
  }
  const hudTour = q(root, '.bd-hud-tour')
  if (hudTour) {
    hudTour.textContent = state.pages.length
      ? ('第 ' + state.pageIdx + '/' + state.pages.length + ' 页 · ' + (state.source === 'model' ? '模型' : '规则'))
      : (state.source === 'rule' ? '规则回退 · 0 页' : '还没有可巡游的页面')
    hudTour.setAttribute('title', state.reason || (state.source === 'model' ? '页序由模型判断' : '页序按规则回退'))
  }
  const hudSay = q(root, '.bd-hud-say')
  if (hudSay) {
    const s = lastSay(snap)
    hudSay.textContent = s === '空闲' && state.source === 'rule' && state.reason ? state.reason.replace(/\s+/g, ' ').slice(0, 36) : s
  }
  const hudTool = q(root, '.bd-hud-tool')
  if (hudTool) {
    const calls = snap ? snap.toolCalls || [] : []
    const last = calls.length ? calls[calls.length - 1] : null
    hudTool.textContent = '▸ ' + (last && last.name ? String(last.name) : '—')
  }

  // 今日编排（真实 plan.rows）
  const bMeta = q(root, '.bd-b-meta')
  if (bMeta) bMeta.textContent = rows.length + ' 项 · 每天 ' + (mpd != null ? mpd + ' 分钟' : '时长未设')
  const tasksBox = q(root, '.bd-tasks')
  if (tasksBox) {
    tasksBox.replaceChildren()
    if (rows.length) {
      const cur = state.current
      const curLesson = cur && cur.lesson ? cur.lesson : null
      const pos = cur && typeof cur.pos_sec === 'number' ? cur.pos_sec : 0
      rows.slice(0, 3).forEach((r: any, i: number) => {
        const task = el('div', 'bd-task' + (i === 0 ? ' bd-task-hi' : ''))
        task.appendChild(el('span', 'bd-num', (i + 1 < 10 ? '0' : '') + (i + 1)))
        const tx = el('div', 'bd-task-tx')
        tx.appendChild(el('div', 'bd-task-t', String(r.title || '今日任务')))
        tx.appendChild(el('div', 'bd-task-m', String(r.meta || '')))
        task.appendChild(tx)
        if (i === 0 && curLesson && curLesson.dur > 0 && pos > 0 && (!r.lesson_id || String(r.lesson_id) === String(curLesson.id))) {
          const prog = el('i', 'bd-prog', null, { 'aria-hidden': 'true' })
          const bar = el('b')
          bar.style.width = Math.max(0, Math.min(100, Math.round((pos / curLesson.dur) * 100))) + '%'
          prog.appendChild(bar)
          task.appendChild(prog)
        }
        tasksBox.appendChild(task)
      })
    } else {
      const task = el('div', 'bd-task')
      task.appendChild(el('span', 'bd-num', '—'))
      const tx = el('div', 'bd-task-tx')
      tx.appendChild(el('div', 'bd-task-t', state.pages.length ? '今天还没有可排的任务' : '还没有可巡游的页面'))
      tx.appendChild(el('div', 'bd-task-m', state.pages.length ? '先去今日总览看看，或者在对话里让点墨排一排' : (state.reason || '还没有方案文档')))
      task.appendChild(tx)
      tasksBox.appendChild(task)
    }
  }

  // 彩色光标：只给真实跑过的工具名（空闲全隐藏）
  const names = cursorNames(snap)
  const curs = root.querySelectorAll('.bd-cur')
  for (let i = 0; i < curs.length; i++) {
    const c = curs[i] as HTMLElement
    const nm = names[i]
    if (!nm) {
      c.hidden = true
      c.classList.remove('v16-on')
      continue
    }
    c.hidden = false
    const tag = c.querySelector('.bd-cur-tag')
    if (tag) {
      const sp = tag.querySelector('i')
      tag.textContent = ''
      if (sp) tag.appendChild(sp)
      else tag.appendChild(el('i'))
      tag.appendChild(V().ui.textNode(TOOL_LABEL[nm] || nm))
    }
  }

  // 小窗
  const bubble = q(root, '.bd-mini-bubble')
  if (bubble) {
    const ut = lastUser(state.history) || (snap && snap.body && snap.body.text ? String(snap.body.text) : '')
    if (ut) { bubble.hidden = false; bubble.textContent = ut }
    else bubble.hidden = true
  }
  const line = q(root, '.bd-mini-line span')
  if (line) {
    line.textContent = state.pages.length
      ? ('在铺第 ' + state.pageIdx + '/' + state.pages.length + ' 页 · ' + pageCn)
      : '还没有可巡游的页面'
  }
  const sub = q(root, '.bd-mini-sub')
  if (sub) {
    sub.textContent = rows.length
      ? (String(rows[0].title || '') + (rows[0].meta ? ' · ' + String(rows[0].meta) : ''))
      : (state.reason || '—')
  }
  return state.pages.length ? 'ok' : 'empty'
}

async function load(ctx: ScreenCtx): Promise<BuildState> {
  const base: BuildState = {
    pid: String(ctx.params.pid || '').trim(), planTitle: '', pages: [], source: '', reason: '',
    modelName: '', pageIdx: 0, overview: null, current: null, history: [], runId: null,
  }
  const g = V().requireWorkspace(ctx)
  if (g !== 'ok') return { ...base, guard: g as any }
  const ws = ctx.ws!
  const snap = V().agent.current()
  base.runId = snap ? snap.id : null

  // 方案正文：pid 指定 → 否则取最近一份计划文档
  let pidUse = base.pid
  let text = ''
  if (!pidUse) {
    const pl = await ctx.api.get<any>('/api/ws/' + encodeURIComponent(ws.id) + '/plans', { signal: ctx.signal, timeoutMs: 10000 })
    if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
    const items = pl.ok && pl.data && Array.isArray(pl.data.items) ? pl.data.items : []
    if (items[0] && items[0].id) pidUse = String(items[0].id)
  }
  if (pidUse) {
    const dr = await ctx.api.get<any>('/api/plan-doc/' + encodeURIComponent(pidUse), { signal: ctx.signal, timeoutMs: 10000 })
    if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
    if (dr.ok && dr.data && dr.data.doc) {
      text = String(dr.data.doc.body || '')
      base.planTitle = String(dr.data.doc.title || '')
    }
    base.pid = pidUse
  }

  const tourP = text
    ? ctx.api.post<any>('/api/tour/pages', { text, allowed: ALLOWED }, { signal: ctx.signal, timeoutMs: 90000 })
    : Promise.resolve(null as any)
  const [tour, ov, cur, hist] = await Promise.all([
    tourP,
    ctx.api.get<any>('/api/today/overview', { query: { days: 70 }, signal: ctx.signal, timeoutMs: 15000 }),
    ctx.api.tool<any>('get_current_lesson', {}, { signal: ctx.signal }),
    ctx.api.tool<any>('agent_history', { limit: 10 }, { signal: ctx.signal }),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  base.overview = ov.ok ? (ov.data || null) : null
  base.current = cur.ok ? (cur.data || null) : null
  base.history = hist.ok && hist.data && Array.isArray(hist.data.messages) ? hist.data.messages : []

  if (!text) {
    base.reason = '还没有方案文档：先让点墨写一份方案，再来巡游页面'
  } else if (!tour) {
    base.reason = '巡游页序没取到'
  } else if (!tour.ok) {
    base.reason = (tour.error && tour.error.message) || '巡游页序没取到'
  } else {
    const d = tour.data || {}
    const raw = Array.isArray(d.pages) ? d.pages.filter((p: any) => typeof p === 'string' && p) : []
    base.modelName = String(d.model_name || '')
    if (d.model && raw.length) {
      base.pages = raw
      base.source = 'model'
    } else if (raw.length) {
      base.pages = raw
      base.source = 'rule'
    } else if (!d.model) {
      base.pages = ALLOWED.slice()
      base.source = 'rule'
      base.reason = String(d.reason || '模型不可用，按规则回退')
    } else {
      base.reason = String(d.reason || '模型没给出页面序')
    }
  }
  base.pageIdx = base.pages.length ? Math.max(1, base.pages.indexOf('today') + 1) : 0
  return base
}

function apply(ctx: ScreenCtx, state: BuildState): 'ok' | 'empty' | 'error' {
  const root = ctx.root
  if (state.guard === 'base_error') {
    V().ui.errorEmpty(ctx, V().baseError)
    return 'error'
  }
  if (state.guard === 'loading') return 'empty'
  if (state.guard === 'no_workspace') {
    V().ui.workspaceEmpty(ctx, '还没有工作区')
    return 'empty'
  }
  return paint(root, ctx, state, V().agent.current())
}

function setup(ctx: ScreenCtx, state: BuildState): () => void {
  const root = ctx.root
  let raf = 0
  const flush = (refresh: boolean) => {
    const snap = V().agent.current()
    V().redraw(ctx, () => { paint(root, ctx, state, snap) }, { refresh })
  }
  const off = V().agent.subscribe((ev: any) => {
    const run = ev && ev.run
    if (!run) return
    if (state.runId != null && run.id !== state.runId && !(run.status === 'running' && run.screen === 'aibuild')) return
    if (state.runId == null && run.status === 'running') state.runId = run.id
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      flush(ev && ev.type === 'end')
    })
  })
  return () => {
    off()
    if (raf) cancelAnimationFrame(raf)
  }
}

const def: ScreenDef<BuildState> = {
  file: 'aibuild.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
