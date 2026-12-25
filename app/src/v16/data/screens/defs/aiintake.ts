/* aiintake.html · AI 执行（核时长入库）
   - bvid 来自 ctx.params.bvid/title 或 sessionStorage['v16.agent.pending']
   - bili_verify + bili_pages 拉真实分集与总时长；失败如实显示 reason（不画绿勾）
   - 科目胶囊来自当前工作区已挂科目（ctx.base.subjects），未挂科时用 W1 catalog 并提示
   - 入库 course_add（interactive 走 toolRun 推三步进度，needConfirm → 确认后 confirm:true）
   - 今日安排卡用 GET /api/today/overview + review_today + get_current_lesson（纯读） */
import type { ScreenCtx, ScreenDef } from '../../types'

interface Subj { id: string; name: string; source?: string }
interface UiState { perm: any; mode: any; effort: any }

interface AiintakeState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  bvid: string
  title: string
  verify: any | null
  verifyOk: boolean
  verifyErr: string
  verifyMs: number
  pages: any | null
  pagesErr: string
  pagesMs: number
  subjects: Subj[]
  catalogHint: boolean
  sessions: any[]
  ui: UiState
  added: any | null
  overview: any | null
  current: any | null
  review: any | null
  ask: any | null
  userText: string
}

const ICON_CHECK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
const ICON_ARROW = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const ICON_ALERT = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8v5M12 16.5v.5M10.3 3.8 2.8 17a1.8 1.8 0 0 0 1.6 2.7h15.2a1.8 1.8 0 0 0 1.6-2.7L13.7 3.8a1.9 1.9 0 0 0-3.4 0z"/></svg>'
const ICON_CLOCK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>'
const ICON_LIST = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>'
const ICON_CHEV = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14 6-6 6 6"/></svg>'

function V(): typeof window.V16Data { return window.V16Data }
function el(tag: string, cls?: string | null, text?: string | null, attrs?: Record<string, string | null | undefined>): HTMLElement {
  return V().ui.el(tag, cls || undefined, text, attrs)
}
function q<T extends Element = HTMLElement>(root: ParentNode, sel: string): T | null {
  return root.querySelector(sel) as T | null
}

function pendingFromSession(): { bvid: string; title: string } {
  try {
    const raw = sessionStorage.getItem('v16.agent.pending')
    if (!raw) return { bvid: '', title: '' }
    const d = JSON.parse(raw)
    if (d && typeof d === 'object') {
      return { bvid: String(d.bvid || '').trim(), title: String(d.title || '') }
    }
  } catch { /* noop */ }
  return { bvid: '', title: '' }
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
  const et = q(root, '.ai-exam-top span:last-child')
  if (et) et.textContent = date || '未设'
  const en = q(root, '.ai-exam-num b')
  if (en) en.textContent = dl != null ? String(dl) : '—'
  const groups = root.querySelectorAll('.ai-group b')
  if (groups[0]) groups[0].textContent = String(sessions.length)
  const wl = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
  if (groups[1]) groups[1].textContent = String(wl.length || (ws ? 1 : 0))
  const sess = q(root, '.ai-sess')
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
    const ava = q(root, '.ai-ws-ava')
    if (ava) ava.textContent = ws.name.slice(0, 1) || '学'
    const nm = q(root, '.ai-ws-tx b')
    if (nm) nm.textContent = ws.name
    const em = q(root, '.ai-ws-tx em')
    if (em) em.textContent = (date || '未设考试日') + (dl != null ? ' · 距 ' + dl + ' 天' : '')
  }
}

function selectedSubject(ctx: ScreenCtx, state: AiintakeState): Subj | null {
  const layer: any = ctx.layer
  const subs = state.subjects || []
  if (!subs.length) return null
  const saved = layer.__v16AiintakeSubjectId
  if (saved) {
    const hit = subs.find((s) => s.id === saved)
    if (hit) return hit
  }
  const wsIds = (ctx.ws && ctx.ws.subject_ids) || []
  for (const s of subs) if (wsIds.indexOf(s.id) >= 0) { layer.__v16AiintakeSubjectId = s.id; return s }
  layer.__v16AiintakeSubjectId = subs[0].id
  return subs[0]
}

