/* aistop.html · AI 停止
   - 已停止记录来自 V16Data.agent 快照（status==='stopped' 或 end.stopped）；ctx.params.session_id 时读 session_events 回放
   - 进入本屏时 run 仍在跑 → 提供「停止」按钮调 V16Data.agent.stop()
   - 重新发送：会话最后一条 user 文本 → agent.start({text, focus:'aistop'})；接着干：agent.start({text:'', resume:true})
   - 工具条权限/模式/思考强度走真实接口；ASR 只显示 /api/asr/status 的真实状态 */
import type { AgentRunSnapshot, ScreenCtx, ScreenDef } from '../../types'

interface UiState { perm: any; mode: any; effort: any }

interface StopState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  stopped: boolean
  hasRecord: boolean
  sessionId: string
  userText: string
  answerText: string
  toolName: string
  toolArg: string
  toolOk: boolean | null
  rounds: number
  steps: number
  usage: any
  error: string
  history: any[]
  sessions: any[]
  ui: UiState
  providers: any | null
  lessonLine: string
  runId: number | null
}

const TOOL_LABEL: Record<string, string> = {
  bili_search: '搜 B 站课程', bili_verify: '核对课程', bili_pages: '拉分集表',
  course_add: '入库课程', course_add_many: '批量入库', plan_today: '排今日任务',
  plan_doc_write: '写方案', plan_set_budget: '设置预算', get_current_lesson: '取当前讲次',
  list_lessons: '列讲次', review_today: '看今日复习', ai_providers: '查模型状态',
}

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

function paintToolbar(root: HTMLElement, st: UiState, providers: any): void {
  const modeBtn = q(root, '[data-v16-role="mode"]')
  if (modeBtn && st.mode) {
    const cur = (st.mode.all || []).find((x: any) => x && x.on)
    const label = (cur && cur.cn) || st.mode.mode || '—'
    setVal(modeBtn, label, '模式：' + label)
  }
  const permBtn = q(root, '[data-v16-role="perm"]')
  if (permBtn && st.perm) {
    const map: Record<string, string> = { readonly: '只看不改', ask: '先问我', auto: '完全信任' }
    const cur = st.perm.mode || ''
    const why = ((st.perm.modes || []).find((x: any) => x && x.id === cur) || {}).why || ''
    setVal(permBtn, map[cur] || cur || '—', '权限档：' + (map[cur] || cur) + (why ? '（' + why + '）' : ''))
  }
  const modelBtn = q(root, '[data-v16-role="model"]')
  if (modelBtn && st.effort) {
    const lv = (st.effort.levels || []).find((x: any) => x && x.on) || null
    const label = lv ? lv.label : (st.effort.current || '—')
    const prov = providers && (providers.current_name || providers.current) ? ' · ' + (providers.current_name || providers.current) + (providers.model ? ' / ' + providers.model : '') : ''
    setVal(modelBtn, String(label), '思考强度：' + label + prov + (lv && lv.why ? '（' + lv.why + '）' : ''))
  }
}

