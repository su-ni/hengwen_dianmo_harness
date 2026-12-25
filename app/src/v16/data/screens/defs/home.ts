import type {
  AgentRunSnapshot,
  ApiError,
  ScreenCtx,
  ScreenDef,
  WorkspaceOptions,
  WorkspaceSummary,
} from '../../types'
import { el, fmt } from '../../dom'

/* home · 首页（无壳，级 0）
   - 三态守卫：base_error / no_workspace 时不发任何数据请求；ok 时并发拉 session_list + mode/perm/model-accounts + W1
   - 真实数据：base.ws / base.workspaces / base.subjects、session_list、/api/mode、/api/perm、/api/model-accounts
   - 主对话区只读 V16Data.agent.current() 快照；不再有写死的「演示 · 专升本备考 / 28 讲 / 88 天」
   - 发送由 interactive/home.js 调 V16Data.agent.start({focus:'index'}) 后立即 go('airun.html') */

interface HomeState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  workspaces: any[]
  options: WorkspaceOptions | null
  sessions: any[]
  currentSession: string
  sessionError: string | null
  modeLabel: string
  permLabel: string
  modelLabel: string
  settingsError: string | null
  history: { messages: any[] } | null
  historyLoadedAt: number
  status: 'ok' | 'empty'
}

const BUBBLE_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 19.5l1.3-4.3A7.5 7.5 0 1 1 20 11.5z"/></svg>'
const ARROW_SVG = '<svg class="ico ico-16 hm-ws-arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const CHECK_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
const SPARK_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg>'
const SEND_SVG = '<svg class="ico ico-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>'
const STOP_SVG = '<svg class="ico ico-18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>'

const TOOL_LABEL: Record<string, string> = {
  bili_search: '搜课',
  bili_verify: '核时长',
  bili_pages: '拉分集',
  course_add: '入库课程',
  course_add_many: '批量入库',
  plan_from_sentence: '排一周计划',
  plan_today: '排今日任务',
  plan_set_budget: '设学习预算',
  plan_week: '看课表',
  ws_create: '建工作区',
  search_global: '全库搜索',
  web_search: '联网搜索',
  search_all: '字面搜索',
  kb_search: '语义搜索',
  save_note: '存笔记',
  get_note: '读笔记',
  explain_question: '讲题',
  grade_word: '背词判分',
  grade_answer: '判题',
  get_current_lesson: '取当前讲次',
  list_lessons: '列讲次',
  list_lesson_content: '看讲次内容',
  list_exam_papers: '列试卷',
  make_quiz: '取题',
  quiz_gen: 'AI 出题',
  paper_make: 'AI 组卷',
  stats_overview: '看统计',
  list_subjects: '列科目',
  checkin_calendar: '看打卡',
  today_overview: '看今日总览',
}

const PERM_LABEL: Record<string, string> = {
  readonly: '只看不改',
  ask: '先问我',
  auto: '完全信任',
}

function emptyState(guard: 'no_workspace' | 'base_error' | 'loading', workspaces: any[]): HomeState {
  return {
    guard,
    workspaces,
    options: null,
    sessions: [],
    currentSession: '',
    sessionError: null,
    modeLabel: '—',
    permLabel: '—',
    modelLabel: '—',
    settingsError: null,
    history: null,
    historyLoadedAt: 0,
    status: guard === 'base_error' ? 'empty' : 'empty',
  }
}