function paintSubj(root: HTMLElement, ctx: ScreenCtx, state: AiintakeState): void {
  const pills = q(root, '.ai-pills')
  if (!pills) return
  const sel = selectedSubject(ctx, state)
  pills.replaceChildren()
  state.subjects.forEach((s) => {
    const on = !!sel && sel.id === s.id
    const b = el('button', 'ai-pill' + (on ? ' on' : ''), null, {
      type: 'button', 'data-v16-subj': s.id, 'aria-pressed': on ? 'true' : 'false',
    }) as HTMLButtonElement
    if (on) {
      const ic = el('span')
      ic.innerHTML = ICON_CHECK
      if (ic.firstChild) b.appendChild(ic.firstChild)
    }
    if (s.source === 'extra') b.setAttribute('title', '课程库新增科目')
    b.appendChild(el('span', null, s.name || s.id))
    pills.appendChild(b)
  })
  const subj = q(root, '.ai-subj')
  if (subj) {
    let note = q(subj, '.ai-subj-note')
    if (state.catalogHint || !state.subjects.length) {
      if (!note) {
        note = el('span', 'ai-subj-note')
        subj.appendChild(note)
      }
      note.textContent = state.subjects.length
        ? '工作区还没挂科目：下面列出的是课程库目录，入库后会自动挂到当前工作区'
        : '没有可选科目：先在工作区挂科目或在课程库入库一门课'
    } else if (note) {
      note.remove()
    }
  }
}

function paintReceipt(root: HTMLElement, state: AiintakeState): void {
  const rec = q(root, '.ai-receipt')
  if (!rec) return
  const tx = q(rec, '.ai-receipt-tx')
  const ico = q(rec, '.ai-receipt-ico')
  rec.classList.toggle('v16-err', !state.verifyOk)
  if (ico) ico.innerHTML = state.verifyOk ? ICON_CHECK : ICON_ALERT
  if (!tx) return
  if (!state.bvid) {
    tx.textContent = '还没有待核验的课程'
    return
  }
  if (state.verifyOk && state.verify) {
    const d = state.verify
    tx.replaceChildren(
      V().ui.textNode('核过了：'),
      el('b', null, String(d.title || state.title || state.bvid)),
      V().ui.textNode(' —— ' + (d.pages != null ? d.pages : '—') + ' P / ' + (d.hours != null ? d.hours : '—') + ' 小时，分集数和总时长两边对得上，可以入库。'),
    )
  } else {
    const why = state.verifyErr || '核对没通过'
    tx.replaceChildren(
      V().ui.textNode('没核过：'),
      el('b', null, String((state.verify && state.verify.title) || state.title || state.bvid)),
      V().ui.textNode(' —— ' + why),
    )
  }
}

