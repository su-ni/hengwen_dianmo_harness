/* aioffline.html · AI 断网 / 模型不可用
   - base 失败 → 直接按「服务连不上」渲染（真实 errorText，不显示「还没有工作区」）
   - base 正常但模型不可用 → ai_providers（providers[].why）+ /api/health 判定，原因如实显示
   - 重试：V16Data.base({force:true})，连上后重发上一条 text；接着干：agent.start({text:'', resume:true})
   - 地址取 location.host；没有失败记录 → 空态「当前没有失败记录」+ 回问点墨 */
import type { AgentRunSnapshot, ApiError, ScreenCtx, ScreenDef } from '../../types'

interface UiState { perm: any; mode: any; effort: any }
type Kind = '' | 'network' | 'service' | 'model'

interface OfflineState {
  guard?: 'no_workspace' | 'loading'
  baseDown: boolean
  baseErr: ApiError | null
  kind: Kind
  reason: string
  modelLine: string
  serviceOk: boolean
  failedText: string
  stopped: boolean
  history: any[]
  sessions: any[]
  ui: UiState
  runId: number | null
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
  const et = q(root, '.ao-exam-top span:last-child')
  if (et) et.textContent = date || '未设'
  const en = q(root, '.ao-exam-num b')
  if (en) en.textContent = dl != null ? String(dl) : '—'
  const groups = root.querySelectorAll('.ao-group b')
  if (groups[0]) groups[0].textContent = String(sessions.length)
  const wl = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
  if (groups[1]) groups[1].textContent = String(wl.length || (ws ? 1 : 0))
  const sess = q(root, '.ao-sess')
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
    const ava = q(root, '.ao-ws-ava')
    if (ava) ava.textContent = ws.name.slice(0, 1) || '学'
    const nm = q(root, '.ao-ws-tx b')
    if (nm) nm.textContent = ws.name
    const em = q(root, '.ao-ws-tx em')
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

function emptyBlock(): HTMLElement {
  const box = el('div', 'v16-empty v16-empty-data')
  box.setAttribute('data-v16-ao-empty', '1')
  const inner = el('div', 'v16-empty-in')
  inner.appendChild(el('div', 'v16-empty-title', '当前没有失败记录'))
  inner.appendChild(el('p', 'v16-empty-text', '本机服务在、模型也能用。去问点墨说一句话；真的断网或模型不可用时，这里会给出原因和重试入口。'))
  const acts = el('div', 'v16-empty-acts')
  const chat = el('button', 'btn btn-primary', '去问点墨', { type: 'button', 'data-v16-act': 'go-chat' }) as HTMLButtonElement
  const home = el('button', 'btn btn-sec', '回首页', { type: 'button', 'data-v16-act': 'go-home' }) as HTMLButtonElement
  acts.append(chat, home)
  inner.appendChild(acts)
  box.appendChild(inner)
  return box
}

function paint(root: HTMLElement, ctx: ScreenCtx, state: OfflineState, snap: AgentRunSnapshot | null): 'ok' | 'empty' | 'error' {
  const layer: any = ctx.layer
  const thread = q(root, '.ao-thread')
  if (!thread) return 'empty'
  const kind: Kind = state.kind
  const end: any = snap && snap.end ? snap.end : null
  const usage = end && end.usage ? end.usage : null
  const addr = location.host || '本机'

  const dateEl = q(root, '.ao-date')
  if (dateEl) {
    const d = new Date()
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    dateEl.textContent = '今天 · ' + V().ui.fmt.date(d) + ' ' + wd
  }

  const bubble = q(thread, '.ao-bubble')
  if (bubble) {
    if (state.failedText) { bubble.hidden = false; bubble.textContent = state.failedText }
    else bubble.hidden = true
  }

  const isRunning = !!(snap && (snap.status === 'running' || snap.status === 'stopping'))

  // 红气泡（服务连不上）
  const hero = q(thread, '.ao-err-hero')
  const showHero = !isRunning && (state.baseDown || kind === 'network' || kind === 'service')
  if (hero) {
    hero.hidden = !showHero
    if (showHero) {
      const main = q(hero, '.ao-err-main')
      if (main) {
        main.replaceChildren(
          V().ui.textNode('连不上本机服务'),
          V().ui.textNode(' —— '),
          el('b', 'ao-addr', addr),
          V().ui.textNode(' 没响应'),
        )
      }
      const note = q(hero, '.ao-err-note span')
      if (note) note.textContent = '（' + (state.reason || '没答完') + '）'
    }
  }

  // 黄卡（停在半路 + 重试/接着干）
  const halt = q(thread, '.ao-halt')
  const showHalt = !!(isRunning || state.baseDown || kind || state.stopped)
  if (halt) {
    halt.hidden = !showHalt
    if (showHalt) {
      const txt = q(halt, '.ao-halt-txt')
      if (txt) {
        txt.textContent = isRunning ? '这一轮正在重新跑' : (state.stopped && !kind ? '这一轮被停下了' : '这一轮它停在半路了')
      }
    }
  }

  // 紧凑红气泡（模型不可用 + 设置）
  const sm = q(thread, '.ao-err-sm')
  if (sm) {
    const showSm = !isRunning && kind === 'model'
    sm.hidden = !showSm
    if (showSm) {
      const line = q(sm, '.ao-err-line')
      if (line) line.textContent = '现在没有能用的模型：' + (state.modelLine || state.reason || '原因没拿到')
    }
  }

  thread.querySelectorAll('[data-v16-ao-empty]').forEach((n) => n.remove())
  if (!showHalt && !showHero && !(sm && !sm.hidden)) {
    thread.appendChild(emptyBlock())
  }

  // 状态条
  const stat = q(root, '.ao-stat')
  if (stat) {
    const svc = q(stat, '.ao-svc')
    if (svc) svc.classList.toggle('v16-ok', !!state.serviceOk && !state.baseDown)
    const sa = q(stat, '.ao-svc-addr')
    if (sa) sa.textContent = addr
    const ss = q(stat, '.ao-svc-state')
    if (ss) ss.textContent = state.baseDown ? '未响应' : (state.serviceOk ? '正常' : '未响应')
    const spans = stat.querySelectorAll(':scope > span:not(.ao-stat-r)')
    // spans: [ao-svc, tok/s, 状态]
    const tok = usage && typeof usage.tok_s === 'number' ? String(usage.tok_s) : '—'
    if (spans[1]) spans[1].replaceChildren(el('b', null, tok === '—' ? '—' : tok), V().ui.textNode(' tok/s'))
    if (spans[2]) {
      let st = '空闲'
      if (state.baseDown || kind === 'network') st = '未连接'
      else if (kind === 'service') st = '服务异常'
      else if (kind === 'model') st = '模型不可用'
      else if (state.stopped) st = '已停止'
      else if (snap && (snap.status === 'running' || snap.status === 'stopping')) st = '跑着…'
      spans[2].textContent = st
    }
    const pct = usage && typeof usage.ctx_pct === 'number' ? usage.ctx_pct : null
    const arc = q(stat, '.ao-ring .arc')
    if (arc) {
      const total = 43.98
      const dash = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100)) * total
      arc.setAttribute('stroke-dasharray', dash.toFixed(2) + ' ' + (total - dash).toFixed(2))
    }
    const ctxB = q(stat, '.ao-stat-r span b')
    if (ctxB) ctxB.textContent = pct == null ? '—' : String(Math.round(pct))
  }

  layer.__v16OfflineBaseDown = state.baseDown
  layer.__v16OfflineText = state.failedText
  paintToolbar(root, state.ui)
  return state.baseDown ? 'error' : (showHalt ? 'ok' : 'empty')
}