function clip(s: unknown, n: number): string {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

/* 会话历史（session_events）→ 首页最近一轮：用户说的一句、工具步骤、AI 回复。
   首页刷新后 agent.current() 是空的，不读 session_events 就只能显示「还没开始」的假空态。 */
function parseLastTurn(evs: any[]): any {
  let start = -1
  for (let i = evs.length - 1; i >= 0; i--) {
    if (evs[i] && evs[i].kind === 'turn/start') { start = i; break }
  }
  if (start < 0) return null
  const text = String((evs[start].payload || {}).text || '')
  let reply = ''
  const tools: any[] = []
  const pending: any[] = []
  for (let i = start; i < evs.length; i++) {
    const e = evs[i] || {}
    const p = e.payload || {}
    if (e.kind === 'assistant/message' && p.text) reply = String(p.text)
    else if (e.kind === 'tool/call') {
      const t: any = { name: String(p.tool || p.name || ''), args: p.args || {}, ok: undefined, ms: undefined, summary: undefined, error: undefined }
      tools.push(t); pending.push(t)
    } else if (e.kind === 'tool/result') {
      const nm = String(p.tool || p.name || '')
      let hit: any = null
      for (let j = pending.length - 1; j >= 0; j--) {
        if (pending[j].name === nm && pending[j].ok === undefined) { hit = pending[j]; break }
      }
      if (!hit && pending.length) hit = pending[pending.length - 1]
      if (hit) {
        hit.ok = p.ok !== undefined ? !!p.ok : undefined
        hit.ms = typeof p.ms === 'number' ? p.ms : undefined
        hit.summary = p.summary !== undefined ? String(p.summary) : undefined
        hit.error = p.error ? String(p.error) : undefined
      }
    }
  }
  if (!text && !reply && !tools.length) return null
  return { text, reply, tools }
}

async function load(ctx: ScreenCtx): Promise<HomeState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') {
    const wss = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
    return emptyState(g, wss)
  }

  const [sessRes, modeRes, permRes, modelRes, optRes] = await Promise.all([
    ctx.api.tool<any>('session_list', { limit: 20 }, { signal: ctx.signal, timeoutMs: 15_000 }),
    ctx.api.get<any>('/api/mode', { signal: ctx.signal, timeoutMs: 8000 }),
    ctx.api.get<any>('/api/perm', { signal: ctx.signal, timeoutMs: 8000 }),
    ctx.api.get<any>('/api/model-accounts', { signal: ctx.signal, timeoutMs: 8000 }),
    V.ws.options(),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }

  let sessionError: string | null = null
  let sessions: any[] = []
  let currentSession = ''
  if (sessRes.ok && sessRes.data) {
    const d = sessRes.data as any
    sessions = Array.isArray(d.sessions) ? d.sessions : []
    currentSession = String(d.current || '')
  } else if (sessRes.error && sessRes.error.kind !== 'aborted') {
    sessionError = V.ui.errorText(sessRes.error)
  }

  let settingsError: string | null = null
  let modeLabel = '—'
  if (modeRes.ok && modeRes.data) {
    const d: any = modeRes.data
    modeLabel = String((d.info && d.info.cn) || (d.mode === 'plan' ? '计划' : d.mode === 'auto' ? '自动' : d.mode === 'standard' ? '标准' : d.mode || '—'))
  } else {
    const baseMode: any = ctx.base && (ctx.base as any).mode
    if (baseMode && baseMode.info && baseMode.info.cn) modeLabel = String(baseMode.info.cn)
    if (modeRes.error && modeRes.error.kind !== 'aborted') settingsError = V.ui.errorText(modeRes.error)
  }
  let permLabel = '—'
  if (permRes.ok && permRes.data) {
    const m = String((permRes.data as any).mode || '')
    permLabel = PERM_LABEL[m] || m || '—'
  } else if (permRes.error && permRes.error.kind !== 'aborted' && !settingsError) {
    settingsError = V.ui.errorText(permRes.error)
  }
  let modelLabel = '—'
  if (modelRes.ok && modelRes.data) {
    const d: any = modelRes.data
    modelLabel = String(d.model || d.current_name || '—')
  } else if (modelRes.error && modelRes.error.kind !== 'aborted' && !settingsError) {
    settingsError = V.ui.errorText(modelRes.error)
  }

  /* 首页与问点墨共用同一条当前会话：这里读完整历史（不是只读最后一轮） */
  let history: { messages: any[] } | null = null
  let historyLoadedAt = 0
  try {
    const hRes = await ctx.api.tool<any>('agent_history', { limit: 80 }, { signal: ctx.signal, timeoutMs: 12_000 })
    if (hRes.ok && hRes.data && Array.isArray(hRes.data.messages)) {
      history = { messages: hRes.data.messages }
      if (hRes.data.session) currentSession = String(hRes.data.session)
    }
  } catch (e) { history = null }
  historyLoadedAt = Date.now()

  const wss: any[] = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
  return {
    workspaces: wss,
    options: optRes.ok && optRes.data ? optRes.data : null,
    sessions,
    currentSession,
    sessionError,
    modeLabel,
    permLabel,
    modelLabel,
    settingsError,
    history,
    historyLoadedAt,
    status: 'ok',
  }
}