function paintCourse(root: HTMLElement, ctx: ScreenCtx, state: AiintakeState): void {
  const card = q(root, '.ai-course')
  if (!card) return
  const v = state.verify || {}
  const sel = selectedSubject(ctx, state)
  const title = String(v.title || state.title || state.bvid || '')
  const cvLabel = q(card, '.ai-cv-label')
  if (cvLabel) cvLabel.textContent = String((sel && sel.name) || title || '课').slice(0, 2)
  const cvTag = q(card, '.ai-cv-tag')
  if (cvTag) cvTag.textContent = state.verifyOk ? '核过' : (state.bvid ? '没核过' : '待核验')
  const cvDur = q(card, '.ai-cv-dur')
  if (cvDur) cvDur.textContent = v.hours != null ? v.hours + ' 小时' : '—'
  const t = q(card, '.ai-course-t')
  if (t) t.textContent = title || '—'
  const m = q(card, '.ai-course-m')
  if (m) {
    const bits: string[] = []
    if (v.up) bits.push(String(v.up))
    if (v.pages != null) bits.push(String(v.pages) + ' 集')
    if (v.hours != null) bits.push(String(v.hours) + ' 小时')
    m.textContent = bits.length ? bits.join(' · ') : (state.bvid || '—')
  }
  const useBtn = q<HTMLButtonElement>(card, '.ai-use')
  if (useBtn) {
    useBtn.disabled = !state.bvid
    const sp = useBtn.querySelector('span')
    if (sp) sp.textContent = '重新核验'
  }
  const addBtn = q<HTMLButtonElement>(card, '.ai-all')
  if (addBtn) {
    const done = !!state.added
    addBtn.disabled = !state.verifyOk || done
    const sp = addBtn.querySelector('span')
    if (sp) sp.textContent = done ? '已入库' : '入库这门'
    addBtn.setAttribute('data-v16-act', 'add')
  }

  // 分集表
  const meta = q(card, '.ai-pages-meta')
  const more = q(card, '.ai-pages-more')
  const grid = q(card, '.ai-ep-grid')
  const pg = state.pages
  const rows = pg && Array.isArray(pg.pages) ? pg.pages : []
  if (meta) {
    meta.textContent = pg
      ? String(pg.total != null ? pg.total : rows.length) + ' 集 · ' + String(pg.total_min != null ? pg.total_min : '—') + ' 分钟 · ' + state.bvid
      : state.bvid || '—'
  }
  const total = pg ? Number(pg.total != null ? pg.total : rows.length) || 0 : 0
  const shown = Math.min(6, rows.length)
  if (more) more.textContent = total > shown ? '还有 ' + (total - shown) + ' 集没列出来' : ''
  if (grid) {
    grid.replaceChildren()
    if (rows.length) {
      rows.slice(0, 6).forEach((r: any) => {
        const ep = el('div', 'ai-ep')
        ep.setAttribute('data-v16-ep', String(r.p != null ? r.p : ''))
        ep.appendChild(el('span', 'ai-ep-p mono', 'P' + (r.p != null ? r.p : '?')))
        ep.appendChild(el('span', 'ai-ep-t', String(r.t || '（无标题）')))
        const secs = r.min != null ? Math.round(Number(r.min) * 60) : null
        ep.appendChild(el('span', 'ai-ep-d mono', secs != null ? V().ui.fmt.duration(secs) : '—'))
        grid.appendChild(ep)
      })
    } else {
      const ep = el('div', 'ai-ep')
      ep.appendChild(el('span', 'ai-ep-t', state.bvid ? (state.pagesErr || '分集表还没取到') : '还没有待核验的课程'))
      grid.appendChild(ep)
    }
  }

  // 三步进度
  const steps = card.querySelectorAll('.ai-step')
  const done1 = !!state.bvid && (state.verifyOk || !!state.verify)
  const done2 = !!state.pages && rows.length > 0
  const done3 = !!state.added
  const stepInfo = [
    { done: done1, em: v.up ? String(v.up) : (state.bvid ? '已取到' : '待核验') },
    { done: done2, em: pg ? (String(pg.total != null ? pg.total : rows.length) + ' 集') : '待拉取' },
    { done: done3, em: state.added ? String(state.added.lessons != null ? state.added.lessons : '—') + ' 讲' : (state.verifyOk ? '待入库' : '待核验') },
  ]
  steps.forEach((st: Element, i: number) => {
    const info = stepInfo[i]
    if (!info) return
    st.classList.toggle('done', !!info.done)
    const em = st.querySelector('.ai-step-tx em')
    if (em) em.textContent = info.em
  })

  // 入库回执
  const doneBox = q(card, '.ai-done')
  if (doneBox) {
    const a = state.added
    doneBox.hidden = !a
    const tx = q(doneBox, '.ai-done-tx')
    const tag = q(doneBox, '.ai-done-tag')
    if (a) {
      if (tx) tx.textContent = '入库了：' + String(a.name || title) + '，' + String(a.lessons != null ? a.lessons : '—') + ' 讲，归到「' + String(a.subject_name || a.subject_id || '—') + '」'
      if (tag) tag.textContent = String(a.subject_id || '')
      if (tag) tag.hidden = !a.subject_id
    }
  }
}

function tile(num: number, title: string, meta: string, right?: HTMLElement): HTMLElement {
  const t = el('div', 'ai-tile')
  t.appendChild(el('span', 'ai-num mono', (num < 10 ? '0' : '') + num))
  const tx = el('div', 'ai-tile-tx')
  tx.appendChild(el('b', null, title))
  tx.appendChild(el('em', null, meta))
  t.appendChild(tx)
  if (right) t.appendChild(right)
  return t
}

