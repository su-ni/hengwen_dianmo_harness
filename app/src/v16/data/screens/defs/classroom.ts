import type { ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* classroom · 课堂：真实讲次/目录/当堂测/笔记/截图/画质/进度；<video> 由 apply 挂载、interactive 驱动播放与打点 */
type Any = any

interface ClLesson {
  id: string
  title: string
  chapter: string
  dur: number
  done: boolean
  no: number
}

interface ClassroomState {
  guard?: 'base_error' | 'loading' | 'no_workspace'
  emptyNote?: string
  subjectId: string
  subjectName: string
  lesson: Any | null
  lessons: ClLesson[]
  lessonsTotal: number
  lessonsDone: number
  posSec: number
  quiz: Any | null
  content: Any | null
  notes: Any[]
  shots: Any[]
  timeline: Any[]
  quality: Any | null
  stream: Any | null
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

function emptyState(guard?: 'base_error' | 'loading' | 'no_workspace'): ClassroomState {
  return {
    guard,
    subjectId: '', subjectName: '', lesson: null, lessons: [], lessonsTotal: 0, lessonsDone: 0,
    posSec: 0, quiz: null, content: null, notes: [], shots: [], timeline: [], quality: null, stream: null, done: false,
  }
}

async function load(ctx: ScreenCtx): Promise<ClassroomState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') return emptyState(g)

  const params: Record<string, string> = ctx.params || {}
  const lessonParam = params.lesson_id ? String(params.lesson_id) : ''
  let posParam: number | null = params.pos_sec != null && params.pos_sec !== '' ? parseSeek(params.pos_sec) : null
  let seekLegacy: number | null = null
  if (posParam === null) {
    try {
      const raw = sessionStorage.getItem('v16_seek')
      if (raw) {
        sessionStorage.removeItem('v16_seek')
        seekLegacy = parseSeek(raw)
      }
    } catch (e) { /* noop */ }
  }

  const curArgs: Any = {}
  if (lessonParam) curArgs.lesson_id = lessonParam
  if (params.subject) curArgs.subject = params.subject
  const curRes = await ctx.api.tool<Any>('get_current_lesson', curArgs, { signal: ctx.signal })
  if (ctx.signal.aborted) throw abortedErr()
  if (!curRes.ok) throw curRes.error || { kind: 'http', message: '读取当前讲次失败' }
  const cd: Any = curRes.data || {}
  const lesson: Any | null = cd.lesson || null
  if (!lesson) {
    const st = emptyState()
    st.emptyNote = cd.note ? String(cd.note) : (cd.error ? String(cd.error) : '这个工作区还没有可学的讲次')
    return st
  }
  const subjectId = String(params.subject || (cd.subject && cd.subject.id) || '')
  const subjectName = String((cd.subject && cd.subject.name) || subjectId || '课程')
  const lid = String(lesson.id || '')
  const posSec = posParam !== null ? posParam : (seekLegacy !== null ? seekLegacy : Number(cd.pos_sec || 0))

  const [lesRes, quizRes, contentRes, noteRes, shotRes, tlRes, qRes] = await Promise.all([
    ctx.api.tool<Any>('list_lessons', { subject: subjectId }, { signal: ctx.signal }),
    ctx.api.tool<Any>('lesson_quiz', { lesson_id: lid }, { signal: ctx.signal }),
    ctx.api.tool<Any>('list_lesson_content', { lesson_id: lid }, { signal: ctx.signal }),
    ctx.api.tool<Any>('note_list', { lesson_id: lid, limit: 20 }, { signal: ctx.signal }),
    ctx.api.tool<Any>('shot_list', { lesson_id: lid, limit: 200 }, { signal: ctx.signal }),
    ctx.api.tool<Any>('shot_timeline', { lesson_id: lid }, { signal: ctx.signal }),
    ctx.api.tool<Any>('play_quality', {}, { signal: ctx.signal }),
  ])
  if (ctx.signal.aborted) throw abortedErr()

  const lessons: ClLesson[] = []
  const ld: Any = lesRes.ok && lesRes.data ? lesRes.data : {}
  for (const grp of (Array.isArray(ld.groups) ? ld.groups : [])) {
    const chapter = String((grp && grp.chapter) || '未分组')
    for (const l of (grp && Array.isArray(grp.lessons) ? grp.lessons : [])) {
      lessons.push({
        id: String(l.id || ''),
        title: String(l.title || l.id || ''),
        chapter,
        dur: Number(l.dur || 0),
        done: !!l.done,
        no: lessons.length + 1,
      })
    }
  }
  const lessonsTotal = Number(ld.lessons_total != null ? ld.lessons_total : lessons.length) || 0
  const lessonsDone = Number(ld.lessons_done != null ? ld.lessons_done : lessons.filter((x) => x.done).length) || 0
  const hit = lessons.find((x) => x.id === lid)
  const done = hit ? hit.done : (String(cd.status || '') === 'done')
  const quiz: Any | null = quizRes.ok && quizRes.data ? quizRes.data : null
  const content: Any | null = contentRes.ok && contentRes.data ? contentRes.data : null
  const notes: Any[] = noteRes.ok && noteRes.data && Array.isArray(noteRes.data.maps) ? noteRes.data.maps : []
  const shots: Any[] = shotRes.ok && shotRes.data && Array.isArray(shotRes.data.shots) ? shotRes.data.shots : []
  const timeline: Any[] = tlRes.ok && tlRes.data && Array.isArray(tlRes.data.points) ? tlRes.data.points : []
  const quality: Any | null = qRes.ok && qRes.data ? qRes.data : null

  return {
    subjectId, subjectName, lesson, lessons, lessonsTotal, lessonsDone,
    posSec: Math.max(0, posSec), quiz, content, notes, shots, timeline, quality,
    stream: null, done,
  }
}

/* ------------------------------------------------------------------ DOM helpers */
function $<T extends Element = HTMLElement>(root: Element, sel: string): T | null {
  return root.querySelector(sel) as T | null
}
function $$<T extends Element = HTMLElement>(root: Element, sel: string): T[] {
  return Array.from(root.querySelectorAll(sel)) as T[]
}
function setText(root: Element, sel: string, text: string | number): void {
  const n = $(root, sel)
  if (n) n.textContent = String(text)
}

const ICON_CHECK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
const ICON_X = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
const ICON_NOTE = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="6" height="6" rx="1.5"/><rect x="15" y="4" width="6" height="6" rx="1.5"/><rect x="15" y="14" width="6" height="6" rx="1.5"/><path d="M9 12h3M12 12V7h3M12 12v5h3"/></svg>'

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

const TICKS = 43
function setTicks(root: Element, pct: number | null): void {
  const box = $<HTMLElement>(root, '.cl-ticks')
  if (!box) return
  let cells = Array.from(box.children)
  if (cells.length !== TICKS) {
    box.replaceChildren(...Array.from({ length: TICKS }, () => el('i')))
    cells = Array.from(box.children)
  }
  const p = Math.max(0, Math.min(100, pct === null ? 0 : pct))
  const cur = Math.max(0, Math.min(TICKS - 1, Math.floor((p / 100) * TICKS)))
  cells.forEach((c, i) => {
    c.className = i < cur ? 'on' : (i === cur ? 'cur' : '')
  })
}

function apply(ctx: ScreenCtx, s: ClassroomState): 'ok' | 'empty' | 'error' {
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
  const total = s.lessonsTotal || lessons.length
  const doneN = s.lessonsDone
  const dur = lesson ? Number(lesson.dur || 0) : 0
  const pos = Math.max(0, Number(s.posSec || 0))
  const pct = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : null
  const curIdx = lessons.findIndex((x) => x.id === lid)
  const curNo = curIdx >= 0 ? lessons[curIdx].no : 0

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
  /* 页头「笔记」带当前科目进去，避免 notes.js 无参时落到工作区第一门课 */
  const notePill = $<HTMLAnchorElement>(root, '.page-head .pill-link[href="notes.html"]')
  if (notePill) {
    notePill.href = 'notes.html'
    notePill.setAttribute('data-v16-go', 'notes.html')
    if (subjectId) notePill.setAttribute('data-subject', subjectId)
  }
  const chapter = lesson ? String(lesson.chapter || '未分组') : '—'
  const metaParts = [subjectName || '—', chapter]
  metaParts.push(lesson ? (dur > 0 ? fmt.duration(dur) : '时长未知') : '—')
  metaParts.push(lesson ? '已看到 ' + fmt.duration(pos) : '—')
  setText(root, '.page-head .ph-meta', metaParts.join(' · '))

  /* ---------- 播放器外框 ---------- */
  const frame = $<HTMLElement>(root, '.cl-frame')
  const chips = $$<HTMLElement>(root, '.cl-top .cl-chip')
  if (chips[0]) {
    chips[0].replaceChildren(el('i'), document.createTextNode(lesson ? '第 ' + (curNo || 1) + ' 讲 · ' + String(lesson.title || lid) : '还没有讲次'))
  }
  if (chips[1]) chips[1].textContent = subjectName ? subjectName + ' · ' + chapter : '—'

  setText(root, '.cl-vtitle', lesson ? String(lesson.title || lid) : (s.emptyNote || '这一讲还没有内容'))
  const formula = $<HTMLElement>(root, '.cl-formula')
  if (formula) { formula.textContent = ''; formula.style.display = 'none' }
  const lchips = $<HTMLElement>(root, '.cl-lchips')
  if (lchips) { lchips.replaceChildren(); lchips.style.display = 'none' }
  const plot = $<HTMLElement>(root, '.cl-plot')
  if (plot) plot.setAttribute('data-v16-demo', 'decor')

  /* 进度 / 时间 / 刻度 / 画质 */
  const prog = $<HTMLElement>(root, '.cl-prog')
  if (prog) {
    const i = prog.querySelector<HTMLElement>('i')
    const b = prog.querySelector<HTMLElement>('b')
    const w = pct === null ? 0 : pct
    if (i) i.style.width = w.toFixed(1) + '%'
    if (b) b.style.left = w.toFixed(1) + '%'
  }
  setText(root, '.cl-time', lesson ? fmt.duration(pos) + ' / ' + (dur > 0 ? fmt.duration(dur) : '—') : '— / —')
  setTicks(root, pct)
  const qChip = $<HTMLElement>(root, '.cl-q-chip')
  if (qChip) {
    const q: Any = s.quality || null
    qChip.textContent = q && q.name ? String(q.name) : '—'
    qChip.title = q && q.note ? String(q.note) : ''
    qChip.setAttribute('role', 'button')
    qChip.setAttribute('tabindex', '0')
  }

  /* 挂真实 <video>（preload=none：点播放才拉流，避免加载即失败刷错误） */
  if (frame) {
    frame.querySelectorAll('.cl-video, .cl-video-msg').forEach((n) => n.remove())
    frame.classList.remove('no-video', 'is-playing', 'is-shot')
    if (lesson && lid) {
      frame.classList.add('has-video')
      const v = document.createElement('video')
      v.className = 'cl-video'
      v.setAttribute('playsinline', '')
      v.setAttribute('preload', 'none')
      v.setAttribute('data-lesson-id', lid)
      /* 未播放时显示课程封面预览图（后端 /api/lesson/cover 本地优先，缺失才联网抓并缓存） */
      v.setAttribute('poster', '/api/lesson/cover?lesson_id=' + encodeURIComponent(lid))
      v.setAttribute('src', '/stream/' + encodeURIComponent(lid))
      v.setAttribute('title', String(lesson.title || lid))
      frame.appendChild(v)
    } else {
      frame.classList.remove('has-video')
    }
  }

  /* ---------- 动作行 ---------- */
  const acts = $$<HTMLElement>(root, '.cl-acts .btn')
  acts.forEach((b) => {
    const t = (b.textContent || '')
    if (t.indexOf('截这一帧') >= 0) {
      b.setAttribute('data-v16-act', 'shot')
      if (!lesson) b.setAttribute('data-v16-disabled', '1')
    } else if (t.indexOf('标记看完') >= 0) {
      b.setAttribute('data-v16-act', 'done')
      if (!lesson) b.setAttribute('data-v16-disabled', '1')
      else {
        b.classList.toggle('on', !!s.done)
        b.setAttribute('aria-pressed', s.done ? 'true' : 'false')
      }
    } else if (t.indexOf('问这一帧') >= 0 && b.tagName === 'A') {
      const a = b as HTMLAnchorElement
      a.href = 'askclassroom.html'
      a.setAttribute('data-v16-go', 'askclassroom.html')
      if (lid) a.setAttribute('data-lesson-id', lid)
      if (subjectId) a.setAttribute('data-subject', subjectId)
      a.setAttribute('data-v16-framepos', '1')
      if (!lesson) a.setAttribute('data-v16-disabled', '1')
    }
  })

  /* ---------- 当堂测 ---------- */
  const quiz: Any = s.quiz || null
  const qs: Any[] = quiz && Array.isArray(quiz.questions) ? quiz.questions : []
  const q: Any | null = qs.length ? (qs.find((x: Any) => !x.done) || qs[0]) : null
  const qTotal = quiz && quiz.total != null ? Number(quiz.total) : qs.length
  const qDone = quiz && quiz.done != null ? Number(quiz.done) : qs.filter((x: Any) => x.done).length

  const kps: string[] = s.content && Array.isArray(s.content.points)
    ? s.content.points.map((x: Any) => String(x || '').trim()).filter((x: string) => !!x)
    : []
  setText(root, '.cl-q-tag', q ? '第 ' + q.no + ' 题' : '当堂测')
  setText(root, '.cl-q-formula', q ? String(q.stem || '') : (kps.length ? '本讲知识点：' + kps.join(' · ') : '这一讲还没有当堂测题'))
  setText(root, '.cl-q-meta',
    '本讲练习 ' + qTotal + ' 题 · 已做 ' + qDone + ' 题' +
    (kps.length ? ' · 知识点：' + kps.slice(0, 4).join(' / ') : ''))

  const quizEl = $<HTMLElement>(root, '.cl-quiz')
  if (quizEl) {
    quizEl.classList.toggle('is-empty', !q)
    if (qNo(q)) quizEl.setAttribute('data-v16-qno', String(q.no))
    else quizEl.removeAttribute('data-v16-qno')
    if (quiz && quiz.source) quizEl.setAttribute('data-v16-qsource', String(quiz.source))
    else quizEl.removeAttribute('data-v16-qsource')
    if (q && q.part) quizEl.setAttribute('data-v16-qpart', String(q.part))
    else quizEl.removeAttribute('data-v16-qpart')
  }
  const optsEl = $<HTMLElement>(root, '.cl-opts')
  if (optsEl) {
    const nodes: HTMLElement[] = []
    const opts: Any = q && q.opts && typeof q.opts === 'object' ? q.opts : null
    if (opts && Object.keys(opts).length) {
      Object.keys(opts).sort().forEach((k) => {
        const o = el('div', 'cl-opt')
        o.setAttribute('data-k', k)
        o.setAttribute('role', 'button')
        o.setAttribute('tabindex', '0')
        o.setAttribute('aria-pressed', 'false')
        const kSpan = el('span', 'cl-opt-k', k + ' ' + String(opts[k]))
        kSpan.title = String(opts[k])
        o.appendChild(kSpan)
        nodes.push(o)
      })
    } else if (q) {
      const o = el('div', 'cl-opt cl-opt-empty')
      o.appendChild(el('span', 'cl-opt-k', '这道题不是选择题 · 到练习页作答'))
      nodes.push(o)
    } else {
      const o = el('div', 'cl-opt cl-opt-empty')
      o.appendChild(el('span', 'cl-opt-k', '暂无题目 · 可到练习页按这一科出题'))
      nodes.push(o)
    }
    optsEl.replaceChildren(...nodes)
  }

  const qActions = $$<HTMLAnchorElement>(root, '.cl-q-actions a')
  if (qActions[0]) {
    qActions[0].href = 'explain.html'
    qActions[0].setAttribute('data-v16-go', 'explain.html')
    if (q && quiz && quiz.source) {
      qActions[0].setAttribute('data-source', String(quiz.source))
      qActions[0].setAttribute('data-ref', String(q.no))
      qActions[0].removeAttribute('data-v16-disabled')
    } else {
      qActions[0].setAttribute('data-v16-disabled', '1')
    }
  }
  if (qActions[1]) {
    qActions[1].href = 'practice.html'
    qActions[1].setAttribute('data-v16-go', 'practice.html')
    if (subjectId) qActions[1].setAttribute('data-subject', subjectId)
    if (lid) qActions[1].setAttribute('data-lesson-id', lid)
  }

  /* 没有当堂测时：不只能空着——提供「生成本讲例题」（数学/高数等无题源课程按讲次范围生成） */
  const qActionsBox = $<HTMLElement>(root, '.cl-q-actions')
  if (qActionsBox) {
    const oldGen = qActionsBox.querySelector('.cl-gen')
    if (oldGen) oldGen.remove()
    if (!q) {
      if (qActions[0]) qActions[0].style.display = 'none'
      const gen = document.createElement('button')
      gen.type = 'button'
      gen.className = 'btn btn-primary cl-gen'
      gen.textContent = '生成本讲例题'
      gen.title = '按本讲标题与知识点范围，生成本讲 3 道例题（AI 出题 + 盲答复核）'
      gen.addEventListener('click', () => {
        if (gen.disabled) return
        gen.disabled = true
        const old = gen.textContent || '生成本讲例题'
        gen.textContent = '正在出题…'
        const tool = ctx.api.tool<Any>('quiz_gen', { subject: subjectId || undefined, lesson_id: lid, n: 3 }, { timeoutMs: 180000, signal: ctx.signal })
        tool.then((res: Any) => {
          if (!res || !res.ok) {
            gen.disabled = false; gen.textContent = old
            const d = (res && res.data) || {}
            V.ui.toast(d.say || d.error || V.ui.errorText((res && res.error) || null))
            return
          }
          const d = res.data || {}
          V.ui.toast(d.say || '已生成这一讲的例题')
          void V.reload('classroom.html', { params: { lesson_id: lid, subject: subjectId } })
        }).catch((e: Any) => {
          gen.disabled = false; gen.textContent = old
          if (!(e && e.kind === 'aborted')) V.ui.toast(V.ui.errorText(e))
        })
      })
      qActionsBox.insertBefore(gen, qActionsBox.firstChild)
    } else if (qActions[0]) {
      qActions[0].style.display = ''
    }
  }

  /* ---------- 右栏：本门目录 ---------- */
  const rHeads = $$<HTMLElement>(root, '.cl-r-head')
  const rTags = $$<HTMLElement>(root, '.cl-r-head .cl-r-title .tag')
  if (rTags[0]) rTags[0].textContent = '已学 ' + doneN + '/' + total
  const rLinks = $$<HTMLAnchorElement>(root, '.cl-r-link')
  if (rLinks[0]) {
    rLinks[0].href = 'coursehome.html'
    rLinks[0].setAttribute('data-v16-go', 'coursehome.html')
    if (subjectId) rLinks[0].setAttribute('data-subject', subjectId)
    const sp = rLinks[0].querySelector('span') || rLinks[0]
    sp.textContent = '全部 ' + total + ' 讲'
  }
  /* 「新建本讲笔记」不再跳画布库：点开课堂内的讲次笔记编辑器（classroom.js） */
  const newNoteA = $<HTMLAnchorElement>(root, '.cl-r-link[data-v16-note-new], .cl-r-link[href="canvas.html"]')
  if (newNoteA) {
    newNoteA.href = 'classroom.html'
    newNoteA.setAttribute('data-v16-note-new', '1')
    newNoteA.removeAttribute('data-v16-go')
    if (!newNoteA.getAttribute('aria-label')) newNoteA.setAttribute('aria-label', '新建本讲笔记')
    if (lid) newNoteA.setAttribute('data-lesson-id', lid)
    if (subjectId) newNoteA.setAttribute('data-subject', subjectId)
  }
  const nav = $<HTMLElement>(root, '.cl-lessons')
  if (nav) {
    nav.setAttribute('role', 'tablist')
    const nodes: HTMLElement[] = []
    if (!lessons.length) {
      const a = el('a', 'cl-lesson cl-lesson-empty') as HTMLAnchorElement
      a.href = '#'
      a.setAttribute('data-v16-disabled', '1')
      a.append(el('span', 't', s.emptyNote || '这个工作区还没有可学的讲次'))
      nodes.push(a)
    } else {
      /* 课堂目录本身列出全部讲次（.cl-lessons 内滚动），不再只给前 12 讲 */
      for (const l of lessons) {
        const on = l.id === lid
        const a = el('a', 'cl-lesson' + (on ? ' on' : '')) as HTMLAnchorElement
        a.href = 'classroom.html'
        a.setAttribute('role', 'tab')
        a.setAttribute('data-v16-go', 'classroom.html')
        a.setAttribute('data-lesson-id', l.id)
        if (subjectId) a.setAttribute('data-subject', subjectId)
        a.setAttribute('aria-selected', on ? 'true' : 'false')
        a.setAttribute('aria-controls', 'cl-lesson-panel')
        a.setAttribute('tabindex', on ? '0' : '-1')
        if (on) a.setAttribute('aria-current', 'page')
        const t = el('span', 't', l.title)
        t.title = l.title
        a.append(el('span', 'n', '第 ' + l.no + ' 讲'), t)
        nodes.push(a)
      }
    }
    nav.replaceChildren(...nodes)
    try { V.ui.markScroll(nav) } catch (e) { /* noop */ }
    const curNav = nav.querySelector<HTMLElement>('.cl-lesson.on')
    if (curNav) {
      window.requestAnimationFrame(() => {
        try {
          const nr = nav.getBoundingClientRect(), cr = curNav.getBoundingClientRect()
          const top = cr.top - nr.top + nav.scrollTop
          nav.scrollTop = Math.max(0, top - nav.clientHeight / 2 + curNav.offsetHeight / 2)
        } catch (e) { /* noop */ }
      })
    }
  }

  /* ---------- 右栏：这一讲的笔记（画布） ---------- */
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
        ic.innerHTML = ICON_NOTE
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

  /* ---------- 右栏：这一讲的截图 ---------- */
  if (rTags[2]) rTags[2].textContent = s.shots.length + ' 张'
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
          img.setAttribute('src', String(sh.url))
          img.setAttribute('alt', String(sh.title || '截图'))
          img.setAttribute('loading', 'lazy')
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
    if (lid) rLinks[2].setAttribute('data-lesson-id', lid)
    if (subjectId) rLinks[2].setAttribute('data-subject', subjectId)
    const sp = rLinks[2].querySelector('span') || rLinks[2]
    sp.textContent = '全部 ' + s.shots.length + ' 张'
  }
  void rHeads

  return lesson ? 'ok' : 'empty'
}

function qNo(q: Any): number | null {
  if (!q) return null
  const n = Number(q.no)
  return Number.isFinite(n) ? n : null
}

const def: ScreenDef<ClassroomState> = {
  file: 'classroom.html',
  implemented: true,
  load,
  apply,
}
export default def