/* ------------------------------------------------------------------ 侧栏 */
function weekdayCn(d: Date): string {
  return '日一二三四五六'.charAt(d.getDay())
}

function groupEl(root: HTMLElement, label: string): HTMLElement | null {
  const groups = Array.from(root.querySelectorAll<HTMLElement>('.hm-group'))
  for (const g of groups) {
    const span = g.querySelector('span')
    if (span && (span.textContent || '').indexOf(label) >= 0) return g
  }
  return null
}

function renderSessions(root: HTMLElement, state: HomeState): void {
  const box = root.querySelector<HTMLElement>('.hm-sess')
  const group = groupEl(root, '会话')
  const cnt = group ? group.querySelector('b') : null
  if (cnt) cnt.textContent = !state.guard && !state.sessionError ? String(state.sessions.length) : '0'
  if (!box) return
  box.replaceChildren()
  if (state.sessionError) {
    box.appendChild(el('div', 'hm-sess-err', '会话列表读取失败：' + clip(state.sessionError, 28)))
    const retry = el('button', 'hm-sess-retry', '重试') as HTMLButtonElement
    retry.type = 'button'
    retry.setAttribute('data-action', 'reload')
    box.appendChild(retry)
    return
  }
  if (state.guard) {
    box.appendChild(el('div', 'hm-sess-err', state.guard === 'base_error' ? '本机服务未连接' : '还没有会话'))
    return
  }
  if (!state.sessions.length) {
    const a = el('a', 'hm-sess-empty', '还没有会话 · 点这里新开一条', {
      href: 'home.html',
      'data-action': 'new-session',
      'aria-label': '还没有会话，新建一条',
    }) as HTMLAnchorElement
    box.appendChild(a)
    return
  }
  const lim = 8
  const rows = state.sessions.slice(0, lim)
  for (const s of rows) {
    const sid = String(s && s.id != null ? s.id : '')
    const title = clip((s && (s.title || s.last_text)) || '未命名会话', 22) || '未命名会话'
    const on = !!sid && sid === state.currentSession
    const a = el('a', on ? 'on' : '', null, {
      href: 'home.html',
      'data-session-id': sid,
      'data-current': on ? '1' : '0',
      'aria-label': '会话：' + title + (on ? '（当前）' : '，点击切换'),
    }) as HTMLAnchorElement
    if (on) a.setAttribute('aria-current', 'page')
    a.innerHTML = BUBBLE_SVG
    a.appendChild(el('span', '', title))
    box.appendChild(a)
  }
  if (state.sessions.length > lim) {
    box.appendChild(el('div', 'hm-sess-note', V16Data().ui.truncNote(state.sessions.length, lim)))
  }
}

function V16Data(): typeof window.V16Data {
  return window.V16Data
}

function ensureWsList(root: HTMLElement): HTMLElement | null {
  let wrap = root.querySelector<HTMLElement>('.hm-ws-list')
  if (wrap) return wrap
  const aside = root.querySelector<HTMLElement>('.hm-side')
  if (!aside) return null
  wrap = document.createElement('div')
  wrap.className = 'hm-ws-list'
  const old = aside.querySelector<HTMLElement>('.hm-ws')
  const newWs = aside.querySelector<HTMLElement>('.hm-newws')
  if (old && old.parentNode === aside && newWs) aside.insertBefore(wrap, newWs)
  else aside.appendChild(wrap)
  if (old) wrap.appendChild(old)
  return wrap
}