function paintToday(root: HTMLElement, ctx: ScreenCtx, state: AiintakeState): void {
  const box = q(root, '.ai-today')
  if (!box) return
  const d = new Date()
  const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
  const mpd = ctx.ws && ctx.ws.minutes_per_day != null ? ctx.ws.minutes_per_day : null
  const dateEl = q(box, '.ai-today-date')
  if (dateEl) dateEl.textContent = V().ui.fmt.date(d) + ' ' + wd + ' · ' + (mpd != null ? '每天 ' + mpd + ' 分钟' : '每天时长未设')

  const ask = q(box, '.ai-ask')
  if (ask) {
    const examMissing = !(ctx.ws && ctx.ws.exam_date)
    const hasAsk = !!state.ask
    if (examMissing || hasAsk) {
      ask.hidden = false
      const sp = ask.querySelector('span')
      if (sp) sp.textContent = examMissing ? '还差考试日期' : '回答问题'
      ask.setAttribute('data-v16-act', examMissing ? 'go-schedule' : 'go-aiask')
    } else {
      ask.hidden = true
    }
  }

  const tiles = q(box, '.ai-today-tiles')
  if (!tiles) return
  tiles.replaceChildren()
  const rows = state.overview && state.overview.plan && Array.isArray(state.overview.plan.rows)
    ? state.overview.plan.rows
    : []
  const rv = state.review && typeof state.review.count === 'number' ? state.review : null
  const list: HTMLElement[] = []
  rows.slice(0, 2).forEach((r: any, i: number) => {
    list.push(tile(i + 1, String(r.title || '今日任务'), String(r.meta || '') + (r.action ? ' · ' + r.action : '')))
  })
  if (list.length < 2 && rv && rv.count > 0) {
    const w = Array.isArray(rv.words) && rv.words[0] ? rv.words[0] : null
    const meta = w ? (String(w.w) + ' ' + String(w.ph || '') + ' ' + String(w.cn || '')).trim() : '按到期日排'
    const dots = el('span', 'ai-words')
    dots.setAttribute('aria-hidden', 'true')
    const n = Math.max(0, Math.min(24, Number(rv.count) || 0))
    for (let i = 0; i < 24; i++) {
      const dot = el('i')
      if (i < n) dot.className = 'on'
      dots.appendChild(dot)
    }
    list.push(tile(list.length + 1, '到期复习 ' + rv.count + ' 词', meta, dots))
  }
  if (!list.length) {
    const t = el('div', 'ai-tile ai-tile-empty')
    const tx = el('div', 'ai-tile-tx')
    tx.appendChild(el('b', null, '今天还没有可排的任务'))
    tx.appendChild(el('em', null, state.overview ? '先挂科目 / 入库课程，今日总览会排出真实任务' : '今日总览没取到'))
    t.appendChild(tx)
    list.push(t)
  }
  list.slice(0, 2).forEach((n) => tiles.appendChild(n))
}

function paintStat(root: HTMLElement, state: AiintakeState): void {
  const stat = q(root, '.ai-stat')
  if (!stat) return
  const addr = q(stat, '.ai-svc-addr')
  if (addr) addr.textContent = location.host || '本机'
  const spans = stat.querySelectorAll(':scope > span:not(.ai-stat-r)')
  const steps = (state.bvid ? 1 : 0) + (state.verifyOk ? 1 : 0) + (state.pages ? 1 : 0) + (state.added ? 1 : 0)
  if (spans[0]) {
    spans[0].replaceChildren(el('b', null, '0 轮 ' + steps + ' 步'), V().ui.textNode(' · — tok/s'))
  }
  if (spans[1]) {
    spans[1].textContent = state.added ? '已入库' : (state.verifyOk ? '待入库' : (state.bvid ? '核验失败' : '待核验'))
  }
  const ctxB = q(stat, '.ai-stat-r span b')
  if (ctxB) ctxB.textContent = '—'
  const arc = q(stat, '.ai-ring .arc')
  if (arc) arc.setAttribute('stroke-dasharray', '0 43.98')
}