function renderSidebar(root: HTMLElement, ctx: ScreenCtx, sessions: any[]): void {
  const ws = ctx.ws
  const date = ws && ws.exam_date ? ws.exam_date : ''
  const dl = date ? V().ui.fmt.daysLeft(date) : null
  const et = q(root, '.as-exam-top span:last-child')
  if (et) et.textContent = date || '未设'
  const en = q(root, '.as-exam-num b')
  if (en) en.textContent = dl != null ? String(dl) : '—'
  const groups = root.querySelectorAll('.as-group b')
  if (groups[0]) groups[0].textContent = String(sessions.length)
  const wl = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
  if (groups[1]) groups[1].textContent = String(wl.length || (ws ? 1 : 0))
  const sess = q(root, '.as-sess')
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
    const ava = q(root, '.as-ws-ava')
    if (ava) ava.textContent = ws.name.slice(0, 1) || '学'
    const nm = q(root, '.as-ws-tx b')
    if (nm) nm.textContent = ws.name
    const em = q(root, '.as-ws-tx em')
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

function argBrief(name: string, args: any): string {
  if (!args || typeof args !== 'object') return ''
  if (args.keyword) return '「' + String(args.keyword) + '」'
  if (args.bvid) return String(args.bvid)
  if (args.title) return '「' + String(args.title) + '」'
  if (args.name) return '「' + String(args.name) + '」'
  if (args.subject) return '「' + String(args.subject) + '」'
  return ''
}

function rowsFromEvents(events: any[]): { userText: string; answerText: string; tools: any[] } {
  let userText = ''
  let answerText = ''
  let tools: any[] = []
  const list = Array.isArray(events) ? events : []
  for (let i = 0; i < list.length; i++) {
    const e = list[i]
    if (!e || typeof e !== 'object') continue
    const k = e.kind
    const p = e.payload || {}
    if (k === 'turn/start') { userText = String(p.text || ''); answerText = ''; tools = [] }
    else if (k === 'assistant/message') { answerText = String(p.text || '') }
    else if (k === 'tool/call') { tools.push({ name: String(p.tool || ''), args: p.args, ok: undefined }) }
    else if (k === 'tool/result') {
      for (let j = tools.length - 1; j >= 0; j--) {
        if (tools[j].name === String(p.tool || '')) { tools[j].ok = p.ok; break }
      }
    }
  }
  return { userText, answerText, tools }
}

function emptyBlock(): HTMLElement {
  const box = el('div', 'v16-empty v16-empty-data')
  box.setAttribute('data-v16-as-empty', '1')
  const inner = el('div', 'v16-empty-in')
  inner.appendChild(el('div', 'v16-empty-title', '没有已停止的任务'))
  inner.appendChild(el('p', 'v16-empty-text', '在对话或执行中按「停」之后，半截回答和重新发送入口会出现在这里。'))
  const acts = el('div', 'v16-empty-acts')
  const chat = el('button', 'btn btn-primary', '去问点墨', { type: 'button', 'data-v16-act': 'go-chat' }) as HTMLButtonElement
  const home = el('button', 'btn btn-sec', '回首页', { type: 'button', 'data-v16-act': 'go-home' }) as HTMLButtonElement
  acts.append(chat, home)
  inner.appendChild(acts)
  box.appendChild(inner)
  return box
}

function paint(root: HTMLElement, ctx: ScreenCtx, state: StopState, snap: AgentRunSnapshot | null): 'ok' | 'empty' {
  const layer: any = ctx.layer
  const thread = q(root, '.as-thread')
  if (!thread) return 'empty'
  const end: any = snap && snap.end ? snap.end : null
  const running = !!(snap && (snap.status === 'running' || snap.status === 'stopping'))
  const stoppedNow = !!(snap && (snap.status === 'stopped' || (end && end.stopped)))
  const stopped = running ? false : (stoppedNow || state.stopped)
  const hasRecord = stopped || running || state.hasRecord

  let userText = state.userText
  let answerText = state.answerText
  let toolName = state.toolName
  let toolArg = state.toolArg
  let rounds = state.rounds
  let steps = state.steps
  let usage = state.usage
  if (snap && (running || stoppedNow)) {
    userText = String((snap.body && snap.body.text) || '') || userText || lastUser(state.history)
    answerText = snap.text || (end && end.text) || ''
    const calls = snap.toolCalls || []
    steps = calls.length
    const last = calls.length ? calls[calls.length - 1] : null
    toolName = last && last.name ? String(last.name) : toolName
    toolArg = last ? (argBrief(last.name, last.args) || String(last.summary || '').slice(0, 24)) : toolArg
    usage = end && end.usage ? end.usage : usage
    for (let i = snap.trace.length - 1; i >= 0; i--) {
      const ev = snap.trace[i]
      if (ev && ev.t === 'step' && typeof ev.n === 'number') { rounds = ev.n; break }
    }
    if (!rounds && end && typeof end.rounds === 'number') rounds = end.rounds
  }

  const dateEl = q(root, '.as-date')
  if (dateEl) {
    const d = new Date()
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    dateEl.textContent = '今天 · ' + V().ui.fmt.date(d) + ' ' + wd
  }

  const bubble = q(thread, '.as-bubble')
  if (bubble) {
    if (userText) { bubble.hidden = false; bubble.textContent = userText }
    else bubble.hidden = true
  }

  const toolRow = q(thread, '.as-tool')
  if (toolRow) {
    toolRow.hidden = !(hasRecord && (toolName || running))
    if (!toolRow.hidden) {
      const dot = q(toolRow, '.as-dot-gray')
      if (dot) dot.classList.toggle('v16-run', running)
      const nm = q(toolRow, '.as-tool-name')
      if (nm) nm.textContent = TOOL_LABEL[toolName] || toolName || '这一轮'
      const arg = q(toolRow, '.as-tool-arg')
      if (arg) arg.textContent = toolArg || ''
      const stTx = q(toolRow, '.as-tool-state span')
      if (stTx) stTx.textContent = running ? '跑着…' : (stopped ? '已停止' : '会话记录')
    }
  }

  const answer = q(thread, '.as-answer')
  if (answer) {
    answer.hidden = !answerText
    if (answerText) {
      answer.setAttribute('aria-label', stopped ? '半截回答' : '会话记录')
      const body = q(answer, '.as-answer-body')
      if (body) {
        body.classList.add('v16-md')
        if (window.V16Data.ui && window.V16Data.ui.renderMd) window.V16Data.ui.renderMd(body, answerText)
        else body.textContent = answerText
      }
      const les = q(answer, '.as-lesson')
      if (les) les.textContent = state.lessonLine || '—'
      const tm = q(answer, '.as-time')
      if (tm) tm.textContent = '—'
      const stopTx = q(answer, '.as-stopped')
      if (stopTx) {
        const mark = stopTx.querySelector('i')
        stopTx.textContent = ''
        if (mark) stopTx.appendChild(mark)
        else stopTx.appendChild(el('i', null, null, { 'aria-hidden': 'true' }))
        stopTx.appendChild(V().ui.textNode(stopped ? '（已停下）' : (state.error && !running ? '（没跑完）' : '（会话记录）')))
      }
    }
  }

  const halt = q(thread, '.as-halt')
  if (halt) {
    halt.hidden = !hasRecord
    if (hasRecord) {
      const txt = q(halt, '.as-halt-txt')
      if (txt) txt.textContent = running ? '这一轮还在跑' : (state.error && !stopped ? '这一轮没跑完' : '这一轮它停在半路了')
      const retry = q<HTMLButtonElement>(halt, '.as-retry')
      const go = q<HTMLButtonElement>(halt, '.as-go')
      if (retry) {
        if (running) {
          retry.textContent = '停止'
          retry.setAttribute('data-v16-act', 'stop')
          retry.disabled = false
        } else {
          retry.textContent = '重新发送'
          retry.setAttribute('data-v16-act', 'retry')
          retry.disabled = !userText
        }
      }
      if (go) {
        go.hidden = running
        go.disabled = !userText && !hasRecord
      }
    }
  }

  thread.querySelectorAll('[data-v16-as-empty]').forEach((n) => n.remove())
  if (!hasRecord) thread.appendChild(emptyBlock())

  // 状态条
  const stat = q(root, '.as-stat')
  if (stat) {
    const addr = q(stat, '.as-svc-addr')
    if (addr) addr.textContent = location.host || '本机'
    const stateBox = q(stat, '.as-state')
    if (stateBox) {
      const label = running ? '跑着…' : (stopped ? '已停止' : (hasRecord ? '会话记录' : '空闲'))
      const tok = usage && typeof usage.tok_s === 'number' ? String(usage.tok_s) : '—'
      stateBox.replaceChildren(
        el('i', 'as-sq', null, { 'aria-hidden': 'true' }),
        el('b', null, label),
        V().ui.textNode(' · ' + tok + ' tok/s'),
      )
    }
    const spans = stat.querySelectorAll(':scope > span:not(.as-state):not(.as-stat-r)')
    if (spans[0]) spans[0].textContent = state.lessonLine || '—'
    const pct = usage && typeof usage.ctx_pct === 'number' ? usage.ctx_pct : null
    const arc = q(stat, '.as-ring .arc')
    if (arc) {
      const total = 43.98
      const dash = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100)) * total
      arc.setAttribute('stroke-dasharray', dash.toFixed(2) + ' ' + (total - dash).toFixed(2))
    }
    const ctxB = q(stat, '.as-stat-r span b')
    if (ctxB) ctxB.textContent = pct == null ? '—' : String(Math.round(pct))
  }

  layer.__v16StopText = userText
  layer.__v16StopRunning = running
  layer.__v16StopHasRecord = hasRecord
  paintToolbar(root, state.ui, state.providers)
  return hasRecord ? 'ok' : 'empty'
}

