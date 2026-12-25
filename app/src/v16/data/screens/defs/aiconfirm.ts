/* aiconfirm.html · AI 需确认
   - pending 来自 V16Data.agent 快照（end.pending / snap.pending / tool 事件 need_confirm）
   - blocked 来自 trace 里失败工具的 error（只读档 / 计划模式）
   - 确认执行：agent.start({text:'', confirmed:{tool,args}, focus:'aiconfirm'}) 留在本屏看新结果
   - 权限档 / 模式 / 思考强度都走真实接口（/api/perm、/api/mode、agent_effort）
   - 无 pending/blocked → 空态「当前没有需要确认的操作」+ 返回对话 */
import type { AgentRunSnapshot, ApiError, ScreenCtx, ScreenDef } from '../../types'

interface UiState { perm: any; mode: any; effort: any }

interface BlockedInfo { tool: string; error: string; args?: any }

interface ConfirmState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  runId: number | null
  pending: any | null
  blocked: BlockedInfo | null
  history: any[]
  sessions: any[]
  ui: UiState
  facts: string
}

const TOOL_LABEL: Record<string, string> = {
  bili_search: '搜 B 站课程', bili_verify: '核对课程', bili_pages: '拉分集表',
  course_add: '入库课程', course_add_many: '批量入库', plan_today: '排今日任务',
  plan_doc_write: '写方案', plan_set_budget: '设置预算', plan_from_sentence: '从一句话排计划',
  plan_week: '排这一周日程', course_add_many_x: '批量入库',
  get_current_lesson: '取当前讲次', list_lessons: '列讲次', review_today: '看今日复习',
  ai_providers: '查模型状态', session_delete: '删除会话', session_archive: '归档会话',
  agent_reset: '清空对话记录', source_import: '导入题源', writing_grade: '批改作文',
  submit_exam: '交卷', grade_answer: '判题', grade_word: '判词', save_note: '存笔记',
  ws_create: '新建工作区', ws_select: '切换工作区', ws_set_subjects: '给工作区挂科目',
}

const ICON_ARROW = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const ICON_CHEV = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14 6-6 6 6"/></svg>'

function V(): typeof window.V16Data { return window.V16Data }
function el(tag: string, cls?: string | null, text?: string | null, attrs?: Record<string, string | null | undefined>): HTMLElement {
  return V().ui.el(tag, cls || undefined, text, attrs)
}
function q<T extends Element = HTMLElement>(root: ParentNode, sel: string): T | null {
  return root.querySelector(sel) as T | null
}

async function loadUi(ctx: ScreenCtx): Promise<UiState> {
  const [perm, mode, eff] = await Promise.all([
    ctx.api.get<any>('/api/perm', { signal: ctx.signal, timeoutMs: 8000 }),
    ctx.api.get<any>('/api/mode', { signal: ctx.signal, timeoutMs: 8000 }),
    ctx.api.tool<any>('agent_effort', {}, { signal: ctx.signal }),
  ])
  return {
    perm: perm.ok && perm.data ? perm.data : null,
    mode: mode.ok && mode.data ? mode.data : null,
    effort: eff.ok && eff.data ? eff.data : null,
  }
}

function permLabel(mode: string): string {
  const map: Record<string, string> = { readonly: '只看不改', ask: '先问我', auto: '完全信任' }
  return map[mode] || mode || '—'
}

function setVal(btn: Element | null, val: string, title?: string): void {
  if (!btn) return
  let b = btn.querySelector('b') as HTMLElement | null
  if (!b) {
    b = document.createElement('b')
    b.className = 'v16-val'
    btn.appendChild(b)
  }
  b.textContent = val
  if (title) {
    btn.setAttribute('title', title)
    btn.setAttribute('aria-label', title)
  }
}

