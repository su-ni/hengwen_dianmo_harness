/* aiask.html · AI 提问卡
   - 待回答的 ask 来自 V16Data.agent 快照（end.ask / snap.ask，agent._ask_of 规范化后的单问/多问）
   - 无活动 ask 时从 agent_history 重建「已答」行（只有历史里带 ask 的记录能重建，重建不出不编）
   - 提交：选中 value / 自写内容拼成文本 → agent.start({text, focus:'aiask'}) 留在本屏订阅
   - 下一轮出 pending → aiconfirm；end.ask 为空但有正文 → 显示正文并提示可继续输入
   - 状态条 rounds/usage/ctx 全部来自真实 end；服务地址取 location.host */
import type { AgentRunSnapshot, ApiError, ScreenCtx, ScreenDef } from '../../types'

interface UiState { perm: any; mode: any; effort: any }

interface AskState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  runId: number | null
  ask: any | null
  answered: Array<{ q: string; a: string }>
  history: any[]
  sessions: any[]
  ui: UiState
}

const ICON_CHECK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
const ICON_ARROW = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const ICON_CAL = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3M16 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/></svg>'
const ICON_PEN = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m13.5 7.5 3 3"/></svg>'
const ICON_DOT = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/></svg>'
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'

function V(): typeof window.V16Data { return window.V16Data }
function el(tag: string, cls?: string | null, text?: string | null, attrs?: Record<string, string | null | undefined>): HTMLElement {
  return V().ui.el(tag, cls || undefined, text, attrs)
}
function q<T extends Element = HTMLElement>(root: ParentNode, sel: string): T | null {
  return root.querySelector(sel) as T | null
}
function circ(n: number): string {
  return n >= 1 && n <= CIRC.length ? CIRC.charAt(n - 1) : '#' + n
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

function paintToolbar(root: HTMLElement, st: UiState): void {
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
    setVal(modelBtn, String(label), '思考强度：' + label + (lv && lv.why ? '（' + lv.why + '）' : ''))
  }
}

function renderSidebar(root: HTMLElement, ctx: ScreenCtx, sessions: any[]): void {
  const ws = ctx.ws
  const date = ws && ws.exam_date ? ws.exam_date : ''
  const dl = date ? V().ui.fmt.daysLeft(date) : null
  const et = q(root, '.ask-exam-top span:last-child')
  if (et) et.textContent = date || '未设'
  const en = q(root, '.ask-exam-num b')
  if (en) en.textContent = dl != null ? String(dl) : '—'
  const groups = root.querySelectorAll('.ask-group b')
  if (groups[0]) groups[0].textContent = String(sessions.length)
  const wl = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
  if (groups[1]) groups[1].textContent = String(wl.length || (ws ? 1 : 0))
  const sess = q(root, '.ask-sess')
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
    const ava = q(root, '.ask-ws-ava')
    if (ava) ava.textContent = ws.name.slice(0, 1) || '学'
    const nm = q(root, '.ask-ws-tx b')
    if (nm) nm.textContent = ws.name
    const em = q(root, '.ask-ws-tx em')
    if (em) em.textContent = (date || '未设考试日') + (dl != null ? ' · 距 ' + dl + ' 天' : '')
  }
}

function rowsFromEvents(events: any[]): { userText: string; answerText: string } {
  let userText = ''
  let answerText = ''
  const list = Array.isArray(events) ? events : []
  for (let i = 0; i < list.length; i++) {
    const e = list[i]
    if (!e || typeof e !== 'object') continue
    const p = e.payload || {}
    if (e.kind === 'turn/start') { userText = String(p.text || ''); answerText = '' }
    else if (e.kind === 'assistant/message') { answerText = String(p.text || '') }
  }
  return { userText, answerText }
}