function renderWorkspaces(root: HTMLElement, state: HomeState, ctx: ScreenCtx): void {
  const wrap = ensureWsList(root)
  const group = groupEl(root, '工作区')
  const cnt = group ? group.querySelector('b') : null
  const list = Array.isArray(state.workspaces) ? state.workspaces : []
  if (cnt) cnt.textContent = String(list.length)
  if (!wrap) return
  wrap.replaceChildren()
  if (!list.length) {
    wrap.appendChild(el('div', 'hm-sess-err', state.guard === 'base_error' ? '本机服务未连接' : '还没有工作区'))
    return
  }
  const optMap = new Map<string, any>()
  if (state.options && Array.isArray(state.options.workspaces)) {
    for (const o of state.options.workspaces) optMap.set(String(o.id), o)
  }
  const cur = ctx.ws || V16Data().ws.current()
  for (const w of list) {
    const wid = String(w && w.id != null ? w.id : '')
    const name = String((w && (w.name || w.id)) || '未命名工作区')
    const subjRaw = Array.isArray(w && w.subjects) ? w.subjects : []
    const subjCount = subjRaw.length || (Array.isArray(w && w.subject_ids) ? w.subject_ids.length : 0)
    const ex = optMap.get(wid)
    const lessonsTotal = Number(ex && ex.lessons_total) || 0
    const examDate = w && w.exam_date ? fmt.date(w.exam_date) : ''
    let meta: string
    if (examDate) {
      const days = fmt.daysLeft(examDate)
      meta = examDate + (days != null ? ' · 距 ' + Math.max(days, 0) + ' 天' : '')
      if (lessonsTotal > 0) meta += ' · ' + lessonsTotal + ' 讲'
    } else {
      meta = subjCount + ' 科 · 考试日期未设'
    }
    const isCur = !!cur && cur.id === wid
    const cls = 'hm-ws' + (isCur ? ' is-cur' : '') + (subjCount === 0 ? ' is-empty' : '')
    const a = el('a', cls, null, {
      href: 'today.html',
      'data-ws-id': wid,
      'data-ws-current': isCur ? '1' : '0',
      'aria-label': name + ' · ' + meta + (isCur ? ' · 点击进入' : ' · 点击切换工作区'),
      title: meta,
    }) as HTMLAnchorElement
    if (isCur) a.setAttribute('aria-current', 'true')
    a.appendChild(el('span', 'hm-ws-ava', (name || '学').slice(0, 1)))
    const tx = el('span', 'hm-ws-tx')
    tx.appendChild(el('b', '', name))
    tx.appendChild(el('em', '', meta))
    a.appendChild(tx)
    const arr = el('span', 'hm-ws-arr')
    arr.innerHTML = ARROW_SVG
    a.appendChild(arr)
    wrap.appendChild(a)
  }
}

function setToolLabels(root: HTMLElement, state: HomeState): void {
  const tools = root.querySelectorAll<HTMLElement>('.hm-tool')
  const vals: Record<string, string> = { mode: state.modeLabel, perm: state.permLabel, model: state.modelLabel }
  const names: Record<string, string> = { mode: '模式', perm: '权限', model: '模型' }
  for (const btn of Array.from(tools)) {
    let role = btn.getAttribute('data-v16-tool') || ''
    if (!role) {
      if (btn.classList.contains('hm-tool-at')) role = 'at'
      else if (/麦克风/.test(btn.getAttribute('aria-label') || '')) role = 'mic'
      else {
        const t = (btn.textContent || '').trim()
        if (t === '模式' || t === '权限' || t === '模型') role = t === '模式' ? 'mode' : t === '权限' ? 'perm' : 'model'
      }
    }
    if (role !== 'mode' && role !== 'perm' && role !== 'model') continue
    let b = btn.querySelector<HTMLElement>('b.v16-val')
    if (!b) {
      b = document.createElement('b')
      b.className = 'v16-val'
      btn.appendChild(b)
    }
    b.textContent = vals[role] || '—'
    btn.setAttribute('aria-label', names[role] + '：' + (vals[role] || '—') + '（点击去设置页切换）')
    btn.title = names[role] + '：' + (vals[role] || '—') + '（点击去设置页切换）'
  }
  if (state.settingsError) {
    const toolsRoot = root.querySelector<HTMLElement>('.hm-tools')
    if (toolsRoot && !toolsRoot.title) toolsRoot.title = '设置读取失败：' + clip(state.settingsError, 40)
  }
}

function updateHeadDate(root: HTMLElement): void {
  const d = new Date()
  const n = root.querySelector<HTMLElement>('.hm-date')
  if (n) n.textContent = '今天 · ' + fmt.date(d) + ' 周' + weekdayCn(d)
}

