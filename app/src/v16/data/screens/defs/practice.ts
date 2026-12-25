import type { ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* practice · 练习：范围/筛选/题组/错题/错因全部读真实接口；出题、做题、打标在 practice/run 由用户点击后走真实接口 */
type Any = any

interface PrState {
  guard?: 'base_error' | 'loading' | 'no_workspace'
  empty?: boolean
  subjectId: string
  subjectName: string
  scope: 'lesson' | 'subject' | 'all'
  sourceId: string
  part: string
  kind: string
  lessonId: string
  lessonsTotal: number
  lessonsDone: number
  lessonNo: number
  quiz: Any | null
  sources: Any[]
  weak: Any | null
  stats: Any | null
  errors: Any[]
  errorCount: number
  tags: Array<{ tag: string; c: number }>
  tagTotal: number
}

function abortedErr(): Any { return { kind: 'aborted', message: 'aborted' } }
function emptyState(guard?: 'base_error' | 'loading' | 'no_workspace'): PrState {
  return {
    guard, subjectId: '', subjectName: '', scope: 'lesson', sourceId: '', part: '', kind: '', lessonId: '',
    lessonsTotal: 0, lessonsDone: 0, lessonNo: 0, quiz: null, sources: [], weak: null, stats: null,
    errors: [], errorCount: 0, tags: [], tagTotal: 0,
  }
}

function kindText(k: Any): string {
  const s = String(k || '').toLowerCase()
  if (s === 'choice' || s === 'single') return '单项选择'
  if (s === 'blank') return '填空'
  if (s === 'short') return '简答'
  if (s === 'judge') return '判断'
  return k ? String(k) : '题目'
}

function pickSource(sources: Any[], subject: string, scope: string, sourceId: string): Any | null {
  if (!sources.length) return null
  if (sourceId) {
    const hit = sources.find((x: Any) => String(x.id) === sourceId)
    if (hit) return hit
  }
  if (scope !== 'all' && subject) {
    const hit = sources.find((x: Any) => String(x.subject || '') === subject)
    if (hit) return hit
  }
  return sources[0]
}

async function load(ctx: ScreenCtx): Promise<PrState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') return emptyState(g)
  const p: Record<string, string> = ctx.params || {}
  let scope: 'lesson' | 'subject' | 'all' = p.scope === 'subject' ? 'subject' : (p.scope === 'all' ? 'all' : 'lesson')
  let subjectParam = p.subject ? String(p.subject) : ''
  let sourceParam = p.source ? String(p.source) : ''
  let partParam = p.part ? String(p.part) : ''
  let kindParam = p.kind ? String(p.kind).toLowerCase() : ''
  /* 2026-12-25：练习页记住上一次使用状态（范围/科目/题源/分段/题型）。
     从侧栏再点「练习」时路由不带参数；以前直接落回「本讲 + 默认题源」，用户选的整门课/题源全丢。
     只有本次路由没有显式参数时才恢复；从课堂/成绩单带参数进入仍按参数走。 */
  const STORE_KEY = 'v16.practice.last'
  const hasExplicit = ['scope', 'subject', 'source', 'part', 'kind', 'lesson_id'].some((k) => p[k] != null && String(p[k]) !== '')
  if (!hasExplicit) {
    try {
      const raw = sessionStorage.getItem(STORE_KEY)
      if (raw) {
        const saved: Any = JSON.parse(raw)
        if (saved && typeof saved === 'object') {
          if (saved.scope === 'lesson' || saved.scope === 'subject' || saved.scope === 'all') scope = saved.scope
          if (saved.subject) subjectParam = String(saved.subject)
          if (saved.source) sourceParam = String(saved.source)
          if (saved.part) partParam = String(saved.part)
          if (saved.kind) kindParam = String(saved.kind).toLowerCase()
        }
      }
    } catch (e) { /* noop */ }
  }

  const curArgs: Any = {}
  if (subjectParam) curArgs.subject = subjectParam
  const curRes = await ctx.api.tool<Any>('get_current_lesson', curArgs, { signal: ctx.signal })
  if (ctx.signal.aborted) throw abortedErr()
  const cur: Any = curRes.ok && curRes.data ? curRes.data : null
  const lesson: Any | null = cur && cur.lesson ? cur.lesson : null
  const subject = subjectParam || (cur && cur.subject && cur.subject.id ? String(cur.subject.id) : '')
  const lessonId = lesson ? String(lesson.id || '') : ''
  const srcSubject = scope === 'all' ? (subjectParam || undefined) : (subject || undefined)

  const [lesRes, quizRes, srcRes, weakRes, stRes, errRes, tagRes] = await Promise.all([
    subject ? ctx.api.tool<Any>('list_lessons', { subject }, { signal: ctx.signal }) : Promise.resolve({ ok: false, data: null } as Any),
    lessonId ? ctx.api.tool<Any>('lesson_quiz', { lesson_id: lessonId }, { signal: ctx.signal }) : Promise.resolve({ ok: false, data: null } as Any),
    ctx.api.tool<Any>('list_item_sources', srcSubject ? { subject: srcSubject } : {}, { signal: ctx.signal }),
    ctx.api.tool<Any>('weak_points', { subject: subject || undefined, limit: 8 }, { signal: ctx.signal }),
    ctx.api.tool<Any>('stats_overview', {}, { signal: ctx.signal }),
    ctx.api.tool<Any>('list_errors', { limit: 10 }, { signal: ctx.signal }),
    ctx.api.tool<Any>('error_tag_stats', {}, { signal: ctx.signal }),
  ])
  if (ctx.signal.aborted) throw abortedErr()

  const lessons: Any[] = []
  const ld: Any = lesRes.ok && lesRes.data ? lesRes.data : {}
  for (const grp of (Array.isArray(ld.groups) ? ld.groups : [])) {
    for (const l of (grp && Array.isArray(grp.lessons) ? grp.lessons : [])) lessons.push({ id: String(l.id || '') })
  }
  const li = lessons.findIndex((x) => x.id === lessonId)
  const sources: Any[] = srcRes.ok && srcRes.data && Array.isArray(srcRes.data.sources) ? srcRes.data.sources : []
  const chosen = pickSource(sources, subject, scope, sourceParam)
  const errors: Any[] = errRes.ok && errRes.data && Array.isArray(errRes.data.errors) ? errRes.data.errors : []
  /* list_errors 的 count 是本次拿到的条数（limit=10 时恒为 10），不是累计错题数；
     累计错题以 stats_overview.answers.wrong 为准，否则错题超过 10 道就会显示成「错题 10 道」。 */
  const wrongTotal = stRes.ok && stRes.data && stRes.data.answers && stRes.data.answers.wrong != null
    ? Number(stRes.data.answers.wrong) : null
  const errorCount = wrongTotal != null ? wrongTotal
    : (errRes.ok && errRes.data && errRes.data.count != null ? Number(errRes.data.count) : errors.length)
  const tags: Array<{ tag: string; c: number }> = tagRes.ok && tagRes.data && Array.isArray(tagRes.data.tags) ? tagRes.data.tags : []
  const tagTotal = tagRes.ok && tagRes.data && tagRes.data.total != null ? Number(tagRes.data.total) : tags.reduce((a, t) => a + Number(t.c || 0), 0)

  let subjectName = subject
  const base: Any = ctx.base || {}
  if (Array.isArray(base.subjects)) {
    const hit = base.subjects.find((x: Any) => String(x.id) === subject)
    if (hit && hit.name) subjectName = String(hit.name)
  }
  if ((!subjectName || subjectName === subject) && cur && cur.subject && cur.subject.name) subjectName = String(cur.subject.name)
  if (!subjectName && chosen && chosen.subject_name) subjectName = String(chosen.subject_name)

  let kind = kindParam
  if (kind && chosen) {
    const ks: Any[] = Array.isArray(chosen.kinds) ? chosen.kinds : []
    if (ks.length && !ks.some((x: Any) => String(x.id) === kind)) kind = ''
  }

  const out: PrState = {
    empty: false,
    subjectId: subject, subjectName,
    scope, sourceId: chosen ? String(chosen.id || '') : '', part: partParam, kind,
    lessonId, lessonsTotal: Number(ld.lessons_total != null ? ld.lessons_total : lessons.length) || 0,
    lessonsDone: Number(ld.lessons_done != null ? ld.lessons_done : (cur && cur.lessons_done) || 0) || 0,
    lessonNo: li >= 0 ? li + 1 : 0,
    quiz: quizRes.ok && quizRes.data ? quizRes.data : null,
    sources, weak: weakRes.ok ? weakRes.data : null, stats: stRes.ok ? stRes.data : null,
    errors, errorCount, tags, tagTotal,
  }
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify({
      scope, subject, source: out.sourceId, part: partParam, kind,
    }))
  } catch (e) { /* noop */ }
  return out
}

