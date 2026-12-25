/* ============================================================================
   v16 松果工作台 · DOM / 格式化 / 空态 / Toast / 工作区对话框
   ----------------------------------------------------------------------------
   安全约定：所有来自后端/用户的文本一律走 textContent / createTextNode，
   本文件不拼 innerHTML。需要拼受信任模板字符串时用 esc() 转义每个动态值。
   ============================================================================ */
import type {
  ApiError,
  V16WorkspaceApi,
  WorkspaceOptions,
  WorkspaceSubjectEntry,
} from './types'

/* ------------------------------------------------------------------ 基础 DOM */
export function el(
  tag: string,
  cls?: string,
  text?: string | null,
  attrs?: Record<string, string | null | undefined>,
): HTMLElement {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text !== undefined && text !== null) node.textContent = String(text)
  if (attrs) {
    for (const k of Object.keys(attrs)) {
      const v = attrs[k]
      if (v !== undefined && v !== null) node.setAttribute(k, String(v))
    }
  }
  return node
}

export function textNode(text: string): Text {
  return document.createTextNode(String(text == null ? '' : text))
}

export function setText(node: Element | null | undefined, text: string | number | null | undefined): void {
  if (!node) return
  node.textContent = text === undefined || text === null ? '' : String(text)
}

export function esc(s: unknown): string {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function pad2(n: number): string { return n < 10 ? '0' + n : String(n) }

/* ------------------------------------------------------------------ 格式化 */
export const fmt = {
  /** 数字加千分位；空/非法回退 */
  num(n: unknown, fallback = '—'): string {
    if (n === null || n === undefined || n === '') return fallback
    const v = Number(n)
    if (!Number.isFinite(v)) return fallback
    try { return v.toLocaleString('zh-CN') } catch { return String(v) }
  },
  /** 百分比（0–100 取整） */
  pct(part: number, total: number, fallback = '—'): string {
    if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return fallback
    return Math.round((part / total) * 100) + '%'
  },
  /** 分钟 → 「45 分钟」「1 小时 20 分」 */
  minutes(m: unknown, fallback = '—'): string {
    if (m === null || m === undefined || m === '') return fallback
    const v = Number(m)
    if (!Number.isFinite(v)) return fallback
    const mins = Math.round(v)
    if (mins < 60) return mins + ' 分钟'
    const h = Math.floor(mins / 60)
    const r = mins % 60
    return h + ' 小时' + (r ? ' ' + r + ' 分' : '')
  },
  /** 秒 → 「M:SS」或「H:MM:SS」 */
  duration(sec: unknown, fallback = '—'): string {
    if (sec === null || sec === undefined || sec === '') return fallback
    const v = Number(sec)
    if (!Number.isFinite(v) || v < 0) return fallback
    const s = Math.floor(v)
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const ss = s % 60
    return h > 0 ? h + ':' + pad2(m) + ':' + pad2(ss) : m + ':' + pad2(ss)
  },
  /** 日期 → YYYY-MM-DD（本地时区口径） */
  date(v: unknown, fallback = '—'): string {
    if (!v) return fallback
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return fallback
      return v.getFullYear() + '-' + pad2(v.getMonth() + 1) + '-' + pad2(v.getDate())
    }
    const s = String(v).trim()
    const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
    if (m) return m[1] + '-' + pad2(Number(m[2])) + '-' + pad2(Number(m[3]))
    const d = new Date(s)
    if (isNaN(d.getTime())) return fallback
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
  },
  /** 距考天数（今天=0，过去为负）；无法解析返回 null */
  daysLeft(dateStr: unknown, now?: Date): number | null {
    const iso = fmt.date(dateStr, '')
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (!m) return null
    const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    const baseDate = now || new Date()
    const base = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate())
    return Math.round((target.getTime() - base.getTime()) / 86400000)
  },
}

/* ------------------------------------------------------------------ 错误文案 */
export function errorText(err: ApiError | null | undefined): string {
  if (!err) return '出了点问题，请稍后再试'
  switch (err.kind) {
    case 'aborted': return '已取消'
    case 'timeout': return err.message || '等太久还没回来'
    case 'network': return err.message || '连不上本机服务'
    case 'http': return err.message ? '服务返回异常：' + err.message : '服务返回异常（HTTP ' + (err.status ?? '?') + '）'
    case 'parse': return '返回的数据看不懂：' + (err.message || '不是有效的 JSON')
    case 'business': return err.message || '操作没成功'
    default: return err.message || '出了点问题'
  }
}