function rebuildAnswered(history: any[]): Array<{ q: string; a: string }> {
  const out: Array<{ q: string; a: string }> = []
  for (let i = 0; i < history.length; i++) {
    const r = history[i]
    if (r && r.role === 'assistant' && r.ask && r.ask.question) {
      for (let j = i + 1; j < history.length; j++) {
        const u = history[j]
        if (u && u.role === 'user' && (u.content || '').trim()) {
          out.push({ q: String(r.ask.question), a: String(u.content).trim() })
          break
        }
      }
    }
  }
  return out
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

interface View {
  ask: any | null
  running: boolean
  status: string
  userText: string
  sayText: string
  answered: Array<{ q: string; a: string }>
  rounds: number
  steps: number
  usage: any
  error: ApiError | null
  pending: any | null
  end: any | null
}

function buildView(snap: AgentRunSnapshot | null, state: AskState): View {
  const out: View = {
    ask: null, running: false, status: 'idle', userText: '', sayText: '',
    answered: state.answered || [], rounds: 0, steps: 0, usage: null, error: null, pending: null, end: null,
  }
  if (snap) {
    const end: any = snap.end || null
    out.running = snap.status === 'running' || snap.status === 'stopping'
    out.status = snap.status
    out.ask = out.running ? null : (snap.ask || (end && end.ask) || null)
    out.userText = String((snap.body && snap.body.text) || '') || lastUser(state.history)
    out.sayText = snap.text || (end && end.text) || ''
    out.usage = end && end.usage ? end.usage : null
    out.steps = (snap.toolCalls || []).length
    out.error = snap.error || null
    out.pending = snap.pending || (end && end.pending) || null
    out.end = end
    for (let i = snap.trace.length - 1; i >= 0; i--) {
      const ev = snap.trace[i]
      if (ev && ev.t === 'step' && typeof ev.n === 'number') { out.rounds = ev.n; break }
    }
    if (!out.rounds && end && typeof end.rounds === 'number') out.rounds = end.rounds
    return out
  }
  const a = lastAssistant(state.history)
  out.ask = state.ask
  out.userText = lastUser(state.history)
  out.sayText = a ? String(a.content || '') : ''
  out.status = 'history'
  return out
}

function askGroups(ask: any): any[] {
  if (ask && Array.isArray(ask.groups) && ask.groups.length) return ask.groups
  return [{
    question: ask && ask.question ? String(ask.question) : '请选择',
    options: ask && Array.isArray(ask.options) ? ask.options : [],
    multi: !!(ask && ask.multi),
  }]
}

function isDateLike(s: string): boolean {
  return /^\d{4}-\d{1,2}-\d{1,2}$/.test(s.trim())
}

function emptyBlock(hasSay: boolean, pending: any, error: ApiError | null): HTMLElement {
  const box = el('div', 'v16-empty v16-empty-data')
  box.setAttribute('data-v16-ask-empty', '1')
  const inner = el('div', 'v16-empty-in')
  if (pending) {
    inner.appendChild(el('div', 'v16-empty-title', '这一步要你确认'))
    inner.appendChild(el('p', 'v16-empty-text', String(pending.desc || pending.tool || '有一个写操作在等确认。')))
    const acts = el('div', 'v16-empty-acts')
    const go = el('button', 'btn btn-primary', '去确认', { type: 'button', 'data-v16-act': 'go-aiconfirm' }) as HTMLButtonElement
    acts.appendChild(go)
    inner.appendChild(acts)
  } else if (error) {
    inner.appendChild(el('div', 'v16-empty-title', '这一轮没跑完'))
    inner.appendChild(el('p', 'v16-empty-text', V().ui.errorText(error)))
    const acts = el('div', 'v16-empty-acts')
    const go = el('button', 'btn btn-primary', '去断网页', { type: 'button', 'data-v16-act': 'go-aioffline' }) as HTMLButtonElement
    acts.appendChild(go)
    inner.appendChild(acts)
  } else {
    inner.appendChild(el('div', 'v16-empty-title', '当前没有待回答的问题'))
    inner.appendChild(el('p', 'v16-empty-text', hasSay
      ? '上面是助手最后一句；可以继续在下方输入，或去问点墨开始一段新对话。'
      : '去问点墨说一句话；需要你选的时候，提问卡会出现在这里。'))
    const acts = el('div', 'v16-empty-acts')
    const go = el('button', 'btn btn-primary', '去问点墨', { type: 'button', 'data-v16-act': 'go-chat' }) as HTMLButtonElement
    const home = el('button', 'btn btn-sec', '回首页', { type: 'button', 'data-v16-act': 'go-home' }) as HTMLButtonElement
    acts.append(go, home)
    inner.appendChild(acts)
  }
  box.appendChild(inner)
  return box
}

function paintCard(root: HTMLElement, ctx: ScreenCtx, layer: any, view: View): void {
  const card = q(root, '.ask-card')
  if (!card) return
  if (!view.ask) {
    card.hidden = true
    layer.__v16AskMeta = []
    const stale = q(card, '.ask-opts')
    if (stale) stale.replaceChildren()
    const leftTx = q(card, '.ask-left span')
    if (leftTx) leftTx.textContent = '—'
    return
  }
  const groups = askGroups(view.ask)
  const key = JSON.stringify(groups.map((g: any) => [g.question, (g.options || []).map((o: any) => [o.label, o.value])]))
  if (layer.__v16AskKey !== key) {
    layer.__v16AskKey = key
    card.classList.remove('v16-closed')
    layer.__v16AskMeta = groups.map((g: any) => ({ multi: !!g.multi }))
  }
  card.hidden = false
  const headQ = groups.length > 1 ? String(view.ask.question || '有几件事想先问清楚') : String(groups[0].question || '请选择')
  card.setAttribute('aria-label', headQ)
  const no = q(card, '.ask-no')
  if (no) no.textContent = circ(view.answered.length + 2)
  const qt = q(card, '.ask-q')
  if (qt) qt.textContent = headQ
  const tag = q(card, '.ask-tag span')
  if (tag) tag.textContent = groups.length > 1 ? '多问' : (groups[0].multi ? '多选' : '单选')

  const opts = q(card, '.ask-opts')
  if (opts) {
    opts.replaceChildren()
    groups.forEach((g: any, gi: number) => {
      if (groups.length > 1) opts.appendChild(el('div', 'ask-grp-q', (gi + 1) + '. ' + String(g.question || ''), { 'data-gid': String(gi) }))
      const list = Array.isArray(g.options) ? g.options : []
      list.forEach((o: any) => {
        const label = String(o && o.label != null ? o.label : (o && o.value != null ? o.value : ''))
        const value = String(o && o.value != null ? o.value : (o && o.label != null ? o.label : ''))
        const b = el('button', 'ask-opt', null, {
          type: 'button', 'data-gid': String(gi), 'data-value': value,
          'data-label': label, 'aria-pressed': 'false',
        }) as HTMLButtonElement
        b.appendChild(el('span', 'ask-radio', null, { 'aria-hidden': 'true' }))
        const ico = el('span', 'ask-opt-ico', null, { 'aria-hidden': 'true' })
        ico.innerHTML = isDateLike(label) ? ICON_CAL : ICON_DOT
        b.appendChild(ico)
        const tx = el('span', 'ask-opt-tx')
        const lb = el('b', isDateLike(label) ? 'ask-opt-date' : 'ask-opt-label', label)
        tx.appendChild(lb)
        if (isDateLike(label)) {
          const dl = V().ui.fmt.daysLeft(label)
          if (dl != null) {
            const days = el('span', 'ask-opt-days')
            days.append(V().ui.textNode('（距 '), el('b', null, String(dl)), V().ui.textNode(' 天）'))
            tx.appendChild(days)
          }
        }
        b.appendChild(tx)
        opts.appendChild(b)
      })
      const wr = el('label', 'ask-write')
      const wico = el('span', 'ask-write-ico', null, { 'aria-hidden': 'true' })
      wico.innerHTML = ICON_PEN
      wr.appendChild(wico)
      const input = el('input', 'ask-write-in', null, {
        type: 'text', placeholder: '自己写…', 'aria-label': '自己写', 'data-gid': String(gi),
      }) as HTMLInputElement
      wr.appendChild(input)
      opts.appendChild(wr)
    })
  }

  const left = q(card, '.ask-left span')
  if (left) left.textContent = '还有 ' + groups.length + ' 个没答'
  const leftBox = q(card, '.ask-left')
  if (leftBox) leftBox.classList.remove('v16-on')
  const send = q<HTMLButtonElement>(card, '.ask-send')
  if (send) {
    send.disabled = view.running
    const sp = send.querySelector('span')
    if (sp) sp.textContent = view.running ? '等回答…' : '发出去'
  }
}

function paintStat(root: HTMLElement, view: View): void {
  const stat = q(root, '.ask-stat')
  if (!stat) return
  const addr = q(stat, '.ask-svc-addr')
  if (addr) addr.textContent = location.host || '本机'
  const spans = stat.querySelectorAll(':scope > span:not(.ask-stat-r)')
  const tok = view.usage && typeof view.usage.tok_s === 'number' ? String(view.usage.tok_s) : '—'
  if (spans[0]) {
    spans[0].replaceChildren(el('b', null, view.rounds + ' 轮 ' + view.steps + ' 步'), V().ui.textNode(' · ' + tok + ' tok/s'))
  }
  if (spans[1]) {
    let st = '空闲'
    if (view.running) st = view.status === 'stopping' ? '正在停…' : '等回答'
    else if (view.status === 'done') st = view.ask ? '等回答' : '完成了'
    else if (view.status === 'error') st = '出错了'
    else if (view.status === 'stopped') st = '已停止'
    else if (view.status === 'history') st = view.ask ? '等回答' : '历史记录'
    spans[1].textContent = st
  }
  const pct = view.usage && typeof view.usage.ctx_pct === 'number' ? view.usage.ctx_pct : null
  const arc = q(stat, '.ask-ring .arc')
  if (arc) {
    const total = 43.98
    const dash = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100)) * total
    arc.setAttribute('stroke-dasharray', dash.toFixed(2) + ' ' + (total - dash).toFixed(2))
  }
  const ctxB = q(stat, '.ask-stat-r span b')
  if (ctxB) ctxB.textContent = pct == null ? '—' : String(Math.round(pct))
}