async function load(ctx: ScreenCtx): Promise<StopState> {
  const base: StopState = {
    stopped: false, hasRecord: false, sessionId: '', userText: '', answerText: '',
    toolName: '', toolArg: '', toolOk: null, rounds: 0, steps: 0, usage: null, error: '',
    history: [], sessions: [], ui: { perm: null, mode: null, effort: null }, providers: null,
    lessonLine: '', runId: null,
  }
  const g = V().requireWorkspace(ctx)
  if (g !== 'ok') return { ...base, guard: g as any }
  const snap = V().agent.current()
  const sid = String(ctx.params.session_id || '').trim()
  base.sessionId = sid
  base.runId = snap ? snap.id : null
  const running = !!(snap && (snap.status === 'running' || snap.status === 'stopping'))
  const stoppedNow = !!(snap && (snap.status === 'stopped' || (snap.end && snap.end.stopped)))

  const wantEvents = !!sid && !stoppedNow && !running
  const [sess, hist, ui, prov, cur, evs] = await Promise.all([
    ctx.api.tool<any>('session_list', { limit: 6 }, { signal: ctx.signal }),
    ctx.api.tool<any>('agent_history', { limit: 16 }, { signal: ctx.signal }),
    loadUi(ctx),
    ctx.api.tool<any>('ai_providers', {}, { signal: ctx.signal }),
    ctx.api.tool<any>('get_current_lesson', {}, { signal: ctx.signal }),
    wantEvents ? ctx.api.tool<any>('session_events', { sid, limit: 400 }, { signal: ctx.signal }) : Promise.resolve(null as any),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  base.sessions = sess.ok && sess.data && Array.isArray(sess.data.sessions) ? sess.data.sessions : []
  const curSid = sess.ok && sess.data ? String(sess.data.current || '') : ''
  for (const s of base.sessions) { if (s && curSid && String(s.id) === curSid) s.current = true }
  base.history = hist.ok && hist.data && Array.isArray(hist.data.messages) ? hist.data.messages : []
  base.ui = ui
  base.providers = prov.ok && prov.data ? prov.data : null

  const curD: any = cur.ok ? cur.data : null
  if (curD && curD.lesson) {
    const title = String(curD.lesson.title || curD.lesson.id || '—')
    const pos = typeof curD.pos_sec === 'number' && curD.pos_sec > 0 ? V().ui.fmt.duration(curD.pos_sec) : ''
    base.lessonLine = title + (pos ? ' · ' + pos : '')
  } else {
    base.lessonLine = '—'
  }

  if (stoppedNow && snap) {
    const end: any = snap.end || null
    base.stopped = true
    base.hasRecord = true
    base.userText = String((snap.body && snap.body.text) || '') || lastUser(base.history)
    base.answerText = snap.text || (end && end.text) || ''
    const calls = snap.toolCalls || []
    base.steps = calls.length
    const last = calls.length ? calls[calls.length - 1] : null
    if (last) {
      base.toolName = String(last.name || '')
      base.toolArg = argBrief(last.name, last.args) || String(last.summary || '').slice(0, 24)
      base.toolOk = last.ok === undefined ? null : !!last.ok
    }
    base.usage = end && end.usage ? end.usage : null
    for (let i = snap.trace.length - 1; i >= 0; i--) {
      const ev = snap.trace[i]
      if (ev && ev.t === 'step' && typeof ev.n === 'number') { base.rounds = ev.n; break }
    }
    if (!base.rounds && end && typeof end.rounds === 'number') base.rounds = end.rounds
    base.error = snap.error && snap.error.message ? String(snap.error.message) : ''
  } else if (running && snap) {
    base.hasRecord = true
    base.userText = String((snap.body && snap.body.text) || '')
    base.answerText = snap.text || ''
  } else if (wantEvents && evs && evs.ok && evs.data && Array.isArray(evs.data.events)) {
    const rec = rowsFromEvents(evs.data.events)
    base.userText = rec.userText
    base.answerText = rec.answerText
    base.steps = rec.tools.length
    const last = rec.tools.length ? rec.tools[rec.tools.length - 1] : null
    if (last) {
      base.toolName = String(last.name || '')
      base.toolArg = argBrief(last.name, last.args)
    }
    base.hasRecord = !!(base.userText || base.answerText)
  }
  return base
}

function apply(ctx: ScreenCtx, state: StopState): 'ok' | 'empty' | 'error' {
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

function setup(ctx: ScreenCtx, state: StopState): () => void {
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
      if (run.status === 'running' && run.screen === 'aistop') {
        runId = run.id
        state.runId = run.id
        state.stopped = false
        state.error = ''
      } else return
    }
    if (ev.type === 'end') {
      const end = ev.end || {}
      const snapNow = V().agent.current()
      state.runId = run.id
      state.userText = String((snapNow && snapNow.body && snapNow.body.text) || '') || state.userText
      state.answerText = (snapNow && snapNow.text) || end.text || ''
      state.stopped = !!(end.stopped || (snapNow && snapNow.status === 'stopped'))
      state.hasRecord = true
      state.error = state.stopped ? '' : (end.ok ? '' : String(end.error || (snapNow && snapNow.error && snapNow.error.message) || '这一轮没跑完'))
      flush(true)
      if (V().isActive(ctx.layer, ctx.file)) {
        if (end.pending) { V().go('aiconfirm.html'); return }
        if (end.ask) { V().go('aiask.html'); return }
        if (end.ok && !state.stopped) { V().go('airun.html'); return }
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

const def: ScreenDef<StopState> = {
  file: 'aistop.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