function updateExamCard(root: HTMLElement, ws: WorkspaceSummary | null): void {
  const card = root.querySelector<HTMLElement>('.hm-exam')
  if (!card) return
  const topSpans = Array.from(card.querySelectorAll<HTMLElement>('.hm-exam-top span'))
  const numB = card.querySelector<HTMLElement>('.hm-exam-num b')
  const numS = card.querySelector<HTMLElement>('.hm-exam-num span')
  const setLink = card.querySelector<HTMLElement>('.hm-exam-set')
  const dateStr = ws && ws.exam_date ? fmt.date(ws.exam_date, '') : ''
  if (topSpans[0]) topSpans[0].textContent = '距考'
  if (dateStr) {
    const days = fmt.daysLeft(dateStr)
    if (topSpans[1]) topSpans[1].textContent = dateStr
    if (days != null && days >= 0) {
      if (numB) numB.textContent = String(days)
      if (numS) numS.textContent = '天'
      card.setAttribute('aria-label', '距考 ' + days + ' 天 · 考试日期 ' + dateStr)
    } else if (days != null && days < 0) {
      if (numB) numB.textContent = '—'
      if (numS) numS.textContent = '已过 ' + (-days) + ' 天'
      card.setAttribute('aria-label', '考试日期已过 ' + (-days) + ' 天')
    } else {
      if (numB) numB.textContent = '—'
      if (numS) numS.textContent = '天'
      card.setAttribute('aria-label', '考试日期 ' + dateStr)
    }
    if (setLink) setLink.hidden = true
  } else {
    if (topSpans[1]) topSpans[1].textContent = '考试日期未设'
    if (numB) numB.textContent = '—'
    if (numS) numS.textContent = '天'
    if (setLink) setLink.hidden = false
    card.setAttribute('aria-label', '考试日期未设，去设置')
  }
}

/* ------------------------------------------------------------------ 对话区 */
function setBubbleText(box: HTMLElement, text: string): void {
  const kids = Array.from(box.childNodes)
  for (const n of kids) {
    if (n.nodeType === 3) box.removeChild(n)
  }
  if (text) box.insertBefore(document.createTextNode(text), box.firstChild)
}