function paint(root: HTMLElement, ctx: ScreenCtx, state: AiintakeState): 'ok' | 'empty' {
  const layer: any = ctx.layer
  const thread = q(root, '.ai-thread')
  if (!thread) return 'empty'

  // 助手头行日期
  const dateEl = q(root, '.ai-date')
  if (dateEl) {
    const d = new Date()
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    dateEl.textContent = '今天 · ' + V().ui.fmt.date(d) + ' ' + wd
  }
  const bubble = q(root, '.ai-bubble')
  if (bubble) bubble.textContent = state.userText || (state.bvid ? '核验这门课：' + (state.title || state.bvid) : '还没有待核验的课程')

  // 空态（无 bvid）：保留 .ai-receipt/.ai-course 节点（隐藏），插入空态块
  thread.querySelectorAll('[data-v16-aiintake-empty]').forEach((n) => n.remove())
  const old = thread.querySelector('.ai-empty-wrap')
  if (old) old.remove()
  if (!state.bvid) {
    const receipt = q(thread, '.ai-receipt')
    const course = q(thread, '.ai-course')
    const today = q(thread, '.ai-today')
    if (receipt) receipt.hidden = true
    if (course) course.hidden = true
    if (today) today.hidden = true
    const toolRow = q(thread, '.ai-tool')
    if (toolRow) {
      const nm = q(toolRow, '.ai-tool-name')
      const arg = q(toolRow, '.ai-tool-arg')
      const ms = q(toolRow, '.ai-tool-ms')
      if (nm) nm.textContent = '核对课程'
      if (arg) arg.textContent = '—'
      if (ms) ms.textContent = '—'
    }
    const box = el('div', 'v16-empty v16-empty-data')
    box.setAttribute('data-v16-aiintake-empty', '1')
    const inner = el('div', 'v16-empty-in')
    inner.appendChild(el('div', 'v16-empty-title', '还没有待核验的课程'))
    inner.appendChild(el('p', 'v16-empty-text', '先去「AI 执行 · 思考搜课」搜一门课，或在搜索页挑一门课点预览，再回到这里核时长入库。'))
    const acts = el('div', 'v16-empty-acts')
    const go1 = el('button', 'btn btn-primary', '去搜课', { type: 'button', 'data-v16-act': 'go-airun' }) as HTMLButtonElement
    const go2 = el('button', 'btn btn-sec', '去搜索', { type: 'button', 'data-v16-act': 'go-search' }) as HTMLButtonElement
    acts.append(go1, go2)
    inner.appendChild(acts)
    box.appendChild(inner)
    thread.appendChild(box)
    paintStat(root, state)
    paintToolbar(root, state.ui)
    return 'empty'
  }

  const receipt = q(thread, '.ai-receipt')
  const course = q(thread, '.ai-course')
  const today = q(thread, '.ai-today')
  if (receipt) receipt.hidden = false
  if (course) course.hidden = false
  if (today) today.hidden = false

  const toolRow = q(thread, '.ai-tool')
  if (toolRow) {
    toolRow.classList.toggle('v16-err', !!state.bvid && !state.verifyOk)
    const nm = q(toolRow, '.ai-tool-name')
    const arg = q(toolRow, '.ai-tool-arg')
    const ms = q(toolRow, '.ai-tool-ms')
    if (nm) nm.textContent = '核对课程'
    if (arg) arg.textContent = '「' + (state.title || (state.verify && state.verify.title) || state.bvid) + '」'
    if (ms) ms.textContent = state.verifyMs ? state.verifyMs + 'ms' : '—'
  }

  paintReceipt(root, state)
  paintSubj(root, ctx, state)
  paintCourse(root, ctx, state)
  paintToday(root, ctx, state)
  paintStat(root, state)
  paintToolbar(root, state.ui)

  layer.__v16AiintakeBvid = state.bvid
  layer.__v16AiintakeTitle = state.title || (state.verify && state.verify.title) || state.bvid
  layer.__v16AiintakeVerifyOk = state.verifyOk
  return 'ok'
}