function paintToolbar(root: HTMLElement, st: UiState): void {
  const modeBtn = q(root, '[data-v16-role="mode"]')
  if (modeBtn && st.mode) {
    const cur = (st.mode.all || []).find((x: any) => x && x.on)
    const label = (cur && cur.cn) || st.mode.mode || '—'
    setVal(modeBtn, label, '模式：' + label)
  }
  const permBtn = q(root, '[data-v16-role="perm"]')
  if (permBtn && st.perm) {
    const cur = st.perm.mode || ''
    const why = ((st.perm.modes || []).find((x: any) => x && x.id === cur) || {}).why || ''
    setVal(permBtn, permLabel(cur), '权限档：' + permLabel(cur) + (why ? '（' + why + '）' : ''))
  }
  const gateB = q(root, '.cf-gate b')
  if (gateB && st.perm) gateB.textContent = permLabel(st.perm.mode || '')
  const modelBtn = q(root, '[data-v16-role="model"]')
  if (modelBtn && st.effort) {
    const lv = (st.effort.levels || []).find((x: any) => x && x.on) || null
    const label = lv ? lv.label : (st.effort.current || '—')
    setVal(modelBtn, String(label), '思考强度：' + label + (lv && lv.why ? '（' + lv.why + '）' : ''))
  }
}

function renderSidebar(root: HTMLElement, ctx: ScreenCtx, sessions: any[]): void {
  const ws = ctx.ws
  const date = ws && ws.exam_date ? ws.exam_date : ''
  const dl = date ? V().ui.fmt.daysLeft(date) : null
  const et = q(root, '.cf-exam-top span:last-child')
  if (et) et.textContent = date || '未设'
  const en = q(root, '.cf-exam-num b')
  if (en) en.textContent = dl != null ? String(dl) : '—'
  const groups = root.querySelectorAll('.cf-group b')
  if (groups[0]) groups[0].textContent = String(sessions.length)
  const wl = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
  if (groups[1]) groups[1].textContent = String(wl.length || (ws ? 1 : 0))
  const sess = q(root, '.cf-sess')
  if (sess) {
    sess.replaceChildren()
    if (!sessions.length) {
      const a = el('a', null, null, { href: 'home.html' }) as HTMLAnchorElement
      a.appendChild(el('span', null, '还没有会话'))
      sess.appendChild(a)
    } else {
      sessions.slice(0, 5).forEach((s: any) => {
        const a = el('a', s && s.current ? 'on' : null, null, { href: 'chat.html', 'data-v16-sid': String(s.id || '') }) as HTMLAnchorElement
        a.appendChild(el('span', null, String(s.title || '（还没起名）')))
        sess.appendChild(a)
      })
    }
  }
  if (ws) {
    const ava = q(root, '.cf-ws-ava')
    if (ava) ava.textContent = ws.name.slice(0, 1) || '学'
    const nm = q(root, '.cf-ws-tx b')
    if (nm) nm.textContent = ws.name
    const em = q(root, '.cf-ws-tx em')
    if (em) em.textContent = (date || '未设考试日') + (dl != null ? ' · 距 ' + dl + ' 天' : '')
  }
}

function lastUser(history: any[]): string {
  for (let i = history.length - 1; i >= 0; i--) {
    const r = history[i]
    if (r && r.role === 'user' && (r.content || '').trim()) return String(r.content)
  }
  return ''
}

function lastAssistant(history: any[]): any | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const r = history[i]
    if (r && r.role === 'assistant' && ((r.content || '').trim() || (r.steps && r.steps.length))) return r
  }
  return null
}

function findBlocked(tools: any[]): BlockedInfo | null {
  for (let i = (tools || []).length - 1; i >= 0; i--) {
    const t = tools[i]
    if (!t || t.ok !== false || !t.error) continue
    const err = String(t.error)
    if (/挡|只读|计划/.test(err)) return { tool: String(t.name || t.tool || ''), error: err, args: t.args }
  }
  return null
}

interface View {
  pending: any | null
  blocked: BlockedInfo | null
  running: boolean
  status: string
  userText: string
  sayText: string
  error: ApiError | null
  lastTool: any | null
  rounds: number
  steps: number
  usage: any
  end: any | null
}

