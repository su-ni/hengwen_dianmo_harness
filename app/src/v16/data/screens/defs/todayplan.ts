import type { ApiError, ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* todayplan · 今日安排
   - 读：GET /api/today/overview?days=70（纯函数，不写事件）+ get_current_lesson
        + get_note / shot_list / lesson_quiz（按当前讲；失败只把那一项显示为 —）
   - 不调 plan_today（会写 plan_today 事件）
   - 计划行来自 overview.plan.rows（0–4 行都有兜底）；开始按钮 go('classroom.html',{lesson_id}) 不调 pick_lesson */

interface TodayplanState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  error?: ApiError | null
  overview: any | null
  cur: any | null
  curError: string | null
  noteCount: number | null
  noteError: string | null
  shotTotal: number | null
  shotError: string | null
  quiz: { total: number; done: number } | null
  quizError: string | null
  status: 'ok' | 'empty'
}

function clip(s: unknown, n: number): string {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

function pageHref(page: unknown): string {
  const p = String(page || '').replace(/^.*\//, '').replace(/\.html$/i, '')
  const map: Record<string, string> = {
    classroom: 'classroom.html',
    vocab: 'vocab.html',
    practice: 'practice.html',
    exam: 'exam.html',
    stats: 'stats.html',
    notes: 'notes.html',
    today: 'today.html',
  }
  return map[p] || 'today.html'
}

async function load(ctx: ScreenCtx): Promise<TodayplanState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  const baseEmpty: TodayplanState = {
    error: null,
    overview: null, cur: null, curError: null,
    noteCount: null, noteError: null, shotTotal: null, shotError: null,
    quiz: null, quizError: null, status: 'empty',
  }
  if (g !== 'ok') return { ...baseEmpty, guard: g }
  try {
  const ovRes = await ctx.api.get<any>('/api/today/overview', {
    query: { days: 70 },
    signal: ctx.signal,
    timeoutMs: 15_000,
  })
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  if (!ovRes.ok || !ovRes.data) {
    const fb: ApiError = { kind: 'http', message: '今日总览读取失败' }
    return { ...baseEmpty, error: ovRes.error || fb }
  }
  const ov = ovRes.data

  const curRes = await ctx.api.tool<any>('get_current_lesson', {}, { signal: ctx.signal, timeoutMs: 15_000 })
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  let cur: any = null
  let curError: string | null = null
  if (curRes.ok && curRes.data) cur = curRes.data
  else if (curRes.error && curRes.error.kind !== 'aborted') curError = V.ui.errorText(curRes.error)

  let noteCount: number | null = null
  let noteError: string | null = null
  let shotTotal: number | null = null
  let shotError: string | null = null
  let quiz: { total: number; done: number } | null = null
  let quizError: string | null = null
  const lessonId = cur && cur.lesson && cur.lesson.id ? String(cur.lesson.id) : ''
  if (lessonId) {
    const [nr, sr, qr] = await Promise.all([
      ctx.api.tool<any>('get_note', { lesson_id: lessonId }, { signal: ctx.signal, timeoutMs: 15_000 }),
      ctx.api.tool<any>('shot_list', { lesson_id: lessonId, limit: 500 }, { signal: ctx.signal, timeoutMs: 15_000 }),
      ctx.api.tool<any>('lesson_quiz', { lesson_id: lessonId }, { signal: ctx.signal, timeoutMs: 15_000 }),
    ])
    if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
    if (nr.ok && nr.data) {
      const d: any = nr.data
      noteCount = Array.isArray(d.items) ? d.items.length : (d.note ? 1 : 0)
    } else if (nr.error && nr.error.kind !== 'aborted') noteError = V.ui.errorText(nr.error)
    if (sr.ok && sr.data) {
      const d: any = sr.data
      /* 注意：shot_list.total 是「本工作区截图总数」（不按 lesson_id 过滤），
         按讲过滤后的条数在 count / shots.length 里 —— 这里用 count，避免把全库数字当本讲 */
      const cn = Array.isArray(d.shots) ? d.shots.length : 0
      shotTotal = Number.isFinite(Number(d.count)) ? Number(d.count) : cn
    } else if (sr.error && sr.error.kind !== 'aborted') shotError = V.ui.errorText(sr.error)
    if (qr.ok && qr.data) {
      const d: any = qr.data
      quiz = { total: Number(d.total) || 0, done: Number(d.done) || 0 }
    } else if (qr.error && qr.error.kind !== 'aborted') quizError = V.ui.errorText(qr.error)
  }

  const st = ov.stats || {}
  const plan = ov.plan || {}
  const rows = Array.isArray(plan.rows) ? plan.rows : []
  const todayMin = Number((st.time && (st.time.today_minutes != null ? st.time.today_minutes : (st.time.today || 0) / 60)) || 0)
  const answered = Number((st.answers && st.answers.answered) || 0)
  const hasData = rows.length > 0 || !!lessonId || todayMin > 0 || answered > 0
  return {
    error: null,
    overview: ov, cur, curError,
    noteCount, noteError, shotTotal, shotError, quiz, quizError,
    status: hasData ? 'ok' : 'empty',
  }
  } catch (e: any) {
    if (ctx.signal.aborted || (e && e.kind === 'aborted')) throw e
    const err: ApiError = (e && typeof e.kind === 'string')
      ? e as ApiError
      : { kind: 'business', message: String(e && e.message ? e.message : e || '今日安排读取失败') }
    return { ...baseEmpty, error: err }
  }
}

function setWithDot(span: Element | null, text: string): void {
  if (!span) return
  const kids = Array.from(span.childNodes)
  for (const n of kids) {
    if (n.nodeType === 3) span.removeChild(n)
  }
  span.appendChild(document.createTextNode(text))
}

function setLastText(el: Element | null, text: string): void {
  if (!el) return
  const kids = Array.from(el.childNodes)
  for (const n of kids) {
    if (n.nodeType === 3) el.removeChild(n)
  }
  el.appendChild(document.createTextNode(text))
}

function setKpi(root: ParentNode, idx: number, vals: {
  num: string; pct: string; cap: string; width: string; aria: string
}): void {
  const kpis = root.querySelectorAll<HTMLElement>('.tp-kpis .tp-kpi')
  const k = kpis[idx]
  if (!k) return
  const b = k.querySelector<HTMLElement>('.tp-kpi-val b')
  const pct = k.querySelector<HTMLElement>('.tp-pct')
  const cap = k.querySelector<HTMLElement>('.tp-kpi-cap')
  const bar = k.querySelector<HTMLElement>('.tp-meter b')
  if (b) b.textContent = vals.num
  if (pct) pct.textContent = vals.pct
  if (cap) cap.textContent = vals.cap
  if (bar) bar.style.width = vals.width
  k.setAttribute('aria-label', vals.aria)
}

function apply(ctx: ScreenCtx, state: TodayplanState): 'ok' | 'empty' | 'error' {
  const V = window.V16Data
  const root = ctx.root
  const page = ctx.root
  const V_ = (s: string) => root.querySelector<HTMLElement>(s)

  if (state.guard === 'base_error') {
    page.classList.add('v16-guard')
    const node = V.ui.errorEmpty(ctx, ctx.baseError || V.baseError)
    if (node) {
      const btn = node.querySelector<HTMLElement>('.v16-empty-acts .btn')
      if (btn) btn.addEventListener('click', () => { try { V.invalidate('base') } catch { /* noop */ } }, true)
    }
    return 'error'
  }
  if (state.guard === 'no_workspace' || state.guard === 'loading') {
    page.classList.add('v16-guard')
    V.ui.workspaceEmpty(ctx, state.guard === 'loading' ? '正在读取工作区…' : '还没有工作区')
    return 'empty'
  }
  if (state.error) {
    page.classList.add('v16-guard')
    const meta = root.querySelector<HTMLElement>('.page-head .ph-meta')
    if (meta) {
      const dd = new Date()
      meta.textContent = fmt.date(dd) + ' 周' + '日一二三四五六'.charAt(dd.getDay())
    }
    V.ui.errorEmpty(ctx, state.error)
    return 'error'
  }
  page.classList.remove('v16-guard')

  const ov = state.overview || {}
  const stats = ov.stats || {}
  const plan = ov.plan || {}
  const ws = ctx.ws
  const cur = state.cur
  const lesson = cur && cur.lesson ? cur.lesson : null
  const subj = cur && cur.subject ? cur.subject : null
  const rows: any[] = Array.isArray(plan.rows) ? plan.rows : []
  const mpdRaw = plan.minutes_per_day != null ? plan.minutes_per_day : (ws ? ws.minutes_per_day : null)
  const mpd = mpdRaw != null && Number.isFinite(Number(mpdRaw)) ? Number(mpdRaw) : null
  const examDate = plan.exam_date || (ws ? ws.exam_date : null)
  const daysLeft = plan.days_left != null ? Number(plan.days_left) : (examDate ? fmt.daysLeft(examDate) : null)
  const subjCount = ws ? ws.subject_ids.length : 0

  /* 页头 meta：日期（真实今天）· 每日预算 · 距考 */
  const d = new Date()
  const wd = '日一二三四五六'.charAt(d.getDay())
  const meta = V_('.page-head .ph-meta')
  if (meta) {
    const dayTx = daysLeft == null
      ? '考试日期未设'
      : (daysLeft >= 0 ? '距考 ' + daysLeft + ' 天' : '距考已过 ' + (-daysLeft) + ' 天')
    meta.textContent = fmt.date(d) + ' 周' + wd + ' · ' + (mpd != null ? '每天 ' + mpd + ' 分钟' : '每日预算未设') + ' · ' + dayTx
  }

  /* ---------- 四格 KPI ---------- */
  const lessons = stats.lessons || { done: 0, total: 0 }
  const words = stats.words || {}
  const answers = stats.answers || {}
  const time = stats.time || {}
  const doneN = Number(lessons.done) || 0
  const totalN = Number(lessons.total) || 0
  const pctRaw = totalN > 0 ? Math.round((doneN / totalN) * 100) : null
  const todayMin = Math.round(Number(time.today_minutes != null ? time.today_minutes : (Number(time.today) || 0) / 60) || 0)
  const due = Number(words.due_today != null ? words.due_today : (plan.due_today || 0)) || 0
  const accRaw = answers.accuracy
  const acc = accRaw != null && Number.isFinite(Number(accRaw)) ? Number(accRaw) : null
  const wrong = Number(answers.wrong) || 0
  const answered = Number(answers.answered) || 0

  setKpi(root, 0, {
    num: String(todayMin),
    pct: '',
    cap: mpd != null ? '每日预算 ' + mpd + ' 分钟' : '每日预算未设',
    width: mpd && mpd > 0 ? Math.min(100, Math.round((todayMin / mpd) * 100)) + '%' : '0%',
    aria: '今天真的投入 ' + todayMin + ' 分钟，每日预算 ' + (mpd != null ? mpd + ' 分钟' : '未设'),
  })
  setKpi(root, 1, {
    num: String(due),
    pct: '',
    cap: '今日待复习',
    width: '0%',
    aria: '到期复习 ' + due + ' 词',
  })
  /* 第 2 格的小柱子表示到期词数（最多 24 根，纯装饰） */
  const kpis = root.querySelectorAll<HTMLElement>('.tp-kpis .tp-kpi')
  const wordsBox = kpis[1] ? kpis[1].querySelector<HTMLElement>('.tp-words') : null
  if (wordsBox) {
    wordsBox.replaceChildren()
    const n = Math.max(0, Math.min(24, due))
    for (let i = 0; i < n; i++) wordsBox.appendChild(document.createElement('i'))
  }
  setKpi(root, 2, {
    num: pctRaw != null ? String(pctRaw) : '—',
    pct: pctRaw != null ? '%' : '',
    cap: '已学 ' + doneN + ' / ' + totalN + ' 讲',
    width: pctRaw != null ? pctRaw + '%' : '0%',
    aria: '讲次完成 ' + (pctRaw != null ? pctRaw + '%' : '—') + '，已学 ' + doneN + ' / ' + totalN + ' 讲',
  })
  setKpi(root, 3, {
    num: acc != null ? String(Math.round(acc)) : '—',
    pct: acc != null ? '%' : '',
    cap: wrong > 0 ? '错题 ' + wrong + ' 道' : (answered > 0 ? '已作答 ' + answered + ' 题' : '还没有作答记录'),
    width: acc != null ? Math.max(0, Math.min(100, Math.round(acc))) + '%' : '0%',
    aria: '作答准确率 ' + (acc != null ? Math.round(acc) + '%' : '—') + (wrong > 0 ? '，错题 ' + wrong + ' 道' : ''),
  })

  /* ---------- 主对象：今天先做这个 ---------- */
  const subjEl = V_('.tp-subj')
  setWithDot(subjEl, subj && subj.name ? String(subj.name) : (subjCount === 0 ? '还没挂科目' : '—'))

  const lessonT = V_('.tp-lesson-t')
  const lessonM = V_('.tp-lesson-m')
  if (lesson) {
    if (lessonT) lessonT.textContent = String(lesson.title || lesson.id || '当前讲')
    if (lessonM) {
      const totalLessons = cur && cur.lessons_total != null ? Number(cur.lessons_total) : 0
      const chap = String(lesson.chapter || (subj && subj.name) || '—')
      lessonM.textContent = chap + ' · ' + (totalLessons > 0 ? '共 ' + totalLessons + ' 讲' : '讲次')
    }
  } else {
    const why = state.curError ? '讲次读取失败：' + clip(state.curError, 18)
      : (cur && cur.note ? String(cur.note) : (subjCount === 0 ? '这个工作区还没挂科目' : '还没有可学的讲次'))
    if (lessonT) lessonT.textContent = subjCount === 0 ? '去挂一门课' : '暂无当前讲'
    if (lessonM) lessonM.textContent = why
  }

  const posSec = cur && Number.isFinite(Number(cur.pos_sec)) ? Math.max(0, Number(cur.pos_sec)) : 0
  const dur = lesson && Number.isFinite(Number(lesson.dur)) ? Math.max(0, Number(lesson.dur)) : 0
  const posL = V_('.tp-pos-l')
  const posV = V_('.tp-pos-v b')
  if (posL) posL.textContent = lesson ? (posSec > 0 ? '上次看到' : '还没开始') : '上次看到'
  if (posV) posV.textContent = lesson ? fmt.duration(posSec, '0:00') : '—'
  const track = V_('.tp-track')
  const trackFill = track ? track.querySelector<HTMLElement>('i') : null
  const trackDot = track ? track.querySelector<HTMLElement>('b') : null
  const ratio = lesson && dur > 0 ? Math.max(0, Math.min(100, (posSec / dur) * 100)) : 0
  if (trackFill) trackFill.style.width = ratio.toFixed(1) + '%'
  if (trackDot) trackDot.style.left = ratio.toFixed(1) + '%'
  const trackL = root.querySelectorAll<HTMLElement>('.tp-track-l span')
  if (trackL[0]) trackL[0].textContent = '0:00'
  if (trackL[1]) trackL[1].textContent = lesson ? fmt.duration(dur, '—') : '—'

  const start = V_('.tp-start')
  const rowLesson = rows.find((r) => r && r.page === 'classroom' && r.lesson_id)
  const startLessonId = lesson && lesson.id ? String(lesson.id) : (rowLesson ? String(rowLesson.lesson_id) : '')
  if (start) {
    const startTx = start.querySelector<HTMLElement>('span')
    if (startLessonId) {
      start.classList.remove('is-disabled')
      start.removeAttribute('aria-disabled')
      start.setAttribute('href', 'classroom.html')
      start.setAttribute('data-go-page', 'classroom.html')
      start.setAttribute('data-go-lesson', startLessonId)
      if (startTx) startTx.textContent = '开始'
      start.setAttribute('aria-label', '开始学习 ' + String((lesson && (lesson.title || lesson.id)) || startLessonId))
    } else {
      start.classList.add('is-disabled')
      start.setAttribute('aria-disabled', 'true')
      start.removeAttribute('data-go-page')
      start.removeAttribute('data-go-lesson')
      if (startTx) startTx.textContent = '暂无讲次'
      start.setAttribute('aria-label', '暂无讲次可开始')
    }
  }

  const facts = V_('.tp-facts')
  const factBs = root.querySelectorAll<HTMLElement>('.tp-facts b')
  if (factBs[0]) factBs[0].textContent = state.noteCount != null ? String(state.noteCount) : '—'
  if (factBs[1]) factBs[1].textContent = state.shotTotal != null ? String(state.shotTotal) : '—'
  if (facts) {
    const tips: string[] = []
    if (state.noteError) tips.push('笔记：' + state.noteError)
    if (state.shotError) tips.push('截图：' + state.shotError)
    if (!lesson) tips.push('暂无当前讲，先选一讲')
    facts.setAttribute('title', tips.length ? tips.join(' | ') : '本讲文字笔记条数（当前工作区）· 本讲截图张数')
  }

  /* ---------- 右栏：今日编排 ---------- */
  const planTag = V_('.tp-plan-head .tag')
  if (planTag) {
    const base = mpd != null ? '每天 ' + mpd + ' 分钟' : '每日预算未设'
    planTag.textContent = (rows.length ? rows.length + ' 项' : '暂无安排') + ' · ' + base
  }
  const rowsBox = V_('.tp-rows')
  if (rowsBox) {
    rowsBox.replaceChildren()
    if (!rows.length) {
      const row = el('div', 'tp-row tp-row-empty')
      row.appendChild(el('span', 'tp-num', '—'))
      const tx = el('div', 'tp-row-tx')
      tx.appendChild(el('div', 'tp-row-t', '今天还没有可排的任务'))
      tx.appendChild(el('div', 'tp-row-m', subjCount === 0
        ? '这个工作区还没挂科目'
        : (plan.rule ? clip(plan.rule, 30) : '先到课表设置考试日期与每日时长')))
      row.appendChild(tx)
      const btn = el('a', 'btn btn-sec tp-row-btn', subjCount === 0 ? '去挂科目' : '去设置', {
        href: subjCount === 0 ? 'courses.html' : 'schedule.html',
      }) as HTMLAnchorElement
      if (subjCount === 0) btn.setAttribute('data-act', 'attach')
      else btn.setAttribute('data-go-page', 'schedule.html')
      row.appendChild(btn)
      rowsBox.appendChild(row)
    } else {
      rows.slice(0, 4).forEach((r, i) => {
        const row = el('div', 'tp-row' + (i === 0 ? ' tp-row-hi' : ''), null, {
          role: 'button',
          tabindex: '0',
          'aria-pressed': 'false',
        })
        row.appendChild(el('span', 'tp-num', (i + 1 < 10 ? '0' : '') + (i + 1)))
        const tx = el('div', 'tp-row-tx')
        tx.appendChild(el('div', 'tp-row-t', clip(r.title || '今日任务', 26)))
        tx.appendChild(el('div', 'tp-row-m', clip(r.meta || '', 40)))
        row.appendChild(tx)
        const href = pageHref(r.page)
        const btn = el('a', 'btn btn-sec tp-row-btn', clip(r.action || '去学', 6), { href }) as HTMLAnchorElement
        btn.setAttribute('data-go-page', href)
        if (r.lesson_id) btn.setAttribute('data-go-lesson', String(r.lesson_id))
        if (r.group) btn.setAttribute('data-go-group', String(r.group))
        if (r.part) btn.setAttribute('data-go-part', String(r.part))
        if (r.subject) btn.setAttribute('data-go-subject', String(r.subject))
        row.appendChild(btn)
        rowsBox.appendChild(row)
      })
    }
  }

  /* ---------- 页脚：本讲练习 ---------- */
  const quiz = state.quiz
  const ticks = root.querySelectorAll<HTMLElement>('.tp-foot .tp-ticks i')
  const onN = quiz && quiz.total > 0
    ? Math.max(0, Math.min(ticks.length, Math.round((quiz.done / quiz.total) * ticks.length)))
    : 0
  ticks.forEach((t, i) => t.classList.toggle('on', i < onN))

  const footT = V_('.tp-foot-t')
  if (footT) {
    footT.replaceChildren()
    if (quiz) {
      footT.appendChild(document.createTextNode('本讲练习 共 '))
      footT.appendChild(el('b', '', String(quiz.total)))
      footT.appendChild(document.createTextNode(' 题，已做 '))
      footT.appendChild(el('b', '', String(quiz.done)))
      footT.appendChild(document.createTextNode(' 题'))
      footT.setAttribute('title', '本讲 AI 当堂测做过/对错记录（lesson_quiz）')
    } else {
      footT.textContent = state.quizError
        ? '本讲练习 读取失败'
        : (lesson ? '本讲练习 还没出过题' : '本讲练习 暂无当前讲')
      footT.setAttribute('title', state.quizError || '')
    }
  }
  const footR = V_('.tp-foot-r')
  if (footR) {
    const last = footR.lastChild
    const label = lesson ? String(lesson.title || lesson.id || '当前讲') : '还没有当前讲'
    if (last && last.nodeType === 3) last.nodeValue = label
    else footR.appendChild(document.createTextNode(label))
  }

  return state.status
}

const def: ScreenDef<TodayplanState> = {
  file: 'todayplan.html',
  implemented: true,
  load,
  apply,
}

export default def
