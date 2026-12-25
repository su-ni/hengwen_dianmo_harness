import type { ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* courses · 课程库：科目/进度/题源/本地资料全部来自真实接口；左卡点进课程主页，题源行去练习 */
type Any = any

interface CoursesState {
  guard?: 'base_error' | 'loading' | 'no_workspace'
  subjects: Any[]
  sources: Any[]
  resources: Any[]
  current: Any | null
}

const ICONS: Record<string, string> = {
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20v5H6.5A2.5 2.5 0 0 1 4 18.5z"/>',
  doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="m9 13 2 2 4-4"/>',
  pc: '<rect x="3" y="4.5" width="18" height="12" rx="2.5"/><path d="M8.5 20h7M12 16.5V20"/>',
  flag: '<path d="M6 21V4"/><path d="M6 5h11l-2.6 3.5L17 12H6"/>',
  code: '<path d="m9 8-4 4 4 4M15 8l4 4-4 4M13.2 5.5l-2.4 13"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  steth: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
}

function svg(name: string, cls = 'ico'): string {
  return '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.book) + '</svg>'
}

function abortedErr(): Any { return { kind: 'aborted', message: 'aborted' } }

function judgeText(j: Any): string {
  switch (String(j || '')) {
    case 'exact': return '精确判分'
    case 'ai_exact': return 'AI 判分·对答案'
    case 'ai_semantic': return 'AI 判分·看意思'
    case 'manual': return '人工判分'
    default: return j ? String(j) : '判分'
  }
}

function kindText(k: Any): string {
  const s = String(k || '').toLowerCase()
  if (s === 'pdf') return 'PDF'
  if (s.indexOf('note') >= 0) return '笔记'
  if (s.indexOf('doc') >= 0) return '讲义'
  if (s.indexOf('hand') >= 0) return '讲义'
  if (s.indexOf('snap') >= 0) return '快照'
  if (s.indexOf('sheet') >= 0) return '表格'
  return k ? String(k) : '资料'
}

async function load(ctx: ScreenCtx): Promise<CoursesState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') return { guard: g, subjects: [], sources: [], resources: [], current: null }

  const base: Any = ctx.base || {}
  const subjects: Any[] = (Array.isArray(base.subjects) ? base.subjects.slice() : [])
    .sort((a: Any, b: Any) => Number((b && b.score) || 0) - Number((a && a.score) || 0))
  const hero = subjects[0]

  const [srcRes, resRes, curRes] = await Promise.all([
    ctx.api.tool<Any>('list_item_sources', {}, { signal: ctx.signal }),
    ctx.api.get<Any>('/api/resources', { signal: ctx.signal, cacheMs: 60000 }),
    ctx.api.tool<Any>('get_current_lesson', hero ? { subject: hero.id } : {}, { signal: ctx.signal }),
  ])
  if (ctx.signal.aborted) throw abortedErr()

  const sources: Any[] = srcRes.ok && srcRes.data && Array.isArray(srcRes.data.sources)
    ? srcRes.data.sources
    : (Array.isArray(base.sources) ? base.sources : [])
  const resources: Any[] = resRes.ok && resRes.data && Array.isArray(resRes.data.items)
    ? resRes.data.items
    : (Array.isArray(base.resources) ? base.resources : [])
  const current: Any | null = curRes.ok && curRes.data && curRes.data.lesson ? curRes.data : null
  return { subjects, sources, resources, current }
}

function $<T extends Element = HTMLElement>(root: Element, sel: string): T | null {
  return root.querySelector(sel) as T | null
}

function setText(root: Element, sel: string, text: string | number): void {
  const n = $(root, sel)
  if (n) n.textContent = String(text)
}

function resetBody(root: HTMLElement): void {
  for (const child of Array.from(root.children)) {
    if (child.classList.contains('v16-empty') || child.classList.contains('v16-data-error')) continue
    ;(child as HTMLElement).style.display = ''
  }
  const hero = $<HTMLElement>(root, '.cs-hero')
  if (hero) hero.style.display = ''
}

function hideBody(root: HTMLElement): void {
  for (const child of Array.from(root.children)) {
    if (child.classList.contains('page-head') || child.classList.contains('v16-empty') || child.classList.contains('v16-data-error')) continue
    ;(child as HTMLElement).style.display = 'none'
  }
}