async function load(ctx: ScreenCtx): Promise<OfflineState> {
  const base: OfflineState = {
    baseDown: false, baseErr: null, kind: '', reason: '', modelLine: '', serviceOk: false,
    failedText: '', stopped: false, history: [], sessions: [], ui: { perm: null, mode: null, effort: null }, runId: null,
  }
  const V0 = V()
  const g = V0.requireWorkspace(ctx)
  if (g === 'loading') return { ...base, guard: 'loading' }

  const pk = String(ctx.params.kind || '')
  const paramKind: Kind = (pk === 'network' || pk === 'service' || pk === 'model') ? pk : ''

  if (g === 'base_error' || !ctx.base) {
    base.baseDown = true
    base.baseErr = V0.baseError || ctx.baseError || { kind: 'network', message: '连不上本机服务' }
    base.kind = paramKind || 'network'
    base.reason = V0.ui.errorText(base.baseErr)
    base.failedText = String(ctx.params.text || '')
    return base
  }
  if (g === 'no_workspace') return { ...base, guard: 'no_workspace' }

  const snap = V0.agent.current()
  base.runId = snap ? snap.id : null
  const [health, prov, sess, hist, ui] = await Promise.all([
    ctx.api.get<any>('/api/health', { signal: ctx.signal, timeoutMs: 5000 }),
    ctx.api.tool<any>('ai_providers', {}, { signal: ctx.signal, timeoutMs: 10000 }),
    ctx.api.tool<any>('session_list', { limit: 8 }, { signal: ctx.signal }),
    ctx.api.tool<any>('agent_history', { limit: 12 }, { signal: ctx.signal }),
    loadUi(ctx),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  base.serviceOk = !!(health.ok && health.data && health.data.ok !== false)
  base.sessions = sess.ok && sess.data && Array.isArray(sess.data.sessions) ? sess.data.sessions : []
  const curSid = sess.ok && sess.data ? String(sess.data.current || '') : ''
  for (const s of base.sessions) { if (s && curSid && String(s.id) === curSid) s.current = true }
  base.history = hist.ok && hist.data && Array.isArray(hist.data.messages) ? hist.data.messages : []
  base.ui = ui
  base.failedText = lastUser(base.history) || (snap && snap.body && snap.body.text ? String(snap.body.text) : '') || String(ctx.params.text || '')

  const providers = prov.ok && prov.data ? prov.data : null
  const curProv = providers && Array.isArray(providers.providers)
    ? (providers.providers.find((p: any) => p && p.provider === providers.current) || null)
    : null
  let kind: Kind = paramKind
  let reason = ''
  let modelLine = ''

  const end: any = snap && snap.end ? snap.end : null
  const err = snap ? snap.error : null
  if (snap && (snap.status === 'error' || (end && end.ok === false))) {
    if (!kind) kind = err && (err.kind === 'network' || err.kind === 'timeout') ? 'network' : 'model'
    reason = String((end && end.error) || (err && err.message) || '这一轮没跑完')
  } else if (snap && (snap.status === 'stopped' || (end && end.stopped))) {
    base.stopped = true
  }

  if (!kind) {
    if (!base.serviceOk) {
      kind = 'service'
      reason = '本机服务 /api/health 没响应'
    } else if (curProv && (curProv.usable === false || curProv.configured === false)) {
      kind = 'model'
      modelLine = String(curProv.why || '当前模型不可用')
      reason = modelLine
    } else if (providers && Array.isArray(providers.providers) && providers.providers.length && !providers.providers.some((p: any) => p && p.usable)) {
      kind = 'model'
      const firstWhy = providers.providers.map((p: any) => p && p.why).filter(Boolean)[0]
      modelLine = String(firstWhy || '没有可用的模型')
      reason = modelLine
    }
  }
  if (kind === 'model') {
    if (!modelLine) modelLine = String((curProv && curProv.why) || reason || '模型不可用')
  }
  base.kind = kind
  base.reason = reason
  base.modelLine = modelLine
  return base
}

function apply(ctx: ScreenCtx, state: OfflineState): 'ok' | 'empty' | 'error' {
  const root = ctx.root
  if (state.guard === 'loading') return 'empty'
  if (state.guard === 'no_workspace') {
    V().ui.workspaceEmpty(ctx, '还没有工作区')
    return 'empty'
  }
  if (!state.baseDown) renderSidebar(root, ctx, state.sessions)
  return paint(root, ctx, state, V().agent.current())
}

function setup(ctx: ScreenCtx, state: OfflineState): () => void {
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
      if (run.status === 'running' && run.screen === 'aioffline') {
        runId = run.id
        state.runId = run.id
        state.stopped = false
        state.kind = ''
        state.reason = ''
      } else return
    }
    if (ev.type === 'end') {
      const end = ev.end || {}
      const snapNow = V().agent.current()
      state.runId = run.id
      state.failedText = String((snapNow && snapNow.body && snapNow.body.text) || '') || state.failedText
      if (end.stopped || (snapNow && snapNow.status === 'stopped')) {
        state.stopped = true
        state.kind = ''
        state.reason = ''
      } else if (!end.ok) {
        state.stopped = false
        const ekind = snapNow && snapNow.error ? snapNow.error.kind : ''
        state.kind = (ekind === 'network' || ekind === 'timeout') ? 'network' : 'model'
        state.reason = String(end.error || (snapNow && snapNow.error && snapNow.error.message) || '这一轮没跑完')
        state.modelLine = state.reason
      } else {
        state.stopped = false
        state.kind = ''
        state.reason = ''
      }
      if (V().isActive(ctx.layer, ctx.file)) {
        if (end.pending) { V().go('aiconfirm.html'); return }
        if (end.ask) { V().go('aiask.html'); return }
        if (end.ok && !state.stopped) { V().go('airun.html'); return }
      }
      flush(true)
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

const def: ScreenDef<OfflineState> = {
  file: 'aioffline.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