/* ------------------------------------------------------------------ 列表 helper */
export function limitRows<T>(items: T[], max = 12): { rows: T[]; total: number; truncated: boolean } {
  const list = Array.isArray(items) ? items : []
  const n = Math.max(0, Math.floor(Number(max) || 0))
  const rows = n > 0 ? list.slice(0, n) : list.slice()
  return { rows, total: list.length, truncated: list.length > rows.length }
}

export function markScroll(node: HTMLElement | null): HTMLElement | null {
  if (!node) return null
  if (!node.classList.contains('v16-scroll')) node.classList.add('v16-scroll')
  return node
}

export function truncNote(total: number, shown: number): string {
  const t = Number(total) || 0
  const s = Number(shown) || 0
  return t > s ? '共 ' + t + ' 条 · 显示前 ' + s + ' 条' : ''
}

/* ------------------------------------------------------------------ Toast */
let toastEl: HTMLElement | null = null
let toastTimer = 0
let toastRemoveTimer = 0

export function toast(msg: string, ms = 1800): void {
  const stage = document.getElementById('stage') || document.body
  if (!stage) return
  if (!toastEl || !toastEl.isConnected || toastEl.parentNode !== stage) {
    let found: HTMLElement | null = null
    const kids = stage.children
    for (let i = 0; i < kids.length; i++) {
      if (kids[i].classList && kids[i].classList.contains('v16-toast')) { found = kids[i] as HTMLElement; break }
    }
    toastEl = found || (el('div', 'v16-toast v16-data-toast') as HTMLElement)
    if (!found) stage.appendChild(toastEl)
  }
  toastEl.textContent = String(msg == null ? '' : msg)
  toastEl.classList.remove('mv-out')
  toastEl.classList.add('is-on')
  if (toastTimer) window.clearTimeout(toastTimer)
  if (toastRemoveTimer) window.clearTimeout(toastRemoveTimer)
  toastTimer = window.setTimeout(() => {
    if (!toastEl) return
    toastEl.classList.remove('is-on')
    toastEl.classList.add('mv-out')
    toastRemoveTimer = window.setTimeout(() => {
      if (toastEl) { try { toastEl.remove() } catch { /* noop */ } toastEl = null }
    }, 320)
  }, Math.max(300, Number(ms) || 1800))
}

/* ------------------------------------------------------------------ 空态 / 错误态节点 */
export interface EmptyAction {
  label: string
  primary?: boolean
  onClick: () => void
}

export interface EmptyOpts {
  kind?: 'ws' | 'error' | 'data'
  title: string
  text?: string
  note?: string
  actions?: EmptyAction[]
}

export function emptyNode(opts: EmptyOpts): HTMLElement {
  const root = el('div', 'v16-empty v16-empty-' + (opts.kind || 'data'))
  const inner = el('div', 'v16-empty-in')
  inner.appendChild(el('div', 'v16-empty-title', opts.title))
  if (opts.text) inner.appendChild(el('p', 'v16-empty-text', opts.text))
  if (opts.note) inner.appendChild(el('p', 'v16-empty-note', opts.note))
  if (opts.actions && opts.actions.length) {
    const acts = el('div', 'v16-empty-acts')
    for (const a of opts.actions) {
      const b = el('button', 'btn ' + (a.primary ? 'btn-primary' : 'btn-sec'), a.label) as HTMLButtonElement
      b.type = 'button'
      b.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        try { a.onClick() } catch (err) { console.warn('[v16data] empty action', err) }
      })
      acts.appendChild(b)
    }
    inner.appendChild(acts)
  }
  root.appendChild(inner)
  return root
}

/* ------------------------------------------------------------------ 工作区对话框（原生 <dialog>，显式动作） */
export type WorkspaceDialogMode = 'auto' | 'switch' | 'attach' | 'exam' | 'create'