/* ------------------------------------------------------------------ DOM helpers */
function $<T extends Element = HTMLElement>(root: Element, sel: string): T | null { return root.querySelector(sel) as T | null }
function $$<T extends Element = HTMLElement>(root: Element, sel: string): T[] { return Array.from(root.querySelectorAll(sel)) as T[] }
function setText(root: Element, sel: string, text: string | number): void { const n = $(root, sel); if (n) n.textContent = String(text) }
function hideBody(root: HTMLElement): void {
  for (const child of Array.from(root.children)) {
    if (child.classList.contains('page-head') || child.classList.contains('v16-empty') || child.classList.contains('v16-data-error')) continue
    ;(child as HTMLElement).style.display = 'none'
  }
}
function resetBody(root: HTMLElement): void {
  for (const child of Array.from(root.children)) {
    if (child.classList.contains('v16-empty') || child.classList.contains('v16-data-error')) continue
    ;(child as HTMLElement).style.display = ''
  }
}

const SVG_ARR = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const BASE_TAGS = ['算错', '没记住', '看错题干', '语法不熟', '单词不认识']

function wrongRow(e: Any | null): HTMLElement {
  const a = el('a', 'pr-wrow') as HTMLAnchorElement
  if (!e) {
    a.href = '#'
    a.setAttribute('data-v16-disabled', '1')
    a.append(
      el('span', 'pr-wtag', '—'),
      el('span', 'pr-wmain', '还没有错题记录'),
      el('span', 'pr-wgo'),
    )
    return a
  }
  a.href = 'explain.html'
  a.setAttribute('data-v16-go', 'explain.html')
  if (e.source) a.setAttribute('data-source', String(e.source))
  a.setAttribute('data-ref', String(e.qno))
  if (e.chosen != null) a.setAttribute('data-chosen', String(e.chosen))
  if (e.subject) a.setAttribute('data-subject', String(e.subject))
  const tag = el('span', 'pr-wtag', '第 ' + e.qno + ' 题')
  const main = el('span', 'pr-wmain')
  const stem = el('span', 'pr-wstem', String(e.stem || e.title || '（题干缺）'))
  stem.title = String(e.stem || '')
  const sub = el('span', 'pr-wsub')
  const label = String(e.title || e.subject || e.part || '题目')
  sub.appendChild(el('span', '', label))
  sub.appendChild(el('span', '', '你选 ' + String(e.chosen != null ? e.chosen : '—') + ' · 答案 ' + String(e.ans != null ? e.ans : '—')))
  sub.appendChild(el('span', 'pr-wwhy', e.tag ? '错因 · ' + String(e.tag) : '未标错因'))
  main.append(stem, sub)
  const go = el('span', 'pr-wgo')
  go.appendChild(el('span', '', '讲这题'))
  const ic = el('span')
  ic.innerHTML = SVG_ARR
  if (ic.firstElementChild) go.appendChild(ic.firstElementChild)
  a.append(tag, main, go)
  return a
}