function buildView(snap: AgentRunSnapshot | null, state: ConfirmState): View {
  const out: View = {
    pending: null, blocked: null, running: false, status: 'idle', userText: '',
    sayText: '', error: null, lastTool: null, rounds: 0, steps: 0, usage: null, end: null,
  }
  if (snap) {
    const end: any = snap.end || null
    out.running = snap.status === 'running' || snap.status === 'stopping'
    out.status = snap.status
    out.pending = snap.pending || (end && end.pending) || null
    const calls = snap.toolCalls || []
    if (!out.pending) {
      for (let i = calls.length - 1; i >= 0; i--) {
        if (calls[i] && calls[i].needConfirm) {
          out.pending = { tool: calls[i].name, args: calls[i].args, desc: '' }
          break
        }
      }
    }
    out.blocked = findBlocked(calls)
    out.userText = String((snap.body && snap.body.text) || '') || lastUser(state.history)
    out.sayText = snap.text || (end && end.text) || ''
    out.error = snap.error || null
    out.lastTool = calls.length ? calls[calls.length - 1] : null
    out.usage = end && end.usage ? end.usage : null
    out.end = end
    out.steps = calls.length
    for (let i = snap.trace.length - 1; i >= 0; i--) {
      const ev = snap.trace[i]
      if (ev && ev.t === 'step' && typeof ev.n === 'number') { out.rounds = ev.n; break }
    }
    if (!out.rounds && end && typeof end.rounds === 'number') out.rounds = end.rounds
    return out
  }
  const a = lastAssistant(state.history)
  out.pending = state.pending
  out.blocked = state.blocked
  out.userText = lastUser(state.history)
  if (a) {
    out.sayText = String(a.content || '')
    const tr = Array.isArray(a.trace) ? a.trace : []
    out.lastTool = tr.length ? tr[tr.length - 1] : null
    if (!out.pending && a.pending) out.pending = a.pending
  }
  out.status = 'history'
  return out
}

function emptyBlock(): HTMLElement {
  const box = el('div', 'v16-empty v16-empty-data')
  box.setAttribute('data-v16-cf-empty', '1')
  const inner = el('div', 'v16-empty-in')
  inner.appendChild(el('div', 'v16-empty-title', '当前没有需要确认的操作'))
  inner.appendChild(el('p', 'v16-empty-text', '需要你点头的写操作会停在这里等你确认；先去问点墨说一句话吧。'))
  const acts = el('div', 'v16-empty-acts')
  const chat = el('button', 'btn btn-primary', '返回对话', { type: 'button', 'data-v16-act': 'go-chat' }) as HTMLButtonElement
  const home = el('button', 'btn btn-sec', '回首页', { type: 'button', 'data-v16-act': 'go-home' }) as HTMLButtonElement
  acts.append(chat, home)
  inner.appendChild(acts)
  box.appendChild(inner)
  return box
}

