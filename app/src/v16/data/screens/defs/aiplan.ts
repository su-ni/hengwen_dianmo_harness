/* aiplan.html · AI 方案文档
   - ctx.params.pid 或 GET /api/ws/{wid}/plans 取最近一份 → GET /api/plan-doc/{pid} 读 doc.body
   - doc.body 在客户端安全渲染 Markdown（只读、textContent 构建，不拼 innerHTML）
   - 批准：POST /api/plan-doc/{pid}/status {status:'approved'}（人间批准例外，失败显示 d.error 不跳转）→ aibuild.html {pid}
   - 算了：{status:'dropped'} 同样检查 d.ok
   - 摘要四格来自真实 ws / list_lessons / get_current_lesson；不写死考试日/讲次名 */
import type { AgentRunSnapshot, ScreenCtx, ScreenDef } from '../../types'

interface UiState { perm: any; mode: any; effort: any }
interface LessonsMeta { subject: string; name: string; chapter: string; total: number }

interface PlanState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  pid: string
  doc: any | null
  docErr: string
  plans: any[]
  lessons: any | null
  lessonsMeta: LessonsMeta
  current: any | null
  history: any[]
  sessions: any[]
  ui: UiState
  snapPending: any | null
  snapPlans: any[]
  runId: number | null
}

const ICON_ARROW = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'

const STATUS_CN: Record<string, string> = {
  draft: '待你决定', approved: '已批准', done: '已完成', dropped: '已放弃',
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
  const et = q(root, '.pl-exam-top span:last-child')
  if (et) et.textContent = date || '未设'
  const en = q(root, '.pl-exam-num b')
  if (en) en.textContent = dl != null ? String(dl) : '—'
  const groups = root.querySelectorAll('.pl-group b')
  if (groups[0]) groups[0].textContent = String(sessions.length)
  const wl = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
  if (groups[1]) groups[1].textContent = String(wl.length || (ws ? 1 : 0))
  const sess = q(root, '.pl-sess')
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
    const ava = q(root, '.pl-ws-ava')
    if (ava) ava.textContent = ws.name.slice(0, 1) || '学'
    const nm = q(root, '.pl-ws-tx b')
    if (nm) nm.textContent = ws.name
    const em = q(root, '.pl-ws-tx em')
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

/* ---------- 安全 Markdown：只用 textContent 构建节点 ---------- */
function inlineNodes(text: string): Node[] {
  const out: Node[] = []
  const src = String(text || '')
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    if (m.index > last) out.push(document.createTextNode(src.slice(last, m.index)))
    const tok = m[0]
    if (tok.slice(0, 2) === '**') out.push(el('b', null, tok.slice(2, -2)))
    else if (tok.charAt(0) === '`') out.push(el('code', 'pl-md-code', tok.slice(1, -1)))
    else out.push(el('em', null, tok.slice(1, -1)))
    last = re.lastIndex
  }
  if (last < src.length) out.push(document.createTextNode(src.slice(last)))
  return out
}