async function load(ctx: ScreenCtx): Promise<AiintakeState> {
  const emptyUi: UiState = { perm: null, mode: null, effort: null }
  const base: AiintakeState = {
    bvid: '', title: '', verify: null, verifyOk: false, verifyErr: '', verifyMs: 0,
    pages: null, pagesErr: '', pagesMs: 0, subjects: [], catalogHint: false, sessions: [],
    ui: emptyUi, added: null, overview: null, current: null, review: null, ask: null, userText: '',
  }
  const g = V().requireWorkspace(ctx)
  if (g !== 'ok') return { ...base, guard: g as any }

  const layer: any = ctx.layer
  const fromSession = pendingFromSession()
  const bvid = String(ctx.params.bvid || '').trim() || fromSession.bvid
  const title = String(ctx.params.title || '').trim() || fromSession.title
  base.bvid = bvid
  base.title = title
  base.userText = String(ctx.params.text || '').trim()
  base.added = layer.__v16AiintakeAdded || null

  // 科目胶囊：当前工作区已挂科目 → 否则 W1 catalog（未挂科提示）
  const baseSubs: any[] = ctx.base && Array.isArray(ctx.base.subjects) ? ctx.base.subjects : []
  if (baseSubs.length) {
    base.subjects = baseSubs.map((s: any) => ({ id: String(s.id), name: String(s.name || s.id), source: 'base' }))
  } else {
    const opt = await V().ws.options()
    if (opt.ok && opt.data) {
      base.subjects = (opt.data.catalog || []).map((c: any) => ({ id: String(c.id), name: String(c.name || c.id), source: c.source || 'base' }))
    }
    base.catalogHint = true
  }

  const snap = V().agent.current()
  base.ask = snap ? (snap.ask || (snap.end && snap.end.ask) || null) : null

  if (!bvid) {
    const [sess, ui] = await Promise.all([
      ctx.api.tool<any>('session_list', { limit: 8 }, { signal: ctx.signal }),
      loadUi(ctx),
    ])
    if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
    base.sessions = sess.ok && sess.data && Array.isArray(sess.data.sessions) ? sess.data.sessions : []
    const curSid = sess.ok && sess.data ? String(sess.data.current || '') : ''
    for (const s of base.sessions) { if (s && curSid && String(s.id) === curSid) s.current = true }
    base.ui = ui
    return base
  }

  const [v, p, sess, ui, ov, rv, cur] = await Promise.all([
    ctx.api.tool<any>('bili_verify', { bvid }, { timeoutMs: 30000, signal: ctx.signal }),
    ctx.api.tool<any>('bili_pages', { bvid, limit: 60 }, { timeoutMs: 30000, signal: ctx.signal }),
    ctx.api.tool<any>('session_list', { limit: 8 }, { signal: ctx.signal }),
    loadUi(ctx),
    ctx.api.get<any>('/api/today/overview', { query: { days: 70 }, signal: ctx.signal, timeoutMs: 15000 }),
    ctx.api.tool<any>('review_today', { limit: 20 }, { signal: ctx.signal }),
    ctx.api.tool<any>('get_current_lesson', {}, { signal: ctx.signal }),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }

  base.verifyMs = v.ms || 0
  base.verifyOk = !!v.ok
  base.verify = v.data || null
  if (!v.ok) {
    const reason = (v.data && (v.data.reason || v.data.error)) || (v.error && v.error.message) || '核对没通过'
    base.verifyErr = String(reason)
  }
  base.pagesMs = p.ms || 0
  base.pages = p.ok ? (p.data || null) : null
  if (!p.ok) base.pagesErr = String((p.data && (p.data.reason || p.data.error)) || (p.error && p.error.message) || '分集表没取到')
  base.sessions = sess.ok && sess.data && Array.isArray(sess.data.sessions) ? sess.data.sessions : []
  const curSid = sess.ok && sess.data ? String(sess.data.current || '') : ''
  for (const s of base.sessions) { if (s && curSid && String(s.id) === curSid) s.current = true }
  base.ui = ui
  base.overview = ov.ok ? (ov.data || null) : null
  base.review = rv.ok ? (rv.data || null) : null
  base.current = cur.ok ? (cur.data || null) : null
  if (!base.title && base.verify && base.verify.title) base.title = String(base.verify.title)
  return base
}

function apply(ctx: ScreenCtx, state: AiintakeState): 'ok' | 'empty' | 'error' {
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
  return paint(root, ctx, state)
}

function setup(ctx: ScreenCtx, state: AiintakeState): () => void {
  const root = ctx.root
  const layer = ctx.layer as any
  const onPatch = (e: any) => {
    const d = (e && e.detail) || {}
    if ('added' in d) state.added = d.added || state.added
    if ('overview' in d) state.overview = d.overview || state.overview
    if ('current' in d) state.current = d.current || state.current
    if ('review' in d) state.review = d.review || state.review
    V().redraw(ctx, () => { paint(root, ctx, state) }, { refresh: false })
  }
  layer.addEventListener('v16:aiintake-patch', onPatch)
  return () => {
    layer.removeEventListener('v16:aiintake-patch', onPatch)
  }
}

const def: ScreenDef<AiintakeState> = {
  file: 'aiintake.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