function paint(root: HTMLElement, ctx: ScreenCtx, state: ConfirmState, snap: AgentRunSnapshot | null): 'ok' | 'empty' {
  const layer: any = ctx.layer
  const view = buildView(snap, state)
  const thread = q(root, '.cf-thread')
  if (!thread) return 'empty'

  const dateEl = q(root, '.cf-date')
  if (dateEl) {
    const d = new Date()
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    dateEl.textContent = '今天 · ' + V().ui.fmt.date(d) + ' ' + wd
  }

  const bubble = q(thread, '.cf-bubble')
  if (bubble) {
    if (view.userText) { bubble.hidden = false; bubble.textContent = view.userText }
    else bubble.hidden = true
  }

  // 工具行
  const toolRow = q(thread, '.cf-tool')
  if (toolRow) {
    let tName = ''
    let tCode = ''
    let tWait = ''
    let isErr = false
    if (view.pending) {
      tName = TOOL_LABEL[view.pending.tool] || view.pending.tool || '工具'
      tCode = String(view.pending.tool || '')
      tWait = '等确认'
    } else if (view.blocked) {
      tName = TOOL_LABEL[view.blocked.tool] || view.blocked.tool || '工具'
      tCode = String(view.blocked.tool || '')
      tWait = '被挡住'
      isErr = true
    } else if (view.lastTool) {
      tName = TOOL_LABEL[view.lastTool.name] || view.lastTool.name || '工具'
      tCode = String(view.lastTool.name || '')
      tWait = view.lastTool.ok === false ? '失败' : '完成'
      isErr = view.lastTool.ok === false
    }
    if (!tName) {
      toolRow.hidden = true
    } else {
      toolRow.hidden = false
      const nm = q(toolRow, '.cf-tool-name')
      const code = q(toolRow, '.cf-tool-code')
      const wait = q(toolRow, '.cf-wait')
      if (nm) nm.textContent = tName
      if (code) code.textContent = tCode
      if (wait) {
        wait.textContent = tWait
        wait.classList.toggle('v16-err', isErr)
      }
    }
  }

  // 结果文字（确认执行后这一轮的正文 / 错误）
  let sayNode = q(thread, '.cf-say')
  const sayText = view.sayText || (view.error && !view.running ? V().ui.errorText(view.error) : '')
  if (sayText) {
    if (!sayNode) {
      sayNode = el('p', 'cf-say')
      const cardNode = q(thread, '.cf-card')
      if (cardNode && cardNode.parentNode === thread) thread.insertBefore(sayNode, cardNode)
      else thread.appendChild(sayNode)
    }
    const isErr = !!(view.error && !view.sayText)
    sayNode.classList.toggle('v16-err', isErr)
    if (isErr) {
      sayNode.classList.remove('v16-md')
      sayNode.textContent = sayText
    } else {
      sayNode.classList.add('v16-md')
      if (window.V16Data.ui && window.V16Data.ui.renderMd) window.V16Data.ui.renderMd(sayNode, sayText)
      else sayNode.textContent = sayText
    }
  } else if (sayNode) {
    sayNode.remove()
  }

  // 确认卡
  const card = q(thread, '.cf-card')
  if (card) {
    card.hidden = !view.pending
    if (view.pending) {
      const p = view.pending
      const actT = q(card, '.cf-act-t')
      if (actT) actT.textContent = String(p.desc || TOOL_LABEL[p.tool] || p.tool || '这一步要改本机')
      const facts = q(card, '.cf-facts')
      if (facts) facts.textContent = state.facts
      const codeTx = q(card, '.cf-code-tx')
      if (codeTx) codeTx.textContent = JSON.stringify(p.args || {}, null, 2)
      const gateB = q(card, '.cf-gate b')
      if (gateB && state.ui.perm) gateB.textContent = permLabel(state.ui.perm.mode || '')
      const exec = q<HTMLButtonElement>(card, '.cf-exec')
      const drop = q<HTMLButtonElement>(card, '.cf-drop')
      if (exec) exec.disabled = view.running
      if (drop) drop.disabled = view.running
    }
  }

  // 被挡工具行
  const blocked = q(thread, '.cf-blocked')
  if (blocked) {
    blocked.hidden = !view.blocked
    if (view.blocked) {
      const mode = q(blocked, '.cf-mode')
      if (mode) {
        const e = view.blocked.error
        mode.textContent = /只看不改|只读/.test(e) ? '只看不改档' : (/计划/.test(e) ? '计划模式' : '被挡住')
      }
      const tx = q(blocked, '.cf-blocked-tx')
      if (tx) tx.textContent = '改本机的操作被挡住了'
      const reasonBtn = q(blocked, '.cf-reason')
      if (reasonBtn) {
        reasonBtn.setAttribute('aria-expanded', 'false')
        const sp = reasonBtn.querySelector('span')
        if (sp) sp.textContent = '点开见原因'
      }
    }
    // 原因面板由 interactive 点击时按真实 error 创建；这里只在面板已存在时同步内容
    const panel = q(thread, '.cf-reason-panel')
    if (panel) {
      if (view.blocked) panel.textContent = '工具：' + (view.blocked.tool || '—') + ' —— ' + view.blocked.error
      else panel.remove()
    }
  }

  // 空态
  thread.querySelectorAll('[data-v16-cf-empty]').forEach((n) => n.remove())
  if (!view.pending && !view.blocked && !view.running) {
    thread.appendChild(emptyBlock())
  }

  // 交互脚本读的真实数据
  layer.__v16CfPending = view.pending ? { tool: String(view.pending.tool || ''), args: view.pending.args || {}, desc: String(view.pending.desc || '') } : null
  layer.__v16CfBlocked = view.blocked || null

  // 状态条
  const stat = q(root, '.cf-stat')
  if (stat) {
    const addr = q(stat, '.cf-svc-addr')
    if (addr) addr.textContent = location.host || '本机'
    const spans = stat.querySelectorAll(':scope > span:not(.cf-stat-r)')
    const tok = view.usage && typeof view.usage.tok_s === 'number' ? String(view.usage.tok_s) : '—'
    if (spans[0]) {
      spans[0].replaceChildren(el('b', null, view.rounds + ' 轮 ' + view.steps + ' 步'), V().ui.textNode(' · ' + tok + ' tok/s'))
    }
    if (spans[1]) {
      let st = '空闲'
      if (view.running) st = view.status === 'stopping' ? '正在停…' : '执行中…'
      else if (view.status === 'done') st = view.pending ? '等确认' : '完成了'
      else if (view.status === 'error') st = '出错了'
      else if (view.status === 'stopped') st = '已停止'
      else if (view.status === 'history') st = view.pending ? '等确认' : '历史记录'
      spans[1].textContent = st
    }
    const pct = view.usage && typeof view.usage.ctx_pct === 'number' ? view.usage.ctx_pct : null
    const arc = q(stat, '.cf-ring .arc')
    if (arc) {
      const total = 43.98
      const dash = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100)) * total
      arc.setAttribute('stroke-dasharray', dash.toFixed(2) + ' ' + (total - dash).toFixed(2))
    }
    const ctxB = q(stat, '.cf-stat-r span b')
    if (ctxB) ctxB.textContent = pct == null ? '—' : String(Math.round(pct))
  }

  paintToolbar(root, state.ui)
  return view.pending || view.blocked || view.running || sayText ? 'ok' : 'empty'
}