function paint(root: HTMLElement, ctx: ScreenCtx, state: AskState, snap: AgentRunSnapshot | null): 'ok' | 'empty' {
  const layer: any = ctx.layer
  const view = buildView(snap, state)
  const thread = q(root, '.ask-thread')
  if (!thread) return 'empty'

  const dateEl = q(root, '.ask-date')
  if (dateEl) {
    const d = new Date()
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    dateEl.textContent = '今天 · ' + V().ui.fmt.date(d) + ' ' + wd
  }

  const bubble = q(thread, '.ask-bubble')
  if (bubble) {
    if (view.userText) { bubble.hidden = false; bubble.textContent = view.userText }
    else bubble.hidden = true
  }

  // 已答行：重建（无历史依据就不显示）
  thread.querySelectorAll('.ask-done').forEach((n) => n.remove())
  const sayNode = q(thread, '.ask-say')
  view.answered.slice(-3).forEach((a, i) => {
    const done = el('div', 'ask-done')
    done.innerHTML = ICON_CHECK
    done.appendChild(el('b', 'ask-done-no', circ(view.answered.length - Math.min(3, view.answered.length) + i + 1)))
    done.appendChild(el('span', null, '已答：' + a.q + ' → ' + a.a))
    if (sayNode && sayNode.parentNode === thread) thread.insertBefore(done, sayNode)
    else thread.appendChild(done)
  })

  if (sayNode) {
    if (view.sayText) {
      sayNode.hidden = false
      sayNode.classList.add('v16-md')
      if (window.V16Data.ui && window.V16Data.ui.renderMd) window.V16Data.ui.renderMd(sayNode, view.sayText)
      else sayNode.textContent = view.sayText
    } else sayNode.hidden = true
  }

  thread.querySelectorAll('[data-v16-ask-empty]').forEach((n) => n.remove())
  if (!view.ask && !view.running) {
    thread.appendChild(emptyBlock(!!view.sayText, view.pending, view.error))
  }

  paintCard(root, ctx, layer, view)
  paintStat(root, view)
  paintToolbar(root, state.ui)
  return view.ask || view.running ? 'ok' : 'empty'
}