function apply(ctx: ScreenCtx, s: CoursesState): 'ok' | 'empty' | 'error' {
  const V = window.V16Data
  const root = ctx.root
  if (s.guard) {
    hideBody(root)
    if (s.guard === 'base_error') {
      V.ui.errorEmpty(ctx, ctx.baseError || V.baseError)
      return 'error'
    }
    if (s.guard === 'no_workspace') {
      V.ui.workspaceEmpty(ctx, '还没有工作区')
      return 'empty'
    }
    return 'empty'
  }
  resetBody(root)
  root.querySelectorAll('[data-v16-empty]').forEach((n) => { if (!n.classList.contains('v16-empty')) n.remove() })

  const subjects = s.subjects || []
  const sources = s.sources || []
  const resources = s.resources || []
  const ws: Any = ctx.ws || {}
  const hero = subjects[0] || null

  /* ---------- 页头：距考 / 每天时长（真实） ---------- */
  const dl = fmt.daysLeft(ws.exam_date)
  const metaParts: string[] = []
  if (ws.exam_date) metaParts.push(fmt.date(ws.exam_date))
  else metaParts.push('考试日期未设')
  metaParts.push(dl === null ? '距考未设' : (dl >= 0 ? '距 ' + dl + ' 天' : '已过 ' + Math.abs(dl) + ' 天'))
  metaParts.push(ws.minutes_per_day ? '每天 ' + ws.minutes_per_day + ' 分钟' : '每天时长未设')
  setText(root, '.ph-meta', metaParts.join(' · '))

  /* ---------- 筛选 pills 计数 ---------- */
  const pills = Array.from(root.querySelectorAll<HTMLElement>('.cs-filters .cs-pill'))
  const counts = [subjects.length + sources.length + resources.length, subjects.length, sources.length, resources.length]
  pills.forEach((p, i) => {
    const n = p.querySelector('.cs-pill-n')
    if (n) n.textContent = String(counts[i] ?? 0)
    const on = i === 0
    p.classList.toggle('on', on)
    p.setAttribute('aria-pressed', on ? 'true' : 'false')
  })
  const grid = $<HTMLElement>(root, '.cs-grid')
  if (grid) grid.classList.remove('filter-courses', 'filter-src', 'filter-mats')

  /* ---------- 四格 KPI ---------- */
  const kpis = Array.from(root.querySelectorAll<HTMLElement>('.cs-kpis .cs-kpi'))
  const lessonsTotal = subjects.reduce((a, x) => a + Number(x.lessons_total || 0), 0)
  const lessonsDone = subjects.reduce((a, x) => a + Number(x.lessons_done || 0), 0)
  const durSec = subjects.reduce((a, x) => a + Number(x.dur_total || 0), 0)
  const hours = Math.round((durSec / 3600) * 10) / 10
  const qTotal = sources.reduce((a, x) => a + Number(x.total || 0), 0)

  if (kpis[0]) {
    const b = kpis[0].querySelector('.cs-kpi-val b')
    if (b) b.textContent = String(subjects.length)
    setText(kpis[0], '.cs-kpi-cap', fmt.num(lessonsTotal) + ' 讲 · ' + (hours ? hours + ' 小时' : '0 小时'))
  }
  if (kpis[1]) {
    const pct = lessonsTotal > 0 ? Math.round((lessonsDone / lessonsTotal) * 100) : null
    const b = kpis[1].querySelector('.cs-kpi-val b')
    if (b) b.textContent = pct === null ? '—' : String(pct)
    setText(kpis[1], '.cs-kpi-cap', '已学 ' + lessonsDone + ' / ' + lessonsTotal + ' 讲')
    const meter = kpis[1].querySelector<HTMLElement>('.cs-meter b')
    if (meter) meter.style.width = (pct === null ? 0 : pct) + '%'
  }
  if (kpis[2]) {
    const b = kpis[2].querySelector('.cs-kpi-val b')
    if (b) b.textContent = String(sources.length)
    setText(kpis[2], '.cs-kpi-cap', sources.length ? '共 ' + fmt.num(qTotal) + ' 题' : '还没有题源')
  }
  if (kpis[3]) {
    const b = kpis[3].querySelector('.cs-kpi-val b')
    if (b) b.textContent = String(resources.length)
    const kinds: string[] = []
    for (const r of resources) {
      const k = kindText(r && r.kind)
      if (kinds.indexOf(k) < 0) kinds.push(k)
    }
    setText(kpis[3], '.cs-kpi-cap', resources.length ? kinds.slice(0, 3).join(' · ') : '还没有本地资料')
  }

  /* ---------- 主卡（最高分科目） ---------- */
  const heroEl = $<HTMLElement>(root, '.cs-hero')
  if (heroEl) heroEl.style.display = hero ? '' : 'none'
  if (hero && heroEl) {
    const cover = $<HTMLAnchorElement>(heroEl, '.cs-cover')
    if (cover) {
      cover.href = 'coursehome.html'
      cover.setAttribute('data-v16-go', 'coursehome.html')
      cover.setAttribute('data-subject', String(hero.id || ''))
      cover.setAttribute('aria-label', String(hero.name || '课程') + ' · 课程主页')
    }
    setText(heroEl, '.cs-cover-t', hero.name || hero.id || '')
    const coverT = $(heroEl, '.cs-cover-t')
    if (coverT) coverT.title = String(hero.name || hero.id || '')
    const tagsEl = $<HTMLElement>(heroEl, '.cs-cover-tags')
    if (tagsEl) {
      const tags: string[] = [Number(hero.lessons_total || 0) + ' 讲']
      if (hero.score) tags.push(Number(hero.score) + ' 分')
      tags.push(Number(hero.lessons_done || 0) > 0 ? '已学 ' + Number(hero.lessons_done || 0) + ' 讲' : '未开始')
      tagsEl.replaceChildren(...tags.map((t) => el('span', 'cs-ctag', t)))
    }
    const total = Number(hero.lessons_total || 0)
    const done = Number(hero.lessons_done || 0)
    const pct = total > 0 ? Math.round((done / total) * 100) : null
    const big = $<HTMLElement>(heroEl, '.cs-big-v b')
    if (big) big.textContent = pct === null ? '—' : String(pct)
    const infoT = $<HTMLElement>(heroEl, '.cs-info-t')
    if (infoT) {
      infoT.replaceChildren(
        document.createTextNode('已学 '),
        el('b', '', String(done)),
        document.createTextNode(' / ' + total + ' 讲'),
      )
    }
    const track = $<HTMLElement>(heroEl, '.cs-track')
    if (track) {
      const i = track.querySelector<HTMLElement>('i')
      const b = track.querySelector<HTMLElement>('b')
      const w = pct === null ? 0 : pct
      if (i) i.style.width = w + '%'
      if (b) b.style.left = w + '%'
    }
    const cur = s.current
    let infoM = '还没有学习记录'
    if (cur && cur.lesson) {
      const les: Any = cur.lesson
      const posn = Number(cur.pos_sec || 0)
      infoM = (les.chapter ? String(les.chapter) + ' · ' : '') + String(les.title || les.id || '')
      infoM += posn > 0 ? ' · 已看到 ' + fmt.duration(posn) : ' · 还没开始看'
    }
    setText(heroEl, '.cs-info-m', infoM)
    const go = $<HTMLAnchorElement>(heroEl, '.cs-continue')
    if (go) {
      go.href = 'classroom.html'
      go.setAttribute('data-v16-go', 'classroom.html')
      if (cur && cur.lesson && cur.lesson.id) go.setAttribute('data-lesson-id', String(cur.lesson.id))
      if (hero.id) go.setAttribute('data-subject', String(hero.id))
    }
  }

  /* ---------- 其余课程卡：完整列出（超过 4 门时卡片区可滚动，不把后面的课藏掉） ---------- */
  const cardsEl = $<HTMLElement>(root, '.cs-cards')
  if (cardsEl) {
    const cards: HTMLElement[] = []
    if (subjects.length === 0) {
      const card = el('div', 'cs-card cs-empty-card')
      const box = el('div', 'cs-empty-in')
      box.append(el('b', 'cs-empty-t', '当前工作区还没挂科目'))
      box.append(el('span', 'cs-empty-m', '先到课程库挂上科目，这里才有课可看。'))
      const acts = el('div', 'cs-empty-acts')
      const bAttach = el('button', 'btn btn-primary', '挂科目') as HTMLButtonElement
      bAttach.type = 'button'
      bAttach.addEventListener('click', () => V.ws.ensureDialog('attach'))
      const bSwitch = el('button', 'btn btn-sec', '切换工作区') as HTMLButtonElement
      bSwitch.type = 'button'
      bSwitch.addEventListener('click', () => V.ws.ensureDialog('switch'))
      acts.append(bAttach, bSwitch)
      box.append(acts)
      card.append(box)
      cards.push(card)
    } else {
      for (const sub of subjects.slice(1)) {
        const a = el('a', 'cs-card') as HTMLAnchorElement
        a.href = 'coursehome.html'
        a.setAttribute('data-v16-go', 'coursehome.html')
        a.setAttribute('data-subject', String(sub.id || ''))
        const cv = el('span', 'cs-card-cv')
        cv.setAttribute('aria-hidden', 'true')
        cv.innerHTML = svg('pc')
        const inn = el('span', 'cs-card-in')
        const top = el('span', 'cs-card-top')
        const nmText = String(sub.name || sub.id || '')
        const nm = el('b', '', nmText)
        nm.title = nmText
        const go = el('span', 'cs-card-go')
        go.innerHTML = svg('arrow')
        top.append(nm, go)
        const st = Number(sub.lessons_done || 0)
        const tt = Number(sub.lessons_total || 0)
        const meta = (sub.score ? Number(sub.score) + ' 分 · ' : '') + (st > 0 ? '已学 ' + st + ' / ' + tt + ' 讲' : '未开始')
        const m = el('span', 'cs-card-m', meta)
        m.title = meta
        const track = el('span', 'cs-card-track')
        track.setAttribute('aria-hidden', 'true')
        const fill = el('i')
        fill.style.width = (tt > 0 ? Math.round((st / tt) * 100) : 0) + '%'
        track.appendChild(fill)
        inn.append(top, m, track)
        a.append(cv, inn)
        cards.push(a)
      }
      if (cards.length < 1) {
        const more = el('a', 'cs-card cs-card-more') as HTMLAnchorElement
        more.href = '#'
        more.setAttribute('data-v16-action', 'attach')
        more.append(el('span', 'cs-card-m', '挂更多科目 →'))
        cards.push(more)
      }
    }
    cardsEl.replaceChildren(...cards)
  }

  /* ---------- 右栏：题源 ---------- */
  const srcList = $<HTMLElement>(root, '.cs-src-list')
  const srcTag = $(root, '.cs-src .cs-panel-head .tag')
  if (srcTag) srcTag.textContent = sources.length + ' 个'
  if (srcList) {
    const rows: HTMLElement[] = []
    if (!sources.length) {
      const row = el('div', 'cs-row cs-row-empty')
      row.append(el('span', 'cs-row-n', '当前工作区没有可用题源'))
      rows.push(row)
    } else {
      for (const src of sources.slice(0, 6)) {
        const a = el('a', 'cs-row') as HTMLAnchorElement
        a.href = 'practice.html'
        a.setAttribute('data-v16-go', 'practice.html')
        if (src.subject) a.setAttribute('data-subject', String(src.subject))
        a.setAttribute('data-source', String(src.id || ''))
        const ic = el('span', 'cs-row-ic')
        ic.setAttribute('aria-hidden', 'true')
        ic.innerHTML = svg('doc')
        const srcName = String(src.name || src.id || '')
        const nm = el('span', 'cs-row-n', srcName)
        nm.title = srcName
        const cnt = el('span', 'cs-row-c', '· ' + fmt.num(src.total || 0) + ' 题')
        const jt = judgeText(src.judge)
        const j = el('span', 'cs-judge ' + (String(src.judge) === 'exact' ? 'cs-judge-exact' : 'cs-judge-ai'), jt)
        a.append(ic, nm, cnt, j)
        rows.push(a)
      }
      if (sources.length > rows.length) {
        const note = el('div', 'cs-row cs-row-empty')
        note.append(el('span', 'cs-row-c', '还有 ' + (sources.length - rows.length) + ' 个题源 · 去练习页查看'))
        rows.push(note)
      }
    }
    srcList.replaceChildren(...rows)
  }

  /* ---------- 右栏：本地资料 ---------- */
  const matList = $<HTMLElement>(root, '.cs-mats-list')
  const matTag = $(root, '.cs-mats .cs-panel-head .tag')
  if (matTag) matTag.textContent = resources.length + ' 份'
  if (matList) {
    const rows: HTMLElement[] = []
    if (!resources.length) {
      const row = el('div', 'cs-mat cs-mat-empty')
      row.append(el('span', 'cs-mat-t', '还没有本地资料'))
      rows.push(row)
    } else {
      for (const r of resources.slice(0, 5)) {
        const row = el('div', 'cs-mat')
        const ic = el('span', 'cs-mat-ic')
        ic.setAttribute('aria-hidden', 'true')
        ic.innerHTML = svg('book')
        const t = el('span', 'cs-mat-t', String(r.label || r.file || '资料'))
        t.title = String(r.file || r.label || '资料')
        const k = el('span', 'cs-mat-k', kindText(r.kind))
        row.append(ic, t, k)
        rows.push(row)
      }
      if (resources.length > rows.length) {
        const note = el('div', 'cs-mat cs-mat-empty')
        note.append(el('span', 'cs-mat-t', '还有 ' + (resources.length - rows.length) + ' 份本机资料'))
        rows.push(note)
      }
    }
    matList.replaceChildren(...rows)
  }

  return subjects.length ? 'ok' : 'empty'
}

const def: ScreenDef<CoursesState> = {
  file: 'courses.html',
  implemented: true,
  load,
  apply,
}
export default def