function apply(ctx: ScreenCtx, s: PrState): 'ok' | 'empty' | 'error' {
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

  const quiz: Any = s.quiz || null
  const qs: Any[] = quiz && Array.isArray(quiz.questions) ? quiz.questions : []
  const qTotal = quiz && quiz.total != null ? Number(quiz.total) : qs.length
  const qDone = quiz && quiz.done != null ? Number(quiz.done) : qs.filter((x: Any) => x.done).length
  const src: Any | null = s.sources.find((x: Any) => String(x.id) === String(s.sourceId)) || null
  const kindCount = src && Array.isArray(src.kinds) ? src.kinds.length : 0
  const kind = s.kind ? kindText(s.kind) : (kindCount > 1 ? '全部题型' : (src ? kindText(src.kind) : '—'))
  const srcName = src ? String(src.name || src.id || '') : '全部'

  /* ---------- 页头 ---------- */
  const d = new Date()
  const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
  setText(root, '.page-head .ph-meta',
    fmt.date(d) + ' ' + wd + ' · ' + (s.subjectName || '—') + ' · 本讲练习 ' + qTotal + ' 题 · 已做 ' + qDone + ' 题')
  const backToday = $<HTMLAnchorElement>(root, '.page-head .ph-r a.btn')
  if (backToday) backToday.href = 'today.html'
  const links = $$<HTMLAnchorElement>(root, '.page-head .ph-r a.pill-link')
  if (links[0]) {
    links[0].href = 'classroom.html'
    links[0].setAttribute('data-v16-go', 'classroom.html')
    if (s.subjectId) links[0].setAttribute('data-subject', s.subjectId)
    if (s.lessonId) links[0].setAttribute('data-lesson-id', s.lessonId)
  }
  if (links[1]) links[1].href = 'exam.html'

  /* ---------- 范围分段 ---------- */
  const segIdx = s.scope === 'subject' ? 1 : (s.scope === 'all' ? 2 : 0)
  const segP = $$<HTMLElement>(root, '.pr-seg .pr-seg-p')
  segP.forEach((b, i) => {
    const on = i === segIdx
    b.classList.toggle('on', on)
    b.setAttribute('aria-selected', on ? 'true' : 'false')
  })

  /* ---------- 筛选（显示真实当前值） ---------- */
  const filters = $$<HTMLElement>(root, '.pr-filter')
  const fvals = [s.subjectName || '—', kind, srcName, s.part || '全部']
  filters.forEach((btn, i) => {
    const b = btn.querySelector('b')
    if (b) b.textContent = fvals[i] || '—'
  })
  const partTotal = (source: Any | null, part: string): number => {
    if (!source) return 0
    if (part && Array.isArray(source.parts)) {
      const hit = source.parts.find((p: Any) => String(p && p.name) === String(part))
      if (hit && hit.n != null) return Number(hit.n) || 0
    }
    return Number(source.total || 0)
  }
  const totalQ = s.scope === 'lesson' ? qTotal : partTotal(src, s.part)
  setText(root, '.pr-range', totalQ > 0 ? '第 1–' + totalQ + ' 题' : '暂无题目')

  /* ---------- 题组卡 ---------- */
  const setCard = $<HTMLElement>(root, '.pr-set')
  let title = '本讲练习'
  let badge = '题组 01'
  let meta = ''
  let qty: number | '—' = 0
  let done: number | '—' = 0
  let pctText = '—'
  let ticks = 0
  if (s.scope === 'lesson') {
    title = (s.lessonNo ? '第 ' + s.lessonNo + ' 讲 · ' : '') + (quiz && quiz.lesson_title ? String(quiz.lesson_title) : (s.subjectName || '本讲')) + ' · 本讲练习'
    meta = qTotal > 0 ? '当堂测 · 共 ' + qTotal + ' 题' : '这一讲还没有当堂测题'
    qty = qTotal
    done = qDone
    if (qTotal > 0) {
      const pct = Math.round((qDone / qTotal) * 100)
      pctText = pct + '%'
      ticks = Math.max(0, Math.min(10, Math.round((qDone / qTotal) * 10)))
    }
  } else if (s.scope === 'subject') {
    title = (s.subjectName || '整门课') + ' · 整门课练习'
    badge = '整门课'
    meta = src ? srcName + ' · ' + kind + (s.part ? ' · ' + s.part : '') : '还没有可用题源'
    qty = partTotal(src, s.part)
    done = '—'
  } else {
    title = '全部课程 · 综合练习'
    badge = '全部课程'
    meta = src ? srcName + ' · ' + String(src.subject_name || '') + (s.kind ? ' · ' + kindText(s.kind) : '') : '还没有可用题源'
    qty = partTotal(src, s.part)
    done = '—'
  }
  setText(root, '.pr-set-title', title)
  setText(root, '.pr-set-tag', badge)
  setText(root, '.pr-set-meta', meta)
  if (setCard) setCard.setAttribute('aria-label', title)
  const statB = $$<HTMLElement>(root, '.pr-stat-v b')
  if (statB[0]) statB[0].textContent = String(qty)
  if (statB[1]) statB[1].textContent = String(done)
  setText(root, '.pr-pct', pctText)
  const prog = $<HTMLElement>(root, '.pr-prog')
  if (prog) {
    prog.setAttribute('aria-label', '已做 ' + String(done) + ' 题，共 ' + String(qty) + ' 题')
    const cells: HTMLElement[] = []
    for (let i = 0; i < 10; i++) cells.push(el('i', i < ticks ? 'on' : ''))
    prog.replaceChildren(...cells)
  }
  const goBtn = $<HTMLAnchorElement>(root, '.pr-go')
  if (goBtn) {
    goBtn.href = 'practicerun.html'
    goBtn.setAttribute('data-v16-start', '1')
  }
  const askBtn = $<HTMLAnchorElement>(root, '.pr-ask')
  if (askBtn) { askBtn.href = 'askpractice.html'; askBtn.setAttribute('data-v16-ask', '1') }
  const genBtns = $$<HTMLButtonElement>(root, '.pr-gen-b')

  /* ---------- 错题卡（真实 list_errors + tag） ---------- */
  setText(root, '.pr-below .pr-card .pr-card-t', '错题 ' + s.errorCount + ' 道')
  const shownErr = s.errors.slice(0, 4)
  const wrongCard = $$<HTMLElement>(root, '.pr-below .pr-card')[0]
  if (wrongCard) {
    const headTag = wrongCard.querySelector('.pr-card-head .tag')
    if (headTag) headTag.textContent = '最近 ' + shownErr.length + ' 条'
    const rowsBox = $<HTMLElement>(wrongCard, '.pr-wrows')
    if (rowsBox) {
      if (!shownErr.length) rowsBox.replaceChildren(wrongRow(null))
      else rowsBox.replaceChildren(...shownErr.map((e: Any) => wrongRow(e)))
      try { V.ui.markScroll(rowsBox) } catch (e) { /* noop */ }
    }
  }

  /* ---------- 错因卡（error_tag_stats + 固定五类补零） ---------- */
  const whyCard = $$<HTMLElement>(root, '.pr-below .pr-card')[1]
  if (whyCard) {
    const headTag = whyCard.querySelector('.pr-card-head .tag')
    if (headTag) headTag.textContent = s.tagTotal + ' 次'
    const list = $<HTMLElement>(whyCard, '.pr-why-rows')
    if (list) {
      const map: Record<string, number> = {}
      for (const t of s.tags) map[String(t.tag || '')] = Number(t.c || 0)
      const tags = BASE_TAGS.slice()
      for (const t of s.tags) {
        const k = String(t.tag || '')
        if (k && tags.indexOf(k) < 0) tags.push(k)
      }
      const counts = tags.map((k) => map[k] || 0)
      const max = Math.max(1, ...counts)
      let maxIdx = 0
      counts.forEach((c, i) => { if (c > counts[maxIdx]) maxIdx = i })
      const rows: HTMLElement[] = tags.map((k, i) => {
        const row = el('div', 'pr-why' + (i === maxIdx && counts[i] > 0 ? ' on' : ''))
        row.setAttribute('role', 'button')
        row.setAttribute('tabindex', '0')
        row.setAttribute('aria-pressed', i === maxIdx && counts[i] > 0 ? 'true' : 'false')
        const bar = el('i', 'pr-why-bar')
        bar.setAttribute('aria-hidden', 'true')
        const fill = el('b')
        fill.style.width = Math.round((counts[i] / max) * 100) + '%'
        bar.appendChild(fill)
        row.append(el('span', 'pr-why-k', k), bar, el('span', 'pr-why-n', counts[i] + ' 次'))
        return row
      })
      list.replaceChildren(...rows)
      try { V.ui.markScroll(list) } catch (e) { /* noop */ }
    }
  }

  void genBtns
  void qs
  return (s.subjectId || s.sources.length) ? 'ok' : 'empty'
}

const def: ScreenDef<PrState> = {
  file: 'practice.html',
  implemented: true,
  load,
  apply,
}
export default def