function mdNodes(md: string): HTMLElement[] {
  const out: HTMLElement[] = []
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n')
  let inCode = false
  let buf: string[] = []
  const pushLine = (cls: string, prefix: string, body: string) => {
    const node = el('div', cls)
    if (prefix) node.appendChild(V().ui.textNode(prefix))
    inlineNodes(body).forEach((n) => node.appendChild(n))
    out.push(node)
  }
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (/^\s*```/.test(raw)) {
      if (inCode) { out.push(el('pre', 'pl-md-pre', buf.join('\n'))); buf = []; inCode = false }
      else inCode = true
      continue
    }
    if (inCode) { buf.push(raw); continue }
    const t = raw.trim()
    if (!t) continue
    let m = t.match(/^(#{1,4})\s+(.*)$/)
    if (m) {
      const node = el('div', 'pl-md-h pl-md-h' + m[1].length)
      inlineNodes(m[2]).forEach((n) => node.appendChild(n))
      out.push(node)
      continue
    }
    if (/^[-*_]{3,}$/.test(t)) { out.push(el('hr', 'pl-md-hr')); continue }
    m = t.match(/^[-*+]\s+(.*)$/)
    if (m) { pushLine('pl-md-li', '· ', m[1]); continue }
    m = t.match(/^(\d+)[.)]\s+(.*)$/)
    if (m) { pushLine('pl-md-li', m[1] + '. ', m[2]); continue }
    m = t.match(/^>\s?(.*)$/)
    if (m) { pushLine('pl-md-q', '', m[1]); continue }
    pushLine('pl-md-p', '', t)
  }
  if (inCode && buf.length) out.push(el('pre', 'pl-md-pre', buf.join('\n')))
  return out
}

function renderFull(card: Element, doc: any): void {
  const docEl = q(card as Element, '.pl-doc')
  if (!docEl) return
  let full = q(card as Element, '.pl-full')
  if (!full) {
    full = el('div', 'pl-full')
    if (docEl.parentNode) docEl.parentNode.insertBefore(full, docEl.nextSibling)
  }
  full.replaceChildren()
  full.appendChild(el('div', 'pl-full-k', '全文 · Markdown'))
  const tx = el('div', 'pl-full-tx')
  const nodes = mdNodes(String(doc && doc.body ? doc.body : ''))
  if (nodes.length) nodes.forEach((n) => tx.appendChild(n))
  else tx.textContent = '正文是空的'
  full.appendChild(tx)
}

function emptyBlock(docErr: string): HTMLElement {
  const box = el('div', 'v16-empty v16-empty-data')
  box.setAttribute('data-v16-pl-empty', '1')
  const inner = el('div', 'v16-empty-in')
  inner.appendChild(el('div', 'v16-empty-title', '还没有方案文档'))
  inner.appendChild(el('p', 'v16-empty-text', docErr
    ? '这份方案没读出来：' + docErr
    : '切到「计划」模式问点墨要一份方案，写好的方案文档会出现在这里等你决定。'))
  const acts = el('div', 'v16-empty-acts')
  const chat = el('button', 'btn btn-primary', '去问点墨', { type: 'button', 'data-v16-act': 'go-chat' }) as HTMLButtonElement
  const home = el('button', 'btn btn-sec', '回首页', { type: 'button', 'data-v16-act': 'go-home' }) as HTMLButtonElement
  acts.append(chat, home)
  inner.appendChild(acts)
  box.appendChild(inner)
  return box
}

function paint(root: HTMLElement, ctx: ScreenCtx, state: PlanState, snap: AgentRunSnapshot | null): 'ok' | 'empty' {
  const layer: any = ctx.layer
  const thread = q(root, '.pl-thread')
  if (!thread) return 'empty'
  const doc = state.doc
  const ws = ctx.ws
  const exam = ws && ws.exam_date ? ws.exam_date : ''
  const dl = exam ? V().ui.fmt.daysLeft(exam) : null
  const mpd = ws && ws.minutes_per_day != null ? ws.minutes_per_day : null

  const dateEl = q(root, '.pl-date')
  if (dateEl) {
    const d = new Date()
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    dateEl.textContent = '今天 · ' + V().ui.fmt.date(d) + ' ' + wd
  }

  const bubble = q(thread, '.pl-bubble')
  if (bubble) {
    const ut = lastUser(state.history) || (snap && snap.body && snap.body.text ? String(snap.body.text) : '')
    if (ut) { bubble.hidden = false; bubble.textContent = ut }
    else bubble.hidden = true
  }

  const toolRow = q(thread, '.pl-tool')
  if (toolRow) {
    toolRow.hidden = !doc
    if (doc) {
      const done = q(toolRow, '.pl-done span')
      if (done) done.textContent = String(doc.status || 'draft')
    }
  }

  const receipt = q(thread, '.pl-receipt')
  if (receipt) {
    receipt.hidden = !doc
    if (doc) {
      const tx = q(receipt, '.pl-receipt-tx')
      if (tx) {
        tx.replaceChildren(
          V().ui.textNode('方案写好了：「'),
          el('b', null, String(doc.title || '未命名计划')),
          V().ui.textNode('」。看完点「按这个来」再动手。'),
        )
      }
    }
  }

  const card = q(thread, '.pl-card')
  if (card) {
    card.hidden = !doc
    if (doc) {
      const status = String(doc.status || 'draft')
      const title = String(doc.title || '未命名计划')
      card.setAttribute('aria-label', title)
      const h = q(card, '.pl-card-h')
      if (h) h.textContent = title
      const st = q(card, '.pl-status')
      if (st) {
        const tx = st.querySelector('span') || st
        tx.textContent = STATUS_CN[status] || status
        st.setAttribute('data-status', status)
      }
      // 全文展开态
      const open = !!layer.__v16PlOpen
      card.classList.toggle('v16-open', open)
      const toggle = q(card, '.pl-toggle')
      if (toggle) {
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
        const sp = toggle.querySelector('span')
        if (sp) sp.textContent = open ? '收起' : '看全文'
      }
      renderFullFromState(card, doc, open)

      // 摘要四格
      const sumA = q(card, '.pl-sum-a')
      if (sumA) {
        const k = sumA.querySelector('.pl-sum-k')
        if (k) k.replaceChildren(el('span', null, '考试'), V().ui.textNode(' '), el('span', null, exam || '未设'))
        const d88 = sumA.querySelector('.pl-sum-88')
        if (d88) d88.replaceChildren(el('span', null, '距'), V().ui.textNode(' '), el('b', null, dl != null ? String(dl) : '—'), V().ui.textNode(' '), el('span', null, '天'))
      }
      const dayV = q(card, '.pl-sum-day .pl-sum-v')
      if (dayV) dayV.textContent = mpd != null ? mpd + ' 分钟' : '未设'

      const meta = state.lessonsMeta
      const courseV = q(card, '.pl-sum-course .pl-sum-v')
      if (courseV) courseV.textContent = meta.total ? meta.total + ' 讲' : '—'
      const courseSub = q(card, '.pl-sum-course .pl-sum-sub')
      if (courseSub) courseSub.textContent = meta.name || meta.subject || '—'

      const cur = state.current
      const curLesson = cur && cur.lesson ? cur.lesson : null
      const startV = q(card, '.pl-sum-start .pl-sum-v')
      if (startV) startV.textContent = curLesson ? String(curLesson.title || curLesson.id || '—') : '—'
      const startSub = q(card, '.pl-sum-start .pl-sum-sub')
      if (startSub) {
        if (curLesson) {
          const dur = V().ui.fmt.duration(curLesson.dur)
          const pos = cur && typeof cur.pos_sec === 'number' && cur.pos_sec > 0 ? V().ui.fmt.duration(cur.pos_sec) : ''
          startSub.textContent = pos ? dur + ' · 已看到 ' + pos : dur + ' · 还没开始'
        } else {
          startSub.textContent = cur && cur.note ? String(cur.note) : '—'
        }
      }

      // 讲次轨道（真实 list_lessons 第一章前 6 讲）
      const groups = state.lessons && Array.isArray(state.lessons.groups) ? state.lessons.groups : []
      const grp = groups.find((g: any) => g && Array.isArray(g.lessons) && g.lessons.length) || null
      const pathK = q(card, '.pl-path-k')
      if (pathK) {
        pathK.textContent = grp
          ? (meta.name || meta.subject || '课程') + ' · ' + String(grp.chapter || '未分组') + ' · ' + grp.lessons.length + ' 讲'
          : (meta.name || meta.subject || '课程') + ' · 还没有讲次'
      }
      const grid = q(card, '.pl-path-grid')
      if (grid) {
        grid.replaceChildren()
        const lessons = grp ? grp.lessons.slice(0, 6) : []
        if (lessons.length) {
          const curId = curLesson ? String(curLesson.id || '') : ''
          lessons.forEach((l: any, i: number) => {
            const on = !!curId && String(l.id) === curId
            const tile = el('div', 'pl-les' + (on ? ' on' : ''), null, {
              'data-lesson-id': String(l.id || ''),
              title: on ? '点一下去课堂学这一讲' : '点一下选中',
            })
            tile.appendChild(el('span', 'pl-les-n', '第 ' + (i + 1) + ' 讲'))
            tile.appendChild(el('span', 'pl-les-t', String(l.title || l.id || '—')))
            grid.appendChild(tile)
          })
        } else {
          const tile = el('div', 'pl-les')
          tile.appendChild(el('span', 'pl-les-n', '—'))
          tile.appendChild(el('span', 'pl-les-t', '还没有讲次'))
          grid.appendChild(tile)
        }
      }

      // 底部按钮
      const goBtn = q<HTMLButtonElement>(card, '.pl-go')
      if (goBtn) {
        goBtn.disabled = status === 'dropped'
        const sp = goBtn.querySelector('span')
        if (sp) sp.textContent = status === 'draft' ? '按这个来' : (status === 'dropped' ? '已放弃' : '去造物层')
      }
      const dropBtn = q<HTMLButtonElement>(card, '.pl-drop')
      if (dropBtn) {
        dropBtn.disabled = status !== 'draft'
        dropBtn.textContent = status === 'dropped' ? '已放弃' : '算了'
      }
    }
  }

  // 入口提示：共享快照里还有 pending / 新 plans（只提示，不自动确认）
  thread.querySelectorAll('[data-v16-pl-note]').forEach((n) => n.remove())
  if (state.snapPending) {
    const note = el('div', 'pl-note')
    note.setAttribute('data-v16-pl-note', 'pending')
    note.appendChild(el('span', null, '写方案这一步要你确认：' + String(state.snapPending.desc || state.snapPending.tool || '')))
    const go = el('button', 'btn btn-primary', '去确认', { type: 'button', 'data-v16-act': 'go-aiconfirm' }) as HTMLButtonElement
    note.appendChild(go)
    thread.appendChild(note)
  }
  const newer = state.snapPlans.find((p: any) => p && p.id && (!doc || p.id !== doc.id))
  if (newer) {
    const note = el('div', 'pl-note')
    note.setAttribute('data-v16-pl-note', 'plan')
    note.appendChild(el('span', null, '这一轮写出了新方案：「' + String(newer.title || '计划') + '」'))
    const go = el('button', 'btn btn-primary', '查看', { type: 'button', 'data-v16-act': 'open-plan', 'data-pid': String(newer.id) }) as HTMLButtonElement
    note.appendChild(go)
    thread.appendChild(note)
  }

  thread.querySelectorAll('[data-v16-pl-empty]').forEach((n) => n.remove())
  if (!doc) thread.appendChild(emptyBlock(state.docErr))

  layer.__v16PlanPid = doc && doc.id ? String(doc.id) : state.pid || ''
  layer.__v16PlanStatus = doc ? String(doc.status || 'draft') : ''

  // 状态条
  const stat = q(root, '.pl-stat')
  if (stat) {
    const addr = q(stat, '.pl-svc-addr')
    if (addr) addr.textContent = location.host || '本机'
    const spans = stat.querySelectorAll(':scope > span:not(.pl-stat-r)')
    const end: any = snap && snap.end ? snap.end : null
    const usage = end && end.usage ? end.usage : null
    let rounds = 0
    if (snap) {
      for (let i = snap.trace.length - 1; i >= 0; i--) {
        const ev = snap.trace[i]
        if (ev && ev.t === 'step' && typeof ev.n === 'number') { rounds = ev.n; break }
      }
      if (!rounds && end && typeof end.rounds === 'number') rounds = end.rounds
    }
    const steps = snap ? (snap.toolCalls || []).length : 0
    const tok = usage && typeof usage.tok_s === 'number' ? String(usage.tok_s) : '—'
    if (spans[0]) spans[0].replaceChildren(el('b', null, rounds + ' 轮 ' + steps + ' 步'), V().ui.textNode(' · ' + tok + ' tok/s'))
    if (spans[1]) {
      let st = doc ? (STATUS_CN[String(doc.status || 'draft')] || String(doc.status)) : '空闲'
      if (snap && (snap.status === 'running' || snap.status === 'stopping')) st = '跑着…'
      spans[1].textContent = st
    }
    const pct = usage && typeof usage.ctx_pct === 'number' ? usage.ctx_pct : null
    const arc = q(stat, '.pl-ring .arc')
    if (arc) {
      const total = 43.98
      const dash = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100)) * total
      arc.setAttribute('stroke-dasharray', dash.toFixed(2) + ' ' + (total - dash).toFixed(2))
    }
    const ctxB = q(stat, '.pl-stat-r span b')
    if (ctxB) ctxB.textContent = pct == null ? '—' : String(Math.round(pct))
  }

  paintToolbar(root, state.ui)
  return doc ? 'ok' : 'empty'
}

function renderFullFromState(card: Element, doc: any, open: boolean): void {
  renderFull(card, doc)
  const full = q(card, '.pl-full')
  if (full) full.classList.toggle('v16-open', !!open)
}

async function load(ctx: ScreenCtx): Promise<PlanState> {
  const emptyUi: UiState = { perm: null, mode: null, effort: null }
  const base: PlanState = {
    pid: '', doc: null, docErr: '', plans: [], lessons: null,
    lessonsMeta: { subject: '', name: '', chapter: '', total: 0 },
    current: null, history: [], sessions: [], ui: emptyUi, snapPending: null, snapPlans: [], runId: null,
  }
  const g = V().requireWorkspace(ctx)
  if (g !== 'ok') return { ...base, guard: g as any }
  const ws = ctx.ws!
  const subject = (ws.subject_ids && ws.subject_ids[0]) || ''
  base.lessonsMeta.subject = subject
  const snap = V().agent.current()
  base.runId = snap ? snap.id : null
  if (snap) {
    base.snapPending = snap.pending || (snap.end && snap.end.pending) || null
    base.snapPlans = snap.end && Array.isArray(snap.end.plans) ? snap.end.plans : []
  }

  const [plansRes, sess, ui, hist, cur, les] = await Promise.all([
    ctx.api.get<any>('/api/ws/' + encodeURIComponent(ws.id) + '/plans', { signal: ctx.signal, timeoutMs: 10000 }),
    ctx.api.tool<any>('session_list', { limit: 8 }, { signal: ctx.signal }),
    loadUi(ctx),
    ctx.api.tool<any>('agent_history', { limit: 8 }, { signal: ctx.signal }),
    ctx.api.tool<any>('get_current_lesson', subject ? { subject } : {}, { signal: ctx.signal }),
    subject ? ctx.api.tool<any>('list_lessons', { subject }, { signal: ctx.signal }) : Promise.resolve({ ok: false, data: null } as any),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  base.plans = plansRes.ok && plansRes.data && Array.isArray(plansRes.data.items) ? plansRes.data.items : []
  base.sessions = sess.ok && sess.data && Array.isArray(sess.data.sessions) ? sess.data.sessions : []
  const curSid = sess.ok && sess.data ? String(sess.data.current || '') : ''
  for (const s of base.sessions) { if (s && curSid && String(s.id) === curSid) s.current = true }
  base.ui = ui
  base.history = hist.ok && hist.data && Array.isArray(hist.data.messages) ? hist.data.messages : []
  base.current = cur.ok ? (cur.data || null) : null
  base.lessons = les.ok ? (les.data || null) : null
  const meta = base.lessonsMeta
  if (base.lessons) {
    meta.subject = String(base.lessons.subject || subject)
    meta.name = String(base.lessons.name || '')
    meta.total = Number(base.lessons.lessons_total || 0) || 0
    const grp = (base.lessons.groups || []).find((x: any) => x && Array.isArray(x.lessons) && x.lessons.length)
    meta.chapter = grp ? String(grp.chapter || '') : ''
  } else if (ctx.base && Array.isArray(ctx.base.subjects)) {
    const sub = (ctx.base.subjects as any[]).find((s: any) => s && String(s.id) === subject)
    if (sub) {
      meta.name = String(sub.name || '')
      meta.total = Number(sub.lessons_total || 0) || 0
    }
  }

  const pidParam = String(ctx.params.pid || '').trim()
  const pid = pidParam || (base.plans[0] && base.plans[0].id ? String(base.plans[0].id) : '')
  base.pid = pid
  if (pid) {
    const dr = await ctx.api.get<any>('/api/plan-doc/' + encodeURIComponent(pid), { signal: ctx.signal, timeoutMs: 10000 })
    if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
    if (dr.ok && dr.data && dr.data.doc) base.doc = dr.data.doc
    else base.docErr = String((dr.data && dr.data.error) || (dr.error && dr.error.message) || '没有这份计划')
  }
  return base
}

function apply(ctx: ScreenCtx, state: PlanState): 'ok' | 'empty' | 'error' {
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

function setup(ctx: ScreenCtx, state: PlanState): () => void {
  const root = ctx.root
  const layer = ctx.layer as any
  let raf = 0
  const flush = (refresh: boolean) => {
    const snap = V().agent.current()
    V().redraw(ctx, () => { paint(root, ctx, state, snap) }, { refresh })
  }
  const onPatch = (e: any) => {
    const d = (e && e.detail) || {}
    if (d.doc) state.doc = d.doc
    if (typeof d.docErr === 'string') state.docErr = d.docErr
    V().redraw(ctx, () => { paint(root, ctx, state, V().agent.current()) }, { refresh: false })
  }
  layer.addEventListener('v16:plan-patch', onPatch)
  const off = V().agent.subscribe((ev: any) => {
    const run = ev && ev.run
    if (!run) return
    if (state.runId != null && run.id !== state.runId && !(run.status === 'running' && run.screen === 'aiplan')) return
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      flush(ev && ev.type === 'end')
    })
  })
  return () => {
    off()
    layer.removeEventListener('v16:plan-patch', onPatch)
    if (raf) cancelAnimationFrame(raf)
  }
}

const def: ScreenDef<PlanState> = {
  file: 'aiplan.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
