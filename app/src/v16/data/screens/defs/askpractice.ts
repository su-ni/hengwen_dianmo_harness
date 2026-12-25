import type { ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* askpractice · 练习提问抽屉：explain_question 真实解析 + tag_error 写错因 + list_errors/error_tag_stats/stats_overview 真实底页 + V16Data.agent 流式追问 */
type Any = any

interface AskpracticeState {
  guard?: 'base_error' | 'loading' | 'no_workspace'
  empty?: boolean
  ctx: { qno: string; source: string; ref: string; chosen: string; part: string; subject: string; lesson_id: string }
  doc: Any | null
  found: boolean
  docError: string
  quiz: Any | null
  lesson: Any | null
  lessonsTotal: number
  lessonsDone: number
  lessonNo: number
  chapterCount: number
  errors: Any[]
  errorCount: number
  tagStats: Any | null
  stats: Any | null
  checkin: Any | null
  sources: Any[]
  subjectName: string
  lessonTitle: string
  chapter: string
  stem: string
  opts: Any
  ans: string
  chosen: string
  tag: string
}

function abortedErr(): Any { return { kind: 'aborted', message: 'aborted' } }
function emptyState(guard?: 'base_error' | 'loading' | 'no_workspace'): AskpracticeState {
  return {
    guard, empty: true,
    ctx: { qno: '', source: '', ref: '', chosen: '', part: '', subject: '', lesson_id: '' },
    doc: null, found: false, docError: '', quiz: null, lesson: null,
    lessonsTotal: 0, lessonsDone: 0, lessonNo: 0, chapterCount: 0,
    errors: [], errorCount: 0, tagStats: null, stats: null, checkin: null, sources: [],
    subjectName: '', lessonTitle: '', chapter: '', stem: '', opts: {}, ans: '', chosen: '', tag: '',
  }
}

async function load(ctx: ScreenCtx): Promise<AskpracticeState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') return emptyState(g)

  const p: Record<string, string> = ctx.params || {}
  let qno = String(p.qno || p.ref || '')
  let source = String(p.source || '')
  let chosen = String(p.chosen || '')
  let part = String(p.part || '')
  let subject = String(p.subject || '')
  let lessonId = String(p.lesson_id || '')
  if (!qno && !source) {
    try {
      const raw = sessionStorage.getItem('v16.askpractice.last')
      if (raw) {
        const last = JSON.parse(raw)
        if (last && last.qno) {
          qno = String(last.qno || '')
          source = source || String(last.source || '')
          chosen = chosen || String(last.chosen || '')
          part = part || String(last.part || '')
          subject = subject || String(last.subject || '')
          lessonId = lessonId || String(last.lesson_id || '')
        }
      }
    } catch (e) { /* noop */ }
  }
  const hasCtx = !!(qno || source)

  /* 1) 当前讲/科目上下文（只读） */
  const curArgs: Any = {}
  if (lessonId) curArgs.lesson_id = lessonId
  if (subject) curArgs.subject = subject
  const curRes = await ctx.api.tool<Any>('get_current_lesson', curArgs, { signal: ctx.signal })
  if (ctx.signal.aborted) throw abortedErr()
  const cur: Any = curRes.ok && curRes.data ? curRes.data : null
  const lesson: Any | null = cur && cur.lesson ? cur.lesson : null
  if (!subject && cur && cur.subject && cur.subject.id) subject = String(cur.subject.id)
  if (!lessonId && lesson && lesson.id) lessonId = String(lesson.id)

  /* 2) 并行取真实数据 */
  const explP: Promise<Any> = (hasCtx && qno)
    ? ctx.api.tool<Any>('explain_question', {
        source: source || undefined, ref: qno, qno: qno, chosen: chosen || undefined, save: true,
      }, { timeoutMs: 60000, signal: ctx.signal })
    : Promise.resolve({ ok: false, data: null, error: null } as Any)
  const [explRes, srcRes, lesRes, quizRes, errRes, tagRes, stRes, ckRes] = await Promise.all([
    explP,
    ctx.api.tool<Any>('list_item_sources', {}, { signal: ctx.signal }),
    subject ? ctx.api.tool<Any>('list_lessons', { subject: subject }, { signal: ctx.signal }) : Promise.resolve({ ok: false, data: null } as Any),
    lessonId ? ctx.api.tool<Any>('lesson_quiz', { lesson_id: lessonId }, { signal: ctx.signal }) : Promise.resolve({ ok: false, data: null } as Any),
    ctx.api.tool<Any>('list_errors', { limit: 20 }, { signal: ctx.signal }),
    ctx.api.tool<Any>('error_tag_stats', {}, { signal: ctx.signal }),
    ctx.api.tool<Any>('stats_overview', {}, { signal: ctx.signal }),
    ctx.api.tool<Any>('checkin_calendar', { days: 70 }, { signal: ctx.signal }),
  ])
  if (ctx.signal.aborted) throw abortedErr()

  const doc: Any | null = explRes && explRes.data ? explRes.data : null
  const found = !!(doc && doc.found !== false && explRes.ok !== false)
  let docError = ''
  if (!doc) docError = explRes && explRes.error ? String(explRes.error.message || '讲题失败') : ''
  const canonicalSource = String((doc && doc.source) || source || '')

  const lessons: Any[] = []
  const ld: Any = lesRes && lesRes.ok && lesRes.data ? lesRes.data : {}
  for (const grp of (Array.isArray(ld.groups) ? ld.groups : [])) {
    for (const l of (grp && Array.isArray(grp.lessons) ? grp.lessons : [])) {
      lessons.push({ id: String(l.id || ''), title: String(l.title || ''), chapter: String(grp.chapter || ''), done: !!l.done })
    }
  }
  const lid = lesson ? String(lesson.id || '') : lessonId
  const li = lessons.findIndex((x) => x.id === lid)
  const chapter = String((lesson && lesson.chapter) || (li >= 0 ? lessons[li].chapter : ''))
  const chapterCount = chapter ? lessons.filter((x) => x.chapter === chapter).length : 0

  const quiz: Any | null = quizRes && quizRes.ok && quizRes.data ? quizRes.data : null
  const quizQ: Any | null = (() => {
    const qs: Any[] = quiz && Array.isArray(quiz.questions) ? quiz.questions : []
    return qs.find((x: Any) => String(x.no) === String(qno)) || null
  })()
  const errors: Any[] = errRes.ok && errRes.data && Array.isArray(errRes.data.errors) ? errRes.data.errors : []
  const errorCount = errRes.ok && errRes.data && errRes.data.count != null ? Number(errRes.data.count) : errors.length
  const errMatch: Any | null = errors.find((e: Any) => String(e.qno) === String(qno) && (!canonicalSource || String(e.source || '') === canonicalSource))
    || errors.find((e: Any) => String(e.qno) === String(qno)) || null
  const sources: Any[] = srcRes.ok && srcRes.data && Array.isArray(srcRes.data.sources) ? srcRes.data.sources : []

  const docOpts: Any = doc && doc.opts && typeof doc.opts === 'object' && Object.keys(doc.opts).length ? doc.opts : null
  const fallbackOpts: Any = (quizQ && quizQ.opts && typeof quizQ.opts === 'object') ? quizQ.opts : ((errMatch && errMatch.opts) ? errMatch.opts : {})
  const opts: Any = docOpts || fallbackOpts || {}
  const ans = doc && doc.ans != null ? String(doc.ans) : (errMatch && errMatch.ans != null ? String(errMatch.ans) : '')
  const effChosen = chosen || (errMatch && errMatch.chosen != null ? String(errMatch.chosen) : '')
  const stem = String((doc && doc.stem) || (quizQ && quizQ.stem) || (errMatch && errMatch.stem) || '')

  let subjectName = subject
  const base: Any = ctx.base || {}
  if (Array.isArray(base.subjects)) {
    const hit = base.subjects.find((x: Any) => String(x.id) === subject)
    if (hit && hit.name) subjectName = String(hit.name)
  }
  if (subjectName === subject && doc && doc.subject) subjectName = String(doc.subject)
  const lessonTitle = String((lesson && lesson.title) || (quiz && quiz.lesson_title) || (quizQ && quizQ.lesson_title) || '')

  const out: AskpracticeState = {
    empty: !hasCtx,
    ctx: {
      qno: String(qno), source: canonicalSource, ref: String(qno), chosen: effChosen, part,
      subject, lesson_id: lid || '',
    },
    doc, found, docError, quiz, lesson,
    lessonsTotal: Number((cur && cur.lessons_total) != null ? cur.lessons_total : (ld.lessons_total || 0)) || 0,
    lessonsDone: Number((cur && cur.lessons_done) != null ? cur.lessons_done : (ld.lessons_done || 0)) || 0,
    lessonNo: li >= 0 ? li + 1 : 0,
    chapterCount,
    errors, errorCount,
    tagStats: tagRes.ok ? tagRes.data : null,
    stats: stRes.ok ? stRes.data : null,
    checkin: ckRes.ok ? ckRes.data : null,
    sources, subjectName, lessonTitle, chapter, stem, opts, ans, chosen: effChosen,
    tag: (errMatch && errMatch.tag) ? String(errMatch.tag) : '',
  }
  if (hasCtx && qno) {
    try {
      sessionStorage.setItem('v16.askpractice.last', JSON.stringify({
        qno, source: canonicalSource, chosen: effChosen, part, subject, lesson_id: lid || '',
      }))
    } catch (e) { /* noop */ }
  }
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

const TOOL_CN: Record<string, string> = {
  get_current_lesson: '取当前讲次', list_lesson_content: '看讲次内容', list_lessons: '列讲次',
  list_subjects: '列科目', list_item_sources: '列题源', lesson_quiz: '看本讲题', explain_question: '讲题',
  search_global: '全库搜索', kb_search: '语义搜索', make_quiz: '取题', quiz_gen: 'AI 出题',
  grade_answer: '判题', grade_word: '背词判分', tag_error: '标错因', stats_overview: '看统计',
  today_overview: '看今日总览', checkin_calendar: '看打卡', save_note: '存笔记', list_notes: '列笔记',
}
function toolName(c: Any): string {
  const n = String((c && c.name) || '')
  const cn = TOOL_CN[n]
  return cn ? (cn + '  ' + n) : (n || '工具')
}
function toolBrief(c: Any): string {
  const a = (c && c.args && typeof c.args === 'object') ? c.args : {}
  const bits: string[] = []
  for (const k of ['subject', 'lesson_id', 'source', 'ref', 'q', 'keyword', 'query', 'name', 'title', 'word']) {
    if (a[k] != null && String(a[k]).trim() !== '') bits.push(String(a[k]).trim())
  }
  if (bits.length) return bits.slice(0, 2).join(' · ').slice(0, 46)
  const raw = String((c && c.summary) || '').trim()
  if (raw) {
    try {
      const o = JSON.parse(raw)
      if (o && typeof o === 'object') {
        const pick = o.say || o.title || o.lesson_title || o.name || o.subject_name ||
          (o.total != null ? '共 ' + o.total + ' 条' : '') || (o.count != null ? String(o.count) + ' 条' : '')
        if (pick) return String(pick).slice(0, 46)
      }
    } catch (e) { /* not json */ }
    if (!/^[\[{]/.test(raw)) return raw.slice(0, 46)
  }
  if (c && c.error) return String(c.error).slice(0, 46)
  return c && c.ok === false ? '执行失败' : (c && c.ok === true ? '已完成' : '执行中')
}
function toolPretty(c: Any): string {
  const out: string[] = []
  if (c && c.args && Object.keys(c.args).length) out.push('参数：' + JSON.stringify(c.args, null, 2))
  const raw = String((c && c.summary) || '').trim()
  if (raw) {
    try {
      const o = JSON.parse(raw)
      const s = JSON.stringify(o, null, 2)
      out.push('结果：' + (s.length > 1400 ? s.slice(0, 1400) + '…' : s))
    } catch (e) { out.push('结果：' + raw.slice(0, 1400)) }
  }
  if (c && c.error) out.push('错误：' + String(c.error).slice(0, 400))
  return out.join('\n\n') || '（没有可展开的详情）'
}

const SVG_OK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
const SVG_X = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
const SVG_ARR = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const AVA_HTML = '<span class="ap-ava ap-ava-sm" aria-hidden="true"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg></span>'

function kindOf(opts: Any): string {
  return opts && Object.keys(opts).length ? '单项选择' : '题目'
}

function markEm(cls: string, html: string, text: string): HTMLElement {
  const em = el('em', cls)
  em.innerHTML = html
  em.appendChild(document.createTextNode(text))
  return em
}

function optNodes(opts: Any, ans: string, chosen: string, cls: string, clsOk: string, clsBad: string): HTMLElement[] {
  const keys = opts && typeof opts === 'object' ? Object.keys(opts).sort() : []
  const out: HTMLElement[] = []
  for (const k of keys) {
    const isAns = !!ans && k === ans
    const isBad = !isAns && !!chosen && k === chosen
    const row = el('div', cls + (isAns ? ' ' + clsOk : (isBad ? ' ' + clsBad : '')))
    if (cls === 'ap-popt') {
      row.appendChild(el('b', '', k))
      row.appendChild(el('span', 'ap-popt-v', String(opts[k])))
    } else {
      const b = el('b', '', k + ' ' + String(opts[k]))
      b.title = String(opts[k])
      row.appendChild(b)
    }
    if (isAns) row.appendChild(markEm('ok', SVG_OK, '正确答案'))
    else if (isBad) row.appendChild(markEm('bad', SVG_X, '你选的'))
    out.push(row)
  }
  return out
}

/* 只认「这一屏、当前这道题/这一讲」发起的 agent run。
   以前只比 screen/page，切到另一道题或另一讲时会把上一轮的旧回答继续渲染出来。 */
function isMineRun(snap: Any, s: AskpracticeState): boolean {
  if (!snap) return false
  const c = (snap.body && snap.body.context) || {}
  const mine = snap.screen === 'askpractice' || c.page === 'askpractice.html'
  if (!mine) return false
  const cur = s.ctx || ({} as Any)
  if (cur.qno || cur.source) {
    if (c.source && cur.source && String(c.source) !== String(cur.source)) return false
    if (c.ref && cur.qno) {
      const a = String(c.ref).split('|').pop()
      const b = String(cur.qno).split('|').pop()
      if (a !== b) return false
    }
    if (!c.ref && !c.source) return false
  } else if (cur.lesson_id) {
    if (c.lesson_id && String(c.lesson_id) !== String(cur.lesson_id)) return false
  }
  return true
}

/* ------------------------------------------------------------------ 对话线程（真实 explain 结果 + V16Data.agent 流式快照） */
function renderThread(root: HTMLElement, s: AskpracticeState, snap: Any | null): void {
  const V = window.V16Data
  const thread = $<HTMLElement>(root, '.ap-thread')
  if (!thread) return
  const nodes: HTMLElement[] = []
  const date = el('div', 'ap-date')
  date.append(el('i'), el('span', '', '今天 · ' + fmt.date(new Date())), el('i'))
  nodes.push(date)

  const doc: Any = s.doc || {}
  const ctxS = s.ctx || ({} as Any)

  const lessonMode = !!(s.lessonTitle || s.subjectName || ctxS.lesson_id || ctxS.subject)
  /* V16Data.agent 当前这一轮：必须对应当前这道题/这一讲；否则切到另一道题时会把上一题的旧回答当成这一题的 */
  const isMine = !!(snap && isMineRun(snap, s))

  if (s.empty) {
    const msg = el('div', 'ap-msg')
    msg.innerHTML = AVA_HTML
    const rep = el('div', 'ap-reply')
    rep.appendChild(el('div', 'ap-reply-lead', lessonMode
      ? '这一讲还没有题目，但可以直接问 AI：这一讲的知识点、怎么学、考试怎么考。'
      : '从练习里点一道题再问：这里会带上题面、你的选项和正确答案一起解释。'))
    msg.appendChild(rep)
    nodes.push(msg)
  } else if (s.found) {
    /* 不在加载时预先渲染一段「这一步为什么错」的讲题回答：它和用户随后让 AI 讲题的回复会重复。
       这里只放一句引导；题面/选项/判定已经在抽屉顶部题卡里。 */
    if (!isMine) {
      const msg = el('div', 'ap-msg')
      msg.innerHTML = AVA_HTML
      const rep = el('div', 'ap-reply')
      const ans = s.ans || ''
      const askHint = ctxS.chosen && ans && ctxS.chosen !== ans
        ? '为什么不选「' + ctxS.chosen + '」'
        : '这一步错在哪'
      const lead = ans
        ? '已看到这道题（答案 ' + ans + '）。在下面直接问：' + askHint + '、这一步怎么推、考什么知识点。'
        : '已看到这道题。在下面直接问：这一步为什么错、怎么推、考什么知识点。'
      rep.appendChild(el('div', 'ap-reply-lead', lead))
      msg.appendChild(rep)
      nodes.push(msg)
    }
  } else if (s.docError || doc.verdict_note || doc.reason) {
    const msg = el('div', 'ap-msg')
    msg.innerHTML = AVA_HTML
    const rep = el('div', 'ap-reply')
    rep.appendChild(el('div', 'ap-reply-lead', '讲不了：' + String(s.docError || doc.verdict_note || doc.reason || '题源里没有可讲的依据')))
    msg.appendChild(rep)
    nodes.push(msg)
  }

  const mdBox = (cls: string, text: Any): HTMLElement => {
    const n = el('div', cls)
    if (V.ui && V.ui.renderMd) V.ui.renderMd(n, text)
    else n.textContent = String(text == null ? '' : text)
    return n
  }
  if (isMine) {
    const userText = snap.body && snap.body.text ? String(snap.body.text) : ''
    if (userText) nodes.push(el('div', 'ap-bubble', userText))
    const msg = el('div', 'ap-msg v16-local')
    msg.innerHTML = AVA_HTML
    const rep = el('div', 'ap-reply')
    const calls: Any[] = Array.isArray(snap.toolCalls) ? snap.toolCalls : []
    if (calls.length) {
      const calc = el('div', 'ap-calc ap-tools')
      calls.slice(-6).forEach((c: Any) => {
        const state = c.ok === false ? 'err' : (c.ok === true ? 'ok' : 'run')
        const d = document.createElement('details')
        d.className = 'ap-tool is-' + state
        const sm = document.createElement('summary')
        const dot = el('span', 'ap-tool-dot')
        const nm = el('span', 'ap-tool-name', toolName(c))
        const br = el('span', 'ap-tool-brief', toolBrief(c))
        const right = el('span', 'ap-tool-right')
        if (typeof c.ms === 'number') right.appendChild(el('span', 'ap-tool-ms', String(Math.round(c.ms)) + 'ms'))
        right.appendChild(el('span', 'ap-tool-state', state === 'err' ? '失败' : (state === 'ok' ? '完成' : '进行中')))
        sm.append(dot, nm, br, right)
        d.appendChild(sm)
        const pre = document.createElement('pre')
        pre.className = 'ap-tool-json'
        pre.textContent = toolPretty(c)
        d.appendChild(pre)
        calc.appendChild(d)
      })
      rep.appendChild(calc)
    }
    if (snap.status === 'running' || snap.status === 'stopping') {
      if (snap.text) rep.appendChild(mdBox('ap-reply-lead v16-agent-text', snap.text))
      else rep.appendChild(el('div', 'ap-reply-lead', snap.status === 'stopping' ? '正在停下…' : '正在想…'))
    } else if (snap.status === 'error') {
      const err = snap.error ? V.ui.errorText(snap.error) : String((snap.end && snap.end.error) || '这一轮没答上来')
      rep.appendChild(el('div', 'ap-reply-lead', '没答上来：' + err))
      if (snap.text) rep.appendChild(mdBox('ap-reply-lead v16-agent-text', snap.text))
    } else if (snap.status === 'stopped') {
      rep.appendChild(snap.text ? mdBox('ap-reply-lead v16-agent-text', snap.text) : el('div', 'ap-reply-lead', '已停下'))
    } else if (snap.status === 'done') {
      rep.appendChild(snap.text ? mdBox('ap-reply-lead v16-agent-text', snap.text) : el('div', 'ap-reply-lead', '（模型没有返回文字）'))
    }
    if (snap.pending && snap.pending.tool) {
      rep.appendChild(el('div', 'ap-reply-fix', '需要确认：' + String(snap.pending.desc || snap.pending.tool)))
    }
    msg.appendChild(rep)
    nodes.push(msg)
  }

  /* 继续问：真实建议（end.suggest）+ 看完整讲题 */
  const sugg = el('nav', 'ap-sugg')
  sugg.setAttribute('aria-label', '继续问')
  let suggests: string[] = isMine && snap.end && Array.isArray(snap.end.suggest)
    ? snap.end.suggest.filter((x: Any) => !!x).slice(0, 4).map((x: Any) => String(x)) : []
  if (!suggests.length && !isMine) {
    if (s.empty && lessonMode) {
      suggests = ['这一讲的重点是什么？', '这一讲怎么学效率高？', '这一讲考试通常怎么考？']
    } else if (!s.empty) {
      if (s.chosen && s.ans && s.chosen !== s.ans) suggests.push('为什么选 ' + s.ans + ' 不选 ' + s.chosen + '？')
      if (s.chosen) suggests.push('我选的 ' + s.chosen + ' 错在哪？')
      suggests.push('这道题考什么知识点？')
    }
  }
  for (const q of suggests) {
    const b = el('button', 'ap-chip', q) as HTMLButtonElement
    b.type = 'button'
    b.setAttribute('data-v16-suggest', q)
    sugg.appendChild(b)
  }
  if (!s.empty && ctxS.qno) {
    const a = el('a', 'ap-chip') as HTMLAnchorElement
    a.href = 'explain.html'
    a.setAttribute('data-v16-go', 'explain.html')
    if (ctxS.source) a.setAttribute('data-source', ctxS.source)
    if (ctxS.qno) a.setAttribute('data-ref', ctxS.qno)
    if (ctxS.chosen) a.setAttribute('data-chosen', ctxS.chosen)
    if (ctxS.subject) a.setAttribute('data-subject', ctxS.subject)
    a.append(el('span', '', '看完整讲题'))
    const ic = el('span')
    ic.innerHTML = SVG_ARR
    if (ic.firstElementChild) a.appendChild(ic.firstElementChild)
    sugg.appendChild(a)
  }
  if (sugg.children.length) nodes.push(sugg)

  thread.replaceChildren(...nodes)
  try { thread.scrollTop = thread.scrollHeight } catch (e) { /* noop */ }
}

function apply(ctx: ScreenCtx, s: AskpracticeState): 'ok' | 'empty' | 'error' {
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

  /* ctx.root 在壳屏里本身就是 main.page（rootOf 已取到它），不能再用 querySelector 找子级 */
  const page = (root.matches && root.matches('main.page'))
    ? root
    : ($<HTMLElement>(root, 'main.page') || (root.closest ? root.closest<HTMLElement>('main.page') : null))
  if (page) page.classList.add('mv-ask-open')

  const quiz: Any = s.quiz || null
  const qs: Any[] = quiz && Array.isArray(quiz.questions) ? quiz.questions : []
  const qTotal = quiz && quiz.total != null ? Number(quiz.total) : qs.length
  const qDone = quiz && quiz.done != null ? Number(quiz.done) : qs.filter((x: Any) => x.done).length
  const qRight = quiz && quiz.right != null ? Number(quiz.right) : qs.filter((x: Any) => x.done && x.last_ok === 1).length
  const qWrong = Math.max(0, qDone - qRight)
  const doc: Any = s.doc || {}
  const opts: Any = s.opts || {}
  const kind = kindOf(opts)
  const qnoRaw = s.ctx.qno || '—'
  const qno = qnoRaw.indexOf('|') >= 0 ? (qnoRaw.split('|').pop() || qnoRaw) : qnoRaw
  const source = s.ctx.source || doc.source || ''
  const sourceMeta = s.sources.find((x: Any) => String(x.id) === String(source))
  const sourceLabel = sourceMeta ? String(sourceMeta.name || sourceMeta.id) : (source || '—')
  const lessonLabel = s.lessonTitle
    ? (s.lessonNo ? '第 ' + s.lessonNo + ' 讲 · ' : '') + s.lessonTitle
    : (s.doc && s.doc.topic ? String(s.doc.topic) : (s.subjectName || '—'))

  /* ---------- 页头 ---------- */
  setText(root, '.ap-under .ph-meta', (s.lessonTitle || s.subjectName || '练习') + ' · 本讲练习 ' + qTotal + ' 题 · 已做 ' + qDone + ' 题')

  /* ---------- 范围条 / 生成 / 筛选（展示真实值；切换去练习页） ---------- */
  const scopes = $$(root, '.ap-scope-p')
  scopes.forEach((x, i) => {
    const on = i === 0
    x.classList.toggle('on', on)
    x.setAttribute('aria-pressed', on ? 'true' : 'false')
  })
  const filters = $$(root, '.ap-filter')
  const fTexts = ['科目 · ' + (s.subjectName || '—') + ' ', '题型 · ' + kind + ' ', '题源 · ' + sourceLabel + ' ']
  filters.forEach((f, i) => {
    const tn = f.firstChild
    if (tn && tn.nodeType === 3) tn.nodeValue = fTexts[i] || ''
    else f.textContent = fTexts[i] || ''
  })
  setText(root, '.ap-filters-n', qTotal > 0 ? '共 ' + qTotal + ' 题' : '第 ' + qno + ' 题')

  /* ---------- 题纸 ---------- */
  const lessonModeUI = !!(s.lessonTitle || s.subjectName || s.ctx.lesson_id || s.ctx.subject)
  const emptyLead = lessonModeUI ? '本讲还没有题目：可直接问右侧 AI 这一讲的知识点/怎么学' : '从练习里点一道题再问'
  const paperBox = $<HTMLElement>(root, '.ap-paper')
  if (paperBox) paperBox.classList.toggle('is-empty', !!s.empty)
  setText(root, '.ap-paper-tag', s.empty ? (lessonModeUI ? '本讲问答' : '—') : '第 ' + qno + ' 题')
  setText(root, '.ap-paper-les', s.empty ? (s.docError || (lessonModeUI ? (s.lessonTitle || s.subjectName || '当前讲次') : '还没有题目上下文')) : lessonLabel)
  setText(root, '.ap-paper-type', s.empty ? '—' : kind)
  setText(root, '.ap-paper-count', '本讲练习 ' + qTotal + ' 题 · 已做 ' + qDone + ' 题')
  setText(root, '.ap-paper-f', s.empty ? emptyLead : (s.stem || '（题源里没有这道题的题面）'))

  const paperOpts = $<HTMLElement>(root, '.ap-paper-opts')
  if (paperOpts) {
    if (s.empty) {
      const row = el('div', 'ap-popt')
      row.append(el('b', '', '—'), el('span', 'ap-popt-v', lessonModeUI ? '这一讲还没有题目，可直接问右侧 AI' : '还没有题面'))
      paperOpts.replaceChildren(row)
    } else if (Object.keys(opts).length) {
      paperOpts.replaceChildren(...optNodes(opts, s.ans, s.chosen, 'ap-popt', '', ''))
    } else {
      const row = el('div', 'ap-popt')
      row.append(el('b', '', '—'), el('span', 'ap-popt-v', '这道题没有选项（填空/解答）'))
      paperOpts.replaceChildren(row)
    }
  }

  const verdictEl = $<HTMLElement>(root, '.ap-paper-verdict')
  if (verdictEl) {
    const ico = verdictEl.querySelector('.ico')
    let b = verdictEl.querySelector('b')
    let span = verdictEl.querySelector('span')
    if (!b) { b = el('b'); verdictEl.appendChild(b) }
    if (!span) { span = el('span'); verdictEl.appendChild(span) }
    if (s.empty) {
      b.textContent = '—'
      span.textContent = '未选题目'
    } else if (s.ans && s.chosen) {
      const ok = s.chosen === s.ans
      b.textContent = ok ? '对' : '错'
      span.textContent = '答案 ' + s.ans
    } else if (s.ans) {
      b.textContent = '答案'
      span.textContent = s.ans
    } else if (s.found === false) {
      b.textContent = '讲不了'
      span.textContent = ''
    } else {
      b.textContent = '—'
      span.textContent = '未作答'
    }
    if (ico && span) { /* 保留原图标 */ }
  }

  /* 答题纸小格 */
  const sheet = $<HTMLElement>(root, '.ap-sheet')
  if (sheet) {
    const cells: HTMLElement[] = []
    for (let i = 0; i < 10; i++) {
      const q = qs[i]
      if (!q) { cells.push(el('i')); continue }
      const cls = String(q.no) === String(qno) ? 'cur' : (q.done ? (q.last_ok === 1 ? 'ok' : (q.last_ok === 0 ? 'bad' : '')) : '')
      const c = el('i', cls, String(q.no))
      cells.push(c)
    }
    sheet.replaceChildren(...cells)
  }

  const foot = $<HTMLElement>(root, '.ap-paper-foot')
  if (foot) {
    const explainA = foot.querySelector<HTMLAnchorElement>('a.btn-primary')
    if (explainA) {
      explainA.href = 'explain.html'
      if (s.empty || !s.ctx.qno) explainA.setAttribute('data-v16-disabled', '1')
      else {
        explainA.removeAttribute('data-v16-disabled')
        explainA.setAttribute('data-v16-go', 'explain.html')
        if (source) explainA.setAttribute('data-source', source)
        explainA.setAttribute('data-ref', s.ctx.qno)
        if (s.chosen) explainA.setAttribute('data-chosen', s.chosen)
        if (s.ctx.subject) explainA.setAttribute('data-subject', s.ctx.subject)
      }
    }
    const whyBtn = $$<HTMLButtonElement>(foot, 'button.btn-sec').find((b) => (b.textContent || '').indexOf('标个错因') >= 0)
    if (whyBtn) {
      whyBtn.setAttribute('data-v16-why', '1')
      whyBtn.setAttribute('aria-haspopup', 'true')
      whyBtn.setAttribute('aria-expanded', 'false')
      whyBtn.disabled = s.empty || !s.ctx.qno
      if (s.tag) whyBtn.title = '当前错因：' + s.tag
    }
    const note = foot.querySelector('.ap-paper-note')
    if (note) {
      const idx = qs.findIndex((x: Any) => String(x.no) === String(qno))
      note.textContent = s.empty ? '未选题目' : (qTotal > 0 && idx >= 0 ? '第 ' + (idx + 1) + ' / ' + qTotal + ' 题' : '第 ' + qno + ' 题')
    }
  }

  /* ---------- 错题条 ---------- */
  setText(root, '.ap-wrong-t', '错题 ' + s.errorCount + ' 道')
  const wrongMore = $<HTMLElement>(root, '.ap-wrong-more')
  if (wrongMore) wrongMore.textContent = '全部 ' + s.errorCount + ' 道 →'
  const wrongRow = $<HTMLElement>(root, '.ap-wrong-row')
  if (wrongRow) {
    const e: Any = s.errors.find((x: Any) => String(x.qno) === String(s.ctx.qno)) || s.errors[0] || null
    if (!e) {
      wrongRow.replaceChildren(
        el('span', 'tag', '—'),
        el('span', '', '还没有错题记录'),
        el('span', 'ap-wrong-why', '错因 · —'),
      )
    } else {
      const tagEl = el('span', 'tag', '第 ' + e.qno + ' 题')
      const stemEl = el('span', '', String(e.stem || e.title || '（题干缺）'))
      const whyEl = el('span', 'ap-wrong-why', e.tag ? '错因 · ' + String(e.tag) : '未标错因')
      const goA = el('a', 'ap-wrong-go', '讲这题 →') as HTMLAnchorElement
      goA.href = 'explain.html'
      goA.setAttribute('data-v16-go', 'explain.html')
      if (e.source) goA.setAttribute('data-source', String(e.source))
      goA.setAttribute('data-ref', String(e.qno))
      if (e.chosen != null) goA.setAttribute('data-chosen', String(e.chosen))
      if (e.subject) goA.setAttribute('data-subject', String(e.subject))
      wrongRow.replaceChildren(tagEl, stemEl, whyEl, goA)
    }
  }

  /* ---------- 右栏：答题卡 + 今日累计 ---------- */
  const railCards = $$<HTMLElement>(root, '.ap-rail-card')
  if (railCards[0]) {
    setText(railCards[0], '.ap-rail-head .tag', '已答 ' + qDone + ' / ' + qTotal)
    const grid = $<HTMLElement>(railCards[0], '.ap-sheetgrid')
    if (grid) {
      const cells: HTMLElement[] = []
      for (const q of qs.slice(0, 12)) {
        const cur = String(q.no) === String(qno)
        const cls = cur ? 'cur' : (q.done ? (q.last_ok === 1 ? 'ok' : (q.last_ok === 0 ? 'bad' : '')) : '')
        cells.push(el('span', cls, String(q.no)))
      }
      if (!cells.length) cells.push(el('span', 'ap-sheetgrid-empty', '还没有题单'))
      grid.replaceChildren(...cells)
    }
    const legend = $$<HTMLElement>(railCards[0], '.ap-rail-legend span')
    const lg = ['答对 ' + qRight, '答错 ' + qWrong, '未答 ' + Math.max(0, qTotal - qDone)]
    legend.forEach((sp, i) => { sp.textContent = lg[i] || '' })
  }
  if (railCards[1]) {
    const today = new Date()
    const mm = ('0' + (today.getMonth() + 1)).slice(-2)
    const dd = ('0' + today.getDate()).slice(-2)
    setText(railCards[1], '.ap-rail-head .tag', mm + '-' + dd)
    const big = $<HTMLElement>(railCards[1], '.ap-rail-big')
    if (big) {
      const st: Any = s.stats || {}
      const acc = st.answers && st.answers.accuracy != null ? Number(st.answers.accuracy) : null
      big.replaceChildren(document.createTextNode(acc === null ? '—' : String(Math.round(acc))), el('span', '', '%'))
    }
    const rows = $$<HTMLElement>(railCards[1], '.ap-rail-row')
    const st: Any = s.stats || {}
    const lt = st.lessons || {}
    const doneRate = Number(lt.total || 0) > 0 ? Math.round((Number(lt.done || 0) / Number(lt.total)) * 100) + '%' : '—'
    const streak = s.checkin && s.checkin.streak != null ? Number(s.checkin.streak) : null
    const dueToday = st.words && st.words.due_today != null ? Number(st.words.due_today) : null
    const vals = [doneRate, streak === null ? '—' : streak + ' 天', dueToday === null ? '—' : String(dueToday)]
    rows.forEach((r, i) => {
      const b = r.querySelector('b')
      if (b) b.textContent = vals[i] || '—'
    })
  }

  /* ---------- 抽屉头 / 题面摘要 / 底栏 ---------- */
  const srcA = $<HTMLAnchorElement>(root, '.ap-src-v')
  if (srcA) {
    srcA.href = 'practice.html'
    srcA.textContent = s.empty ? '练习 · 选一道题' : '练习 · 第 ' + qno + ' 题'
    if (!s.empty) {
      srcA.setAttribute('data-v16-go', 'practice.html')
      if (s.ctx.subject) srcA.setAttribute('data-subject', s.ctx.subject)
      if (s.lessonNo) srcA.setAttribute('data-lesson-id', s.ctx.lesson_id)
    }
  }
  setText(root, '.ap-q-meta', s.empty ? (lessonModeUI ? '本讲问答' : '题目') : '第 ' + qno + ' 题 · ' + kind)
  const qf = $(root, '.ap-q-f')
  if (qf) qf.textContent = s.empty ? emptyLead : (s.stem || '（题源里没有这道题的题面）')
  const qLine = $<HTMLElement>(root, '.ap-q-line')
  if (qLine) qLine.style.display = Object.keys(opts).length ? '' : 'none'
  const verdict = $<HTMLElement>(root, '.ap-verdict')
  if (verdict) {
    const vs: HTMLElement[] = []
    if (!s.empty && s.ans && s.chosen) {
      const ok = s.chosen === s.ans
      vs.push(el('b', ok ? 'ok' : 'bad', ok ? '对' : '错'), el('i', '', '·'), el('b', 'ok', '答案 ' + s.ans))
    } else if (!s.empty && s.ans) {
      vs.push(el('b', 'ok', '答案 ' + s.ans))
    } else if (s.found === false) {
      vs.push(el('b', 'bad', '讲不了'))
    } else {
      vs.push(el('b', '', '—'))
    }
    verdict.replaceChildren(...vs)
  }
  const drawerOpts = $<HTMLElement>(root, '.ap-opts')
  if (drawerOpts) {
    if (Object.keys(opts).length) {
      drawerOpts.replaceChildren(...optNodes(opts, s.ans, s.chosen, 'ap-opt', 'ap-opt-ok', 'ap-opt-bad'))
    } else {
      const row = el('div', 'ap-opt')
      row.append(el('b', '', s.empty ? '—' : '（没有选项）'))
      drawerOpts.replaceChildren(row)
    }
  }
  const ctxEl = $(root, '.ap-ctx')
  if (ctxEl) {
    const parts: string[] = []
    if (s.lessonNo) parts.push('第 ' + s.lessonNo + ' 讲')
    if (s.lessonTitle) parts.push(s.lessonTitle)
    if (s.chapter) parts.push('本章 ' + (s.chapterCount || 0) + ' 讲')
    const txt = parts.length ? parts.join(' · ') : (s.subjectName || '还没有打开讲次')
    const ic = ctxEl.querySelector('i')
    ctxEl.replaceChildren()
    if (ic) ctxEl.appendChild(ic)
    ctxEl.appendChild(document.createTextNode(txt))
  }
  const backA = $<HTMLAnchorElement>(root, '.ap-back')
  if (backA) {
    backA.href = 'practice.html'
    if (s.ctx.subject) backA.setAttribute('data-subject', s.ctx.subject)
  }

  /* ---------- 对话线程 ---------- */
  const snap = V.agent.current()
  renderThread(root, s, snap)

  return s.empty ? 'empty' : 'ok'
}

function setup(ctx: ScreenCtx, state: AskpracticeState): () => void {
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

const def: ScreenDef<AskpracticeState> = {
  file: 'askpractice.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
