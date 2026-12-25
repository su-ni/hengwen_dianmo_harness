import type { ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* askclassroom · 课堂提问抽屉：真实讲次/当堂测/笔记/截图 + V16Data.agent 流式追问（context 带 lesson_id/pos_sec/source/ref） */
type Any = any

interface AcLesson { id: string; title: string; chapter: string; dur: number; done: boolean; no: number }

interface AskclassroomState {
  guard?: 'base_error' | 'loading' | 'no_workspace'
  empty?: boolean
  emptyNote?: string
  subjectId: string
  subjectName: string
  lesson: Any | null
  lessons: AcLesson[]
  lessonsTotal: number
  lessonsDone: number
  posSec: number
  source: string
  ref: string
  quiz: Any | null
  notes: Any[]
  shots: Any[]
  shotTotal: number
  quality: Any | null
  done: boolean
}

function abortedErr(): Any { return { kind: 'aborted', message: 'aborted' } }

function parseSeek(raw: Any): number | null {
  const s = String(raw || '').trim()
  if (!s) return null
  const m = /^(\d{1,3}):(\d{1,2})$/.exec(s)
  if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10)
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function emptyState(guard?: 'base_error' | 'loading' | 'no_workspace'): AskclassroomState {
  return {
    guard, empty: true,
    subjectId: '', subjectName: '', lesson: null, lessons: [], lessonsTotal: 0, lessonsDone: 0,
    posSec: 0, source: '', ref: '', quiz: null, notes: [], shots: [], shotTotal: 0, quality: null, done: false,
  }
}

async function load(ctx: ScreenCtx): Promise<AskclassroomState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') return emptyState(g)
  const p: Record<string, string> = ctx.params || {}
  const lessonParam = p.lesson_id ? String(p.lesson_id) : ''
  const subjectParam = p.subject ? String(p.subject) : ''
  const posParam = p.pos_sec != null && p.pos_sec !== '' ? parseSeek(p.pos_sec) : null
  let seekLegacy: number | null = null
  if (posParam === null && !lessonParam) {
    try {
      const raw = sessionStorage.getItem('v16_seek')
      if (raw) { sessionStorage.removeItem('v16_seek'); seekLegacy = parseSeek(raw) }
    } catch (e) { /* noop */ }
  }

  const curArgs: Any = {}
  if (lessonParam) curArgs.lesson_id = lessonParam
  if (subjectParam) curArgs.subject = subjectParam
  const curRes = await ctx.api.tool<Any>('get_current_lesson', curArgs, { signal: ctx.signal })
  if (ctx.signal.aborted) throw abortedErr()
  if (!curRes.ok) {
    const err: Any = curRes.error
    if (err && err.kind && err.kind !== 'business') throw err
    const st = emptyState()
    st.emptyNote = (err && err.message) || '这一讲没有找到'
    return st
  }
  const cd: Any = curRes.data || {}
  const lesson: Any | null = cd.lesson || null
  if (!lesson) {
    const st = emptyState()
    st.emptyNote = cd.note || '这个工作区还没有可学的讲次'
    return st
  }
  const subjectId = String(subjectParam || (cd.subject && cd.subject.id) || '')
  const subjectName = String((cd.subject && cd.subject.name) || subjectId || '课程')
  const lid = String(lesson.id || '')
  const posSec = posParam !== null ? posParam : (seekLegacy !== null ? seekLegacy : Number(cd.pos_sec || 0))

  const [lesRes, quizRes, noteRes, shotRes, qRes] = await Promise.all([
    ctx.api.tool<Any>('list_lessons', { subject: subjectId }, { signal: ctx.signal }),
    ctx.api.tool<Any>('lesson_quiz', { lesson_id: lid }, { signal: ctx.signal }),
    ctx.api.tool<Any>('note_list', { lesson_id: lid, limit: 12 }, { signal: ctx.signal }),
    ctx.api.tool<Any>('shot_list', { lesson_id: lid, limit: 120 }, { signal: ctx.signal }),
    ctx.api.tool<Any>('play_quality', {}, { signal: ctx.signal }),
  ])
  if (ctx.signal.aborted) throw abortedErr()

  const lessons: AcLesson[] = []
  const ld: Any = lesRes.ok && lesRes.data ? lesRes.data : {}
  for (const grp of (Array.isArray(ld.groups) ? ld.groups : [])) {
    const chapter = String((grp && grp.chapter) || '未分组')
    for (const l of (grp && Array.isArray(grp.lessons) ? grp.lessons : [])) {
      lessons.push({ id: String(l.id || ''), title: String(l.title || l.id || ''), chapter, dur: Number(l.dur || 0), done: !!l.done, no: lessons.length + 1 })
    }
  }
  const lessonsTotal = Number(ld.lessons_total != null ? ld.lessons_total : lessons.length) || 0
  const lessonsDone = Number(ld.lessons_done != null ? ld.lessons_done : lessons.filter((x) => x.done).length) || 0
  const hit = lessons.find((x) => x.id === lid)
  const shots: Any[] = shotRes.ok && shotRes.data && Array.isArray(shotRes.data.shots) ? shotRes.data.shots : []
  return {
    empty: false,
    subjectId, subjectName, lesson, lessons, lessonsTotal, lessonsDone,
    posSec: Math.max(0, posSec), source: p.source ? String(p.source) : '', ref: p.ref ? String(p.ref) : '',
    quiz: quizRes.ok && quizRes.data ? quizRes.data : null,
    notes: noteRes.ok && noteRes.data && Array.isArray(noteRes.data.maps) ? noteRes.data.maps : [],
    shots, shotTotal: shots.length,
    quality: qRes.ok && qRes.data ? qRes.data : null,
    done: hit ? hit.done : (String(cd.status || '') === 'done'),
  }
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

const SVG_OK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
const SVG_X = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
const SVG_ARR = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const SVG_NOTE = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="6" height="6" rx="1.5"/><rect x="15" y="4" width="6" height="6" rx="1.5"/><rect x="15" y="14" width="6" height="6" rx="1.5"/><path d="M9 12h3M12 12V7h3M12 12v5h3"/></svg>'
const AC_AVA_HTML = '<span class="ac-ava ac-ava-sm" aria-hidden="true"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg></span>'

/* 只认「这一讲、这一帧」发起的 run：切到另一讲/另一秒时，上一轮的旧回答不能继续显示。 */
function isMineRun(snap: Any, s: AskclassroomState): boolean {
  if (!snap) return false
  const c = (snap.body && snap.body.context) || {}
  const mine = snap.screen === 'askclassroom' || c.page === 'askclassroom.html'
  if (!mine) return false
  const lid = String((s.lesson && s.lesson.id) || '')
  if (c.lesson_id && lid && String(c.lesson_id) !== lid) return false
  if (c.pos_sec != null && Math.round(Number(c.pos_sec)) !== Math.round(Number(s.posSec || 0))) return false
  return true
}

/* ------------------------------------------------------------------ 对话线程 */
function renderThread(root: HTMLElement, s: AskclassroomState, snap: Any | null): void {
  const V = window.V16Data
  const thread = $<HTMLElement>(root, '.ac-thread')
  if (!thread) return
  const nodes: HTMLElement[] = []
  const date = el('div', 'ac-date')
  date.append(el('i'), el('span', '', '今天 · ' + fmt.date(new Date())), el('i'))
  nodes.push(date)

  if (s.empty) {
    const msg = el('div', 'ac-msg')
    msg.innerHTML = AC_AVA_HTML
    const rep = el('div', 'ac-reply')
    rep.appendChild(el('div', 'ac-lead', '先到课堂里打开一讲：从课堂的「问这一帧」进来，会带上讲次和当前秒数一起问。'))
    const st0 = el('div', 'ac-steps')
    const stp = el('div', 'ac-step')
    stp.append(el('b', '', '当前讲'), document.createTextNode(' · 还没有打开讲次'))
    st0.appendChild(stp)
    rep.appendChild(st0)
    if (s.emptyNote) rep.appendChild(el('div', 'ac-end', String(s.emptyNote)))
    msg.appendChild(rep)
    nodes.push(msg)
  } else {
    const hint = el('div', 'ac-msg')
    hint.innerHTML = AC_AVA_HTML
    const rep = el('div', 'ac-reply')
    const pos = fmt.duration(s.posSec || 0)
    rep.appendChild(el('div', 'ac-lead', '正在看「' + String((s.lesson && s.lesson.title) || '') + '」' + (s.posSec > 0 ? ' · ' + pos : '') + '。可以问这一帧、或点下面的快捷问题开始。'))
    const steps = el('div', 'ac-steps')
    const st1 = el('div', 'ac-step')
    st1.append(el('b', '', '当前讲'), document.createTextNode(' · ' + String((s.lesson && s.lesson.title) || '') + (s.lesson && s.lesson.chapter ? ' · ' + String(s.lesson.chapter) : '')))
    const st2 = el('div', 'ac-step')
    st2.append(el('b', '', '当前帧'), document.createTextNode(' · ' + pos + (s.lesson && Number(s.lesson.dur || 0) > 0 ? ' / ' + fmt.duration(s.lesson.dur) : '')))
    const st3 = el('div', 'ac-step')
    const qn = s.quiz && s.quiz.total != null ? Number(s.quiz.total) : (s.quiz && Array.isArray(s.quiz.questions) ? s.quiz.questions.length : 0)
    st3.append(el('b', '', '当堂测'), document.createTextNode(' · 本讲共 ' + qn + ' 题'))
    steps.append(st1, st2, st3)
    rep.appendChild(steps)
    hint.appendChild(rep)
    // 引导消息仅在尚无本轮对话时显示
    const hasRun = !!(snap && isMineRun(snap, s))
    if (!hasRun) nodes.push(hint)
  }

  const mdBox = (cls: string, text: Any): HTMLElement => {
    const n = el('div', cls)
    if (V.ui && V.ui.renderMd) V.ui.renderMd(n, text)
    else n.textContent = String(text == null ? '' : text)
    return n
  }
  const mine = !!(snap && isMineRun(snap, s))
  if (mine) {
    const userText = snap.body && snap.body.text ? String(snap.body.text) : ''
    if (userText) nodes.push(el('div', 'ac-bubble', userText))
    const msg = el('div', 'ac-msg v16-local')
    msg.innerHTML = AC_AVA_HTML
    const rep = el('div', 'ac-reply')
    const calls: Any[] = Array.isArray(snap.toolCalls) ? snap.toolCalls : []
    const runningNow = snap.status === 'running' || snap.status === 'stopping'
    /* 执行过程只在执行时出现；回答完成后只留正文，不再常驻工具步骤 */
    if (runningNow || !calls.length) {
      const steps = el('div', 'ac-steps')
      if (calls.length) {
        calls.slice(-5).forEach((c: Any) => {
          const st = el('div', 'ac-step')
          const mark = c.ok === false ? '失败' : (c.ok === true ? '完成' : '运行中')
          const sum = c.summary ? String(c.summary).replace(/\s+/g, ' ').slice(0, 72) + (String(c.summary).length > 72 ? '…' : '') : ''
          const errTx = c.error ? String(c.error).replace(/\s+/g, ' ').slice(0, 72) : ''
          st.append(el('b', '', String(c.name || '工具')), document.createTextNode(' · ' + mark + (sum ? ' · ' + sum : '') + (errTx ? ' · ' + errTx : '')))
          steps.appendChild(st)
        })
      } else {
        const st = el('div', 'ac-step')
        const statusText = runningNow ? '正在回答' : (snap.status === 'done' ? '回答完成' : (snap.status === 'error' ? '没答上来' : '已停下'))
        st.append(el('b', '', '点墨'), document.createTextNode(' · ' + statusText))
        steps.appendChild(st)
      }
      rep.appendChild(steps)
    }
    if (snap.status === 'running' || snap.status === 'stopping') {
      if (snap.text) rep.appendChild(mdBox('ac-lead v16-agent-text', snap.text))
      else rep.appendChild(el('div', 'ac-lead', snap.status === 'stopping' ? '正在停下…' : '正在想…'))
    } else if (snap.status === 'error') {
      const err = snap.error ? V.ui.errorText(snap.error) : String((snap.end && snap.end.error) || '这一轮没答上来')
      rep.appendChild(el('div', 'ac-lead', '没答上来：' + err))
      if (snap.text) rep.appendChild(mdBox('ac-lead v16-agent-text', snap.text))
    } else if (snap.status === 'stopped') {
      rep.appendChild(snap.text ? mdBox('ac-lead v16-agent-text', snap.text) : el('div', 'ac-lead', '已停下'))
    } else if (snap.status === 'done') {
      rep.appendChild(snap.text ? mdBox('ac-lead v16-agent-text', snap.text) : el('div', 'ac-lead', '（模型没有返回文字）'))
    }
    if (snap.pending && snap.pending.tool) {
      rep.appendChild(el('div', 'ac-end', '需要确认：' + String(snap.pending.desc || snap.pending.tool)))
    }
    msg.appendChild(rep)
    nodes.push(msg)
  }

  /* 继续问：真实快捷问题（来自 lesson_quiz 的题号）+ end.suggest + 看这一讲的笔记 */
  const sugg = el('nav', 'ac-sugg')
  sugg.setAttribute('aria-label', '继续问')
  const seen: Record<string, boolean> = {}
  const addChip = (text: string): void => {
    if (!text || seen[text]) return
    seen[text] = true
    const b = el('button', 'ac-chip', text) as HTMLButtonElement
    b.type = 'button'
    b.setAttribute('data-v16-suggest', text)
    sugg.appendChild(b)
  }
  if (mine && snap.end && Array.isArray(snap.end.suggest)) {
    snap.end.suggest.filter((x: Any) => !!x).slice(0, 3).forEach((x: Any) => addChip(String(x)))
  }
  if (!s.empty && !mine) {
    const qs: Any[] = s.quiz && Array.isArray(s.quiz.questions) ? s.quiz.questions : []
    qs.slice(0, 2).forEach((q: Any) => addChip('第 ' + q.no + ' 题怎么做？'))
  }
  if (!s.empty) {
    const a = el('a', 'ac-chip') as HTMLAnchorElement
    a.href = 'notes.html'
    a.setAttribute('data-v16-go', 'notes.html')
    if (s.subjectId) a.setAttribute('data-subject', String(s.subjectId))
    a.append(el('span', '', '看这一讲的笔记'))
    const ic = el('span')
    ic.innerHTML = SVG_ARR
    if (ic.firstElementChild) a.appendChild(ic.firstElementChild)
    sugg.appendChild(a)
  } else {
    const goA = el('a', 'ac-chip') as HTMLAnchorElement
    goA.href = 'classroom.html'
    goA.setAttribute('data-v16-go', 'classroom.html')
    goA.append(el('span', '', '去课堂'))
    sugg.appendChild(goA)
  }
  if (sugg.children.length) nodes.push(sugg)

  thread.replaceChildren(...nodes)
  try { thread.scrollTop = thread.scrollHeight } catch (e) { /* noop */ }
}

function optNodes(opts: Any, cls: string, clsOk: string, clsBad: string): HTMLElement[] {
  const keys = opts && typeof opts === 'object' ? Object.keys(opts).sort() : []
  const out: HTMLElement[] = []
  for (const k of keys) {
    const row = el('div', cls)
    row.setAttribute('data-k', k)
    row.setAttribute('role', 'button')
    row.setAttribute('tabindex', '0')
    row.setAttribute('aria-pressed', 'false')
    if (cls === 'ap-opt') {
      const b = el('b', '', k + ' ' + String(opts[k]))
      b.title = String(opts[k])
      row.appendChild(b)
    } else {
      const ks = el('span', 'cl-opt-k', k + ' ' + String(opts[k]))
      ks.title = String(opts[k])
      row.appendChild(ks)
    }
    void clsOk; void clsBad
    out.push(row)
  }
  return out
}

function paintGraded(root: Element, chosen: string, d: Any): void {
  const cells = $$<HTMLElement>(root, '.cl-opts .cl-opt[data-k]')
  const ans = d && d.ans != null ? String(d.ans) : ''
  cells.forEach((o) => {
    const k = o.getAttribute('data-k')
    const old = o.querySelector('.cl-opt-v')
    if (old && old.parentNode) old.parentNode.removeChild(old)
    o.classList.toggle('sel', k === chosen)
    o.setAttribute('aria-pressed', k === chosen ? 'true' : 'false')
    if (ans && k === ans) {
      const v = el('span', 'cl-opt-v ok')
      v.innerHTML = SVG_OK
      v.appendChild(document.createTextNode(k === chosen ? '正确答案 · 你选的' : '正确答案'))
      o.appendChild(v)
    } else if (k === chosen && d && d.ok === false) {
      const b = el('span', 'cl-opt-v bad')
      b.innerHTML = SVG_X
      b.appendChild(document.createTextNode('你选的'))
      o.appendChild(b)
    }
  })
}

function apply(ctx: ScreenCtx, s: AskclassroomState): 'ok' | 'empty' | 'error' {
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

  const lesson: Any | null = s.lesson
  const lessons = s.lessons || []
  const subjectId = s.subjectId || ''
  const subjectName = s.subjectName || ''
  const lid = lesson ? String(lesson.id || '') : ''
  const dur = lesson ? Number(lesson.dur || 0) : 0
  const pos = Math.max(0, Number(s.posSec || 0))
  const pct = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : null
  const curIdx = lessons.findIndex((x) => x.id === lid)
  const curNo = curIdx >= 0 ? lessons[curIdx].no : 0
  const chapter = lesson ? String(lesson.chapter || '未分组') : '—'
  const total = s.lessonsTotal || lessons.length

  /* ---------- 页头 ---------- */
  const crumbA = $<HTMLAnchorElement>(root, '.page-head .crumb a')
  if (crumbA) {
    crumbA.href = 'coursehome.html'
    crumbA.setAttribute('data-v16-go', 'coursehome.html')
    if (subjectId) crumbA.setAttribute('data-subject', subjectId)
  }
  const backA = $<HTMLAnchorElement>(root, '.page-head .ph-r a.btn')
  if (backA) {
    backA.href = 'coursehome.html'
    backA.setAttribute('data-v16-go', 'coursehome.html')
    if (subjectId) backA.setAttribute('data-subject', subjectId)
  }
  const notePill = $<HTMLAnchorElement>(root, '.page-head .pill-link[href="notes.html"]')
  if (notePill) {
    notePill.href = 'notes.html'
    notePill.setAttribute('data-v16-go', 'notes.html')
    if (subjectId) notePill.setAttribute('data-subject', subjectId)
  }
  const metaParts = [subjectName || '—', chapter]
  metaParts.push(lesson ? (dur > 0 ? fmt.duration(dur) : '时长未知') : '—')
  metaParts.push(lesson ? '已看到 ' + fmt.duration(pos) : '—')
  setText(root, '.page-head .ph-meta', metaParts.join(' · '))

  /* ---------- 播放器外框（只展示，点播放回课堂） ---------- */
  const chips = $$<HTMLElement>(root, '.cl-top .cl-chip')
  if (chips[0]) chips[0].replaceChildren(el('i'), document.createTextNode(lesson ? '第 ' + (curNo || 1) + ' 讲 · ' + String(lesson.title || lid) : '还没有讲次'))
  if (chips[1]) chips[1].textContent = subjectName ? subjectName + ' · ' + chapter : '—'
  setText(root, '.cl-vtitle', lesson ? String(lesson.title || lid) : (s.emptyNote || '先到课堂里打开一讲'))
  const formula = $<HTMLElement>(root, '.cl-formula')
  if (formula) { formula.textContent = ''; formula.style.display = 'none' }
  const lchips = $<HTMLElement>(root, '.cl-lchips')
  if (lchips) { lchips.replaceChildren(); lchips.style.display = 'none' }
  const plot = $<HTMLElement>(root, '.cl-plot')
  if (plot) plot.setAttribute('data-v16-demo', 'decor')

  const prog = $<HTMLElement>(root, '.cl-prog')
  if (prog) {
    const i = prog.querySelector<HTMLElement>('i')
    const b = prog.querySelector<HTMLElement>('b')
    const w = pct === null ? 0 : pct
    if (i) i.style.width = w.toFixed(1) + '%'
    if (b) b.style.left = w.toFixed(1) + '%'
  }
  setText(root, '.cl-time', lesson ? fmt.duration(pos) + ' / ' + (dur > 0 ? fmt.duration(dur) : '—') : '— / —')
  const ticks = $<HTMLElement>(root, '.cl-ticks')
  if (ticks) {
    const n = 43
    if (ticks.children.length !== n) ticks.replaceChildren(...Array.from({ length: n }, () => el('i')))
    const cells = Array.from(ticks.children)
    const p = Math.max(0, Math.min(100, pct === null ? 0 : pct))
    const cur = Math.max(0, Math.min(n - 1, Math.floor((p / 100) * n)))
    cells.forEach((c, idx) => { c.className = idx < cur ? 'on' : (idx === cur ? 'cur' : '') })
  }
  const qChip = $<HTMLElement>(root, '.cl-q-chip')
  if (qChip) {
    const q: Any = s.quality || null
    if (q && q.name) { qChip.textContent = String(q.name); qChip.title = String(q.note || ''); qChip.style.display = '' }
    else { qChip.textContent = '—'; qChip.style.display = 'none' }
  }

  /* 动作行：问这一帧聚焦输入；其余按真实行为 */
  const acts = $$<HTMLElement>(root, '.cl-acts .btn')
  acts.forEach((b) => {
    const t = b.textContent || ''
    if (t.indexOf('截这一帧') >= 0) {
      b.setAttribute('data-v16-act', 'shot')
      if (!lesson) b.setAttribute('data-v16-disabled', '1')
    } else if (t.indexOf('标记看完') >= 0) {
      b.setAttribute('data-v16-act', 'done')
      if (!lesson) b.setAttribute('data-v16-disabled', '1')
      else { b.classList.toggle('on', !!s.done); b.setAttribute('aria-pressed', s.done ? 'true' : 'false') }
    } else if (t.indexOf('问这一帧') >= 0) {
      b.setAttribute('data-v16-act', 'ask')
      if (!lesson) b.setAttribute('data-v16-disabled', '1')
    }
  })

  /* ---------- 当堂测 ---------- */
  const quiz: Any = s.quiz || null
  const qs: Any[] = quiz && Array.isArray(quiz.questions) ? quiz.questions : []
  const q: Any | null = qs.length ? (qs.find((x: Any) => !x.done) || qs[0]) : null
  const qTotal = quiz && quiz.total != null ? Number(quiz.total) : qs.length
  const qDone = quiz && quiz.done != null ? Number(quiz.done) : qs.filter((x: Any) => x.done).length
  setText(root, '.cl-q-tag', q ? '第 ' + q.no + ' 题' : '当堂测')
  setText(root, '.cl-q-formula', q ? String(q.stem || '') : (lesson ? '这一讲还没有当堂测题' : '还没有题目'))
  setText(root, '.cl-q-meta', '本讲练习 ' + qTotal + ' 题 · 已做 ' + qDone + ' 题')
  const quizEl = $<HTMLElement>(root, '.cl-quiz')
  if (quizEl) {
    if (q) quizEl.setAttribute('data-v16-qno', String(q.no)); else quizEl.removeAttribute('data-v16-qno')
    if (quiz && quiz.source) quizEl.setAttribute('data-v16-qsource', String(quiz.source)); else quizEl.removeAttribute('data-v16-qsource')
    if (q && q.part) quizEl.setAttribute('data-v16-qpart', String(q.part)); else quizEl.removeAttribute('data-v16-qpart')
  }
  const optsEl = $<HTMLElement>(root, '.cl-opts')
  if (optsEl) {
    const nodes: HTMLElement[] = []
    const opts: Any = q && q.opts && typeof q.opts === 'object' ? q.opts : null
    if (opts && Object.keys(opts).length) {
      nodes.push(...optNodes(opts, 'cl-opt', 'ok', 'bad'))
    } else {
      const o = el('div', 'cl-opt cl-opt-empty')
      o.appendChild(el('span', 'cl-opt-k', q ? '这道题不是选择题 · 到练习页作答' : '暂无题目'))
      nodes.push(o)
    }
    optsEl.replaceChildren(...nodes)
  }
  const qActions = $$<HTMLAnchorElement>(root, '.cl-q-actions a')
  if (qActions[0]) {
    qActions[0].href = 'explain.html'
    if (q && quiz && quiz.source) {
      qActions[0].setAttribute('data-v16-go', 'explain.html')
      qActions[0].setAttribute('data-source', String(quiz.source))
      qActions[0].setAttribute('data-ref', String(q.no))
      qActions[0].removeAttribute('data-v16-disabled')
    } else {
      qActions[0].removeAttribute('data-v16-go')
      qActions[0].setAttribute('data-v16-disabled', '1')
    }
  }
  if (qActions[1]) {
    qActions[1].href = 'practice.html'
    qActions[1].setAttribute('data-v16-go', 'practice.html')
    if (subjectId) qActions[1].setAttribute('data-subject', subjectId)
    if (lid) qActions[1].setAttribute('data-lesson-id', lid)
  }

  /* ---------- 右栏：目录 / 笔记 / 截图 ---------- */
  const rTags = $$<HTMLElement>(root, '.cl-r-head .cl-r-title .tag')
  if (rTags[0]) rTags[0].textContent = '已学 ' + s.lessonsDone + '/' + total
  const rLinks = $$<HTMLAnchorElement>(root, '.cl-r-link')
  if (rLinks[0]) {
    rLinks[0].href = 'coursehome.html'
    rLinks[0].setAttribute('data-v16-go', 'coursehome.html')
    if (subjectId) rLinks[0].setAttribute('data-subject', subjectId)
    const sp = rLinks[0].querySelector('span') || rLinks[0]
    sp.textContent = '全部 ' + total + ' 讲'
  }
  const nav = $<HTMLElement>(root, '.cl-lessons')
  if (nav) {
    const nodes: HTMLElement[] = []
    if (!lessons.length) {
      const row = el('div', 'cl-lesson cl-lesson-empty')
      row.append(el('span', 't', s.emptyNote || '这个工作区还没有可学的讲次'))
      nodes.push(row)
    } else {
      let start = 0
      if (curIdx >= 0 && lessons.length > 12) start = Math.max(0, Math.min(curIdx - 5, lessons.length - 12))
      for (const l of lessons.slice(start, start + 12)) {
        const on = l.id === lid
        const a = el('a', 'cl-lesson' + (on ? ' on' : '')) as HTMLAnchorElement
        a.href = 'classroom.html'
        a.setAttribute('data-v16-go', 'classroom.html')
        a.setAttribute('data-lesson-id', l.id)
        if (subjectId) a.setAttribute('data-subject', subjectId)
        a.setAttribute('data-v16-back', '1')
        if (on) a.setAttribute('aria-current', 'page')
        a.append(el('span', 'n', '第 ' + l.no + ' 讲'), el('span', 't', l.title))
        nodes.push(a)
      }
    }
    nav.replaceChildren(...nodes)
    try { V.ui.markScroll(nav) } catch (e) { /* noop */ }
  }
  if (rTags[1]) rTags[1].textContent = s.notes.length + ' 条'
  const notesEl = $<HTMLElement>(root, '.cl-notes')
  if (notesEl) {
    const nodes: HTMLElement[] = []
    if (!s.notes.length) {
      const row = el('div', 'cl-note cl-note-empty')
      row.append(el('span', 'cl-note-t', '这一讲还没有画布笔记'))
      nodes.push(row)
    } else {
      for (const n of s.notes.slice(0, 3)) {
        const a = el('a', 'cl-note') as HTMLAnchorElement
        a.href = 'canvas.html'
        a.setAttribute('data-v16-go', 'canvas.html')
        const ic = el('span')
        ic.innerHTML = SVG_NOTE
        const t = el('span', 'cl-note-t', String(n.title || ('画布 ' + (n.id || ''))))
        t.title = String(n.title || '')
        const tm = el('span', 'cl-note-time', String(n.age || ''))
        if (ic.firstElementChild) a.appendChild(ic.firstElementChild)
        a.append(t, tm)
        nodes.push(a)
      }
    }
    notesEl.replaceChildren(...nodes)
  }
  if (rTags[2]) rTags[2].textContent = s.shotTotal + ' 张'
  const thumbs = $<HTMLElement>(root, '.cl-thumbs')
  if (thumbs) {
    const nodes: HTMLElement[] = []
    if (!s.shots.length) {
      const box = el('div', 'cl-thumb cl-thumb-empty')
      box.append(el('span', '', '这一讲还没有截图'))
      nodes.push(box)
    } else {
      for (const sh of s.shots.slice(0, 4)) {
        const a = el('a', 'cl-thumb') as HTMLAnchorElement
        a.href = 'shots.html'
        a.setAttribute('data-v16-go', 'shots.html')
        const when = sh.pos_sec != null ? fmt.duration(sh.pos_sec) : ''
        a.setAttribute('aria-label', '截图 ' + (when || String(sh.title || '')))
        if (sh.url) {
          const img = document.createElement('img')
          img.src = String(sh.url)
          img.alt = String(sh.title || '截图')
          img.loading = 'lazy'
          a.appendChild(img)
        }
        a.appendChild(el('span', 'cl-thumb-time', when || '—'))
        nodes.push(a)
      }
    }
    thumbs.replaceChildren(...nodes)
  }
  if (rLinks[2]) {
    rLinks[2].href = 'shots.html'
    rLinks[2].setAttribute('data-v16-go', 'shots.html')
    if (subjectId) rLinks[2].setAttribute('data-subject', subjectId)
    if (lid) rLinks[2].setAttribute('data-lesson-id', lid)
    const sp = rLinks[2].querySelector('span') || rLinks[2]
    sp.textContent = '全部 ' + s.shotTotal + ' 张'
  }

  /* ---------- 抽屉头 / 截帧条 / 题面 / 底栏 ---------- */
  const srcA = $<HTMLAnchorElement>(root, '.ac-src-v')
  if (srcA) {
    srcA.href = 'classroom.html'
    srcA.setAttribute('data-v16-go', 'classroom.html')
    srcA.setAttribute('data-v16-back', '1')
    if (lid) srcA.setAttribute('data-lesson-id', lid)
    if (subjectId) srcA.setAttribute('data-subject', subjectId)
    if (lesson) srcA.replaceChildren(document.createTextNode('课堂 · '), el('span', 'mono', fmt.duration(pos)))
    else srcA.textContent = '课堂'
  }
  const frameA = $<HTMLAnchorElement>(root, '.ac-frame')
  if (frameA) {
    frameA.href = 'shots.html'
    frameA.setAttribute('data-v16-go', 'shots.html')
    const ft = frameA.querySelector('.ac-frame-time')
    if (ft) {
      ft.replaceChildren(el('b', '', fmt.duration(pos)), document.createTextNode(' / ' + (dur > 0 ? fmt.duration(dur) : '—')))
    }
    const ap = frameA.querySelector<HTMLElement>('.ac-prog')
    if (ap) {
      const i = ap.querySelector<HTMLElement>('i'), b = ap.querySelector<HTMLElement>('b')
      const w = pct === null ? 0 : pct
      if (i) i.style.width = w.toFixed(1) + '%'
      if (b) b.style.left = w.toFixed(1) + '%'
    }
    const thumb = frameA.querySelector<HTMLElement>('.ac-frame-thumb')
    if (thumb) {
      const nearest = s.shots.find((sh: Any) => sh.url && sh.pos_sec == null) ||
        s.shots.slice().sort((a: Any, b: Any) => Math.abs(Number(a.pos_sec || 0) - pos) - Math.abs(Number(b.pos_sec || 0) - pos))[0]
      if (nearest && nearest.url) {
        const img = document.createElement('img')
        img.src = String(nearest.url)
        img.alt = String(nearest.title || '截帧')
        thumb.replaceChildren(img)
      } else {
        thumb.setAttribute('data-v16-demo', 'decor')
      }
    }
  }
  setText(root, '.ac-count', s.shotTotal + ' 张')

  const ctxEl = $(root, '.ac-ctx')
  if (ctxEl) {
    const parts: string[] = []
    if (curNo) parts.push('第 ' + curNo + ' 讲')
    if (lesson) parts.push(String(lesson.title || ''))
    if (lesson) parts.push(String(lesson.chapter || ''))
    const txt = parts.filter(Boolean).join(' · ') || (s.emptyNote || '还没有打开讲次')
    const ic = ctxEl.querySelector('i')
    ctxEl.replaceChildren()
    if (ic) ctxEl.appendChild(ic)
    ctxEl.appendChild(document.createTextNode(txt))
  }
  const back = $<HTMLAnchorElement>(root, '.ac-back')
  if (back) {
    back.href = 'classroom.html'
    back.setAttribute('data-v16-go', 'classroom.html')
    back.setAttribute('data-v16-back', '1')
    if (lid) back.setAttribute('data-lesson-id', lid)
    if (subjectId) back.setAttribute('data-subject', subjectId)
  }
  const closeA = $<HTMLAnchorElement>(root, '.ac-close')
  if (closeA) {
    closeA.href = 'classroom.html'
    closeA.setAttribute('data-v16-go', 'classroom.html')
    closeA.setAttribute('data-v16-back', '1')
    if (lid) closeA.setAttribute('data-lesson-id', lid)
    if (subjectId) closeA.setAttribute('data-subject', subjectId)
  }

  /* ---------- 抽屉摘要题面 ---------- */
  const stats: Any = s.quiz || {}
  void stats
  const qf = $(root, '.ap-q-f')
  if (qf) qf.textContent = s.empty ? '先到课堂里打开一讲' : (q ? String(q.stem || '') : '这一讲还没有当堂测题')

  /* ---------- 对话线程 ---------- */
  renderThread(root, s, V.agent.current())

  return lesson ? 'ok' : 'empty'
}

function setup(ctx: ScreenCtx, state: AskclassroomState): () => void {
  const V = window.V16Data
  const root = ctx.root
  let raf = 0
  let timer = 0
  let endSeen = 0
  const off = V.agent.subscribe((ev: Any) => {
    const run = ev && ev.run
    if (!run) return
    if (!isMineRun(run, state)) return
    if (ev.type === 'end' && endSeen !== run.id) {
      endSeen = run.id
      if (timer) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = 0
        V.redraw(ctx, () => { renderThread(root, state, V.agent.current()) }, { refresh: true })
      }, 80)
      return
    }
    if (raf) return
    raf = window.requestAnimationFrame(() => {
      raf = 0
      V.redraw(ctx, () => { renderThread(root, state, V.agent.current()) }, { refresh: false })
    })
  })
  return () => {
    off()
    if (raf) window.cancelAnimationFrame(raf)
    if (timer) window.clearTimeout(timer)
  }
}

const def: ScreenDef<AskclassroomState> = {
  file: 'askclassroom.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