let activeDialog: { close: () => void } | null = null

function actionBtn(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, label) as HTMLButtonElement
  b.type = 'button'
  b.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    try { onClick() } catch (err) { console.warn('[v16data] dialog action', err) }
  })
  return b
}

export function openWorkspaceDialog(ws: V16WorkspaceApi, mode: WorkspaceDialogMode = 'auto'): void {
  if (typeof document === 'undefined' || !ws) return
  if (activeDialog) {
    try { activeDialog.close() } catch { /* noop */ }
    activeDialog = null
  }

  const dlg = document.createElement('dialog')
  dlg.className = 'v16-dialog'
  dlg.setAttribute('data-v16-dialog', mode)
  dlg.setAttribute('aria-label', '工作区')

  const head = el('div', 'v16-dialog-head')
  const titleEl = el('b', 'v16-dialog-title', '工作区')
  const closeBtn = actionBtn('×', 'v16-dialog-x', () => close())
  closeBtn.setAttribute('aria-label', '关闭')
  head.append(titleEl, closeBtn)

  const body = el('div', 'v16-dialog-body')
  const errBox = el('div', 'v16-dialog-err')
  const foot = el('div', 'v16-dialog-foot')
  dlg.append(head, body, errBox, foot)

  const setErr = (msg: string): void => {
    errBox.textContent = msg || ''
    if (msg) errBox.classList.add('is-on')
    else errBox.classList.remove('is-on')
  }

  let closed = false
  let overlay: HTMLElement | null = null
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); close() }
  }
  const close = (): void => {
    if (closed) return
    closed = true
    document.removeEventListener('keydown', onKey)
    try {
      if (typeof (dlg as any).close === 'function' && dlg.open) (dlg as any).close()
    } catch { /* noop */ }
    try { dlg.remove() } catch { /* noop */ }
    if (overlay) { try { overlay.remove() } catch { /* noop */ } overlay = null }
    if (activeDialog && activeDialog.close === close) activeDialog = null
  }
  activeDialog = { close }

  closeBtn.addEventListener('click', close)
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close() })
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close() })
  document.addEventListener('keydown', onKey)

  let optsData: WorkspaceOptions | null = null

  const renderMode = (m: WorkspaceDialogMode): void => {
    if (!optsData) return
    let real = m
    if (real === 'auto') {
      const cur = ws.current()
      if (!cur) real = optsData.workspaces.length ? 'switch' : 'create'
      else if (!ws.hasSubjects()) real = 'attach'
      else real = 'switch'
    }
    if (real === 'create') { renderCreate(); return }
    if (real === 'attach') { renderAttach(optsData); return }
    if (real === 'exam') { renderExam(optsData); return }
    renderSwitch(optsData)
  }

  const loadOptions = async (force: boolean): Promise<void> => {
    if (closed) return
    titleEl.textContent = '工作区'
    setErr('')
    body.replaceChildren(el('div', 'v16-loading', '正在读取工作区…'))
    foot.replaceChildren()
    const res = await ws.options(force)
    if (closed) return
    if (!res.ok || !res.data) {
      body.replaceChildren()
      const box = el('div', 'v16-dialog-errbox')
      box.append(el('p', 'v16-dialog-msg', errorText(res.error || null)))
      body.append(box)
      foot.replaceChildren(actionBtn('重试', 'btn btn-sec', () => { void loadOptions(true) }))
      return
    }
    optsData = res.data
    renderMode(mode)
  }

  /* ---------- 切换工作区 ---------- */
  const showSwitchConfirm = (w: any, name: string): void => {
    setErr('')
    const box = el('div', 'v16-dialog-confirm')
    box.append(
      el('p', 'v16-dialog-msg', '切换当前工作区到「' + name + '」？'),
      el('p', 'v16-dialog-note', '只改当前工作区指针，不改任何学习数据。'),
    )
    const acts = el('div', 'v16-dialog-acts')
    const confirm = actionBtn('确认切换', 'btn btn-primary', async () => {
      confirm.disabled = true
      cancel.disabled = true
      setErr('')
      const res = await ws.switch(String(w.id))
      if (closed) return
      if (!res.ok) {
        confirm.disabled = false
        cancel.disabled = false
        setErr(errorText(res.error || null))
        return
      }
      close()
      toast('已切换到「' + name + '」')
    })
    const cancel = actionBtn('取消', 'btn btn-sec', () => { if (optsData) renderSwitch(optsData) })
    acts.append(confirm, cancel)
    box.append(acts)
    body.replaceChildren(box)
    foot.replaceChildren()
  }

  const renderSwitch = (o: WorkspaceOptions): void => {
    titleEl.textContent = '切换工作区'
    const cur = ws.current()
    const list = (o.workspaces && o.workspaces.length ? o.workspaces : ws.list()) as any[]
    const wrap = el('div', 'v16-dialog-list')
    if (!list.length) wrap.append(el('p', 'v16-dialog-msg', '还没有工作区。'))
    for (const w of list) {
      const wid = String(w && w.id != null ? w.id : '')
      const name = String((w && (w.name || w.id)) || '未命名工作区')
      const subCount = Array.isArray(w && w.subject_ids)
        ? w.subject_ids.length
        : (Array.isArray(w && w.subjects) ? w.subjects.length : Number((w && w.subject_count) || 0))
      const meta: string[] = [subCount + ' 科']
      if (w && w.exam_date) meta.push('考试 ' + fmt.date(w.exam_date))
      if (cur && cur.id === wid) meta.push('当前')
      const row = el('button', 'v16-dialog-row' + (cur && cur.id === wid ? ' is-cur' : '')) as HTMLButtonElement
      row.type = 'button'
      row.append(el('b', 'v16-dialog-row-t', name), el('span', 'v16-dialog-row-m', meta.join(' · ')))
      row.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (cur && cur.id === wid) { setErr('这已经是当前工作区'); return }
        showSwitchConfirm(w, name)
      })
      wrap.append(row)
    }
    body.replaceChildren(wrap)
    foot.replaceChildren(
      actionBtn('新建工作区', 'btn btn-sec', () => renderCreate()),
      actionBtn('挂科目', 'btn btn-sec', () => renderAttach(o)),
    )
  }

  /* ---------- 挂科目 ---------- */
  const showAttachConfirm = (
    o: WorkspaceOptions,
    selected: Set<string>,
    existingMap: Map<string, WorkspaceSubjectEntry>,
    maxOrd: number,
    curName: string,
  ): void => {
    setErr('')
    const ids = Array.from(selected)
    let nextOrd = maxOrd + 1
    const entries = ids.map((id) => {
      const ex = existingMap.get(id)
      if (ex) return { id, lessons_per_day: ex.lessons_per_day, ord: ex.ord }
      return { id, lessons_per_day: 1, ord: nextOrd++ }
    })
    const n = entries.length
    const msg = n > 0
      ? '给「' + curName + '」挂上 ' + n + ' 科（只改科目绑定，不会删除任何学习数据）'
      : '把「' + curName + '」的科目全部取消（只改科目绑定，不会删除任何学习数据）'
    const box = el('div', 'v16-dialog-confirm')
    box.append(el('p', 'v16-dialog-msg', msg))
    const acts = el('div', 'v16-dialog-acts')
    const confirm = actionBtn('确认保存', 'btn btn-primary', async () => {
      confirm.disabled = true
      cancel.disabled = true
      setErr('')
      const res = await ws.attachSubjects(entries)
      if (closed) return
      if (!res.ok) {
        confirm.disabled = false
        cancel.disabled = false
        setErr(errorText(res.error || null))
        return
      }
      close()
      toast('科目绑定已更新')
    })
    const cancel = actionBtn('取消', 'btn btn-sec', () => { renderAttach(o) })
    acts.append(confirm, cancel)
    box.append(acts)
    body.replaceChildren(box)
    foot.replaceChildren()
  }

  const renderAttach = (o: WorkspaceOptions): void => {
    titleEl.textContent = '挂科目'
    const cur = ws.current()
    if (!cur) { renderCreate(); return }
    const entry = (o.workspaces || []).find((w: any) => w.id === cur.id) as any
    const rawList: any[] = entry && Array.isArray(entry.subjects)
      ? entry.subjects
      : (cur.raw && Array.isArray(cur.raw.subjects) ? cur.raw.subjects : [])
    const existingMap = new Map<string, WorkspaceSubjectEntry>()
    let maxOrd = -1
    for (const s of rawList) {
      const sid = String((s && (s.subject_id ?? s.id ?? s.subject)) || '')
      if (!sid) continue
      const lpd = Number(s && s.lessons_per_day != null ? s.lessons_per_day : 1)
      const ord = Number(s && s.ord != null ? s.ord : 0)
      existingMap.set(sid, {
        subject_id: sid,
        lessons_per_day: Number.isFinite(lpd) && lpd > 0 ? lpd : 1,
        ord: Number.isFinite(ord) ? ord : 0,
      })
      if (Number.isFinite(ord) && ord > maxOrd) maxOrd = ord
    }
    const selected = new Set<string>(existingMap.keys())
    for (const sid of cur.subject_ids) selected.add(sid)

    let catalog = Array.isArray(o.catalog) ? o.catalog.slice() : []
    if (!catalog.length) {
      catalog = Array.from(selected).map((sid) => ({ id: sid, name: sid, lessons_total: 0, source: 'base' as const }))
    }
    const base = catalog.filter((c) => c.source !== 'extra')
    const extra = catalog.filter((c) => c.source === 'extra')

    const form = el('div', 'v16-dialog-form')
    const mkCheck = (c: any): HTMLElement => {
      const sid = String(c.id || '')
      const row = el('label', 'v16-dialog-check')
      const cb = el('input') as HTMLInputElement
      cb.type = 'checkbox'
      cb.value = sid
      cb.checked = selected.has(sid)
      cb.addEventListener('change', () => {
        if (cb.checked) selected.add(sid)
        else selected.delete(sid)
      })
      row.append(cb, el('span', 'v16-dialog-check-t', String(c.name || sid)))
      if (c.lessons_total) row.append(el('span', 'v16-dialog-check-m', String(c.lessons_total) + ' 讲'))
      return row
    }
    const baseBox = el('div', 'v16-dialog-checks')
    for (const c of base) baseBox.append(mkCheck(c))
    form.append(baseBox)
    if (extra.length) {
      const details = document.createElement('details')
      details.className = 'v16-dialog-more'
      const hasExtraSelected = extra.some((c) => selected.has(String(c.id)))
      if (hasExtraSelected) details.open = true
      const summary = document.createElement('summary')
      summary.textContent = '显示 B 站入库的科目（' + extra.length + '）'
      details.append(summary)
      const extraBox = el('div', 'v16-dialog-checks')
      for (const c of extra) extraBox.append(mkCheck(c))
      details.append(extraBox)
      form.append(details)
    }
    form.append(el('p', 'v16-dialog-note', '只会改当前工作区的科目绑定，不会删除任何学习数据。'))
    body.replaceChildren(form)
    foot.replaceChildren(
      actionBtn('切换工作区', 'btn btn-sec', () => { if (optsData) renderSwitch(optsData) }),
      actionBtn('保存科目绑定', 'btn btn-primary', () => showAttachConfirm(o, selected, existingMap, maxOrd, cur.name)),
    )
  }

  /* ---------- 考试日期 / 每日预算 ---------- */
  const renderExam = (o: WorkspaceOptions): void => {
    titleEl.textContent = '考试日期与每日预算'
    const cur = ws.current()
    if (!cur) { renderCreate(); return }
    const dateInput = el('input', 'v16-dialog-input') as HTMLInputElement
    dateInput.type = 'date'
    dateInput.value = cur.exam_date || ''
    const minInput = el('input', 'v16-dialog-input') as HTMLInputElement
    minInput.type = 'number'
    minInput.min = '0'
    minInput.step = '10'
    minInput.placeholder = '例如 120'
    minInput.value = cur.minutes_per_day != null ? String(cur.minutes_per_day) : ''
    const form = el('div', 'v16-dialog-form')
    const f1 = el('label', 'v16-dialog-field')
    f1.append(el('span', 'v16-dialog-label', '考试日期'), dateInput)
    const f2 = el('label', 'v16-dialog-field')
    f2.append(el('span', 'v16-dialog-label', '每天学习分钟数'), minInput)
    form.append(f1, f2, el('p', 'v16-dialog-note', '留空表示未设置（保存时会清空当前工作区的该项）。'))
    const lp = o.legacy_plan
    if (lp && lp.source && (lp.exam_date || lp.minutes_per_day != null)) {
      const legacyBox = el('div', 'v16-dialog-legacy')
      const parts: string[] = []
      if (lp.exam_date) parts.push('考试日期 ' + fmt.date(lp.exam_date))
      if (lp.minutes_per_day != null) parts.push('每日 ' + lp.minutes_per_day + ' 分钟')
      legacyBox.append(el('p', 'v16-dialog-note', '检测到旧全局设置（' + lp.source + '）：' + parts.join('、')))
      legacyBox.append(actionBtn('填入表单', 'btn btn-ghost', () => {
        if (lp.exam_date) dateInput.value = lp.exam_date
        if (lp.minutes_per_day != null) minInput.value = String(lp.minutes_per_day)
      }))
      form.append(legacyBox)
    }
    body.replaceChildren(form)
    const save = actionBtn('保存', 'btn btn-primary', async () => {
      save.disabled = true
      setErr('')
      const rawMin = minInput.value.trim()
      const minutes = rawMin === '' ? null : Number(rawMin)
      if (minutes !== null && !Number.isFinite(minutes)) {
        save.disabled = false
        setErr('每天学习分钟数要填数字')
        return
      }
      const res = await ws.updateCurrent({ exam_date: dateInput.value ? dateInput.value : null, minutes_per_day: minutes })
      if (closed) return
      if (!res.ok) {
        save.disabled = false
        setErr(errorText(res.error || null))
        return
      }
      close()
      toast('已保存工作区设置')
    })
    foot.replaceChildren(actionBtn('返回', 'btn btn-sec', () => { if (optsData) renderSwitch(optsData) }), save)
  }

  /* ---------- 新建工作区 ---------- */
  const renderCreate = (): void => {
    titleEl.textContent = '新建工作区'
    const nameInput = el('input', 'v16-dialog-input') as HTMLInputElement
    nameInput.type = 'text'
    nameInput.placeholder = '例如：专升本备考'
    nameInput.maxLength = 40
    const selectCb = el('input') as HTMLInputElement
    selectCb.type = 'checkbox'
    selectCb.checked = false
    const selectRow = el('label', 'v16-dialog-check')
    selectRow.append(selectCb, el('span', 'v16-dialog-check-t', '建好后切过去'))
    const form = el('div', 'v16-dialog-form')
    const f1 = el('label', 'v16-dialog-field')
    f1.append(el('span', 'v16-dialog-label', '名称'), nameInput)
    form.append(f1, selectRow, el('p', 'v16-dialog-note', '新工作区默认不挂科目，建好后可以再挂。'))
    body.replaceChildren(form)
    const createBtn = actionBtn('新建工作区', 'btn btn-primary', async () => {
      const name = nameInput.value.trim()
      if (!name) {
        setErr('先给工作区起个名字')
        nameInput.focus()
        return
      }
      createBtn.disabled = true
      setErr('')
      const select = selectCb.checked
      const res = await ws.create({ name, subjects: [], select })
      if (closed) return
      if (!res.ok) {
        createBtn.disabled = false
        setErr(errorText(res.error || null))
        return
      }
      toast(select ? '已新建并切换到「' + name + '」' : '已新建工作区「' + name + '」')
      if (select) { close(); return }
      await loadOptions(true)
    })
    foot.replaceChildren(
      actionBtn('返回', 'btn btn-sec', () => {
        if (optsData) renderSwitch(optsData)
        else void loadOptions(true)
      }),
      createBtn,
    )
  }

  const useModal = typeof (dlg as any).showModal === 'function'
  if (useModal) {
    document.body.appendChild(dlg)
    try { (dlg as any).showModal() } catch { /* 退化到普通节点 */ }
  } else {
    overlay = el('div', 'v16-dialog-fallback')
    dlg.classList.add('is-fallback')
    overlay.appendChild(dlg)
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close() })
    document.body.appendChild(overlay)
  }

  void loadOptions(true)
}