function stepDesc(tc: AgentRunSnapshot['toolCalls'][number]): string {
  if (tc.needConfirm) return '等你确认'
  if (tc.error) return clip('失败：' + tc.error, 26)
  const a: any = tc.args || {}
  const bits: string[] = []
  for (const k of ['subject', 'lesson_id', 'source', 'ref', 'keyword', 'q', 'query', 'name', 'title']) {
    if (a[k] != null && String(a[k]).trim() !== '') bits.push(String(a[k]).trim())
  }
  if (bits.length) return clip(bits.slice(0, 2).join(' · '), 28)
  if (tc.summary) {
    try {
      const obj = JSON.parse(String(tc.summary))
      if (obj && typeof obj === 'object') {
        const pick = obj.say || obj.title || obj.lesson_title || obj.name || obj.subject_name ||
          (obj.total != null ? '共 ' + obj.total + ' 条' : '') || (obj.count != null ? obj.count + ' 条' : '')
        if (pick) return clip(pick, 28)
      }
    } catch (e) { /* not json */ }
    if (!/^[\[{]/.test(String(tc.summary).trim())) return clip(tc.summary, 28)
  }
  return tc.ok === false ? '没成功' : tc.ok ? '已完成' : '执行中'
}

function mdBox(tag: string, cls: string, text: string): HTMLElement {
  const V = window.V16Data
  const n = el(tag, (cls ? cls + ' ' : '') + 'v16-md')
  if (V.ui && V.ui.renderMd) V.ui.renderMd(n, text)
  else n.textContent = text
  return n
}

function aiBubble(text: string): HTMLElement {
  const wrap = el('div', 'hm-ai')
  const ava = el('span', 'hm-ai-ava')
  ava.setAttribute('aria-hidden', 'true')
  ava.innerHTML = SPARK_SVG
  wrap.appendChild(ava)
  wrap.appendChild(mdBox('div', 'hm-ai-bubble', text))
  return wrap
}

function procCard(snap: AgentRunSnapshot): HTMLElement {
  const V = window.V16Data
  const calls: any[] = Array.isArray(snap.toolCalls) ? snap.toolCalls : []
  const box = el('div', 'hm-proc hero-card is-live')
  box.setAttribute('aria-label', '执行过程')
  const head = el('div', 'hm-proc-head')
  head.appendChild(el('div', 'hm-proc-title', '执行过程'))
  const tag = snap.status === 'stopping' ? '正在停止' : (calls.length ? calls.length + ' 步' : '运行中')
  head.appendChild(el('span', 'tag', tag))
  box.appendChild(head)
  const steps = el('div', 'hm-steps' + (calls.length ? '' : ' is-empty'))
  if (!calls.length) {
    const ps = el('div', 'hm-pstep')
    ps.appendChild(el('span', 'hm-node', '…'))
    ps.appendChild(el('div', 'hm-pstep-t', '正在思考…'))
    ps.appendChild(el('div', 'hm-pstep-d', '正在理解你的问题，需要时再调用工具'))
    steps.appendChild(ps)
  } else {
    const lim = 4
    for (const tc of calls.slice(0, lim)) {
      const ps = el('div', 'hm-pstep')
      const node = el('span', 'hm-node')
      if (tc.needConfirm) {
        node.textContent = '?'
        node.classList.add('is-wait')
      } else if (tc.ok === false) {
        node.textContent = '!'
        node.classList.add('is-fail')
      } else {
        node.innerHTML = CHECK_SVG
      }
      ps.appendChild(node)
      ps.appendChild(el('div', 'hm-pstep-t', TOOL_LABEL[tc.name] || tc.name || '步骤'))
      ps.appendChild(el('div', 'hm-pstep-d', stepDesc(tc)))
      ps.appendChild(el('span', 'hm-pstep-code', tc.name || 'tool'))
      steps.appendChild(ps)
    }
    if (calls.length > lim) head.querySelector('.tag')!.textContent = V.ui.truncNote(calls.length, lim)
  }
  box.appendChild(steps)
  return box
}

function renderThread(ctx: ScreenCtx, stateArg?: HomeState): void {
  const root = ctx.root
  const V = window.V16Data
  const st = stateArg || V.state<HomeState>(ctx.file)
  const snap = V.agent.current()
  const hero = root.querySelector<HTMLElement>('.hm-hero')
  const conv = root.querySelector<HTMLElement>('.hm-conv')
  if (!conv) return

  const histMsgs: any[] = st && st.history && Array.isArray(st.history.messages) ? st.history.messages : []
  const running = !!(snap && (snap.status === 'running' || snap.status === 'stopping'))
  const snapStarted = snap ? Number(snap.startedAt || 0) : 0
  const loadedAt = st ? Number(st.historyLoadedAt || 0) : 0
  const snapLive = !!snap && (running || snapStarted > loadedAt)
  const userText = snap && snap.body && snap.body.text ? String(snap.body.text).trim() : ''
  const snapText = snap ? String(snap.text || (snap.end && snap.end.text) || '').trim() : ''

  let msgs = histMsgs.slice()
  if (snapLive && running && userText && msgs.length) {
    const last = msgs[msgs.length - 1]
    if (last && last.role === 'user' && String(last.content != null ? last.content : (last.text || '')).trim() === userText) {
      msgs = msgs.slice(0, -1)
    }
  }
  let showLive = snapLive
  if (showLive && !running && snapText && msgs.length) {
    const last = msgs[msgs.length - 1]
    if (last && last.role === 'assistant' && String(last.content != null ? last.content : (last.text || '')).trim() === snapText) {
      showLive = false
    }
  }

  conv.replaceChildren()
  let count = 0
  for (const m of msgs) {
    if (!m) continue
    if (m.role === 'user') {
      const t = String(m.content != null ? m.content : (m.text != null ? m.text : '')).trim()
      if (!t) continue
      conv.appendChild(el('div', 'hm-bubble', t))
      count++
    } else if (m.role === 'assistant') {
      const t = String(m.content != null ? m.content : (m.text != null ? m.text : '')).trim()
      const steps = Array.isArray(m.steps)
        ? m.steps.filter((x: any) => x && x.k === 'tool').length
        : (Array.isArray(m.trace) ? m.trace.length : 0)
      if (!t && !steps) continue
      conv.appendChild(aiBubble(t || ('已执行 ' + steps + ' 个工具，没有文字回复。')))
      count++
    }
  }

  if (showLive && snap) {
    if (userText) { conv.appendChild(el('div', 'hm-bubble', userText)); count++ }
    /* 执行过程只在执行时出现：跑完就收起，不常驻占位 */
    if (running) { conv.appendChild(procCard(snap)); count++ }
    const wrap = el('div', 'hm-ai')
    const ava = el('span', 'hm-ai-ava')
    ava.setAttribute('aria-hidden', 'true')
    ava.innerHTML = SPARK_SVG
    wrap.appendChild(ava)
    const rep = el('div', 'hm-ai-bubble')
    if (running) {
      if (snapText) {
        rep.classList.add('v16-md')
        V.ui.renderMd(rep, snapText)
      } else {
        rep.textContent = snap.status === 'stopping' ? '正在停下…' : '正在思考…'
      }
    } else if (snap.status === 'error') {
      const em = (snap.error && snap.error.message) || (snap.end && snap.end.error) || '原因未知'
      rep.textContent = '这一轮没跑完：' + clip(em, 140)
      if (snapText) {
        rep.appendChild(document.createElement('br'))
        rep.appendChild(mdBox('div', '', snapText))
      }
    } else if (snap.status === 'stopped') {
      if (snapText) { rep.classList.add('v16-md'); V.ui.renderMd(rep, snapText) }
      else rep.textContent = '这一轮已停止。'
    } else {
      if (snapText) { rep.classList.add('v16-md'); V.ui.renderMd(rep, snapText) }
      else rep.textContent = '这一轮没有文字回复。'
    }
    if (snap.pending && snap.pending.tool) {
      const pend = el('div', 'hm-pending')
      pend.appendChild(el('span', 'hm-pending-tx', '需要确认后执行：' + String(snap.pending.desc || snap.pending.tool)))
      const pb = el('button', 'btn btn-primary hm-pending-btn', '确认执行') as HTMLButtonElement
      pb.type = 'button'
      const pending: any = snap.pending
      pb.addEventListener('click', () => {
        pb.disabled = true
        if (!pending) return
        V.agent.start({ text: '', confirmed: { tool: pending.tool, args: pending.args || {} }, focus: 'index' }, { screen: 'home' })
      })
      pend.appendChild(pb)
      rep.appendChild(pend)
    }
    if (snap.ask) {
      const ask: any = snap.ask
      const pend = el('div', 'hm-pending')
      const sum = ask.title || ask.question || ask.prompt || ask.text || '模型有问题需要你确认'
      pend.appendChild(el('span', 'hm-pending-tx', String(sum).slice(0, 140)))
      const go = el('a', 'btn btn-primary hm-pending-btn', '去回答') as HTMLAnchorElement
      go.href = 'aiask.html'
      go.addEventListener('click', (e) => {
        e.preventDefault()
        V.go('aiask.html', { session_id: snap.sessionId || '' })
      })
      pend.appendChild(go)
      rep.appendChild(pend)
    }
    wrap.appendChild(rep)
    conv.appendChild(wrap)
    count++
  }

  if (hero) hero.hidden = count > 0
  conv.hidden = count === 0

  /* 发送按钮：运行中变成停止按钮（与问点墨一致） */
  const sendBtn = root.querySelector<HTMLButtonElement>('.hm-send')
  if (sendBtn) {
    sendBtn.classList.toggle('is-running', running)
    sendBtn.setAttribute('aria-label', running ? '停止生成' : '发送')
    sendBtn.innerHTML = running ? STOP_SVG : SEND_SVG
  }
  const field = root.querySelector<HTMLElement>('.hm-field')
  if (field) {
    field.setAttribute('contenteditable', running ? 'false' : 'true')
    field.setAttribute('aria-disabled', running ? 'true' : 'false')
  }

  if (count) {
    const thread = root.querySelector<HTMLElement>('.hm-thread')
    window.requestAnimationFrame(() => {
      if (thread && thread.isConnected) thread.scrollTop = thread.scrollHeight
    })
  }
}

function setColVisible(root: HTMLElement, on: boolean): void {
  const col = root.querySelector<HTMLElement>('.hm-col')
  if (col) col.style.display = on ? '' : 'none'
  if (!on) {
    const hero = root.querySelector<HTMLElement>('.hm-hero')
    const conv = root.querySelector<HTMLElement>('.hm-conv')
    if (hero) hero.hidden = true
    if (conv) conv.hidden = true
  }
}

function fixBaseRetry(node: HTMLElement | null): void {
  if (!node) return
  const btn = node.querySelector<HTMLElement>('.v16-empty-acts .btn')
  if (!btn) return
  /* 底座的 errorEmpty 重试只 V16Data.reload；base 失败后 store 里是已落定的失败缓存，
     先 invalidate('base') 再让它照常 reload 才会真的重新请求 /api/base */
  btn.addEventListener('click', () => {
    try { window.V16Data.invalidate('base') } catch { /* noop */ }
  }, true)
}

function apply(ctx: ScreenCtx, state: HomeState): 'ok' | 'empty' | 'error' {
  const V = window.V16Data
  const root = ctx.root

  root.querySelectorAll('[data-v16-home-empty]').forEach((n) => n.remove())

  updateHeadDate(root)
  updateExamCard(root, ctx.ws)
  renderSessions(root, state)
  renderWorkspaces(root, state, ctx)
  V.ui.composer.paint(root, { modeLabel: state.modeLabel, permLabel: state.permLabel, modelLabel: state.modelLabel })

  if (state.guard === 'base_error') {
    setColVisible(root, false)
    const node = V.ui.errorEmpty(ctx, ctx.baseError || V.baseError)
    if (node) {
      node.setAttribute('data-v16-home-empty', '1')
      fixBaseRetry(node)
      const thread = root.querySelector<HTMLElement>('.hm-thread')
      if (thread) thread.appendChild(node)
    }
    return 'error'
  }
  if (state.guard === 'no_workspace' || state.guard === 'loading') {
    setColVisible(root, false)
    const node = V.ui.workspaceEmpty(ctx, state.guard === 'loading' ? '正在读取工作区…' : '还没有工作区')
    if (node) {
      node.setAttribute('data-v16-home-empty', '1')
      const thread = root.querySelector<HTMLElement>('.hm-thread')
      if (thread) thread.appendChild(node)
    }
    return 'empty'
  }

  setColVisible(root, true)
  renderThread(ctx, state)
  return state.status || 'ok'
}

function setup(ctx: ScreenCtx): () => void {
  const V = window.V16Data
  const file = ctx.file
  let raf = 0
  let rafTimer = 0
  let endTimer = 0
  const offAgent = V.agent.subscribe((ev) => {
    if (ev && ev.type === 'end') {
      /* 结束 700ms 后重读历史：把这一轮落成正式消息，同时收起实时过程卡 */
      if (endTimer) window.clearTimeout(endTimer)
      endTimer = window.setTimeout(() => {
        endTimer = 0
        const cur = String(window.__v16File || '').toLowerCase()
        if (cur !== file) return
        if (V.screenCtx && V.screenCtx(file)) void V.reload(file)
      }, 700)
    }
    if (raf || rafTimer) return
    const run = (): void => {
      raf = 0
      rafTimer = 0
      const st = V.state<HomeState>(file)
      if (!st || st.guard) return
      V.redraw(ctx, () => { renderThread(ctx) }, { refresh: false })
    }
    rafTimer = window.setTimeout(run, 40)
  })
  let baseTimer = 0
  const offBase = V.events.on('base', () => {
    if (baseTimer) window.clearTimeout(baseTimer)
    baseTimer = window.setTimeout(() => {
      baseTimer = 0
      const cur = String(window.__v16File || '').toLowerCase()
      if (cur !== file) return
      if (!V.screenCtx(file)) return
      void V.reload(file)
    }, 140)
  })
  return () => {
    offAgent()
    offBase()
    if (raf) {
      try { window.cancelAnimationFrame(raf) } catch { /* noop */ }
    }
    if (rafTimer) window.clearTimeout(rafTimer)
    if (endTimer) window.clearTimeout(endTimer)
    if (baseTimer) window.clearTimeout(baseTimer)
  }
}

const def: ScreenDef<HomeState> = {
  file: 'home.html',
  implemented: true,
  load,
  apply,
  setup,
}

export default def