async function load(ctx: ScreenCtx): Promise<AskState> {
  const emptyUi: UiState = { perm: null, mode: null, effort: null }
  const base: AskState = { runId: null, ask: null, answered: [], history: [], sessions: [], ui: emptyUi }
  const g = V().requireWorkspace(ctx)
  if (g !== 'ok') return { ...base, guard: g as any }
  const snap = V().agent.current()
  const sid = String(ctx.params.session_id || '').trim()
  const ask0 = snap ? (snap.status === 'running' || snap.status === 'stopping' ? null : (snap.ask || (snap.end && snap.end.ask) || null)) : null
  const wantEv = !!sid && !ask0 && !(snap && (snap.status === 'running' || snap.status === 'stopping'))
  const [hist, sess, ui, evs] = await Promise.all([
    ctx.api.tool<any>('agent_history', { limit: 24 }, { signal: ctx.signal }),
    ctx.api.tool<any>('session_list', { limit: 8 }, { signal: ctx.signal }),
    loadUi(ctx),
    wantEv ? ctx.api.tool<any>('session_events', { sid, limit: 400 }, { signal: ctx.signal }) : Promise.resolve(null as any),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  const history: any[] = hist.ok && hist.data && Array.isArray(hist.data.messages) ? hist.data.messages.slice() : []
  if (evs && evs.ok && evs.data && Array.isArray(evs.data.events)) {
    const rec = rowsFromEvents(evs.data.events)
    if (rec.userText) history.push({ role: 'user', content: rec.userText })
    if (rec.answerText) history.push({ role: 'assistant', content: rec.answerText })
  }
  const sessions = sess.ok && sess.data && Array.isArray(sess.data.sessions) ? sess.data.sessions : []
  const curSid = sess.ok && sess.data ? String(sess.data.current || '') : ''
  for (const s of sessions) { if (s && curSid && String(s.id) === curSid) s.current = true }
  const answered = rebuildAnswered(history)
  return { runId: snap ? snap.id : null, ask: ask0, answered, history, sessions, ui }
}

function apply(ctx: ScreenCtx, state: AskState): 'ok' | 'empty' | 'error' {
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

function setup(ctx: ScreenCtx, state: AskState): () => void {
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
      if (run.status === 'running' && run.screen === 'aiask') runId = run.id
      else return
    }
    if (ev.type === 'end') {
      const end = ev.end || {}
      flush(true)
      if (end.pending && V().isActive(ctx.layer, ctx.file)) {
        V().go('aiconfirm.html')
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

const def: ScreenDef<AskState> = {
  file: 'aiask.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