async function load(ctx: ScreenCtx): Promise<ConfirmState> {
  const emptyUi: UiState = { perm: null, mode: null, effort: null }
  const base: ConfirmState = {
    runId: null, pending: null, blocked: null, history: [], sessions: [], ui: emptyUi, facts: '',
  }
  const g = V().requireWorkspace(ctx)
  if (g !== 'ok') return { ...base, guard: g as any }
  const snap = V().agent.current()
  const [hist, sess, ui] = await Promise.all([
    ctx.api.tool<any>('agent_history', { limit: 16 }, { signal: ctx.signal }),
    ctx.api.tool<any>('session_list', { limit: 8 }, { signal: ctx.signal }),
    loadUi(ctx),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  const history = hist.ok && hist.data && Array.isArray(hist.data.messages) ? hist.data.messages : []
  const sessions = sess.ok && sess.data && Array.isArray(sess.data.sessions) ? sess.data.sessions : []
  const curSid = sess.ok && sess.data ? String(sess.data.current || '') : ''
  for (const s of sessions) { if (s && curSid && String(s.id) === curSid) s.current = true }
  base.history = history
  base.sessions = sessions
  base.ui = ui
  base.runId = snap ? snap.id : null
  if (snap) {
    base.pending = snap.pending || (snap.end && snap.end.pending) || null
    base.blocked = findBlocked(snap.toolCalls || [])
  } else {
    const a = lastAssistant(history)
    if (a) {
      base.pending = a.pending || null
      base.blocked = findBlocked(Array.isArray(a.trace) ? a.trace : [])
    }
  }
  const ws = ctx.ws
  const date = ws && ws.exam_date ? ws.exam_date : ''
  const dl = date ? V().ui.fmt.daysLeft(date) : null
  const mpd = ws && ws.minutes_per_day != null ? ws.minutes_per_day : null
  base.facts = (date || '考试日未设') + ' · ' + (dl != null ? '距 ' + dl + ' 天' : '距考未算') + ' · ' + (mpd != null ? mpd + ' 分钟' : '每日时长未设')
  return base
}

function apply(ctx: ScreenCtx, state: ConfirmState): 'ok' | 'empty' | 'error' {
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
  renderSidebar(root, ctx, state.sessions)
  return paint(root, ctx, state, V().agent.current())
}

function setup(ctx: ScreenCtx, state: ConfirmState): () => void {
  const root = ctx.root
  let runId = state.runId
  let raf = 0
  const flush = (refresh: boolean) => {
    const snap = V().agent.current()
    V().redraw(ctx, () => { paint(root, ctx, state, snap) }, { refresh })
  }
  const off = V().agent.subscribe((ev: any) => {
    const run = ev && ev.run
    if (!run) return
    if (runId == null) {
      if (run.status !== 'running') return
      runId = run.id
    } else if (run.id !== runId) {
      if (run.status === 'running' && run.screen === 'aiconfirm') runId = run.id
      else return
    }
    if (ev.type === 'end') {
      const end = ev.end || {}
      flush(true)
      if (end.ask && V().isActive(ctx.layer, ctx.file)) {
        V().go('aiask.html')
      }
      return
    }
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      flush(false)
    })
  })
  return () => {
    off()
    if (raf) cancelAnimationFrame(raf)
  }
}

const def: ScreenDef<ConfirmState> = {
  file: 'aiconfirm.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
